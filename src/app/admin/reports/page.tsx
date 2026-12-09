import { desc } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { REPORT_STATUSES } from '@/lib/reports';
import { updateReportStatus } from '@/app/report-actions';

export const dynamic = 'force-dynamic';

export default async function AdminReports() {
  const s = await getSession();
  if (!s?.user.isAdmin) redirect('/app');
  const db = await getDb();
  const rows = await db.select().from(schema.reports).orderBy(desc(schema.reports.createdAt));
  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Moderatie: meldingen</h1>
        <a href="/app" className="text-sm underline">Naar de app</a>
      </div>
      {rows.length === 0 && <p className="text-slate-500">Geen meldingen.</p>}
      {rows.map((r) => (
        <form key={r.id} action={updateReportStatus} className="space-y-2 rounded-lg border bg-white p-3">
          <input type="hidden" name="reportId" value={r.id} />
          <p className="text-sm text-slate-500">{r.createdAt.toLocaleString('nl-BE')} · {r.targetType} · {r.targetId}</p>
          <p>{r.reason}</p>
          <div className="flex gap-2">
            <select name="status" defaultValue={r.status} className="flex-1 rounded border p-2">
              {REPORT_STATUSES.map((st) => <option key={st}>{st}</option>)}
            </select>
            <button className="rounded bg-slate-800 px-4 text-white">Opslaan</button>
          </div>
          {r.targetType === 'INCIDENT' && <a className="text-sm underline" href={`/incident/${r.targetId}`}>Bekijk incident</a>}
        </form>
      ))}
    </main>
  );
}
