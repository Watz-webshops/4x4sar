import { NextResponse } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { consume } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';
import { autoRecovering, autoStatus, counterpartView, otherRole, parsePosition, trackRole } from '@/lib/tracking';
import { moveTo } from '@/lib/incident-flow';

export const dynamic = 'force-dynamic';
const { incidents, incidentTracks } = schema;

async function context(id: string) {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) } as const;
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, id));
  const role = inc ? trackRole(s.user.id, inc) : null;
  // Same answer for "does not exist" and "not yours": no probing of incident ids.
  if (!inc || !role) return { error: NextResponse.json({ error: 'forbidden' }, { status: 403 }) } as const;
  return { s, db, inc, role } as const;
}

/** Share my position (POST) — the counterpart's position is returned in the same answer to save a round trip. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if ('error' in c) return c.error;
  const pos = parsePosition(await req.json().catch(() => null));
  if (!pos) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!(await consume('track', c.s.user.id)).ok) return NextResponse.json({ error: 'rate' }, { status: 429 });
  const [existing] = await c.db.select({ at: incidentTracks.updatedAt }).from(incidentTracks)
    .where(and(eq(incidentTracks.incidentId, id), eq(incidentTracks.role, c.role)));
  const values = { lat: pos.lat, lng: pos.lng, accuracyM: pos.accuracyM ?? null, speedKmh: pos.speedKmh ?? null, heading: pos.heading ?? null, updatedAt: new Date() };
  // Status follows the hero's movement, so nobody has to tap through every step.
  if (c.role === 'hero') {
    const [prev] = await c.db.select().from(incidentTracks).where(and(eq(incidentTracks.incidentId, id), eq(incidentTracks.role, 'hero')));
    const next = autoStatus(c.inc.status, { lat: c.inc.vehicleLat, lng: c.inc.vehicleLng }, pos, prev ?? null);
    if (next === 'ARRIVED' && c.inc.status === 'ASSIGNED') await moveTo(id, ['ASSIGNED'], 'EN_ROUTE');
    if (next) await moveTo(id, ['ASSIGNED', 'EN_ROUTE'], next);
    if (c.inc.status === 'ARRIVED') {
      const [arr] = await c.db.select().from(schema.incidentEvents)
        .where(and(eq(schema.incidentEvents.incidentId, id), eq(schema.incidentEvents.eventType, 'HERO_ARRIVED')))
        .orderBy(desc(schema.incidentEvents.createdAt)).limit(1);
      if (autoRecovering('ARRIVED', arr?.createdAt ?? null, new Date(), pos, { lat: c.inc.vehicleLat, lng: c.inc.vehicleLng })) await moveTo(id, ['ARRIVED'], 'RECOVERING');
    }
  }
  await c.db.insert(incidentTracks).values({ incidentId: id, role: c.role, ...values })
    .onConflictDoUpdate({ target: [incidentTracks.incidentId, incidentTracks.role], set: values });
  if (!existing) await audit('TRACKING_STARTED', { actorId: c.s.user.id, targetType: 'INCIDENT', targetId: id, detail: c.role });
  return NextResponse.json({ ok: true, other: await other(c.db, id, c.role, pos) });
}

async function other(db: Awaited<ReturnType<typeof getDb>>, id: string, role: 'owner' | 'hero', mine: { lat: number; lng: number }) {
  const [t] = await db.select().from(incidentTracks)
    .where(and(eq(incidentTracks.incidentId, id), eq(incidentTracks.role, otherRole(role))));
  return t ? counterpartView(mine, t) : null;
}

/** Read the counterpart's position. Distance/ETA need my own position, so it is optional via ?lat&lng or my stored one. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if ('error' in c) return c.error;
  const [me] = await c.db.select().from(incidentTracks)
    .where(and(eq(incidentTracks.incidentId, id), eq(incidentTracks.role, c.role)));
  const url = new URL(req.url);
  const qLat = Number(url.searchParams.get('lat')), qLng = Number(url.searchParams.get('lng'));
  const mine = Number.isFinite(qLat) && Number.isFinite(qLng) && url.searchParams.has('lat')
    ? { lat: qLat, lng: qLng } : me ? { lat: me.lat, lng: me.lng } : { lat: c.inc.vehicleLat, lng: c.inc.vehicleLng };
  return NextResponse.json({ sharing: !!me, other: await other(c.db, id, c.role, mine) });
}

/** Stop sharing: my own row disappears immediately. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if ('error' in c) return c.error;
  await c.db.delete(incidentTracks).where(and(eq(incidentTracks.incidentId, id), eq(incidentTracks.role, c.role)));
  await audit('TRACKING_STOPPED', { actorId: c.s.user.id, targetType: 'INCIDENT', targetId: id, detail: c.role });
  return NextResponse.json({ ok: true });
}
