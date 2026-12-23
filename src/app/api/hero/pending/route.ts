import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { processEscalations } from '@/lib/escalate';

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
    if (inc.assignedHeroId) continue;
    const [v] = inc.vehicleId ? await db.select().from(V).where(eq(V.id, inc.vehicleId)) : [];
    calls.push({
      incidentId: inc.id, distanceKm: resp.distanceKm, urgency: inc.urgency,
      vehicle: v ? `${v.brand} ${v.model}` : null, createdAt: inc.createdAt.toISOString(),
    });
  }
  const active = await db.select({ id: I.id, status: I.status }).from(I).where(eq(I.assignedHeroId, s.user.id));
  return NextResponse.json({
    calls,
    active: active.filter((a) => !['RESOLVED', 'CLOSED'].includes(a.status)),
  });
}
