import { asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { closeIncident } from '@/app/actions';

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = (await getSession())!;
  const db = await getDb();
  const [inc] = await db.select().from(schema.incidents).where(eq(schema.incidents.id, id));
  if (!inc || inc.ownerId !== s.user.id) notFound();
  const photos = await db.select().from(schema.incidentPhotos).where(eq(schema.incidentPhotos.incidentId, id));
  const events = await db.select().from(schema.incidentEvents)
    .where(eq(schema.incidentEvents.incidentId, id)).orderBy(asc(schema.incidentEvents.createdAt));
  const responses = await db.select().from(schema.heroResponses).where(eq(schema.heroResponses.incidentId, id));
  let hero: typeof schema.users.$inferSelect | undefined;
  if (inc.assignedHeroId) [hero] = await db.select().from(schema.users).where(eq(schema.users.id, inc.assignedHeroId));
  const open = inc.status !== 'CLOSED';
  return (
    <div className="space-y-4">
      {open && <AutoRefresh seconds={3} />}
      <a href="/app" className="text-sm underline">&larr; Terug</a>
      <div className="rounded-lg border bg-white p-4">
        <p className="text-sm text-slate-500">Status</p>
        <p className="text-2xl font-bold">{inc.status}</p>
        <p className="text-sm">{responses.length} Hero(es) genotificeerd</p>
        {hero && (
          <p className="mt-2 rounded bg-emerald-50 p-2">
            <b>{hero.name}</b> komt helpen{inc.etaMinutes ? ` — ETA ${inc.etaMinutes} min` : ''}.
          </p>
        )}
        {!hero && open && <p className="mt-2 text-sm text-slate-600">Wachten op een Hero...</p>}
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photos.map((p) => <img key={p.id} src={`/api/photo/${p.file}`} alt="Foto" className="h-32 rounded" />)}
      </div>
      <ol className="space-y-1 border-l-2 pl-3 text-sm">
        {events.map((e) => (
          <li key={e.id}>{e.createdAt.toLocaleTimeString('nl-BE')} — {e.eventType}</li>
        ))}
      </ol>
      {inc.status === 'RESOLVED' && (
        <form action={closeIncident}>
          <input type="hidden" name="incidentId" value={inc.id} />
          <button className="w-full rounded bg-slate-800 p-3 text-white">Bevestig opgelost en sluit</button>
        </form>
      )}
    </div>
  );
}
