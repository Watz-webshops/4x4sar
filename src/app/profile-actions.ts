'use server';
import { cookies } from 'next/headers';
import { isLocale } from '@/i18n/config';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { TEST_LOCATION } from '@/lib/geo';
import { EQUIPMENT_LABELS } from '@/lib/labels';
import { encryptPII } from '@/lib/crypto';
import { computeRating } from '@/lib/rating';
import { MAX_PHOTO_BYTES, photoRoom } from '@/lib/vehicle-photos';

const { users, vehicles, heroProfiles, reviews, incidents } = schema;
const num = (v: FormDataEntryValue | null) => (v === null || v === '' ? null : Number(v));

export async function saveProfile(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const roles = (['adventurer', 'hero'] as const).filter((r) => formData.get(`role_${r}`) === 'on');
  if (roles.length === 0) roles.push('adventurer');
  const db = await getDb();
  await db.update(users).set({
    name: String(formData.get('name') || s.user.name).slice(0, 80),
    nickname: String(formData.get('nickname') || '').slice(0, 40) || null,
    phone: encryptPII(String(formData.get('phone') || '').slice(0, 30)),
    language: ['nl', 'fr', 'en', 'de'].includes(String(formData.get('language'))) ? String(formData.get('language')) : 'nl',
    showInLeaderboard: formData.get('showInLeaderboard') === 'on',
    roles: roles.join(','),
  }).where(eq(users.id, s.user.id));
  if (roles.includes('hero')) {
    await db.insert(heroProfiles).values({ userId: s.user.id, homeLat: TEST_LOCATION.lat, homeLng: TEST_LOCATION.lng })
      .onConflictDoNothing();
  }
  const lang = String(formData.get('language'));
  if (isLocale(lang)) (await cookies()).set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  revalidatePath('/app', 'layout');
  redirect('/app/profile?saved=1');
}

export async function addVehicle(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const brand = String(formData.get('brand') || '').trim();
  const model = String(formData.get('model') || '').trim();
  if (!brand || !model) redirect('/app/profile');
  const db = await getDb();
  const id = randomUUID();
  await db.insert(vehicles).values({
    id, userId: s.user.id, brand: brand.slice(0, 40), model: model.slice(0, 60),
    year: num(formData.get('year')), weightKg: num(formData.get('weightKg')),
    plate: encryptPII(String(formData.get('plate') || '').slice(0, 20)),
    photoFile: null,
  });
  const refused = await storeVehiclePhotos(id, formData.getAll('photo'));
  redirect(refused ? '/app/profile?photos=max#vehicles' : '/app/profile?saved=1#vehicles');
}

/** Stores at most five photos per vehicle (existing ones count); returns how many were refused. */
async function storeVehiclePhotos(vehicleId: string, files: FormDataEntryValue[]): Promise<number> {
  const db = await getDb();
  const valid = files.filter((f): f is File => f instanceof File && f.size > 0 && f.size <= MAX_PHOTO_BYTES && f.type.startsWith('image/'));
  const existing = await db.select().from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.vehicleId, vehicleId));
  const { accepted, refused } = photoRoom(existing.length, files.filter((f) => f instanceof File && f.size > 0).length);
  const take = valid.slice(0, accepted);
  for (const f of take) {
    const file = `${randomUUID()}.jpg`;
    await db.insert(schema.photoBlobs).values({ file, data: Buffer.from(await f.arrayBuffer()) });
    await db.insert(schema.vehiclePhotos).values({ vehicleId, file });
    if (existing.length === 0 && f === take[0]) await db.update(vehicles).set({ photoFile: file }).where(eq(vehicles.id, vehicleId));
  }
  return refused;
}

export async function addVehiclePhotos(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const id = String(formData.get('vehicleId'));
  const [v] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.userId, s.user.id)));
  if (!v) redirect('/app/profile');
  const refused = await storeVehiclePhotos(id, formData.getAll('photo'));
  redirect(refused ? '/app/profile?photos=max#vehicles' : '/app/profile?saved=1#vehicles');
}

export async function deleteVehiclePhoto(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const id = String(formData.get('vehicleId')), file = String(formData.get('file'));
  const [v] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.userId, s.user.id)));
  if (v) {
    await db.delete(schema.vehiclePhotos).where(and(eq(schema.vehiclePhotos.vehicleId, id), eq(schema.vehiclePhotos.file, file)));
    await db.delete(schema.photoBlobs).where(eq(schema.photoBlobs.file, file));
    const [first] = await db.select().from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.vehicleId, id));
    await db.update(vehicles).set({ photoFile: first?.file ?? null }).where(eq(vehicles.id, id));
  }
  redirect('/app/profile#vehicles');
}

export async function deleteVehicle(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  await db.update(vehicles).set({ deletedAt: new Date() })
    .where(and(eq(vehicles.id, String(formData.get('vehicleId'))), eq(vehicles.userId, s.user.id)));
  redirect('/app/profile');
}

export async function saveHeroProfile(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const radius = Number(formData.get('radiusKm'));
  const equipment = Object.keys(EQUIPMENT_LABELS).filter((k) => formData.get(`eq_${k}`) === 'on');
  const lat = num(formData.get('homeLat'));
  const lng = num(formData.get('homeLng'));
  const availability = ['ONLINE', 'BUSY', 'OFFLINE'].includes(String(formData.get('availability')))
    ? String(formData.get('availability')) : 'ONLINE';
  const experience = ['BEGINNER', 'REGELMATIG', 'GEVORDERD', 'EXPERT'].includes(String(formData.get('experience')))
    ? String(formData.get('experience')) : 'REGELMATIG';
  const values = {
    radiusKm: radius > 0 ? radius : null,
    availability, experience,
    equipment: equipment.join(','),
    maxRecoveryWeightKg: num(formData.get('maxRecoveryWeightKg')),
    winchCapacityKg: equipment.includes('winch') ? num(formData.get('winchCapacityKg')) : null,
    ...(lat !== null && lng !== null ? { homeLat: lat, homeLng: lng } : {}),
  };
  const db = await getDb();
  await db.insert(heroProfiles).values({ userId: s.user.id, homeLat: lat ?? TEST_LOCATION.lat, homeLng: lng ?? TEST_LOCATION.lng, ...values })
    .onConflictDoUpdate({ target: heroProfiles.userId, set: values });
  redirect('/app/profile?saved=1');
}

export async function submitReview(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const rating = Math.round(Number(formData.get('rating')));
  if (!(rating >= 1 && rating <= 5)) redirect(`/app/incident/${incidentId}`);
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!inc || !['RESOLVED', 'CLOSED'].includes(inc.status) || !inc.assignedHeroId) redirect('/app');
  const target = s.user.id === inc.ownerId ? inc.assignedHeroId : s.user.id === inc.assignedHeroId ? inc.ownerId : null;
  if (!target) redirect('/app');
  await db.insert(reviews).values({
    id: randomUUID(), incidentId, reviewerId: s.user.id, targetId: target, rating,
    comment: String(formData.get('comment') || '').slice(0, 500) || null,
  }).onConflictDoNothing();
  const all = await db.select({ r: reviews.rating }).from(reviews).where(eq(reviews.targetId, target));
  await db.update(users).set({ rating: computeRating(all.map((x) => x.r)) }).where(eq(users.id, target));
  redirect(s.user.id === inc.ownerId ? `/app/incident/${incidentId}` : '/app/hero');
}
