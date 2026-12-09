import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';

export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return new NextResponse('Niet ingelogd', { status: 401 });
  const body = await req.json().catch(() => null);
  const endpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string' || !endpoint.startsWith('https://')) {
    return new NextResponse('Ongeldig abonnement', { status: 400 });
  }
  const db = await getDb();
  await db.insert(schema.pushSubscriptions).values({
    id: randomUUID(), userId: s.user.id, endpoint, p256dh, auth,
    deviceName: (req.headers.get('user-agent') ?? '').slice(0, 120),
  }).onConflictDoUpdate({
    target: schema.pushSubscriptions.endpoint,
    set: { userId: s.user.id, p256dh, auth, lastSeenAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const s = await getSession();
  if (!s) return new NextResponse('Niet ingelogd', { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.endpoint === 'string') {
    const db = await getDb();
    await db.delete(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, body.endpoint));
  }
  return NextResponse.json({ ok: true });
}
