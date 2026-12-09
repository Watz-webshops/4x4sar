import { desc, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { processEscalations } from '@/lib/escalate';

export default async function Dashboard() {
  const s = await requireSession();
  if (s.view === 'hero') redirect('/app/hero');
  await processEscalations();
  const db = await getDb();
  const mine = await db.select().from(schema.incidents)
    .where(eq(schema.incidents.ownerId, s.user.id)).orderBy(desc(schema.incidents.createdAt));
  return (
    <div className="space-y-4">
      <AutoRefresh seconds={5} />
      <a href="/app/help" className="block rounded-xl bg-red-600 px-4 py-8 text-center text-2xl font-extrabold text-white">
        IK HEB HULP NODIG
      </a>
      <h2 className="font-semibold">Mijn oproepen</h2>
      {mine.length === 0 && <p className="text-slate-500">Nog geen oproepen.</p>}
      <ul className="space-y-2">
        {mine.map((i) => (
          <li key={i.id}>
            <a href={`/app/incident/${i.id}`} className="flex justify-between rounded border bg-white p-3">
              <span>{i.createdAt.toLocaleString('nl-BE')}</span><b>{i.status}</b>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
