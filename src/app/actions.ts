'use server';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { redirect } from 'next/navigation';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { matchHeroes, type HeroCandidate } from '@/lib/matching';
import { needsIncidentDisclaimer } from '@/lib/consent';

const { incidents, incidentPhotos, incidentEvents, heroResponses, heroProfiles, users, vehicles } = schema;

async function logEvent(incidentId: string, eventType: string) {
  const db = await getDb();
  await db.insert(incidentEvents).values({ id: randomUUID(), incidentId, eventType });
}

export async function createIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  if (needsIncidentDisclaimer(s.user)) {
    if (formData.get('disclaimer') !== 'on') throw new Error('Je moet de disclaimer accepteren');
    const dbc = await getDb();
    await dbc.update(users).set({ incidentDisclaimerAcceptedAt: new Date() }).where(eq(users.id, s.user.id));
  }
  const lat = Number(formData.get('lat'));
  const lng = Number(formData.get('lng'));
  const photos = formData.getAll('photo').filter((f): f is File => f instanceof File && f.size > 0);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Locatie ontbreekt');
  if (photos.length < 1) throw new Error('Minstens 1 foto is verplicht');

  const db = await getDb();
  const id = randomUUID();
  await db.insert(incidents).values({
    id,
    ownerId: s.user.id,
    vehicleId: (formData.get('vehicleId') as string) || null,
    vehicleLat: lat,
    vehicleLng: lng,
    description: ((formData.get('description') as string) || '').slice(0, 500) || null,
    urgency: (formData.get('urgency') as string) || null,
  });
  await logEvent(id, 'INCIDENT_CREATED');

  await mkdir('.data/uploads', { recursive: true });
  for (const f of photos.slice(0, 5)) {
    const file = `${randomUUID()}.jpg`;
    await writeFile(`.data/uploads/${file}`, Buffer.from(await f.arrayBuffer()));
    await db.insert(incidentPhotos).values({ id: randomUUID(), incidentId: id, file });
    await logEvent(id, 'PHOTO_ADDED');
  }

  // Matching
  await logEvent(id, 'MATCHING_STARTED');
  const rows = await db.select().from(heroProfiles);
  const heroes: HeroCandidate[] = [];
  for (const r of rows) {
    if (r.userId === s.user.id) continue;
    const [u] = await db.select().from(users).where(eq(users.id, r.userId));
    heroes.push({
      heroId: r.userId,
      availability: r.availability as HeroCandidate['availability'],
      radiusKm: r.radiusKm,
      lat: r.lastKnownLat ?? r.homeLat,
      lng: r.lastKnownLng ?? r.homeLng,
      experience: r.experience as HeroCandidate['experience'],
      rating: u?.rating ?? 0,
      equipment: r.equipment ? r.equipment.split(',') : [],
      maxRecoveryWeightKg: r.maxRecoveryWeightKg,
    });
  }
  let vehicleWeightKg: number | null = null;
  const vid = (formData.get('vehicleId') as string) || null;
  if (vid) {
    const [v] = await db.select().from(vehicles).where(eq(vehicles.id, vid));
    vehicleWeightKg = v?.weightKg ?? null;
  }
  const matches = matchHeroes(heroes, { lat, lng, vehicleWeightKg });
  for (const m of matches) {
    await db.insert(heroResponses).values({
      id: randomUUID(), incidentId: id, heroId: m.heroId, status: 'NOTIFIED', score: m.score, distanceKm: m.distanceKm,
    });
    await logEvent(id, 'HERO_NOTIFIED');
    // Demo mode: "email log" instead of real notifications
    console.log(`[notify] hero=${m.heroId} incident=${id} distance=${m.distanceKm}km score=${m.score}`);
  }
  await db.update(incidents).set({ status: matches.length ? 'MATCHING' : 'OPEN' }).where(eq(incidents.id, id));
  redirect(`/app/incident/${id}`);
}

export async function acceptIncident(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const eta = Math.max(1, Math.min(600, Number(formData.get('eta')) || 30));
  const db = await getDb();
  const won = await db
    .update(incidents)
    .set({ status: 'ASSIGNED', assignedHeroId: s.user.id, assignedAt: new Date(), etaMinutes: eta })
    .where(and(eq(incidents.id, incidentId), isNull(incidents.assignedHeroId)))
    .returning({ id: incidents.id });
  if (won.length) {
    await db.update(heroResponses).set({ status: 'ACCEPTED', eta })
      .where(and(eq(heroResponses.incidentId, incidentId), eq(heroResponses.heroId, s.user.id)));
    await db.update(heroProfiles).set({ availability: 'BUSY' }).where(eq(heroProfiles.userId, s.user.id));
    await logEvent(incidentId, 'HERO_ACCEPTED');
    await logEvent(incidentId, 'HERO_ASSIGNED');
  }
  redirect('/app/hero');
}

export async function declineIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  await db.update(heroResponses).set({ status: 'DECLINED' })
    .where(and(eq(heroResponses.incidentId, String(formData.get('incidentId'))), eq(heroResponses.heroId, s.user.id)));
  redirect('/app/hero');
}

const NEXT: Record<string, { to: string; event: string }> = {
  ASSIGNED: { to: 'EN_ROUTE', event: 'HERO_EN_ROUTE' },
  EN_ROUTE: { to: 'ARRIVED', event: 'HERO_ARRIVED' },
  ARRIVED: { to: 'RECOVERING', event: 'RECOVERY_STARTED' },
  RECOVERING: { to: 'RESOLVED', event: 'RECOVERY_COMPLETED' },
};

export async function advanceIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!inc || inc.assignedHeroId !== s.user.id) redirect('/app');
  const step = NEXT[inc.status];
  if (step) {
    await db.update(incidents).set({ status: step.to }).where(eq(incidents.id, incidentId));
    await logEvent(incidentId, step.event);
    if (step.to === 'RESOLVED') {
      await db.update(heroProfiles).set({ availability: 'ONLINE' }).where(eq(heroProfiles.userId, s.user.id));
    }
  }
  redirect('/app/hero');
}

export async function closeIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const done = await db.update(incidents).set({ status: 'CLOSED' })
    .where(and(eq(incidents.id, incidentId), eq(incidents.ownerId, s.user.id), eq(incidents.status, 'RESOLVED')))
    .returning({ id: incidents.id });
  if (done.length) await logEvent(incidentId, 'INCIDENT_CLOSED');
  redirect(`/app/incident/${incidentId}`);
}
