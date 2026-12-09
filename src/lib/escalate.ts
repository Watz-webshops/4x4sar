import { and, eq, inArray, lt } from 'drizzle-orm';
import { getDb, schema } from './db';
import { dueSteps, escalationScale, type EscalationAction } from './escalation';
import { logEvent } from './events';
import { recordInApp, sendEmail, sendPush, sendWhatsApp } from './notify';

const { incidents, heroResponses, vehicles } = schema;
const ACTIVE = ['OPEN', 'MATCHING'];

type Incident = typeof incidents.$inferSelect;

async function vehicleLabel(vehicleId: string | null) {
  if (!vehicleId) return 'Voertuig onbekend';
  const db = await getDb();
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId));
  return v ? `${v.brand} ${v.model}` : 'Voertuig onbekend';
}

async function notifyRound(inc: Incident, round: number) {
  const db = await getDb();
  const queued = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.round, round), eq(heroResponses.status, 'QUEUED')));
  const label = await vehicleLabel(inc.vehicleId);
  for (const r of queued) {
    await db.update(heroResponses).set({ status: 'NOTIFIED', notifiedAt: new Date() }).where(eq(heroResponses.id, r.id));
    await logEvent(inc.id, 'HERO_NOTIFIED');
    const title = `Recovery nodig op ${r.distanceKm} km`;
    await recordInApp(r.heroId, inc.id, title, label);
    await sendPush(r.heroId, inc.id, { title, body: label, url: '/app/hero', tag: inc.id });
    console.log(`[notify] ronde ${round}: hero=${r.heroId} incident=${inc.id} afstand=${r.distanceKm}km score=${r.score}`);
  }
}

async function emailFallback(inc: Incident) {
  const db = await getDb();
  const waiting = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.status, 'NOTIFIED')));
  for (const r of waiting) {
    await sendEmail(r.heroId, inc.id, `Recovery nodig op ${r.distanceKm} km: nog geen Hero onderweg`,
      '<p>Er is nog geen Hero onderweg naar een avonturier in jouw buurt. Open de app om te helpen.</p>');
  }
  if (waiting.length) await logEvent(inc.id, 'EMAIL_FALLBACK_SENT');
}

async function suggestSharing(inc: Incident) {
  const db = await getDb();
  await db.update(incidents).set({ shareSuggestedAt: new Date() }).where(eq(incidents.id, inc.id));
  await logEvent(inc.id, 'SHARING_SUGGESTED');
  const title = 'Nog geen Hero onderweg: deel je oproep';
  await recordInApp(inc.ownerId, inc.id, title, 'Deel je oproep via Facebook, WhatsApp, Telegram of Messenger.');
  await sendPush(inc.ownerId, inc.id, { title, body: 'Deel je oproep voor extra hulp.', url: `/app/incident/${inc.id}`, tag: inc.id });
  // Last resort: WhatsApp (feature flag) for heroes that still did not respond.
  const waiting = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, inc.id), eq(heroResponses.status, 'NOTIFIED')));
  for (const r of waiting) await sendWhatsApp(r.heroId, inc.id, `Recovery nodig op ${r.distanceKm} km`);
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
  return { incidents: open.length, steps };
}
