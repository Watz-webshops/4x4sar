import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { HeroCandidate } from './matching';

/** Heroes that may be matched: blocked/deleted users are out, a fresh live position (2 h) beats the home location. */
export async function loadHeroCandidates(excludeUserIds: string[] = []): Promise<HeroCandidate[]> {
  const db = await getDb();
  const rows = await db.select({ r: schema.heroProfiles, u: schema.users }).from(schema.heroProfiles)
    .innerJoin(schema.users, eq(schema.users.id, schema.heroProfiles.userId));
  const out: HeroCandidate[] = [];
  for (const { r, u } of rows) {
    // Someone who switched the Hero role off keeps the profile but must not be called any more.
    if (excludeUserIds.includes(r.userId) || u.blockedAt || u.deletedAt || !u.roles.split(',').includes('hero')) continue;
    const fresh = r.lastKnownLat !== null && r.lastKnownLng !== null && !!r.lastKnownAt && Date.now() - r.lastKnownAt.getTime() < 2 * 3600_000;
    out.push({
      heroId: r.userId,
      availability: r.availability as HeroCandidate['availability'],
      radiusKm: r.radiusKm,
      lat: fresh ? r.lastKnownLat! : r.homeLat,
      lng: fresh ? r.lastKnownLng! : r.homeLng,
      experience: r.experience as HeroCandidate['experience'],
      rating: u.rating,
      equipment: r.equipment ? r.equipment.split(',') : [],
      maxRecoveryWeightKg: r.maxRecoveryWeightKg,
      winchCapacityKg: r.winchCapacityKg,
    });
  }
  return out;
}
