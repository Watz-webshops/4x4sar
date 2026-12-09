import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import * as webpushModule from 'web-push';
import { getDb, schema } from './db';
import { decryptPII } from './crypto';
import { sendWhatsAppMessage, whatsappConfigured } from './twilio';

const { pushSubscriptions, notifications, users } = schema;

// web-push is CommonJS: depending on the bundler the API sits on the namespace or on `default`.
const webpush = (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let vapidSet = false;
function ensureVapid() {
  if (!pushConfigured()) return false;
  if (!vapidSet) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT ?? 'mailto:noreply@example.com',
      process.env.VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    vapidSet = true;
  }
  return true;
}

type Status = 'SENT' | 'FAILED' | 'SKIPPED';

async function record(userId: string, incidentId: string | null, channel: string, status: Status, title: string, body: string | null, detail?: string) {
  const db = await getDb();
  await db.insert(notifications).values({ id: randomUUID(), userId, incidentId, channel, status, title, body, detail: detail ?? null });
}

export interface PushPayload { title: string; body: string; url: string; tag?: string }

/** Channel 1: Web Push to every registered device of the user. */
export async function sendPush(userId: string, incidentId: string | null, p: PushPayload): Promise<Status> {
  const db = await getDb();
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  if (!ensureVapid()) { await record(userId, incidentId, 'PUSH', 'SKIPPED', p.title, p.body, 'VAPID niet geconfigureerd'); return 'SKIPPED'; }
  if (subs.length === 0) { await record(userId, incidentId, 'PUSH', 'SKIPPED', p.title, p.body, 'geen toestel geregistreerd'); return 'SKIPPED'; }
  let ok = 0;
  let lastError = '';
  for (const sub of subs) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(p), { TTL: 600, urgency: 'high' });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      lastError = `${code ?? ''} ${(e as Error).message}`.trim();
      if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
    }
  }
  const status: Status = ok > 0 ? 'SENT' : 'FAILED';
  await record(userId, incidentId, 'PUSH', status, p.title, p.body, ok > 0 ? `${ok}/${subs.length} toestellen` : lastError);
  return status;
}

/** Channel 2: e-mail (Resend when configured, otherwise logged to the server console). */
export async function sendEmail(userId: string, incidentId: string | null, subject: string, html: string): Promise<Status> {
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return 'SKIPPED';
  if (!process.env.RESEND_API_KEY) {
    console.log(`[mail] naar ${u.email}: ${subject}`);
    await record(userId, incidentId, 'EMAIL', 'SENT', subject, null, 'console (geen RESEND_API_KEY)');
    return 'SENT';
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? 'Recovery Heroes <onboarding@resend.dev>', to: u.email, subject, html }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}`);
    await record(userId, incidentId, 'EMAIL', 'SENT', subject, null, 'Resend');
    return 'SENT';
  } catch (e) {
    await record(userId, incidentId, 'EMAIL', 'FAILED', subject, null, (e as Error).message);
    return 'FAILED';
  }
}

/**
 * Channel 3, last resort and behind a feature flag (cost): needs WHATSAPP_ENABLED=true plus Twilio credentials
 * and a verified phone number. Only a 2xx answer from Twilio counts as SENT.
 */
export async function sendWhatsApp(userId: string, incidentId: string | null, text: string): Promise<Status> {
  if (process.env.WHATSAPP_ENABLED !== 'true') {
    await record(userId, incidentId, 'WHATSAPP', 'SKIPPED', text, null, 'feature flag uit');
    return 'SKIPPED';
  }
  if (!whatsappConfigured()) {
    await record(userId, incidentId, 'WHATSAPP', 'SKIPPED', text, null, 'Twilio niet geconfigureerd');
    return 'SKIPPED';
  }
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  const phone = decryptPII(u?.phone ?? null);
  if (!u || !phone || !u.phoneVerified) {
    await record(userId, incidentId, 'WHATSAPP', 'SKIPPED', text, null, 'geen geverifieerd telefoonnummer');
    return 'SKIPPED';
  }
  const r = await sendWhatsAppMessage(phone, text);
  await record(userId, incidentId, 'WHATSAPP', r.ok ? 'SENT' : 'FAILED', text, null, r.ok ? 'Twilio' : r.reason);
  return r.ok ? 'SENT' : 'FAILED';
}

/** In-app entry (shown in the notification log on the dashboards). */
export const recordInApp = (userId: string, incidentId: string | null, title: string, body: string) =>
  record(userId, incidentId, 'INAPP', 'SENT', title, body);
