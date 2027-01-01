import { and, eq, inArray, isNull, lt } from 'drizzle-orm';
import { getDb, schema } from './db';
import { logEvent } from './events';
import { audit } from './audit';

const { incidents, heroResponses, heroProfiles, incidentTracks } = schema;

export type AcceptResult = 'ACCEPTED' | 'TAKEN' | 'NOT_NOTIFIED';

/** First notified hero to accept wins; atomic via the `assigned_hero_id IS NULL` guard. Shared by the web action and the app API. */
export async function acceptFor(heroId: string, incidentId: string, etaInput: number): Promise<AcceptResult> {
  const eta = Math.max(1, Math.min(600, Math.round(etaInput) || 30));
  const db = await getDb();
  const [mine] = await db.select().from(heroResponses)
    .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, heroId), eq(heroResponses.status, 'NOTIFIED')));
  if (!mine) return 'NOT_NOTIFIED';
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
