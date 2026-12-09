import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { consume } from '@/lib/ratelimit';

/** A Hero who opted in shares their current position, which matching then prefers over the home location. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => null) as { lat?: number; lng?: number; clear?: boolean } | null;
  const db = await getDb();
  if (body?.clear) {
    await db.update(schema.heroProfiles).set({ lastKnownLat: null, lastKnownLng: null, lastKnownAt: null })
      .where(eq(schema.heroProfiles.userId, s.user.id));
    return NextResponse.json({ ok: true });
  }
  const { lat, lng } = body ?? {};
  if (typeof lat !== 'number' || typeof lng !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  if (!(await consume('heroLocation', s.user.id)).ok) return NextResponse.json({ error: 'rate' }, { status: 429 });
  await db.update(schema.heroProfiles).set({ lastKnownLat: lat, lastKnownLng: lng, lastKnownAt: new Date() })
    .where(eq(schema.heroProfiles.userId, s.user.id));
  return NextResponse.json({ ok: true });
}
