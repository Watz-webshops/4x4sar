import { asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { closeIncident, demoFastForward } from '@/app/actions';
import { processEscalations } from '@/lib/escalate';
import { demoEnabled } from '@/lib/session';
import { ESCALATION_STEPS } from '@/lib/escalation';
import ShareButtons from '@/components/ShareButtons';
import ReviewForm from '@/components/ReviewForm';

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  await processEscalations();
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
  const [myReview] = await db.select().from(schema.reviews).where(eq(schema.reviews.incidentId, id))
    .then((rs) => rs.filter((r) => r.reviewerId === s.user.id));
  const done = ['RESOLVED', 'CLOSED'].includes(inc.status);
  const waiting = ['OPEN', 'MATCHING'].includes(inc.status);
  const STEP_LABELS = ['Eerste Heroes gemeld', 'Tweede ronde gemeld (T+5)', 'E-mailfallback (T+10)', 'Delen voorgesteld (T+15)'];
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
            <b>{hero.name}</b> komt helpen{inc.etaMinutes ? ` — ETA ${inc.etaMinutes} min` : ''}.{' '}
            <a className="text-xs underline" href={`/app/report?type=USER&id=${hero.id}`}>Meld Hero</a>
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
      {waiting && (
        <section className="space-y-2 rounded-lg border bg-white p-4 text-sm">
          <p className="font-semibold">Escalatie</p>
          <ol className="space-y-1">
            {ESCALATION_STEPS.map((st, i) => (
              <li key={st.step} className={inc.escalationStep >= st.step ? 'text-emerald-700' : 'text-slate-400'}>
                {inc.escalationStep >= st.step ? '✓' : '○'} {STEP_LABELS[i]}
              </li>
            ))}
          </ol>
          {demoEnabled() && inc.escalationStep < 4 && (
            <form action={demoFastForward}>
              <input type="hidden" name="incidentId" value={inc.id} />
              <button className="rounded border px-3 py-2">⏩ Demo: ga naar de volgende stap</button>
            </form>
          )}
        </section>
      )}
      {inc.shareSuggestedAt && waiting && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm font-semibold">
          Nog geen Hero onderweg. Deel je oproep voor extra hulp:
        </p>
      )}
      {!done && (
        <section className="space-y-2">
          <h2 className="font-semibold">Deel je oproep voor extra hulp</h2>
          <ShareButtons incidentId={inc.id} path={`/incident/${inc.id}`} text="Recovery nodig. Bekijk details:" />
          <a href={`/incident/${inc.id}`} className="text-sm underline">Bekijk de publieke pagina</a>
        </section>
      )}
      {done && hero && (myReview
        ? <p className="rounded bg-green-50 p-2 text-sm">Je gaf {hero.name} {myReview.rating}★. Bedankt!</p>
        : <ReviewForm incidentId={inc.id} label={`Hoe was de hulp van ${hero.name}?`} />)}
      {inc.status === 'RESOLVED' && (
        <form action={closeIncident}>
          <input type="hidden" name="incidentId" value={inc.id} />
          <button className="w-full rounded bg-slate-800 p-3 text-white">Bevestig opgelost en sluit</button>
        </form>
      )}
    </div>
  );
}
