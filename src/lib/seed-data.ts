import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';

export const DEMO = {
  adventurer: 'demo-adventurer',
  hero: 'demo-hero',
  both: 'demo-both',
  farHero: 'demo-hero-far',
};

export async function seed() {
  const db = await getDb();
  const { users, vehicles, heroProfiles } = schema;
  const existing = await db.select().from(users).where(eq(users.id, DEMO.adventurer));
  if (existing.length) return false;

  await db.insert(users).values([
    { id: DEMO.adventurer, name: 'Ann Avonturier', email: 'ann@demo.test', roles: 'adventurer' },
    { id: DEMO.hero, name: 'Hugo Hero', email: 'hugo@demo.test', roles: 'hero', rating: 4.6 },
    { id: DEMO.both, name: 'Bea Beide', email: 'bea@demo.test', roles: 'adventurer,hero', rating: 4.2 },
    { id: DEMO.farHero, name: 'Felix Ver-weg', email: 'felix@demo.test', roles: 'hero', rating: 4.9 },
  ]);
  await db.insert(vehicles).values([
    { id: 'v-ann', userId: DEMO.adventurer, brand: 'Toyota', model: 'Land Cruiser 80', year: 1995, weightKg: 2300 },
    { id: 'v-bea', userId: DEMO.both, brand: 'Land Rover', model: 'Defender 110', year: 2008, weightKg: 2100 },
  ]);
  await db.insert(heroProfiles).values([
    // Hugo: Brussels area, 50 km, in range of the test location
    { userId: DEMO.hero, radiusKm: 50, experience: 'GEVORDERD', homeLat: 50.88, homeLng: 4.4,
      equipment: 'winch,snatch_strap,kinetic_rope,sand_tracks,first_aid' },
    // Bea: nearby, 25 km
    { userId: DEMO.both, radiusKm: 25, experience: 'REGELMATIG', homeLat: 50.82, homeLng: 4.3,
      equipment: 'snatch_strap,compressor' },
    // Felix: Paris, 25 km => out of range
    { userId: DEMO.farHero, radiusKm: 25, experience: 'EXPERT', homeLat: 48.8566, homeLng: 2.3522,
      equipment: 'winch,snatch_strap,kinetic_rope,sand_tracks,compressor,high_lift_jack,first_aid' },
  ]);
  return true;
}
