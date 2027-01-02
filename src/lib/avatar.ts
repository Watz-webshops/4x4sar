import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';

/** Sets or clears the avatar. A photo uploaded only as avatar is deleted when replaced; a vehicle photo stays with its vehicle. */
export async function setAvatar(userId: string, file: string | null) {
  const db = await getDb();
  const [u] = await db.select({ old: schema.users.avatarFile }).from(schema.users).where(eq(schema.users.id, userId));
  await db.update(schema.users).set({ avatarFile: file }).where(eq(schema.users.id, userId));
  if (!u?.old || u.old === file) return;
  const [vehiclePhoto] = await db.select({ f: schema.vehiclePhotos.file }).from(schema.vehiclePhotos).where(eq(schema.vehiclePhotos.file, u.old));
  if (!vehiclePhoto) await db.delete(schema.photoBlobs).where(eq(schema.photoBlobs.file, u.old));
}
