import { desc, eq } from 'drizzle-orm';
import { getFormatter, getTranslations } from 'next-intl/server';
import { getDb, schema } from '@/lib/db';
import { REPORT_STATUSES } from '@/lib/reports';
import { removePhoto, removeReview, setUserBlocked, updateReportStatus } from '@/app/report-actions';

export const dynamic = 'force-dynamic';

export default async function AdminReports() {
  const t = await getTranslations('admin.reports');
  const f = await getFormatter();
  const db = await getDb();
  const rows = await db.select().from(schema.reports).orderBy(desc(schema.reports.createdAt));
  const items = await Promise.all(rows.map(async (r) => {
    const [target] = r.targetType === 'USER' ? await db.select().from(schema.users).where(eq(schema.users.id, r.targetId)) : [];
    const [photo] = r.targetType === 'PHOTO' ? await db.select().from(schema.incidentPhotos).where(eq(schema.incidentPhotos.file, r.targetId)) : [];
    const [review] = r.targetType === 'REVIEW' ? await db.select().from(schema.reviews).where(eq(schema.reviews.id, r.targetId)) : [];
    return { r, target, photo, review };
  }));
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <h1 className="text-xl font-bold">{t('title')}</h1>
      {rows.length === 0 && <p className="text-slate-500">{t('none')}</p>}
      {items.map(({ r, target, photo, review }) => (
        <div key={r.id} className="space-y-2 rounded-lg border bg-white p-3">
          <form action={updateReportStatus} className="space-y-2">
            <input type="hidden" name="reportId" value={r.id} />
            <p className="text-sm text-slate-500">{f.dateTime(r.createdAt, { dateStyle: 'short', timeStyle: 'short' })} · {r.targetType} · {r.targetId}</p>
            <p>{r.reason}</p>
            <div className="flex gap-2">
              <select name="status" defaultValue={r.status} className="flex-1 rounded border p-2">
                {REPORT_STATUSES.map((st) => <option key={st} value={st}>{t(`status.${st}`)}</option>)}
              </select>
              <button className="rounded bg-slate-800 px-4 text-white">{t('save')}</button>
            </div>
          </form>
          {r.targetType === 'INCIDENT' && <a className="text-sm underline" href={`/incident/${r.targetId}`}>{t('viewIncident')}</a>}
          {target && (
            <form action={setUserBlocked} className="flex items-center gap-2">
              <input type="hidden" name="userId" value={target.id} />
              <input type="hidden" name="block" value={target.blockedAt ? '0' : '1'} />
              <span className="text-sm">{target.name}{target.blockedAt ? ` · ${t('blocked')}` : ''}</span>
              <button className="rounded border px-3 py-1 text-sm">{target.blockedAt ? t('unblockUser') : t('blockUser')}</button>
            </form>
          )}
          {review && !review.removedAt && (
            <form action={removeReview} className="space-y-2 rounded bg-slate-50 p-2">
              <input type="hidden" name="reviewId" value={review.id} />
              <p className="text-sm">{review.rating}★ {review.comment}</p>
              <button className="min-h-11 rounded border px-3 text-sm">{t('removeReview')}</button>
            </form>
          )}
          {r.targetType === 'PHOTO' && (photo ? (
            <form action={removePhoto} className="flex items-center gap-2">
              <input type="hidden" name="file" value={r.targetId} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/photo/${r.targetId}`} alt="" className="h-16 rounded" />
              <button className="rounded border px-3 py-1 text-sm">{t('removePhoto')}</button>
            </form>
          ) : <p className="text-sm text-slate-500">{t('photoGone')}</p>)}
        </div>
      ))}
    </main>
  );
}
