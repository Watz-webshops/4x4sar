import { getTranslations } from 'next-intl/server';
import { submitReport } from '@/app/report-actions';
import { TARGET_TYPES } from '@/lib/reports';

export default async function Report({ searchParams }: { searchParams: Promise<{ type?: string; id?: string; done?: string; error?: string }> }) {
  const { type, id, done, error } = await searchParams;
  const tr = await getTranslations();
  if (done) {
    return (
      <div className="space-y-3">
        <p className="rounded bg-green-50 p-3">{tr('report.thanks')}</p>
        <a href="/app" className="underline">{tr('common.back')}</a>
      </div>
    );
  }
  const t = TARGET_TYPES.includes(type as (typeof TARGET_TYPES)[number]) ? type! : 'INCIDENT';
  return (
    <form action={submitReport} className="space-y-3 rounded-lg border bg-white p-4">
      <h1 className="text-lg font-bold">{tr(`report.title${t}`)}</h1>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{['type', 'target', 'reason'].includes(error) ? tr(`report.err.${error}`) : error}</p>}
      <input type="hidden" name="targetType" value={t} />
      <input type="hidden" name="targetId" value={id ?? ''} />
      <textarea name="reason" required minLength={3} rows={4} placeholder={tr('report.placeholder')} className="w-full rounded border p-2" />
      <button className="w-full rounded bg-red-600 p-3 text-white">{tr('report.submit')}</button>
    </form>
  );
}
