import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { getDb, schema } from './db';
import { encryptExistingPII } from './gdpr';

export const DEMO = {
  adventurer: 'demo-adventurer',
  hero: 'demo-hero',
  both: 'demo-both',
  farHero: 'demo-hero-far',
  admin: 'demo-admin',
};

/** Idempotent: safe to run on every demo-login and on existing databases. */
export async function seed() {
  const db = await getDb();
  const { users, vehicles, heroProfiles, incidents, reviews } = schema;
  const existing = await db.select().from(users).where(eq(users.id, DEMO.adventurer));
  const first = existing.length === 0;

  const demoUsers = [
    { id: DEMO.adventurer, name: 'Ann Avonturier', nickname: 'Ann', email: 'ann@demo.test', phone: '+32 400 00 00 01', roles: 'adventurer', rating: 4.5 },
    { id: DEMO.hero, name: 'Hugo Hero', nickname: 'Hugo', email: 'hugo@demo.test', phone: '+32 400 00 00 02', roles: 'hero', rating: 4.6 },
    { id: DEMO.both, name: 'Bea Beide', nickname: 'Bea', email: 'bea@demo.test', phone: '+32 400 00 00 03', roles: 'adventurer,hero', rating: 4.2 },
    { id: DEMO.farHero, name: 'Felix Ver-weg', nickname: 'Felix', email: 'felix@demo.test', phone: '+32 400 00 00 04', roles: 'hero', rating: 4.9 },
    { id: DEMO.admin, name: 'Mo Moderator', nickname: 'Mo', email: 'mo@demo.test', roles: 'adventurer', isAdmin: true },
  ];
  await db.insert(users).values(demoUsers).onConflictDoNothing();
  // A demo user that deleted their account (to test GDPR deletion) is restored.
  for (const u of demoUsers) {
    await db.update(users).set({ ...u, deletedAt: null }).where(and(eq(users.id, u.id), isNotNull(users.deletedAt)));
  }
  // Demo users count as registered and verified; admin flag stays on the demo admin.
  const now = new Date();
  await db.update(users).set({ disclaimerAcceptedAt: now, emailVerified: now })
    .where(inArray(users.id, Object.values(DEMO)));
  await db.update(users).set({ isAdmin: true }).where(eq(users.id, DEMO.admin));
  const demoVehicles = [
    { id: 'v-ann', userId: DEMO.adventurer, brand: 'Toyota', model: 'Land Cruiser 80', year: 1995, weightKg: 2300, plate: '1-ABC-123' },
    { id: 'v-bea', userId: DEMO.both, brand: 'Land Rover', model: 'Defender 110', year: 2008, weightKg: 2100, plate: '1-XYZ-789' },
  ];
  await db.insert(vehicles).values(demoVehicles).onConflictDoNothing();
  for (const v of demoVehicles) {
    await db.update(vehicles).set({ plate: v.plate, deletedAt: null }).where(and(eq(vehicles.id, v.id), isNotNull(vehicles.deletedAt)));
  }
  await db.insert(heroProfiles).values([
    { userId: DEMO.hero, radiusKm: 50, experience: 'GEVORDERD', homeLat: 50.88, homeLng: 4.4, maxRecoveryWeightKg: 3500,
      equipment: 'winch,snatch_strap,kinetic_rope,sand_tracks,first_aid' },
    { userId: DEMO.both, radiusKm: 25, experience: 'REGELMATIG', homeLat: 50.82, homeLng: 4.3, maxRecoveryWeightKg: 2500,
      equipment: 'snatch_strap,compressor' },
    { userId: DEMO.farHero, radiusKm: 25, experience: 'EXPERT', homeLat: 48.8566, homeLng: 2.3522, maxRecoveryWeightKg: 4000,
      equipment: 'winch,snatch_strap,kinetic_rope,sand_tracks,compressor,high_lift_jack,first_aid' },
  ]).onConflictDoNothing();

  // Demo history so the leaderboards have something to show.
  const history: [string, string, string, string][] = [
    ['seed-1', DEMO.adventurer, DEMO.hero, 'CLOSED'],
    ['seed-2', DEMO.adventurer, DEMO.hero, 'CLOSED'],
    ['seed-3', DEMO.adventurer, DEMO.both, 'CLOSED'],
    ['seed-4', DEMO.adventurer, DEMO.farHero, 'CLOSED'],
    ['seed-5', DEMO.both, DEMO.hero, 'CLOSED'],
    ['seed-6', DEMO.both, DEMO.farHero, 'RESOLVED'],
  ];
  await db.insert(incidents).values(history.map(([id, owner, hero, status]) => ({
    id, ownerId: owner, status, assignedHeroId: hero, assignedAt: new Date(),
    vehicleLat: 50.85, vehicleLng: 4.35, description: 'Demo-geschiedenis',
  }))).onConflictDoNothing();
  await db.insert(reviews).values([
    { id: 'seed-r1', incidentId: 'seed-1', reviewerId: DEMO.adventurer, targetId: DEMO.hero, rating: 5, comment: 'Top geholpen!' },
    { id: 'seed-r2', incidentId: 'seed-2', reviewerId: DEMO.adventurer, targetId: DEMO.hero, rating: 4 },
    { id: 'seed-r3', incidentId: 'seed-3', reviewerId: DEMO.adventurer, targetId: DEMO.both, rating: 4 },
    { id: 'seed-r4', incidentId: 'seed-1', reviewerId: DEMO.hero, targetId: DEMO.adventurer, rating: 5 },
    { id: 'seed-r5', incidentId: 'seed-2', reviewerId: DEMO.hero, targetId: DEMO.adventurer, rating: 4 },
    { id: 'seed-r6', incidentId: 'seed-3', reviewerId: DEMO.both, targetId: DEMO.adventurer, rating: 5 },
    { id: 'seed-r7', incidentId: 'seed-4', reviewerId: DEMO.farHero, targetId: DEMO.adventurer, rating: 4 },
    { id: 'seed-r8', incidentId: 'seed-5', reviewerId: DEMO.hero, targetId: DEMO.both, rating: 5 },
    { id: 'seed-r9', incidentId: 'seed-6', reviewerId: DEMO.farHero, targetId: DEMO.both, rating: 4 },
  ].map((r) => ({ ...r, publishedAt: new Date() }))).onConflictDoNothing();
  await encryptExistingPII();
  return first;
}
