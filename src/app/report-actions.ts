'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { REPORT_STATUSES, validateReport } from '@/lib/reports';
import { audit } from '@/lib/audit';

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
  const reportId = randomUUID();
  await db.insert(schema.reports).values({ id: reportId, reporterId: s.user.id, ...v.value });
  await audit('REPORT_SUBMITTED', { actorId: s.user.id, targetType: v.value.targetType, targetId: v.value.targetId });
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
  await audit('REPORT_MODERATED', { actorId: s.user.id, targetType: 'REPORT', targetId: String(formData.get('reportId')), detail: status });
  redirect('/admin/reports');
}
