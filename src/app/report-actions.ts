'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { REPORT_STATUSES, validateReport } from '@/lib/reports';

export async function submitReport(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const v = validateReport({
    targetType: String(formData.get('targetType') || ''),
    targetId: String(formData.get('targetId') || ''),
    reason: String(formData.get('reason') || ''),
  });
  if (!v.ok) {
    redirect(`/app/report?type=${formData.get('targetType')}&id=${formData.get('targetId')}&error=${encodeURIComponent(v.error)}`);
  }
  const db = await getDb();
  await db.insert(schema.reports).values({ id: randomUUID(), reporterId: s.user.id, ...v.value });
  redirect('/app/report?done=1');
}

export async function updateReportStatus(formData: FormData) {
  const s = await getSession();
  if (!s?.user.isAdmin) redirect('/app');
  const status = String(formData.get('status'));
  if (!(REPORT_STATUSES as readonly string[]).includes(status)) redirect('/admin/reports');
  const db = await getDb();
  await db.update(schema.reports).set({
    status,
    resolvedAt: status === 'RESOLVED' || status === 'DISMISSED' ? new Date() : null,
  }).where(eq(schema.reports.id, String(formData.get('reportId'))));
  redirect('/admin/reports');
}
