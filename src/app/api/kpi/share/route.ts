import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { logEvent } from '@/lib/events';

/** Called when someone presses a share button on an incident; feeds share_conversion_rate. Public, idempotent. */
export async function POST(req: NextRequest) {
  const id = (await req.text()).trim();
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse('Ongeldig', { status: 400 });
  const db = await getDb();
  const [inc] = await db.select({ id: schema.incidents.id }).from(schema.incidents).where(eq(schema.incidents.id, id));
  if (!inc) return new NextResponse('Niet gevonden', { status: 404 });
  const [seen] = await db.select({ id: schema.incidentEvents.id }).from(schema.incidentEvents)
    .where(and(eq(schema.incidentEvents.incidentId, id), eq(schema.incidentEvents.eventType, 'SHARE_CLICKED')));
  if (!seen) await logEvent(id, 'SHARE_CLICKED');
  return NextResponse.json({ ok: true });
}
