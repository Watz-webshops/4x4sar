import { and, desc, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { getDb, schema } from './db';
import { tell } from './incident-flow';
import { computeRating } from './rating';
import { average, reviewDeadline, reviewOpen, reviewsVisible } from './review-rules';
import { FINISHED, isFinished } from './status';

const { incidents, incidentEvents, reviews, users } = schema;
type Incident = typeof incidents.$inferSelect;
/** Reviews everybody may read and that count for the rating. */
const visible = and(isNotNull(reviews.publishedAt), isNull(reviews.removedAt));

/** When the recovery ended, per call. */
export async function finishedTimes(list: Incident[]): Promise<Map<string, Date>> {
  if (!list.length) return new Map();
  const db = await getDb();
  const ev = await db.select({ id: incidentEvents.incidentId, at: incidentEvents.createdAt }).from(incidentEvents)
    .where(and(inArray(incidentEvents.incidentId, list.map((i) => i.id)), eq(incidentEvents.eventType, 'RECOVERY_COMPLETED')));
  return new Map(list.map((i) => [i.id, ev.find((e) => e.id === i.id)?.at ?? i.assignedAt ?? i.createdAt]));
}

async function refreshRating(userId: string) {
  const db = await getDb();
  const rs = await db.select({ r: reviews.rating }).from(reviews).where(and(eq(reviews.targetId, userId), visible));
  await db.update(users).set({ rating: computeRating(rs.map((x) => x.r)) }).where(eq(users.id, userId));
}

async function publish(incidentId: string, now: Date) {
  const db = await getDb();
  const out = await db.update(reviews).set({ publishedAt: now })
    .where(and(eq(reviews.incidentId, incidentId), isNull(reviews.publishedAt))).returning();
  for (const r of out) {
    await refreshRating(r.targetId);
    await tell(r.targetId, incidentId, `/app/review/${incidentId}`, 'notify.reviewReadTitle', 'notify.reviewReadBody', {});
  }
}

/** Everything one side needs to write or read reviews for a finished call; null when this user has no part in it. */
export async function reviewState(userId: string, incidentId: string, now = new Date()) {
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!inc || !isFinished(inc.status) || !inc.assignedHeroId) return null;
  const otherId = userId === inc.ownerId ? inc.assignedHeroId : userId === inc.assignedHeroId ? inc.ownerId : null;
  if (!otherId) return null;
  const [other] = await db.select().from(users).where(eq(users.id, otherId));
  const rows = await db.select().from(reviews).where(eq(reviews.incidentId, incidentId));
  const finished = (await finishedTimes([inc])).get(inc.id)!;
  const theirs = rows.find((r) => r.reviewerId === otherId);
  return {
    isOwner: userId === inc.ownerId, other, mine: rows.find((r) => r.reviewerId === userId),
    /** Only the fact that they wrote, until both may be read. */
    otherWrote: !!theirs, theirs: theirs?.publishedAt && !theirs.removedAt ? theirs : undefined,
    open: reviewOpen(finished, now), deadline: reviewDeadline(finished),
  };
}

export async function writeReview(userId: string, incidentId: string, rating: number, comment: string | null, now = new Date()) {
  const st = await reviewState(userId, incidentId, now);
  if (!st || !st.open || st.mine || !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return false;
  const db = await getDb();
  const stored = await db.insert(reviews).values({ id: crypto.randomUUID(), incidentId, reviewerId: userId, targetId: st.other.id, rating, comment })
    .onConflictDoNothing().returning({ id: reviews.id });
  if (!stored.length) return false;
  const all = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.incidentId, incidentId));
  if (all.length >= 2) await publish(incidentId, now);
  else {
    const [me] = await db.select().from(users).where(eq(users.id, userId));
    await tell(st.other.id, incidentId, `/app/review/${incidentId}`, 'notify.reviewTitle', 'notify.reviewBody', { name: publicName(me) });
  }
  return true;
}

const g = globalThis as unknown as { __lastReviewSweep?: number };
/** Shows reviews whose 14 days are over, also when the other side never wrote. */
export async function publishDueReviews(now = new Date(), force = false) {
  if (!force && g.__lastReviewSweep && now.getTime() - g.__lastReviewSweep < 60_000) return;
  g.__lastReviewSweep = now.getTime();
  const db = await getDb();
  const waiting = await db.select({ inc: incidents }).from(reviews).innerJoin(incidents, eq(incidents.id, reviews.incidentId)).where(isNull(reviews.publishedAt));
  const times = await finishedTimes(waiting.map((w) => w.inc));
  for (const [id, at] of times) if (reviewsVisible(waiting.filter((w) => w.inc.id === id).length, at, now)) await publish(id, now);
}

/** Moderation: gone for everybody and no longer counted; the row stays so the writer cannot post it again. */
export async function removeReviewById(id: string) {
  const db = await getDb();
  const [r] = await db.update(reviews).set({ removedAt: new Date(), comment: null }).where(eq(reviews.id, id)).returning();
  if (r) await refreshRating(r.targetId);
}

/** Calls in the list this user can still review. */
export async function reviewable(userId: string, list: Incident[], now = new Date()): Promise<Set<string>> {
  const done = list.filter((i) => isFinished(i.status) && i.assignedHeroId);
  if (!done.length) return new Set();
  const db = await getDb();
  const mine = await db.select({ id: reviews.incidentId }).from(reviews).where(eq(reviews.reviewerId, userId));
  const times = await finishedTimes(done);
  return new Set(done.filter((i) => reviewOpen(times.get(i.id)!, now) && !mine.some((m) => m.id === i.id)).map((i) => i.id));
}

export const publicName = (u: { nickname: string | null; name: string; deletedAt: Date | null }) => (u.deletedAt ? u.name : u.nickname ?? u.name.split(' ')[0]);

/** Public profile with reviews: my own, people on the leaderboards, and people I had a call with. Otherwise null. */
export async function publicProfile(viewerId: string, userId: string) {
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u || u.deletedAt || u.blockedAt) return null;
  if (viewerId !== userId && !u.showInLeaderboard) {
    const [met] = await db.select({ id: incidents.id }).from(incidents).where(or(
      and(eq(incidents.ownerId, viewerId), eq(incidents.assignedHeroId, userId)),
      and(eq(incidents.ownerId, userId), eq(incidents.assignedHeroId, viewerId)))).limit(1);
    if (!met) return null;
  }
  const rows = await db.select({ r: reviews, by: users, ownerId: incidents.ownerId }).from(reviews)
    .innerJoin(users, eq(users.id, reviews.reviewerId)).innerJoin(incidents, eq(incidents.id, reviews.incidentId))
    .where(and(eq(reviews.targetId, userId), visible)).orderBy(desc(reviews.createdAt));
  const helped = await db.select({ id: incidents.id }).from(incidents).where(and(eq(incidents.assignedHeroId, userId), inArray(incidents.status, [...FINISHED])));
  return {
    id: u.id, name: publicName(u), avatar: u.avatarFile, since: u.createdAt, helped: helped.length,
    average: average(rows.map((x) => x.r.rating)), count: rows.length,
    reviews: rows.slice(0, 50).map(({ r, by, ownerId }) => ({
      id: r.id, rating: r.rating, comment: r.comment, at: r.createdAt, asHero: ownerId !== userId, by: publicName(by), byAvatar: by.avatarFile,
    })),
  };
}
