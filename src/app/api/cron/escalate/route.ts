import { NextRequest, NextResponse } from 'next/server';
import { processEscalations } from '@/lib/escalate';

export const dynamic = 'force-dynamic';

/** Call every minute from a scheduler (Vercel cron, cron-job.org, ...). Protected by CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const given = req.headers.get('authorization')?.replace(/^Bearer /, '') ?? req.nextUrl.searchParams.get('secret');
    if (given !== secret) return new NextResponse('Verboden', { status: 403 });
  } else if (process.env.NODE_ENV === 'production') {
    return new NextResponse('CRON_SECRET niet ingesteld', { status: 503 });
  }
  return NextResponse.json(await processEscalations());
}
