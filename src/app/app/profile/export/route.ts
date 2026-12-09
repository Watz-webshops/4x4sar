import { NextResponse } from 'next/server';
import { audit } from '@/lib/audit';
import { exportUserData } from '@/lib/gdpr';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await getSession();
  if (!s) return new NextResponse('Niet ingelogd', { status: 401 });
  const data = await exportUserData(s.user.id);
  await audit('DATA_EXPORTED', { actorId: s.user.id });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="recovery-heroes-mijn-gegevens.json"',
      'Cache-Control': 'no-store',
    },
  });
}
