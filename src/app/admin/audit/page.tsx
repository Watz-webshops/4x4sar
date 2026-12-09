import { desc } from 'drizzle-orm';
import { getFormatter, getTranslations } from 'next-intl/server';
import { getDb, schema } from '@/lib/db';

export default async function AuditPage() {
  const t = await getTranslations('admin.audit');
  const f = await getFormatter();
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(200);
  return (
    <main className="mx-auto max-w-3xl space-y-3 p-4">
      <h1 className="text-xl font-bold">{t('title')}</h1>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100"><tr><th className="p-2">{t('time')}</th><th className="p-2">{t('action')}</th><th className="p-2">{t('user')}</th><th className="p-2">{t('target')}</th><th className="p-2">{t('detail')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2 whitespace-nowrap">{f.dateTime(r.createdAt, { dateStyle: 'short', timeStyle: 'medium' })}</td>
                <td className="p-2 font-semibold">{r.action}</td>
                <td className="p-2">{r.actorId ?? '-'}</td>
                <td className="p-2">{r.targetType ? `${r.targetType} ${r.targetId ?? ''}` : '-'}</td>
                <td className="p-2">{r.detail ?? ''}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={5}>{t('none')}</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
