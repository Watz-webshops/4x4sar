import { and, eq, inArray, isNotNull, isNull, ne } from 'drizzle-orm';
import { getDb, schema } from './db';
import { brusselsHour, FAST_MINUTES, isNightHour, type HeroStats } from './gamification';

const { incidents, incidentEvents, reviews, heroProfiles, incidentHelpers } = schema;

export async function loadHeroStats(userId: string): Promise<HeroStats> {
  const db = await getDb();
  const done = await db.select({ id: incidents.id, createdAt: incidents.createdAt }).from(incidents)
    .where(and(eq(incidents.assignedHeroId, userId), inArray(incidents.status, ['RESOLVED', 'CLOSED'])));
  let fast = 0;
  let night = 0;
  if (done.length) {
    const events = await db.select().from(incidentEvents).where(inArray(incidentEvents.incidentId, done.map((d) => d.id)));
    const at = (id: string, type: string) => events.find((e) => e.incidentId === id && e.eventType === type)?.createdAt;
    for (const d of done) {
      if (isNightHour(brusselsHour(d.createdAt))) night++;
      const a = at(d.id, 'HERO_ASSIGNED');
      const b = at(d.id, 'HERO_ARRIVED');
      if (a && b && b.getTime() - a.getTime() <= FAST_MINUTES * 60_000) fast++;
    }
  }
  // Extra heroes who stayed on a call that got resolved earn the recovery too (no speed/night bonus).
  const helped = await db.select({ id: incidentHelpers.incidentId }).from(incidentHelpers)
    .innerJoin(incidents, eq(incidents.id, incidentHelpers.incidentId))
    .where(and(eq(incidentHelpers.heroId, userId), eq(incidentHelpers.status, 'ACCEPTED'), inArray(incidents.status, ['RESOLVED', 'CLOSED'])));
  const rs = await db.select({ rating: reviews.rating }).from(reviews).where(and(eq(reviews.targetId, userId), isNotNull(reviews.publishedAt), isNull(reviews.removedAt)));
  const [hp] = await db.select({ equipment: heroProfiles.equipment }).from(heroProfiles).where(eq(heroProfiles.userId, userId));
  return {
    resolved: done.length + helped.length,
    fastArrivals: fast,
    nightRecoveries: night,
    fiveStarReviews: rs.filter((r) => r.rating === 5).length,
    reviewCount: rs.length,
    avgRating: rs.length ? rs.reduce((a, r) => a + r.rating, 0) / rs.length : 0,
    hasWinch: (hp?.equipment ?? '').split(',').includes('winch'),
  };
}

export async function countCalls(userId: string): Promise<number> {
  const db = await getDb();
  return (await db.select({ id: incidents.id }).from(incidents).where(and(eq(incidents.ownerId, userId), ne(incidents.status, 'CANCELLED')))).length;
}
