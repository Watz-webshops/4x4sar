import { NextRequest, NextResponse } from 'next/server';
import { signOut } from '@/auth';

export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to');
  if (to === 'logout') {
    try { await signOut({ redirect: false }); } catch { /* no auth session */ }
    const res = NextResponse.redirect(new URL('/', req.url));
    res.cookies.delete('uid');
    res.cookies.delete('view');
    return res;
  }
  const res = NextResponse.redirect(new URL('/app', req.url));
  if (to === 'adventurer' || to === 'hero') res.cookies.set('view', to, { path: '/' });
  return res;
}
