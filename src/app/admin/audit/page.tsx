import { desc } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';

export default async function AuditPage() {
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.createdAt)).limit(200);
  return (
    <main className="mx-auto max-w-3xl space-y-3 p-4">
      <h1 className="text-xl font-bold">Auditlog (laatste 200)</h1>
      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-100"><tr><th className="p-2">Tijd</th><th className="p-2">Actie</th><th className="p-2">Gebruiker</th><th className="p-2">Doel</th><th className="p-2">Detail</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="p-2 whitespace-nowrap">{r.createdAt.toLocaleString('nl-BE')}</td>
                <td className="p-2 font-semibold">{r.action}</td>
                <td className="p-2">{r.actorId ?? '-'}</td>
                <td className="p-2">{r.targetType ? `${r.targetType} ${r.targetId ?? ''}` : '-'}</td>
                <td className="p-2">{r.detail ?? ''}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td className="p-3 text-slate-500" colSpan={5}>Nog geen gebeurtenissen.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
