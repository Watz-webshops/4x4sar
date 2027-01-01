import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import type { HeroCandidate } from './matching';

/** Heroes that may be matched: blocked/deleted users are out, a fresh live position (2 h) beats the home location. */
export async function loadHeroCandidates(excludeUserIds: string[] = []): Promise<HeroCandidate[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.heroProfiles);
  const out: HeroCandidate[] = [];
  for (const r of rows) {
    if (excludeUserIds.includes(r.userId)) continue;
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, r.userId));
    if (u?.blockedAt || u?.deletedAt) continue;
    const fresh = r.lastKnownLat !== null && r.lastKnownLng !== null && !!r.lastKnownAt && Date.now() - r.lastKnownAt.getTime() < 2 * 3600_000;
    out.push({
      heroId: r.userId,
      availability: r.availability as HeroCandidate['availability'],
      radiusKm: r.radiusKm,
      lat: fresh ? r.lastKnownLat! : r.homeLat,
      lng: fresh ? r.lastKnownLng! : r.homeLng,
      experience: r.experience as HeroCandidate['experience'],
      rating: u?.rating ?? 0,
      equipment: r.equipment ? r.equipment.split(',') : [],
      maxRecoveryWeightKg: r.maxRecoveryWeightKg,
      winchCapacityKg: r.winchCapacityKg,
    });
  }
  return out;
}
