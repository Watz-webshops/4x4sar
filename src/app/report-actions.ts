'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { REPORT_STATUSES, validateReport } from '@/lib/reports';
import { removeReviewById } from '@/lib/reviews';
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
    redirect(`/app/report?type=${formData.get('targetType')}&id=${formData.get('targetId')}&error=${v.error}`);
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

async function requireAdmin() {
  const s = await getSession();
  if (!s?.user.isAdmin) redirect('/app');
  return s;
}

/** Block: the user can no longer use the app (session is refused) and stops receiving calls. */
export async function setUserBlocked(formData: FormData) {
  const s = await requireAdmin();
  const userId = String(formData.get('userId'));
  const block = formData.get('block') === '1';
  if (userId === s.user.id) redirect('/admin/reports'); // never lock yourself out
  const db = await getDb();
  await db.update(schema.users).set({ blockedAt: block ? new Date() : null }).where(eq(schema.users.id, userId));
  if (block) await db.update(schema.heroProfiles).set({ availability: 'OFFLINE' }).where(eq(schema.heroProfiles.userId, userId));
  await audit(block ? 'USER_BLOCKED' : 'USER_UNBLOCKED', { actorId: s.user.id, targetType: 'USER', targetId: userId });
  redirect('/admin/reports');
}

export async function removeReview(formData: FormData) {
  const s = await requireAdmin();
  const id = String(formData.get('reviewId'));
  await removeReviewById(id);
  await audit('REVIEW_REMOVED', { actorId: s.user.id, targetType: 'REVIEW', targetId: id });
  redirect('/admin/reports');
}

/** Remove a reported photo entirely (row and stored bytes). */
export async function removePhoto(formData: FormData) {
  const s = await requireAdmin();
  const file = String(formData.get('file'));
  const db = await getDb();
  await db.delete(schema.incidentPhotos).where(eq(schema.incidentPhotos.file, file));
  await db.delete(schema.photoBlobs).where(eq(schema.photoBlobs.file, file));
  await audit('PHOTO_REMOVED', { actorId: s.user.id, targetType: 'PHOTO', targetId: file });
  redirect('/admin/reports');
}
