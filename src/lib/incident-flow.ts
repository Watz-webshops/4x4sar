import { and, eq, inArray, isNull, lt, ne, notInArray } from 'drizzle-orm';
import { getDb, schema } from './db';
import { logEvent } from './events';
import { audit } from './audit';
import { loadHeroCandidates } from './candidates';
import { matchHeroes } from './matching';
import { ASK_AT_ONCE, fitsNeed, MAX_HELPERS, parseNeed, SUPPORT_STATUSES } from './support';
import { suggestEta } from './tracking';
import { recordInApp, sendPush } from './notify';
import { INACTIVE, parseCancelReason, WAITING } from './status';
import { translatorFor } from '@/i18n/server';

const { incidents, heroResponses, heroProfiles, incidentTracks, incidentHelpers } = schema;

export type AcceptResult = 'ACCEPTED' | 'TAKEN' | 'NOT_NOTIFIED' | 'BUSY';

/** In-app entry plus push, in the recipient's own language. */
export async function tell(userId: string, incidentId: string, url: string, title: string, body: string, values: Record<string, string | number> = {}) {
  const t = await langOf(userId);
  const [a, b] = [t(title, values), t(body, values)];
  await recordInApp(userId, incidentId, a, b);
  await sendPush(userId, incidentId, { title: a, body: b, url, tag: incidentId });
}
const ownerUrl = (id: string) => `/app/incident/${id}`;

async function nicknameOf(userId: string) {
  const db = await getDb();
  const [u] = await db.select({ nickname: schema.users.nickname, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, userId));
  return u?.nickname ?? u?.name.split(' ')[0] ?? 'Hero';
}

/** Already on a call, as lead or as extra hero: one intervention at a time. */
export async function isEngaged(heroId: string): Promise<boolean> {
  const db = await getDb();
  const lead = await db.select({ id: incidents.id }).from(incidents)
    .where(and(eq(incidents.assignedHeroId, heroId), notInArray(incidents.status, [...INACTIVE]))).limit(1);
  if (lead.length) return true;
  const extra = await db.select({ id: incidents.id }).from(incidentHelpers).innerJoin(incidents, eq(incidents.id, incidentHelpers.incidentId))
    .where(and(eq(incidentHelpers.heroId, heroId), eq(incidentHelpers.status, 'ACCEPTED'), notInArray(incidents.status, [...INACTIVE]))).limit(1);
  return extra.length > 0;
}

/** BUSY heroes become ONLINE again; someone who went OFFLINE on purpose stays offline. */
async function release(heroIds: string[]) {
  if (!heroIds.length) return;
  const db = await getDb();
  await db.update(heroProfiles).set({ availability: 'ONLINE' })
    .where(and(inArray(heroProfiles.userId, heroIds), eq(heroProfiles.availability, 'BUSY')));
}

/** First notified hero to accept wins; atomic via the `assigned_hero_id IS NULL` guard. Shared by the web action and the app API. */
export async function acceptFor(heroId: string, incidentId: string, etaInput?: number | null): Promise<AcceptResult> {
  const db = await getDb();
  const [mine] = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId), eq(heroResponses.status, 'NOTIFIED')));
  if (!mine) return 'NOT_NOTIFIED';
  if (await isEngaged(heroId)) return 'BUSY';
  // No ETA given (or nonsense): suggest one from the distance instead of a fixed guess.
  const given = Math.round(Number(etaInput));
  const eta = Number.isFinite(given) && given >= 1 ? Math.min(600, given) : suggestEta(mine.distanceKm);
  const won = await db.update(incidents)
    .set({ status: 'ASSIGNED', assignedHeroId: heroId, assignedAt: new Date(), etaMinutes: eta })
    .where(and(eq(incidents.id, incidentId), isNull(incidents.assignedHeroId), inArray(incidents.status, [...WAITING])))
    .returning({ ownerId: incidents.ownerId });
  if (!won.length) return 'TAKEN';
  await db.update(heroResponses).set({ status: 'ACCEPTED', eta })
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId)));
  await db.update(heroProfiles).set({ availability: 'BUSY' }).where(eq(heroProfiles.userId, heroId));
  await logEvent(incidentId, 'HERO_ACCEPTED');
  await audit('HERO_ACCEPTED', { actorId: heroId, targetType: 'INCIDENT', targetId: incidentId });
  await logEvent(incidentId, 'HERO_ASSIGNED');
  await tell(won[0].ownerId, incidentId, ownerUrl(incidentId), 'notify.acceptedTitle', 'notify.acceptedBody', { name: await nicknameOf(heroId), min: eta });
  return 'ACCEPTED';
}

export async function declineFor(heroId: string, incidentId: string) {
  const db = await getDb();
  // Only an open question can be declined; after accepting, a hero withdraws instead.
  await db.update(heroResponses).set({ status: 'DECLINED' })
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId), eq(heroResponses.status, 'NOTIFIED')));
}

const EVENT: Record<string, string> = {
  EN_ROUTE: 'HERO_EN_ROUTE', ARRIVED: 'HERO_ARRIVED', RECOVERING: 'RECOVERY_STARTED', RESOLVED: 'RECOVERY_COMPLETED',
};

/** One place for every status change of an intervention (manual tap, GPS, adventurer confirmation). */
export async function moveTo(incidentId: string, from: string[], to: 'EN_ROUTE' | 'ARRIVED' | 'RECOVERING' | 'RESOLVED', byOwner = false): Promise<boolean> {
  const db = await getDb();
  const changed = await db.update(incidents).set({ status: to })
    .where(and(eq(incidents.id, incidentId), inArray(incidents.status, from)))
    .returning({ ownerId: incidents.ownerId, hero: incidents.assignedHeroId });
  if (!changed.length) return false;
  await logEvent(incidentId, EVENT[to]);
  const { ownerId, hero } = changed[0];
  if (to === 'ARRIVED' && hero) await tell(ownerId, incidentId, ownerUrl(incidentId), 'notify.arrivedTitle', 'notify.arrivedBody', { name: await nicknameOf(hero) });
  if (to === 'RESOLVED') {
    await clearTracks(incidentId);
    // Extra heroes are free again too; their accepted rows stay (they earn XP for a finished call).
    const helpers = await db.select({ id: incidentHelpers.heroId }).from(incidentHelpers)
      .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')));
    await release([...(hero ? [hero] : []), ...helpers.map((h) => h.id)]);
    for (const h of helpers) await tell(h.id, incidentId, `/app/review/${incidentId}`, 'notify.helperDoneTitle', 'notify.helperDoneBody');
    // Tell the side that did not tap.
    if (byOwner && hero) await tell(hero, incidentId, '/app/hero', 'notify.confirmedTitle', 'notify.confirmedBody');
    else if (!byOwner) await tell(ownerId, incidentId, ownerUrl(incidentId), 'notify.doneTitle', 'notify.doneBody');
  }
  return true;
}

export const WITHDRAW_REASONS = ['CAR_PROBLEM', 'TOO_FAR', 'EMERGENCY', 'OTHER'] as const;
export type WithdrawReason = (typeof WITHDRAW_REASONS)[number];

/**
 * The assigned hero cannot come after all. Only before arrival: once on site, the call is finished or handed over in person.
 * The call goes back to MATCHING, the others are notified again, and this hero never gets the same call twice.
 */
export async function withdrawFor(heroId: string, incidentId: string, reason: string): Promise<'WITHDRAWN' | 'NOT_ALLOWED'> {
  const why: WithdrawReason = (WITHDRAW_REASONS as readonly string[]).includes(reason) ? (reason as WithdrawReason) : 'OTHER';
  const db = await getDb();
  const back = await db.update(incidents)
    .set({ status: 'MATCHING', assignedHeroId: null, assignedAt: null, etaMinutes: null })
    .where(and(eq(incidents.id, incidentId), eq(incidents.assignedHeroId, heroId), inArray(incidents.status, ['ASSIGNED', 'EN_ROUTE'])))
    .returning();
  if (!back.length) return 'NOT_ALLOWED';
  await db.update(heroResponses).set({ status: 'WITHDRAWN' })
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId)));
  await release([heroId]);
  await clearTracks(incidentId);
  await logEvent(incidentId, 'HERO_WITHDREW');
  await audit('HERO_WITHDREW', { actorId: heroId, targetType: 'INCIDENT', targetId: incidentId, detail: why });
  // Step 4 (share suggestion) may already have fired; let it fire again if nobody picks the call up.
  let inc = back[0];
  if (inc.escalationStep >= 4) {
    await db.update(incidents).set({ escalationStep: 3 }).where(eq(incidents.id, incidentId));
    inc = { ...inc, escalationStep: 3 };
  }
  const { renotify } = await import('./escalate');
  await renotify(inc);
  return 'WITHDRAWN';
}

/**
 * The adventurer stops the call: got free, found other help, or it cannot be done. Possible at any moment before it is
 * finished, and everybody who was called or is on the way hears it, so nobody drives for nothing.
 */
export async function cancelFor(ownerId: string, incidentId: string, reasonInput: unknown): Promise<boolean> {
  const reason = parseCancelReason(reasonInput);
  const db = await getDb();
  const [inc] = await db.update(incidents).set({ status: 'CANCELLED' })
    .where(and(eq(incidents.id, incidentId), eq(incidents.ownerId, ownerId), notInArray(incidents.status, [...INACTIVE])))
    .returning({ hero: incidents.assignedHeroId });
  if (!inc) return false;
  await clearTracks(incidentId);
  await logEvent(incidentId, 'INCIDENT_CANCELLED');
  await audit('INCIDENT_CANCELLED', { actorId: ownerId, targetType: 'INCIDENT', targetId: incidentId, detail: reason });
  const extra = await db.select({ id: incidentHelpers.heroId, status: incidentHelpers.status }).from(incidentHelpers)
    .where(and(eq(incidentHelpers.incidentId, incidentId), inArray(incidentHelpers.status, ['ACCEPTED', 'NOTIFIED'])));
  const called = inc.hero ? [] : await db.select({ id: heroResponses.heroId }).from(heroResponses)
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.status, 'NOTIFIED')));
  await release([...(inc.hero ? [inc.hero] : []), ...extra.filter((e) => e.status === 'ACCEPTED').map((e) => e.id)]);
  const everyone = new Set([...(inc.hero ? [inc.hero] : []), ...extra.map((e) => e.id), ...called.map((c) => c.id)]);
  for (const id of everyone) await tell(id, incidentId, '/app/hero', 'notify.cancelledTitle', `cancel.${reason}`);
  return true;
}

/** Shared positions only live while the intervention runs. */
export async function clearTracks(incidentId: string) {
  const db = await getDb();
  await db.delete(incidentTracks).where(eq(incidentTracks.incidentId, incidentId));
}

/** Safety net for the maintenance cron: anything not refreshed for a day is gone. */
export async function purgeOldTracks(now = new Date()) {
  const db = await getDb();
  await db.delete(incidentTracks).where(lt(incidentTracks.updatedAt, new Date(now.getTime() - 86_400_000)));
}

async function langOf(userId: string) {
  const db = await getDb();
  const [u] = await db.select({ language: schema.users.language }).from(schema.users).where(eq(schema.users.id, userId));
  return translatorFor(u?.language);
}

export type SupportResult = { result: 'REQUESTED'; notified: number } | { result: 'NOT_ALLOWED' | 'PENDING' | 'FULL' | 'NONE' };

/**
 * The lead hero is on site and needs more hands, a stronger winch or more kit: ask the best matching heroes nearby.
 * One open request at a time, at most MAX_HELPERS extra heroes per call.
 */
export async function requestSupportFor(heroId: string, incidentId: string, needInput: unknown): Promise<SupportResult> {
  const need = parseNeed(needInput);
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(and(eq(incidents.id, incidentId), eq(incidents.assignedHeroId, heroId)));
  if (!inc || !(SUPPORT_STATUSES as readonly string[]).includes(inc.status)) return { result: 'NOT_ALLOWED' };
  const rows = await db.select().from(incidentHelpers).where(eq(incidentHelpers.incidentId, incidentId));
  if (rows.filter((r) => r.status === 'ACCEPTED').length >= MAX_HELPERS) return { result: 'FULL' };
  if (rows.some((r) => r.status === 'NOTIFIED')) return { result: 'PENDING' };
  const earlier = await db.select({ h: heroResponses.heroId }).from(heroResponses)
    .where(and(eq(heroResponses.incidentId, incidentId), inArray(heroResponses.status, ['DECLINED', 'WITHDRAWN'])));
  const exclude = [inc.ownerId, heroId, ...rows.map((r) => r.heroId), ...earlier.map((e) => e.h)];
  let weight: number | null = null;
  if (inc.vehicleId) {
    const [v] = await db.select().from(schema.vehicles).where(eq(schema.vehicles.id, inc.vehicleId));
    weight = v?.weightKg ?? null;
  }
  const candidates = (await loadHeroCandidates(exclude)).filter((c) => fitsNeed(need, c, weight));
  const matches = matchHeroes(candidates, { lat: inc.vehicleLat, lng: inc.vehicleLng, vehicleWeightKg: weight }).slice(0, ASK_AT_ONCE);
  if (!matches.length) return { result: 'NONE' };
  for (const m of matches) {
    await db.insert(incidentHelpers).values({ incidentId, heroId: m.heroId, status: 'NOTIFIED', need, distanceKm: m.distanceKm });
    const t = await langOf(m.heroId);
    const title = t('notify.supportTitle', { km: m.distanceKm });
    const body = t(`support.need.${need}`);
    await recordInApp(m.heroId, incidentId, title, body);
    await sendPush(m.heroId, incidentId, { title, body, url: '/app/hero', tag: `support-${incidentId}` });
  }
  await logEvent(incidentId, 'SUPPORT_REQUESTED');
  await audit('SUPPORT_REQUESTED', { actorId: heroId, targetType: 'INCIDENT', targetId: incidentId, detail: `${need}:${matches.length}` });
  return { result: 'REQUESTED', notified: matches.length };
}

export async function acceptSupportFor(heroId: string, incidentId: string, etaInput?: number | null): Promise<'ACCEPTED' | 'FULL' | 'NOT_ALLOWED' | 'BUSY'> {
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  const [mine] = await db.select().from(incidentHelpers)
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, heroId), eq(incidentHelpers.status, 'NOTIFIED')));
  if (!inc || !mine || !(SUPPORT_STATUSES as readonly string[]).includes(inc.status)) return 'NOT_ALLOWED';
  if (await isEngaged(heroId)) return 'BUSY';
  const taken = await db.select().from(incidentHelpers).where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')));
  if (taken.length >= MAX_HELPERS) return 'FULL';
  const given = Math.round(Number(etaInput));
  const eta = Number.isFinite(given) && given >= 1 ? Math.min(600, given) : suggestEta(mine.distanceKm);
  await db.update(incidentHelpers).set({ status: 'ACCEPTED', acceptedAt: new Date(), etaMinutes: eta })
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, heroId)));
  // Two heroes accepting at the same moment: the later one steps back if the call is now over-full.
  const now = await db.select().from(incidentHelpers).where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')));
  if (now.length > MAX_HELPERS) {
    const latest = [...now].sort((a, b) => (b.acceptedAt?.getTime() ?? 0) - (a.acceptedAt?.getTime() ?? 0))[0];
    await db.update(incidentHelpers).set({ status: 'DECLINED' }).where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, latest.heroId)));
    if (latest.heroId === heroId) return 'FULL';
  }
  await db.update(heroProfiles).set({ availability: 'BUSY' }).where(eq(heroProfiles.userId, heroId));
  await logEvent(incidentId, 'HELPER_JOINED');
  await audit('HELPER_JOINED', { actorId: heroId, targetType: 'INCIDENT', targetId: incidentId });
  for (const who of [inc.ownerId, inc.assignedHeroId].filter((x): x is string => !!x)) {
    const t = await langOf(who);
    const title = t('notify.helperJoinedTitle');
    await recordInApp(who, incidentId, title, t('notify.helperJoinedBody'));
    await sendPush(who, incidentId, { title, body: t('notify.helperJoinedBody'), url: who === inc.ownerId ? `/app/incident/${incidentId}` : '/app/hero', tag: incidentId });
  }
  return 'ACCEPTED';
}

export async function declineSupportFor(heroId: string, incidentId: string) {
  const db = await getDb();
  await db.update(incidentHelpers).set({ status: 'DECLINED' })
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, heroId), eq(incidentHelpers.status, 'NOTIFIED')));
}

/** An extra hero leaves again (done on their side, or cannot stay). */
export async function leaveSupportFor(heroId: string, incidentId: string) {
  const db = await getDb();
  const done = await db.update(incidentHelpers).set({ status: 'LEFT' })
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, heroId), eq(incidentHelpers.status, 'ACCEPTED')))
    .returning({ id: incidentHelpers.heroId });
  if (done.length) {
    await release([heroId]);
    await db.delete(incidentTracks).where(and(eq(incidentTracks.incidentId, incidentId), eq(incidentTracks.role, `helper:${heroId}`)));
    await logEvent(incidentId, 'HELPER_LEFT');
  }
}

export async function helpersOf(incidentId: string) {
  const db = await getDb();
  return db.select().from(incidentHelpers).where(and(eq(incidentHelpers.incidentId, incidentId), ne(incidentHelpers.status, 'DECLINED')));
}

/** Accepted extra heroes with nickname and the arrival time they gave, for the adventurer and the lead hero. */
export async function helperLines(incidentId: string) {
  const db = await getDb();
  const rows = await db.select().from(incidentHelpers).where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')));
  const out: { name: string; eta: number | null }[] = [];
  for (const r of rows) {
    const [u] = await db.select({ nickname: schema.users.nickname }).from(schema.users).where(eq(schema.users.id, r.heroId));
    out.push({ name: u?.nickname ?? 'Hero', eta: r.etaMinutes });
  }
  return out;
}
