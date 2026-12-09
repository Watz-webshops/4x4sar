import { and, eq, inArray, ne } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { acceptIncident, advanceIncident, declineIncident } from '@/app/actions';
import ReviewForm from '@/components/ReviewForm';
import { toHeroIncidentView } from '@/lib/views';
import { processEscalations } from '@/lib/escalate';
import { desc } from 'drizzle-orm';

const NEXT_LABEL: Record<string, string> = {
  ASSIGNED: 'Ik ben onderweg', EN_ROUTE: 'Ik ben aangekomen', ARRIVED: 'Recovery gestart', RECOVERING: 'Recovery voltooid',
};

export default async function HeroPage() {
  const s = await requireSession();
  await processEscalations();
  const db = await getDb();
  const { incidents: I, heroResponses: R, incidentPhotos: P, vehicles: V, heroProfiles: H } = schema;
  const [profile] = await db.select().from(H).where(eq(H.userId, s.user.id));

  const calls = await db.select({ inc: I, resp: R }).from(R).innerJoin(I, eq(R.incidentId, I.id))
    .where(and(eq(R.heroId, s.user.id), eq(R.status, 'NOTIFIED')));
  const mineActive = await db.select().from(I)
    .where(and(eq(I.assignedHeroId, s.user.id), ne(I.status, 'RESOLVED'), ne(I.status, 'CLOSED')));

  const history = (await db.select().from(I)
    .where(and(eq(I.assignedHeroId, s.user.id), inArray(I.status, ['RESOLVED', 'CLOSED'])))).slice(0, 5);
  const myReviews = await db.select().from(schema.reviews).where(eq(schema.reviews.reviewerId, s.user.id));

  const log = await db.select().from(schema.notifications)
    .where(eq(schema.notifications.userId, s.user.id)).orderBy(desc(schema.notifications.createdAt)).limit(6);

  async function photosOf(id: string) {
    return db.select().from(P).where(eq(P.incidentId, id));
  }
  async function vehicleOf(vid: string | null) {
    if (!vid) return null;
    const [v] = await db.select().from(V).where(eq(V.id, vid));
    return v ? `${v.brand} ${v.model}` : null;
  }

  return (
    <div className="space-y-5">
      <AutoRefresh seconds={3} />
      <p className="text-sm">Beschikbaarheid: <b>{profile?.availability ?? 'n.v.t.'}</b></p>

      <h2 className="font-semibold">Mijn interventies</h2>
      {mineActive.length === 0 && <p className="text-slate-500">Geen actieve interventie.</p>}
      {await Promise.all(mineActive.map(async (i) => {
        const view = toHeroIncidentView(i, null, s.user.id);
        const loc = view.exactLocation;
        return (
        <div key={i.id} className="space-y-2 rounded-lg border bg-white p-4">
          <p><b>{view.status}</b></p>
          {loc && <p className="text-sm">Exacte locatie: {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}{' '}
            (<a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`}>kaart</a>)</p>}
          {NEXT_LABEL[i.status] && (
            <form action={advanceIncident}>
              <input type="hidden" name="incidentId" value={i.id} />
              <button className="w-full rounded bg-emerald-700 p-3 text-white">{NEXT_LABEL[i.status]}</button>
            </form>
          )}
        </div>
        );
      }))}

      <h2 className="font-semibold">Afgeronde interventies</h2>
      {history.length === 0 && <p className="text-slate-500">Nog geen afgeronde interventies.</p>}
      {history.map((i) => {
        const mine = myReviews.find((r) => r.incidentId === i.id);
        return mine ? (
          <p key={i.id} className="rounded bg-green-50 p-2 text-sm">Interventie afgerond. Jouw beoordeling: {mine.rating}★</p>
        ) : (
          <ReviewForm key={i.id} incidentId={i.id} label="Hoe was de avonturier? Geef een beoordeling." />
        );
      })}

      <h2 className="font-semibold">Nieuwe oproepen</h2>
      {calls.length === 0 && <p className="text-slate-500">Geen oproepen in jouw gebied.</p>}
      {await Promise.all(calls.map(async ({ inc, resp }) => {
        const photos = await photosOf(inc.id);
        const veh = await vehicleOf(inc.vehicleId);
        const taken = !!inc.assignedHeroId;
        return (
          <div key={inc.id} className="space-y-2 rounded-lg border bg-white p-4">
            <p className="font-bold">Recovery nodig op {resp.distanceKm} km</p>
            <p className="text-sm text-slate-600">{veh ?? 'Voertuig onbekend'} · score {resp.score}{inc.urgency ? ` · ${inc.urgency}` : ''}</p>
            {inc.description && <p className="text-sm">{inc.description}</p>}
            <div className="flex gap-2 overflow-x-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photos.map((p) => <img key={p.id} src={`/api/photo/${p.file}`} alt="Foto" className="h-28 rounded" />)}
            </div>
            {taken ? (
              <p className="rounded bg-amber-50 p-2 text-sm">Deze hulpvraag werd reeds toegewezen.</p>
            ) : (
              <div className="flex gap-2">
                <form action={acceptIncident} className="flex flex-1 gap-2">
                  <input type="hidden" name="incidentId" value={inc.id} />
                  <input name="eta" type="number" min={1} defaultValue={30} className="w-20 rounded border p-2" aria-label="ETA in minuten" />
                  <button className="flex-1 rounded bg-emerald-700 p-3 text-white">Accepteren</button>
                </form>
                <form action={declineIncident}>
                  <input type="hidden" name="incidentId" value={inc.id} />
                  <button className="rounded border p-3">Weigeren</button>
                </form>
              </div>
            )}
          </div>
        );
      }))}

      <h2 className="font-semibold">Meldingenlog</h2>
      {log.length === 0 && <p className="text-sm text-slate-500">Nog geen meldingen.</p>}
      <ul className="space-y-1 text-xs text-slate-600">
        {log.map((n) => (
          <li key={n.id}>{n.createdAt.toLocaleTimeString('nl-BE')} · <b>{n.channel}</b> {n.status}{n.detail ? ` (${n.detail})` : ''} — {n.title}</li>
        ))}
      </ul>
    </div>
  );
}
