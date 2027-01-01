import { getFormatter, getTranslations } from 'next-intl/server';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { acceptIncident, advanceIncident, declineIncident, withdrawIncident } from '@/app/actions';
import ReviewForm from '@/components/ReviewForm';
import LiveLocation from '@/components/LiveLocation';
import LiveTrack from '@/components/LiveTrack';
import LevelCard from '@/components/LevelCard';
import { loadHeroStats } from '@/lib/gamification-data';
import { trackRole } from '@/lib/tracking';
import { toHeroIncidentView } from '@/lib/views';
import { processEscalations } from '@/lib/escalate';
import { desc } from 'drizzle-orm';

const NEXT_STATES = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'RECOVERING'];

export default async function HeroPage({ searchParams }: { searchParams: Promise<{ share?: string }> }) {
  const { share } = await searchParams;
  const s = await requireSession();
  const t = await getTranslations();
  const f = await getFormatter();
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
      <LevelCard stats={await loadHeroStats(s.user.id)} name={s.user.name} />
      <p className="text-sm">{t('hero.availability')}: <b>{profile ? t(`availability.${profile.availability}`) : t('hero.notAvailable')}</b></p>

      <LiveLocation />

      <h2 className="font-semibold">{t('hero.myInterventions')}</h2>
      {mineActive.length === 0 && <p className="text-slate-500">{t('hero.noneActive')}</p>}
      {await Promise.all(mineActive.map(async (i) => {
        const view = toHeroIncidentView(i, null, s.user.id);
        const loc = view.exactLocation;
        const meet = view.meetingLocation;
        return (
        <div key={i.id} className="space-y-2 rounded-lg border bg-white p-4">
          <p><b>{t(`status.${view.status}`)}</b></p>
          {loc && <p className="text-sm">{t('hero.exactLocation')}: {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}{' '}
            (<a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`}>{t('hero.map')}</a>)</p>}
          {meet && <p className="text-sm">{t('hero.meeting')}: {meet.lat.toFixed(5)}, {meet.lng.toFixed(5)}{' '}
            (<a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${meet.lat}&mlon=${meet.lng}#map=16/${meet.lat}/${meet.lng}`}>{t('hero.map')}</a>)</p>}
          {trackRole(s.user.id, i) && <LiveTrack incidentId={i.id} role="hero" target={loc} autoStart={share === '1'} />}
          {['ASSIGNED', 'EN_ROUTE'].includes(i.status) && (
            <>
              <p className="rounded-lg bg-slate-100 p-3 text-sm">{t('hero.autoHint')}</p>
              <details className="text-sm">
                <summary className="cursor-pointer underline">{t('hero.manual')}</summary>
                <form action={advanceIncident} className="mt-2">
                  <input type="hidden" name="incidentId" value={i.id} />
                  <button className="w-full rounded-xl border-2 p-3">{t(`hero.next.${i.status}`)}</button>
                </form>
              </details>
              <details className="text-sm">
                <summary className="cursor-pointer underline">{t('hero.withdraw')}</summary>
                <form action={withdrawIncident} className="mt-2 space-y-2 rounded-lg border-2 p-3">
                  <input type="hidden" name="incidentId" value={i.id} />
                  <p className="text-slate-600">{t('hero.withdrawInfo')}</p>
                  <select name="reason" className="w-full rounded border p-2" defaultValue="CAR_PROBLEM" aria-label={t('hero.withdrawReason')}>
                    {['CAR_PROBLEM', 'TOO_FAR', 'EMERGENCY', 'OTHER'].map((r) => <option key={r} value={r}>{t(`withdraw.${r}`)}</option>)}
                  </select>
                  <button className="w-full rounded-xl bg-slate-800 p-3 text-white">{t('hero.withdrawConfirm')}</button>
                </form>
              </details>
            </>
          )}
          {['ARRIVED', 'RECOVERING'].includes(i.status) && (
            <form action={advanceIncident}>
              <input type="hidden" name="incidentId" value={i.id} />
              <button className="btn-primary">{t('hero.next.RECOVERING')}</button>
            </form>
          )}
          {i.status === 'ARRIVED' && (
            <form action={advanceIncident} className="text-sm">
              <input type="hidden" name="incidentId" value={i.id} />
              <input type="hidden" name="step" value="start" />
              <button className="underline">{t('hero.next.ARRIVED')}</button>
            </form>
          )}
        </div>
        );
      }))}

      <h2 className="font-semibold">{t('hero.history')}</h2>
      {history.length === 0 && <p className="text-slate-500">{t('hero.noHistory')}</p>}
      {history.map((i) => {
        const mine = myReviews.find((r) => r.incidentId === i.id);
        return mine ? (
          <p key={i.id} className="rounded bg-green-50 p-2 text-sm">{t('hero.finished', { rating: mine.rating })}</p>
        ) : (
          <ReviewForm key={i.id} incidentId={i.id} label={t('hero.reviewAdventurer')} />
        );
      })}

      <h2 className="font-semibold">{t('hero.newCalls')}</h2>
      {calls.length === 0 && <p className="text-slate-500">{t('hero.noCalls')}</p>}
      {await Promise.all(calls.map(async ({ inc, resp }) => {
        const photos = await photosOf(inc.id);
        const veh = await vehicleOf(inc.vehicleId);
        const taken = !!inc.assignedHeroId;
        return (
          <div key={inc.id} className="space-y-2 rounded-lg border bg-white p-4">
            <p className="font-bold">{t('hero.callTitle', { km: resp.distanceKm })}</p>
            <p className="text-sm text-slate-600">{veh ?? t('common.unknownVehicle')} · {t('hero.score', { score: resp.score })}{inc.urgency ? ` · ${t(`urgency.${inc.urgency}`)}` : ''}</p>
            {inc.description && <p className="text-sm">{inc.description}</p>}
            <div className="flex gap-2 overflow-x-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photos.map((p) => <img key={p.id} src={`/api/photo/${p.file}`} alt={t('common.photoAlt')} className="h-28 rounded" />)}
            </div>
            {taken ? (
              <p className="rounded bg-amber-50 p-2 text-sm">{t('hero.alreadyAssigned')}</p>
            ) : (
              <div className="space-y-2">
                <form action={acceptIncident} className="space-y-2">
                  <input type="hidden" name="incidentId" value={inc.id} />
                  <label className="flex items-center gap-2 text-sm">
                    {t('hero.etaAria')}
                    <input name="eta" type="number" min={1} defaultValue={30} className="w-20 rounded border p-2" />
                  </label>
                  {/* Two explicit choices: sharing the position is never implied by a plain accept. */}
                  <button name="share" value="1" className="btn-primary">📡 {t('hero.acceptShare')}</button>
                  <button name="share" value="0" className="w-full rounded-xl border-2 bg-white p-3 font-semibold">{t('hero.accept')}</button>
                  <p className="text-xs text-slate-500">{t('hero.acceptShareInfo')}</p>
                </form>
                <form action={declineIncident}>
                  <input type="hidden" name="incidentId" value={inc.id} />
                  <button className="w-full rounded-xl p-2 text-sm underline">{t('hero.decline')}</button>
                </form>
              </div>
            )}
          </div>
        );
      }))}

      <h2 className="font-semibold">{t('hero.notifLog')}</h2>
      {log.length === 0 && <p className="text-sm text-slate-500">{t('hero.noNotif')}</p>}
      <ul className="space-y-1 text-xs text-slate-600">
        {log.map((n) => (
          <li key={n.id}>{f.dateTime(n.createdAt, { timeStyle: 'medium' })} · <b>{n.channel}</b> {n.status}{n.detail ? ` (${n.detail})` : ''} — {n.title}</li>
        ))}
      </ul>
    </div>
  );
}
