import { NextRequest, NextResponse } from 'next/server';
import { cronGuard } from '@/lib/cron-auth';
import { processEscalations } from '@/lib/escalate';

export const dynamic = 'force-dynamic';

/** Call every minute from a scheduler (Vercel cron, cron-job.org, ...). Protected by CRON_SECRET. */
export async function GET(req: NextRequest) {
  return cronGuard(req) ?? NextResponse.json(await processEscalations());
}
