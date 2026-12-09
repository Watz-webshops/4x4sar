import { NextRequest, NextResponse } from 'next/server';

/** Returns an error response when the caller may not run a cron job, otherwise null. */
export function cronGuard(req: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const given = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? req.nextUrl.searchParams.get('secret');
    return given === secret ? null : new NextResponse('Verboden', { status: 403 });
  }
  return process.env.NODE_ENV === 'production' ? new NextResponse('CRON_SECRET niet ingesteld', { status: 503 }) : null;
}
