import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { isLocale } from '@/i18n/config';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';

/** Only same-site relative paths are allowed as redirect target (no open redirect). */
const safeBack = (b: string | null) => (b && /^\/(?!\/)[\w\-./?=&%]*$/.test(b) ? b : '/');

export async function GET(req: NextRequest) {
  const to = req.nextUrl.searchParams.get('to');
  const res = NextResponse.redirect(new URL(safeBack(req.nextUrl.searchParams.get('back')), req.url));
  if (!isLocale(to)) return res;
  res.cookies.set('lang', to, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  const s = await getSession();
  if (s) await (await getDb()).update(schema.users).set({ language: to }).where(eq(schema.users.id, s.user.id));
  return res;
}
