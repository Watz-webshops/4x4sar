import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { processEscalations } from '@/lib/escalate';
import { isWaiting } from '@/lib/status';
import { TRACKABLE as ACTIVE } from '@/lib/tracking';

export const dynamic = 'force-dynamic';

/**
 * Calls waiting for this hero (status NOTIFIED and still unassigned). Used by the Android app and, later, the car screens.
 * Deliberately small: no exact location, no contact data.
 */
export async function GET() {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  await processEscalations();
  const db = await getDb();
  const { incidents: I, heroResponses: R, vehicles: V } = schema;
  const rows = await db.select({ inc: I, resp: R }).from(R).innerJoin(I, eq(R.incidentId, I.id))
    .where(and(eq(R.heroId, s.user.id), eq(R.status, 'NOTIFIED')));
  const calls = [];
  for (const { inc, resp } of rows) {
    if (inc.assignedHeroId || !isWaiting(inc.status)) continue;
    const [v] = inc.vehicleId ? await db.select().from(V).where(eq(V.id, inc.vehicleId)) : [];
    calls.push({
      incidentId: inc.id, distanceKm: resp.distanceKm, urgency: inc.urgency,
      vehicle: v ? `${v.brand} ${v.model}` : null, createdAt: inc.createdAt.toISOString(),
    });
  }
  // Active interventions: the assigned hero may see the exact vehicle location (same rule as HeroIncidentView).
  const mine = await db.select().from(I).where(eq(I.assignedHeroId, s.user.id));
  const active = mine.filter((a) => (ACTIVE as readonly string[]).includes(a.status)).map((a) => ({
    id: a.id, status: a.status, lat: a.vehicleLat, lng: a.vehicleLng,
  }));
  return NextResponse.json({
    calls,
    active,
  });
}
