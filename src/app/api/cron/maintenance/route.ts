import { NextRequest, NextResponse } from 'next/server';
import { cronGuard } from '@/lib/cron-auth';
import { runRetention } from '@/lib/gdpr';

export const dynamic = 'force-dynamic';

/** Daily cleanup: retention (RETENTION_DAYS), expired tokens, old rate-limit rows, PII encryption of legacy rows. */
export async function GET(req: NextRequest) {
  return cronGuard(req) ?? NextResponse.json(await runRetention());
}
