import { getFormatter, getTranslations } from 'next-intl/server';
import { and, eq, inArray, notInArray, or } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { setAvailability, acceptIncident, acceptSupport, advanceIncident, declineIncident, declineSupport, leaveSupport, requestSupport, withdrawIncident } from '@/app/actions';
import { navLinks } from '@/lib/nav';
import { helperLines, helpersOf } from '@/lib/incident-flow';
import { MAX_HELPERS, SUPPORT_NEEDS } from '@/lib/support';
import { reviewable } from '@/lib/reviews';
import LiveLocation from '@/components/LiveLocation';
import LiveTrack from '@/components/LiveTrack';
import Chat from '@/components/Chat';
import { contactLinks } from '@/lib/contact';
import { decryptPII } from '@/lib/crypto';
import StepStrip from '@/components/StepStrip';
import LevelCard from '@/components/LevelCard';
import { loadHeroStats } from '@/lib/gamification-data';
import EtaField from '@/components/EtaField';
import { suggestEta, trackRole } from '@/lib/tracking';
import { toHeroIncidentView } from '@/lib/views';
import { FINISHED, INACTIVE, isInactive, isWaiting } from '@/lib/status';
import { processEscalations } from '@/lib/escalate';
import { desc } from 'drizzle-orm';

export default async function HeroPage({ searchParams }: { searchParams: Promise<{ share?: string; result?: string; support?: string; helpShare?: string }> }) {
  const { share, result, support, helpShare } = await searchParams;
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
    .where(and(eq(I.assignedHeroId, s.user.id), notInArray(I.status, [...INACTIVE])));
  // Calls somebody else took stay visible briefly, so a hero who was still deciding sees why; after that they are noise.
  const shown = calls.filter(({ inc }) => isWaiting(inc.status)
    || (!isInactive(inc.status) && !!inc.assignedAt && Date.now() - inc.assignedAt.getTime() < 10 * 60_000))
    .sort((a, b) => Number(isWaiting(b.inc.status)) - Number(isWaiting(a.inc.status)) || a.resp.distanceKm - b.resp.distanceKm);

  // Extra-hero requests addressed to me, and calls where I already joined as an extra hero.
  const H2 = schema.incidentHelpers;
  const supportCalls = (await db.select({ inc: I, h: H2 }).from(H2).innerJoin(I, eq(H2.incidentId, I.id))
    .where(and(eq(H2.heroId, s.user.id), eq(H2.status, 'NOTIFIED'), inArray(I.status, ['ARRIVED', 'RECOVERING']))));
  const supportOpen = [];
  for (const c of supportCalls) {
    const taken = (await helpersOf(c.inc.id)).filter((x) => x.status === 'ACCEPTED').length;
    if (taken < MAX_HELPERS) supportOpen.push(c);
  }
  const helping = await db.select({ inc: I, h: H2 }).from(H2).innerJoin(I, eq(H2.incidentId, I.id))
    .where(and(eq(H2.heroId, s.user.id), eq(H2.status, 'ACCEPTED'), notInArray(I.status, [...INACTIVE])));

  const helpedIds = (await db.select({ id: H2.incidentId }).from(H2).where(and(eq(H2.heroId, s.user.id), eq(H2.status, 'ACCEPTED')))).map((x) => x.id);
  const history = (await db.select().from(I)
    .where(and(or(eq(I.assignedHeroId, s.user.id), helpedIds.length ? inArray(I.id, helpedIds) : undefined), inArray(I.status, [...FINISHED]))).orderBy(desc(I.createdAt)).limit(5));
  const toReview = await reviewable(s.user.id, history);

  const log = await db.select().from(schema.notifications)
    .where(eq(schema.notifications.userId, s.user.id)).orderBy(desc(schema.notifications.createdAt)).limit(6);

  const busy = mineActive.length > 0 || helping.length > 0;

  /** Number of the adventurer, only on my own running call and only when they switched it on. */
  async function contactOf(ownerId: string) {
    const [o] = await db.select().from(schema.users).where(eq(schema.users.id, ownerId));
    const links = o?.sharePhone ? contactLinks(decryptPII(o.phone)) : null;
    return links && { name: o.nickname ?? o.name.split(' ')[0], ...links };
  }
  async function photosOf(id: string) {
    return db.select().from(P).where(eq(P.incidentId, id));
  }
  async function vehicleOf(vid: string | null) {
    if (!vid) return null;
    const [v] = await db.select().from(V).where(eq(V.id, vid));
    return v ? `${v.brand} ${v.model}${v.weightKg ? ` · ${v.weightKg} kg` : ''}${v.lezAllowed ? ` · ${t('profile.lezShort')}` : ''}` : null;
  }

  return (
    <div className="space-y-5">
      <AutoRefresh seconds={3} />
      {(result === 'TAKEN' || result === 'NOT_NOTIFIED' || result === 'BUSY') && (
        <p role="status" className="rounded-lg border-2 border-trail-500 bg-white p-3 text-sm">{t(`hero.result.${result === 'BUSY' ? 'BUSY' : 'TAKEN'}`)}</p>
      )}
      {mineActive.length > 0 && <h1 className="text-xl font-bold">{t('hero.myInterventions')}</h1>}
      {await Promise.all(mineActive.map(async (i) => {
        const view = toHeroIncidentView(i, null, s.user.id);
        const loc = view.exactLocation;
        const meet = view.meetingLocation;
        return (
        <div key={i.id} className="card space-y-3 border-trail-500">
          <StepStrip status={i.status} />
          <p className="text-2xl font-bold">{t(`status.${view.status}`)}</p>
          <p className="text-sm">🚙 {await vehicleOf(i.vehicleId) ?? t('common.unknownVehicle')}</p>
          {view.description && <p className="text-sm">{view.description}</p>}
          <div className="flex gap-2 overflow-x-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {(await photosOf(i.id)).map((p) => <img key={p.id} src={`/api/photo/${p.file}`} alt={t('common.photoAlt')} className="h-28 rounded" />)}
          </div>
          {loc && <p className="text-sm">{t('hero.exactLocation')}: {loc.lat.toFixed(5)}, {loc.lng.toFixed(5)}{' '}
            (<a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=16/${loc.lat}/${loc.lng}`}>{t('hero.map')}</a>)</p>}
          {meet && <p className="text-sm">{t('hero.meeting')}: {meet.lat.toFixed(5)}, {meet.lng.toFixed(5)}{' '}
            (<a className="underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${meet.lat}&mlon=${meet.lng}#map=16/${meet.lat}/${meet.lng}`}>{t('hero.map')}</a>)</p>}
          {trackRole(s.user.id, i) && <LiveTrack incidentId={i.id} role="hero" target={loc} autoStart={share === '1'} />}
          <Chat incidentId={i.id} role="hero" contact={await contactOf(i.ownerId)} hintShare={!s.user.sharePhone} />
          {['ASSIGNED', 'EN_ROUTE'].includes(i.status) && (
            <>
              <p className="rounded-lg bg-slate-100 p-3 text-sm">{t('hero.autoHint')}</p>
              <details className="fold text-sm">
                <summary>{t('hero.manual')}</summary>
                <form action={advanceIncident} className="mt-2">
                  <input type="hidden" name="incidentId" value={i.id} />
                  <button className="btn-secondary">{t(`hero.next.${i.status}`)}</button>
                </form>
              </details>
              <details className="fold text-sm">
                <summary>{t('hero.withdraw')}</summary>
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
            <form action={advanceIncident} className="dock">
              <input type="hidden" name="incidentId" value={i.id} />
              <button className="btn-primary">{t('hero.next.RECOVERING')}</button>
            </form>
          )}
          {['ARRIVED', 'RECOVERING'].includes(i.status) && await (async () => {
            const hs = await helpersOf(i.id);
            const joined = hs.filter((x) => x.status === 'ACCEPTED').length;
            const asked = hs.filter((x) => x.status === 'NOTIFIED').length;
            const lines = await helperLines(i.id);
            return (
              <div className="space-y-2 text-sm">
                {support && <p className="rounded-lg bg-amber-50 p-2">{t(`support.result.${support}`)}</p>}
                {(joined > 0 || asked > 0) && <p className="rounded-lg bg-moss-100 p-2">🤝 {t('support.status', { joined, asked })}{lines.filter((l) => l.eta).map((l) => <span key={l.name} className="block">{t('support.helperLine', { name: l.name, min: l.eta! })}</span>)}</p>}
                {joined < MAX_HELPERS && asked === 0 && (
                  <details>
                    <summary className="btn-secondary cursor-pointer list-none">🤝 {t('support.ask')}</summary>
                    <form action={requestSupport} className="mt-2 space-y-2 rounded-lg border-2 p-3">
                      <input type="hidden" name="incidentId" value={i.id} />
                      <p className="text-slate-600">{t('support.info', { max: MAX_HELPERS })}</p>
                      <select name="need" defaultValue="HANDS" className="w-full rounded border p-2" aria-label={t('support.needLabel')}>
                        {SUPPORT_NEEDS.map((n) => <option key={n} value={n}>{t(`support.need.${n}`)}</option>)}
                      </select>
                      <p className="text-xs text-slate-500">{t('support.danger')}</p>
                      <button className="btn-primary">{t('support.send')}</button>
                    </form>
                  </details>
                )}
              </div>
            );
          })()}
          {i.status === 'ARRIVED' && (
            <form action={advanceIncident} className="text-sm">
              <input type="hidden" name="incidentId" value={i.id} />
              <input type="hidden" name="step" value="start" />
              <button className="btn-quiet">{t('hero.next.ARRIVED')}</button>
            </form>
          )}
        </div>
        );
      }))}

      {helping.map(({ inc, h }) => {
        const view = toHeroIncidentView(inc, null, s.user.id, true);
        const loc = view.exactLocation;
        return (
          <div key={inc.id} className="card space-y-2 border-moss-500">
            <p className="font-bold">🤝 {t('support.helping')}</p>
            <p className="text-sm">{t(`status.${inc.status}`)}</p>
            {loc && (
              <div className="flex flex-wrap gap-2 text-sm" data-testid="helper-nav">
                {navLinks(loc.lat, loc.lng).map(([name, href]) => (
                  <a key={name} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="rounded border bg-white px-3 py-2">{name}</a>
                ))}
              </div>
            )}
            {h.etaMinutes && <p className="text-sm">{t('support.yourEta', { min: h.etaMinutes })}</p>}
            <LiveTrack incidentId={inc.id} role="helper" target={loc} autoStart={helpShare === inc.id} />
            <Chat incidentId={inc.id} role="hero" />
            <form action={leaveSupport}>
              <input type="hidden" name="incidentId" value={inc.id} />
              <button className="w-full rounded-xl border-2 p-3 text-sm">{t('support.leave')}</button>
            </form>
          </div>
        );
      })}

      {!busy && supportOpen.map(({ inc, h }) => (
        <div key={inc.id} className="card space-y-2 border-trail-500">
          <p className="font-bold">🤝 {t('notify.supportTitle', { km: h.distanceKm })}</p>
          <p className="text-sm">{t(`support.need.${h.need}`)}</p>
          <form action={acceptSupport} className="space-y-2">
            <input type="hidden" name="incidentId" value={inc.id} />
            <EtaField base={suggestEta(h.distanceKm)} />
            <button name="share" value="1" className="btn-primary">📡 {t('support.acceptShare')}</button>
            <button name="share" value="0" className="btn-secondary">{t('support.accept')}</button>
          </form>
          <form action={declineSupport}>
            <input type="hidden" name="incidentId" value={inc.id} />
            <button className="btn-quiet">{t('hero.decline')}</button>
          </form>
        </div>
      ))}

      {!busy && <h1 className="text-xl font-bold">{t('hero.newCalls')}</h1>}
      {!busy && shown.length === 0 && supportOpen.length === 0 && <p className="text-slate-500">{t('hero.noCalls')}</p>}
      {!busy && await Promise.all(shown.map(async ({ inc, resp }) => {
        const photos = await photosOf(inc.id);
        const veh = await vehicleOf(inc.vehicleId);
        const taken = !!inc.assignedHeroId;
        return (
          <div key={inc.id} className="space-y-2 rounded-lg border bg-white p-4">
            <p className="text-xl font-bold">{t('hero.callTitle', { km: resp.distanceKm })}</p>
            <p className="text-sm text-slate-600">{veh ?? t('common.unknownVehicle')}{inc.urgency ? ` · ${t(`urgency.${inc.urgency}`)}` : ''}</p>
            {!taken && <p className="text-sm text-slate-600">{t('hero.waitedFor', { min: Math.max(0, Math.floor((Date.now() - inc.createdAt.getTime()) / 60_000)) })}</p>}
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
                  <EtaField base={suggestEta(resp.distanceKm)} />
                  {/* Two explicit choices: sharing the position is never implied by a plain accept. */}
                  <button name="share" value="1" className="btn-primary">📡 {t('hero.acceptShare')}</button>
                  <button name="share" value="0" className="btn-secondary">{t('hero.accept')}</button>
                  <p className="text-xs text-slate-500">{t('hero.acceptShareInfo')}</p>
                </form>
                <form action={declineIncident}>
                  <input type="hidden" name="incidentId" value={inc.id} />
                  <button className="btn-quiet">{t('hero.decline')}</button>
                </form>
              </div>
            )}
          </div>
        );
      }))}

      <section className="card flex items-center justify-between gap-3" data-testid="availability">
        <div>
          <p className="font-bold"><span aria-hidden>{profile?.availability === 'ONLINE' ? '🟢' : profile?.availability === 'BUSY' ? '🟠' : '⚪'}</span> {profile ? t(`availability.${profile.availability}`) : t('hero.notAvailable')}</p>
          {profile?.availability !== 'BUSY' && <p className="text-sm text-slate-600">{t(profile?.availability === 'ONLINE' ? 'hero.onlineHint' : 'hero.offlineHint')}</p>}
        </div>
        {profile && !(busy && profile.availability === 'BUSY') && (
          <form action={setAvailability}>
            <input type="hidden" name="to" value={profile.availability === 'OFFLINE' || profile.availability === 'BUSY' ? 'ONLINE' : 'OFFLINE'} />
            <button className={profile.availability === 'ONLINE' ? 'btn-secondary px-4' : 'btn-primary px-4'}>{t(profile.availability === 'ONLINE' ? 'hero.goOffline' : 'hero.goOnline')}</button>
          </form>
        )}
      </section>

      <LiveLocation />

      <LevelCard stats={await loadHeroStats(s.user.id)} name={s.user.name} />

      <h2 className="font-semibold">{t('hero.history')}</h2>
      {history.length === 0 && <p className="text-slate-500">{t('hero.noHistory')}</p>}
      {history.map((i) => (
        <a key={i.id} href={`/app/review/${i.id}`} className="card flex min-h-12 items-center justify-between py-3 text-sm">
          <span>{f.dateTime(i.createdAt, { dateStyle: 'short' })}{i.assignedHeroId !== s.user.id && ` · 🤝 ${t('review.extraHero')}`}</span>
          {toReview.has(i.id) ? <b>⭐ {t('review.write')} ›</b> : <span>{t('review.view')} ›</span>}
        </a>
      ))}

      <details className="fold">
      <summary>{t('hero.notifLog')}</summary>
      {log.length === 0 && <p className="text-sm text-slate-500">{t('hero.noNotif')}</p>}
      <ul className="space-y-1 text-xs text-slate-600">
        {log.map((n) => (
          <li key={n.id}>{f.dateTime(n.createdAt, { timeStyle: 'medium' })} · <b>{n.channel}</b> {n.status}{n.detail ? ` (${n.detail})` : ''} — {n.title}</li>
        ))}
      </ul>
      </details>
    </div>
  );
}
