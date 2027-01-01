import { and, eq, inArray, isNull, lt, ne } from 'drizzle-orm';
import { getDb, schema } from './db';
import { logEvent } from './events';
import { audit } from './audit';
import { loadHeroCandidates } from './candidates';
import { matchHeroes } from './matching';
import { ASK_AT_ONCE, fitsNeed, MAX_HELPERS, parseNeed, SUPPORT_STATUSES } from './support';
import { suggestEta } from './tracking';
import { recordInApp, sendPush } from './notify';
import { translatorFor } from '@/i18n/server';

const { incidents, heroResponses, heroProfiles, incidentTracks, incidentHelpers } = schema;

export type AcceptResult = 'ACCEPTED' | 'TAKEN' | 'NOT_NOTIFIED';

/** First notified hero to accept wins; atomic via the `assigned_hero_id IS NULL` guard. Shared by the web action and the app API. */
export async function acceptFor(heroId: string, incidentId: string, etaInput?: number | null): Promise<AcceptResult> {
  const db = await getDb();
  const [mine] = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId), eq(heroResponses.status, 'NOTIFIED')));
  if (!mine) return 'NOT_NOTIFIED';
  // No ETA given (or nonsense): suggest one from the distance instead of a fixed guess.
  const given = Math.round(Number(etaInput));
  const eta = Number.isFinite(given) && given >= 1 ? Math.min(600, given) : suggestEta(mine.distanceKm);
  const won = await db.update(incidents)
    .set({ status: 'ASSIGNED', assignedHeroId: heroId, assignedAt: new Date(), etaMinutes: eta })
    .where(and(eq(incidents.id, incidentId), isNull(incidents.assignedHeroId)))
    .returning({ id: incidents.id });
  if (!won.length) return 'TAKEN';
  await db.update(heroResponses).set({ status: 'ACCEPTED', eta })
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId)));
  await db.update(heroProfiles).set({ availability: 'BUSY' }).where(eq(heroProfiles.userId, heroId));
  await logEvent(incidentId, 'HERO_ACCEPTED');
  await audit('HERO_ACCEPTED', { actorId: heroId, targetType: 'INCIDENT', targetId: incidentId });
  await logEvent(incidentId, 'HERO_ASSIGNED');
  return 'ACCEPTED';
}

export async function declineFor(heroId: string, incidentId: string) {
  const db = await getDb();
  await db.update(heroResponses).set({ status: 'DECLINED' })
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId)));
}

const EVENT: Record<string, string> = {
  EN_ROUTE: 'HERO_EN_ROUTE', ARRIVED: 'HERO_ARRIVED', RECOVERING: 'RECOVERY_STARTED', RESOLVED: 'RECOVERY_COMPLETED',
};

/** One place for every status change of an intervention (manual tap, GPS, adventurer confirmation). */
export async function moveTo(incidentId: string, from: string[], to: 'EN_ROUTE' | 'ARRIVED' | 'RECOVERING' | 'RESOLVED'): Promise<boolean> {
  const db = await getDb();
  const changed = await db.update(incidents).set({ status: to })
    .where(and(eq(incidents.id, incidentId), inArray(incidents.status, from)))
    .returning({ id: incidents.id, hero: incidents.assignedHeroId });
  if (!changed.length) return false;
  await logEvent(incidentId, EVENT[to]);
  if (to === 'RESOLVED') {
    await clearTracks(incidentId);
    if (changed[0].hero) await db.update(heroProfiles).set({ availability: 'ONLINE' }).where(eq(heroProfiles.userId, changed[0].hero));
    // Extra heroes are free again too; their accepted rows stay (they earn XP for a finished call).
    const helpers = await db.select({ id: incidentHelpers.heroId }).from(incidentHelpers)
      .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')));
    if (helpers.length) await db.update(heroProfiles).set({ availability: 'ONLINE' }).where(inArray(heroProfiles.userId, helpers.map((h) => h.id)));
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
  await db.update(heroProfiles).set({ availability: 'ONLINE' }).where(eq(heroProfiles.userId, heroId));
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

export async function acceptSupportFor(heroId: string, incidentId: string, etaInput?: number | null): Promise<'ACCEPTED' | 'FULL' | 'NOT_ALLOWED'> {
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  const [mine] = await db.select().from(incidentHelpers)
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.heroId, heroId), eq(incidentHelpers.status, 'NOTIFIED')));
  if (!inc || !mine || !(SUPPORT_STATUSES as readonly string[]).includes(inc.status)) return 'NOT_ALLOWED';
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
    await db.update(heroProfiles).set({ availability: 'ONLINE' }).where(eq(heroProfiles.userId, heroId));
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
