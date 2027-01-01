import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { acceptFor, declineFor, withdrawFor } from '@/lib/incident-flow';

export const dynamic = 'force-dynamic';

/** Accept or decline a call from the app: { incidentId, action: 'accept' | 'decline', eta?: minutes }. */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const b = await req.json().catch(() => null) as { incidentId?: string; action?: string; eta?: number } | null;
  if (!b?.incidentId || (b.action !== 'accept' && b.action !== 'decline' && b.action !== 'withdraw')) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (b.action === 'withdraw') return NextResponse.json({ result: await withdrawFor(s.user.id, b.incidentId, String((b as { reason?: string }).reason ?? 'OTHER')) });
  if (b.action === 'decline') { await declineFor(s.user.id, b.incidentId); return NextResponse.json({ result: 'DECLINED' }); }
  return NextResponse.json({ result: await acceptFor(s.user.id, b.incidentId, Number(b.eta) || null) });
}
