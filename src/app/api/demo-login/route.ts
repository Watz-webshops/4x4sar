import { NextRequest, NextResponse } from 'next/server';
import { demoEnabled } from '@/lib/session';
import { DEMO, seed } from '@/lib/seed-data';

export async function GET(req: NextRequest) {
  if (!demoEnabled()) return new NextResponse('Demo-modus staat uit', { status: 404 });
  await seed();
  const as = req.nextUrl.searchParams.get('as') ?? 'adventurer';
  const map: Record<string, { uid: string; view: string }> = {
    adventurer: { uid: DEMO.adventurer, view: 'adventurer' },
    hero: { uid: DEMO.hero, view: 'hero' },
    both: { uid: DEMO.both, view: 'adventurer' },
    farhero: { uid: DEMO.farHero, view: 'hero' },
    admin: { uid: DEMO.admin, view: 'adventurer' },
  };
  const pick = map[as];
  if (!pick) return new NextResponse('Onbekend', { status: 400 });
  const res = NextResponse.redirect(new URL(as === 'admin' ? '/admin/reports' : '/app', req.url));
  res.cookies.set('uid', pick.uid, { path: '/', httpOnly: true, sameSite: 'lax' });
  res.cookies.set('view', pick.view, { path: '/', sameSite: 'lax' });
  return res;
}
