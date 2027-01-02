'use server';
import { cookies } from 'next/headers';
import { isLocale } from '@/i18n/config';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { parseLatLng, TEST_LOCATION } from '@/lib/geo';
import { EQUIPMENT_LABELS } from '@/lib/labels';
import { encryptPII } from '@/lib/crypto';
import { computeRating } from '@/lib/rating';
import { MAX_PHOTO_BYTES, photoRoom } from '@/lib/vehicle-photos';
import { setAvatar } from '@/lib/avatar';
import { stripPhotoMetadata } from '@/lib/photo';
import { consume } from '@/lib/ratelimit';

const { users, vehicles, heroProfiles, reviews, incidents } = schema;
const num = (v: FormDataEntryValue | null) => (v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
/** Whole positive number for an integer column; anything else is stored as unknown. */
const count = (v: FormDataEntryValue | null) => { const n = Math.round(num(v) ?? 0); return n > 0 && n < 1_000_000 ? n : null; };

export async function saveProfile(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const roles = (['adventurer', 'hero'] as const).filter((r) => formData.get(`role_${r}`) === 'on');
  if (roles.length === 0) roles.push('adventurer');
  const phone = String(formData.get('phone') || '').slice(0, 30);
  const db = await getDb();
  await db.update(users).set({
    name: String(formData.get('name') || s.user.name).slice(0, 80),
    nickname: String(formData.get('nickname') || '').slice(0, 40) || null,
    phone: encryptPII(phone),
    // A new number has to be verified again.
    ...(phone !== (s.user.phone ?? '') ? { phoneVerified: false, phoneCode: null } : {}),
    language: ['nl', 'fr', 'en', 'de'].includes(String(formData.get('language'))) ? String(formData.get('language')) : 'nl',
    sharePhone: !!phone && formData.get('sharePhone') === 'on',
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
    year: count(formData.get('year')), weightKg: count(formData.get('weightKg')), lezAllowed: formData.get('lezAllowed') === 'on',
    plate: encryptPII(String(formData.get('plate') || '').slice(0, 20)),
    photoFile: null,
  });
  const refused = await storeVehiclePhotos(s.user.id, id, formData.getAll('photo'));
  redirect(refused ? `/app/profile?photos=${refused}#vehicles` : '/app/profile?saved=1#vehicles');
}

export async function setVehicleLez(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  await (await getDb()).update(vehicles).set({ lezAllowed: formData.get('allowed') === '1' })
    .where(and(eq(vehicles.id, String(formData.get('vehicleId'))), eq(vehicles.userId, s.user.id)));
  redirect('/app/profile#vehicles');
}

/** Stores at most five photos per vehicle (existing ones count); says why photos were left out. */
async function storeVehiclePhotos(userId: string, vehicleId: string, entries: FormDataEntryValue[]): Promise<'max' | 'type' | 'rate' | null> {
  const db = await getDb();
  const files = entries.filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return null;
  const existing = await db.select().from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.vehicleId, vehicleId));
  const { accepted, refused } = photoRoom(existing.length, files.length);
  if (accepted && !(await consume('photo', userId, accepted)).ok) return 'rate';
  let first = existing.length === 0;
  let unreadable = 0;
  for (const f of files.slice(0, accepted)) {
    const data = f.size <= MAX_PHOTO_BYTES ? stripPhotoMetadata(Buffer.from(await f.arrayBuffer())) : null;
    if (!data) { unreadable++; continue; }
    const file = `${randomUUID()}.jpg`;
    await db.insert(schema.photoBlobs).values({ file, data });
    await db.insert(schema.vehiclePhotos).values({ vehicleId, file });
    if (first) { await db.update(vehicles).set({ photoFile: file }).where(eq(vehicles.id, vehicleId)); first = false; }
  }
  return refused ? 'max' : unreadable ? 'type' : null;
}

export async function addVehiclePhotos(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const id = String(formData.get('vehicleId'));
  const [v] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.userId, s.user.id)));
  if (!v) redirect('/app/profile');
  const refused = await storeVehiclePhotos(s.user.id, id, formData.getAll('photo'));
  redirect(refused ? `/app/profile?photos=${refused}#vehicles` : '/app/profile?saved=1#vehicles');
}

export async function deleteVehiclePhoto(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const id = String(formData.get('vehicleId')), file = String(formData.get('file'));
  const [v] = await db.select().from(vehicles).where(and(eq(vehicles.id, id), eq(vehicles.userId, s.user.id)));
  if (v) {
    // Only a photo of this vehicle: the file name comes from the form.
    const gone = await db.delete(schema.vehiclePhotos).where(and(eq(schema.vehiclePhotos.vehicleId, id), eq(schema.vehiclePhotos.file, file))).returning({ f: schema.vehiclePhotos.file });
    if (gone.length) {
      await db.delete(schema.photoBlobs).where(eq(schema.photoBlobs.file, file));
      await db.update(schema.users).set({ avatarFile: null }).where(and(eq(schema.users.id, s.user.id), eq(schema.users.avatarFile, file)));
    }
    const [first] = await db.select().from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.vehicleId, id));
    await db.update(vehicles).set({ photoFile: first?.file ?? null }).where(eq(vehicles.id, id));
  }
  redirect('/app/profile#vehicles');
}

/** Uses one of my own vehicle photos as my avatar. */
export async function chooseAvatar(file: string) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const [mine] = await db.select({ file: schema.vehiclePhotos.file }).from(schema.vehiclePhotos)
    .innerJoin(vehicles, eq(vehicles.id, schema.vehiclePhotos.vehicleId))
    .where(and(eq(schema.vehiclePhotos.file, String(file)), eq(vehicles.userId, s.user.id), isNull(vehicles.deletedAt)));
  if (mine) await setAvatar(s.user.id, mine.file);
  redirect('/app/profile');
}

/** A photo that is only used as avatar. */
export async function uploadAvatar(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const f = formData.get('photo');
  if (!(f instanceof File) || !f.size || !(await consume('photo', s.user.id)).ok) redirect('/app/profile');
  const data = f.size <= MAX_PHOTO_BYTES ? stripPhotoMetadata(Buffer.from(await f.arrayBuffer())) : null;
  if (!data) redirect('/app/profile?photos=type');
  const file = `${randomUUID()}.jpg`;
  await (await getDb()).insert(schema.photoBlobs).values({ file, data });
  await setAvatar(s.user.id, file);
  redirect('/app/profile?saved=1');
}

export async function removeAvatar() {
  const s = await getSession();
  if (!s) redirect('/');
  await setAvatar(s.user.id, null);
  redirect('/app/profile');
}

export async function deleteVehicle(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  const [gone] = await db.update(vehicles).set({ deletedAt: new Date() })
    .where(and(eq(vehicles.id, String(formData.get('vehicleId'))), eq(vehicles.userId, s.user.id))).returning({ id: vehicles.id });
  if (gone && s.user.avatarFile) {
    const files = await db.select({ f: schema.vehiclePhotos.file }).from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.vehicleId, gone.id));
    if (files.some((x) => x.f === s.user.avatarFile)) await db.update(schema.users).set({ avatarFile: null }).where(eq(schema.users.id, s.user.id));
  }
  redirect('/app/profile');
}

export async function saveHeroProfile(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const radius = Number(formData.get('radiusKm'));
  const equipment = Object.keys(EQUIPMENT_LABELS).filter((k) => formData.get(`eq_${k}`) === 'on');
  const home = parseLatLng(formData.get('homeLat'), formData.get('homeLng'));
  const availability = ['ONLINE', 'BUSY', 'OFFLINE'].includes(String(formData.get('availability')))
    ? String(formData.get('availability')) : 'ONLINE';
  const experience = ['BEGINNER', 'REGELMATIG', 'GEVORDERD', 'EXPERT'].includes(String(formData.get('experience')))
    ? String(formData.get('experience')) : 'REGELMATIG';
  const values = {
    radiusKm: radius > 0 ? radius : null,
    availability, experience,
    equipment: equipment.join(','),
    maxRecoveryWeightKg: count(formData.get('maxRecoveryWeightKg')),
    winchCapacityKg: equipment.includes('winch') ? count(formData.get('winchCapacityKg')) : null,
    ...(home ? { homeLat: home.lat, homeLng: home.lng } : {}),
  };
  const db = await getDb();
  await db.insert(heroProfiles).values({ userId: s.user.id, homeLat: TEST_LOCATION.lat, homeLng: TEST_LOCATION.lng, ...values })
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
