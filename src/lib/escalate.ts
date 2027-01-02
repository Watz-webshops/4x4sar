import { and, eq, gt, gte, inArray, lt } from 'drizzle-orm';
import { publishDueReviews } from './reviews';
import { getDb, schema } from './db';
import { dueSteps, escalationScale, type EscalationAction } from './escalation';
import { logEvent } from './events';
import { translatorFor } from '@/i18n/server';
import { loadHeroCandidates } from './candidates';
import { matchHeroes } from './matching';
import { recordInApp, sendEmail, sendPush, sendWhatsApp } from './notify';

const { incidents, heroResponses, vehicles } = schema;
const ACTIVE = ['OPEN', 'MATCHING'];

type Incident = typeof incidents.$inferSelect;

/** Heroes that came online (or moved into range) after the call was placed. */
const LATE_ROUND = 3;
const REMATCH_EVERY_MS = 20_000;
const REMATCH_MAX_AGE_MS = 24 * 3600_000;

/** Messages go out in the recipient's own language, not the language of whoever triggered the step. */
async function tFor(userId: string) {
  const db = await getDb();
  const [u] = await db.select({ language: schema.users.language }).from(schema.users).where(eq(schema.users.id, userId));
  return translatorFor(u?.language);
}

async function vehicleLabel(vehicleId: string | null, unknown: string) {
  if (!vehicleId) return unknown;
  const db = await getDb();
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId));
  return v ? `${v.brand} ${v.model}` : unknown;
}

async function notifyRound(inc: Incident, round: number) {
  const db = await getDb();
  const queued = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.round, round), eq(heroResponses.status, 'QUEUED')));
  for (const r of queued) {
    const t = await tFor(r.heroId);
    const label = await vehicleLabel(inc.vehicleId, t('common.unknownVehicle'));
    const claimed = await db.update(heroResponses).set({ status: 'NOTIFIED', notifiedAt: new Date() })
      .where(and(eq(heroResponses.id, r.id), eq(heroResponses.status, 'QUEUED'))).returning({ id: heroResponses.id });
    if (!claimed.length) continue; // another request was first: one push per hero
    await logEvent(inc.id, 'HERO_NOTIFIED');
    const title = t('notify.callTitle', { km: r.distanceKm });
    await recordInApp(r.heroId, inc.id, title, label);
    await sendPush(r.heroId, inc.id, { title, body: label, url: '/app/hero', tag: inc.id });
    console.log(`[notify] ronde ${round}: hero=${r.heroId} incident=${inc.id} afstand=${r.distanceKm}km score=${r.score}`);
  }
}

/**
 * After a hero withdrew: put the call back in front of the others. Heroes that were notified earlier still have their
 * NOTIFIED row and see the call again; the not-yet-notified rounds go out now instead of waiting for their timer.
 */
export async function renotify(inc: Incident) {
  await notifyRound(inc, 1);
  await notifyRound(inc, 2);
  await notifyRound(inc, LATE_ROUND);
  const t = await tFor(inc.ownerId);
  const title = t('notify.withdrewTitle');
  await recordInApp(inc.ownerId, inc.id, title, t('notify.withdrewBody'));
  await sendPush(inc.ownerId, inc.id, { title, body: t('notify.withdrewBody'), url: `/app/incident/${inc.id}`, tag: inc.id });
}

async function emailFallback(inc: Incident) {
  const db = await getDb();
  const waiting = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.status, 'NOTIFIED')));
  for (const r of waiting) {
    const t = await tFor(r.heroId);
    await sendEmail(r.heroId, inc.id, t('notify.emailSubject', { km: r.distanceKm }), `<p>${t('notify.emailBody')}</p>`);
  }
  if (waiting.length) await logEvent(inc.id, 'EMAIL_FALLBACK_SENT');
}

async function suggestSharing(inc: Incident) {
  const db = await getDb();
  await db.update(incidents).set({ shareSuggestedAt: new Date() }).where(eq(incidents.id, inc.id));
  await logEvent(inc.id, 'SHARING_SUGGESTED');
  const t = await tFor(inc.ownerId);
  const title = t('notify.shareTitle');
  await recordInApp(inc.ownerId, inc.id, title, t('notify.shareBody'));
  await sendPush(inc.ownerId, inc.id, { title, body: t('notify.sharePush'), url: `/app/incident/${inc.id}`, tag: inc.id });
  // Last resort: WhatsApp (feature flag) for heroes that still did not respond.
  const waiting = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.status, 'NOTIFIED')));
  for (const r of waiting) await sendWhatsApp(r.heroId, inc.id, (await tFor(r.heroId))('notify.callTitle', { km: r.distanceKm }));
}

async function run(inc: Incident, action: EscalationAction) {
  switch (action) {
    case 'NOTIFY_ROUND_1': return notifyRound(inc, 1);
    case 'NOTIFY_ROUND_2': return notifyRound(inc, 2);
    case 'EMAIL_FALLBACK': return emailFallback(inc);
    case 'SUGGEST_SHARING': return suggestSharing(inc);
  }
}

/** Run every escalation step that is due for one incident. Each step is claimed atomically, so it fires once. */
export async function processIncident(inc: Incident, now = new Date()) {
  const db = await getDb();
  let done = 0;
  for (const s of dueSteps(inc.createdAt, now, inc.escalationStep, escalationScale())) {
    const claimed = await db.update(incidents).set({ escalationStep: s.step })
      .where(and(eq(incidents.id, inc.id), eq(incidents.escalationStep, s.step - 1), inArray(incidents.status, ACTIVE)))
      .returning({ id: incidents.id });
    if (claimed.length === 0) break;
    await run(inc, s.action);
    done++;
  }
  return done;
}

/** Lazy scheduler: called on dashboard polls and by /api/cron/escalate. */
export async function processEscalations(now = new Date()) {
  const db = await getDb();
  const open = await db.select().from(incidents)
    .where(and(inArray(incidents.status, ACTIVE), lt(incidents.escalationStep, 4)));
  let steps = 0;
  for (const inc of open) steps += await processIncident(inc, now);
  await rematchOpenCalls(now);
  await publishDueReviews(now);
  return { incidents: open.length, steps };
}

const g = globalThis as unknown as { __lastRematch?: number };

/**
 * Matching runs once when a call is placed, so a hero who comes online a minute later would never hear about it.
 * This looks again for calls that still wait. Throttled, because dashboards poll every few seconds.
 */
export async function rematchOpenCalls(now = new Date(), force = false) {
  if (!force && g.__lastRematch && now.getTime() - g.__lastRematch < REMATCH_EVERY_MS) return 0;
  g.__lastRematch = now.getTime();
  const db = await getDb();
  const open = await db.select().from(incidents).where(and(
    inArray(incidents.status, ACTIVE), gt(incidents.escalationStep, 0), gte(incidents.createdAt, new Date(now.getTime() - REMATCH_MAX_AGE_MS))));
  if (!open.length) return 0;
  const candidates = await loadHeroCandidates();
  let added = 0;
  for (const inc of open) {
    const known = new Set((await db.select({ h: heroResponses.heroId }).from(heroResponses).where(eq(heroResponses.incidentId, inc.id))).map((r) => r.h));
    const fresh = candidates.filter((c) => c.heroId !== inc.ownerId && !known.has(c.heroId));
    if (!fresh.length) continue;
    const [v] = inc.vehicleId ? await db.select({ w: vehicles.weightKg }).from(vehicles).where(eq(vehicles.id, inc.vehicleId)) : [];
    const matches = matchHeroes(fresh, { lat: inc.vehicleLat, lng: inc.vehicleLng, vehicleWeightKg: v?.w ?? null });
    if (!matches.length) continue;
    await db.insert(heroResponses).values(matches.map((m) => ({
      id: responseId(inc.id, m.heroId), incidentId: inc.id, heroId: m.heroId, status: 'QUEUED', round: LATE_ROUND, score: m.score, distanceKm: m.distanceKm,
    }))).onConflictDoNothing();
    await db.update(incidents).set({ status: 'MATCHING' }).where(and(eq(incidents.id, inc.id), eq(incidents.status, 'OPEN')));
    await notifyRound(inc, LATE_ROUND);
    added += matches.length;
  }
  return added;
}

/** Fixed id per call and hero, so parallel matching can never ask the same hero twice. */
export const responseId = (incidentId: string, heroId: string) => `${incidentId}:${heroId}`;
