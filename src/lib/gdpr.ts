import { and, eq, inArray, lt, not, sql } from 'drizzle-orm';
import { anonymizeLocation } from './geo';
import { decryptPII, encryptPII } from './crypto';
import { getDb, schema } from './db';
import { INACTIVE } from './status';

const { users, vehicles, heroProfiles, incidents, incidentPhotos, photoBlobs, reviews, reports, notifications,
  pushSubscriptions, accounts, verificationTokens, auditLog, rateEvents, incidentTracks, incidentHelpers } = schema;
import { setAvatar } from './avatar';
import { purgeOldMessages } from './chat';
import { purgeOldTracks } from './incident-flow';

const OPEN = ['OPEN', 'MATCHING'];
const ACTIVE_HERO = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'RECOVERING'];

/** Everything we hold about a user, as one JSON document (GDPR art. 15/20). */
export async function exportUserData(userId: string) {
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const vs = await db.select().from(vehicles).where(eq(vehicles.userId, userId));
  const vPhotos = vs.length ? await db.select().from(schema.vehiclePhotos).where(inArray(schema.vehiclePhotos.vehicleId, vs.map((v) => v.id))) : [];
  const [hp] = await db.select().from(heroProfiles).where(eq(heroProfiles.userId, userId));
  const owned = await db.select().from(incidents).where(eq(incidents.ownerId, userId));
  const assigned = await db.select().from(incidents).where(eq(incidents.assignedHeroId, userId));
  const written = await db.select().from(reviews).where(eq(reviews.reviewerId, userId));
  const received = await db.select().from(reviews).where(eq(reviews.targetId, userId));
  const filed = await db.select().from(reports).where(eq(reports.reporterId, userId));
  const sent = await db.select().from(schema.incidentMessages).where(eq(schema.incidentMessages.senderId, userId));
  const notes = await db.select().from(notifications).where(eq(notifications.userId, userId));
  const subs = await db.select({ endpoint: pushSubscriptions.endpoint, deviceName: pushSubscriptions.deviceName, createdAt: pushSubscriptions.createdAt })
    .from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  const accs = await db.select({ provider: accounts.provider, type: accounts.type }).from(accounts).where(eq(accounts.userId, userId));
  const { phoneCode: _code, ...user } = u;
  void _code;
  return {
    exportedAt: new Date().toISOString(),
    user: { ...user, phone: decryptPII(u.phone), avatar: u.avatarFile ? `/api/photo/${u.avatarFile}` : null },
    vehicles: vs.map((v) => ({ ...v, plate: decryptPII(v.plate), photos: vPhotos.filter((p) => p.vehicleId === v.id).map((p) => `/api/photo/${p.file}`) })),
    heroProfile: hp ?? null,
    incidentsAsAdventurer: owned,
    incidentsAsHero: assigned,
    reviewsWritten: written,
    reviewsReceived: received.filter((r) => r.publishedAt && !r.removedAt),
    reportsFiled: filed,
    chatMessagesSent: sent.map((m) => ({ incidentId: m.incidentId, at: m.createdAt, text: decryptPII(m.body) })),
    notifications: notes,
    pushDevices: subs,
    linkedAccounts: accs,
  };
}

/** A user cannot leave while an open call or an active intervention depends on them. */
export async function deletionBlocker(userId: string): Promise<'OPEN_INCIDENT' | 'ACTIVE_INTERVENTION' | null> {
  const db = await getDb();
  const open = await db.select({ id: incidents.id }).from(incidents)
    .where(and(eq(incidents.ownerId, userId), not(inArray(incidents.status, [...INACTIVE])))).limit(1);
  if (open.length) return 'OPEN_INCIDENT';
  const active = await db.select({ id: incidents.id }).from(incidents)
    .where(and(eq(incidents.assignedHeroId, userId), inArray(incidents.status, ACTIVE_HERO))).limit(1);
  return active.length ? 'ACTIVE_INTERVENTION' : null;
}

/**
 * Erase personal data but keep the aggregate history: the user row stays as an anonymous
 * placeholder so incidents, ratings and KPIs keep their meaning. Photos are removed,
 * incident coordinates are reduced to a 1 km grid.
 */
export async function anonymizeUser(userId: string) {
  const db = await getDb();
  const now = new Date();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return;
  await db.delete(verificationTokens).where(eq(verificationTokens.identifier, u.email));
  await db.delete(incidentHelpers).where(eq(incidentHelpers.heroId, userId));
  await db.delete(schema.incidentMessages).where(eq(schema.incidentMessages.senderId, userId));
  await db.delete(schema.incidentReads).where(eq(schema.incidentReads.userId, userId));
  await db.delete(incidentTracks).where(eq(incidentTracks.role, `helper:${userId}`));
  await setAvatar(userId, null); // also deletes a photo uploaded only as avatar
  await db.update(users).set({
    name: 'Verwijderde gebruiker', nickname: null, phone: null, phoneCode: null, phoneVerified: false, sharePhone: false, avatarFile: null,
    email: `deleted-${userId}@deleted.invalid`, roles: '', isAdmin: false, showInLeaderboard: false, deletedAt: now,
  }).where(eq(users.id, userId));
  const vehiclePhotos = (await db.select({ f: vehicles.photoFile }).from(vehicles).where(eq(vehicles.userId, userId)))
    .map((v) => v.f).filter((f): f is string => !!f);
  const myVehicleIds = (await db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.userId, userId))).map((v) => v.id);
  if (myVehicleIds.length) {
    const extra = (await db.select({ f: schema.vehiclePhotos.file }).from(schema.vehiclePhotos).where(inArray(schema.vehiclePhotos.vehicleId, myVehicleIds))).map((x) => x.f);
    vehiclePhotos.push(...extra);
    await db.delete(schema.vehiclePhotos).where(inArray(schema.vehiclePhotos.vehicleId, myVehicleIds));
  }
  if (vehiclePhotos.length) await db.delete(photoBlobs).where(inArray(photoBlobs.file, vehiclePhotos));
  await db.update(vehicles).set({ plate: null, photoFile: null, deletedAt: now }).where(eq(vehicles.userId, userId));
  await db.delete(heroProfiles).where(eq(heroProfiles.userId, userId));
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  await db.delete(accounts).where(eq(accounts.userId, userId));
  await db.delete(notifications).where(eq(notifications.userId, userId));
  await db.update(reviews).set({ comment: null }).where(eq(reviews.reviewerId, userId));
  const served = await db.select({ id: incidents.id }).from(incidents).where(eq(incidents.assignedHeroId, userId));
  if (served.length) await db.delete(incidentTracks).where(and(inArray(incidentTracks.incidentId, served.map((i) => i.id)), eq(incidentTracks.role, 'hero')));
  const owned = await db.select().from(incidents).where(eq(incidents.ownerId, userId));
  for (const inc of owned) {
    await db.delete(incidentTracks).where(eq(incidentTracks.incidentId, inc.id));
    const photos = await db.select().from(incidentPhotos).where(eq(incidentPhotos.incidentId, inc.id));
    if (photos.length) {
      await db.delete(photoBlobs).where(inArray(photoBlobs.file, photos.map((p) => p.file)));
      await db.delete(incidentPhotos).where(eq(incidentPhotos.incidentId, inc.id));
    }
    const a = anonymizeLocation(inc.vehicleLat, inc.vehicleLng, 1000);
    await db.update(incidents).set({ description: null, vehicleLat: a.lat, vehicleLng: a.lng }).where(eq(incidents.id, inc.id));
  }
}

/** Encrypt phone numbers and plates that were stored before encryption existed. */
export async function encryptExistingPII() {
  const db = await getDb();
  let n = 0;
  const us = await db.select({ id: users.id, phone: users.phone }).from(users)
    .where(and(sql`${users.phone} is not null`, not(sql`${users.phone} like 'enc:v1:%'`)));
  for (const u of us) { await db.update(users).set({ phone: encryptPII(u.phone) }).where(eq(users.id, u.id)); n++; }
  const vs = await db.select({ id: vehicles.id, plate: vehicles.plate }).from(vehicles)
    .where(and(sql`${vehicles.plate} is not null`, not(sql`${vehicles.plate} like 'enc:v1:%'`)));
  for (const v of vs) { await db.update(vehicles).set({ plate: encryptPII(v.plate) }).where(eq(vehicles.id, v.id)); n++; }
  return n;
}

export const retentionDays = () => {
  const n = Number(process.env.RETENTION_DAYS);
  return Number.isFinite(n) && n > 0 ? n : 365;
};

/** Periodic cleanup, run by /api/cron/maintenance. */
export async function runRetention(now = new Date()) {
  const db = await getDb();
  const cutoff = new Date(now.getTime() - retentionDays() * 86_400_000);
  const old = await db.select({ id: incidents.id }).from(incidents)
    .where(and(inArray(incidents.status, [...INACTIVE]), lt(incidents.createdAt, cutoff)));
  let photosRemoved = 0;
  for (const { id } of old) {
    const photos = await db.select().from(incidentPhotos).where(eq(incidentPhotos.incidentId, id));
    if (!photos.length) continue;
    await db.delete(photoBlobs).where(inArray(photoBlobs.file, photos.map((p) => p.file)));
    await db.delete(incidentPhotos).where(eq(incidentPhotos.incidentId, id));
    await db.update(incidents).set({ description: null }).where(eq(incidents.id, id));
    photosRemoved += photos.length;
  }
  await db.delete(notifications).where(lt(notifications.createdAt, cutoff));
  await db.delete(rateEvents).where(lt(rateEvents.createdAt, new Date(now.getTime() - 2 * 86_400_000)));
  await db.delete(verificationTokens).where(lt(verificationTokens.expires, now));
  await db.delete(auditLog).where(lt(auditLog.createdAt, new Date(now.getTime() - 2 * retentionDays() * 86_400_000)));
  await purgeOldTracks(now);
  await purgeOldMessages(now);
  const encrypted = await encryptExistingPII();
  return { incidentsExpired: old.length, photosRemoved, piiEncrypted: encrypted };
}
