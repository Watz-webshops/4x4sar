import { getFormatter, getTranslations } from 'next-intl/server';
import { asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { cancelIncident, closeIncident, demoFastForward } from '@/app/actions';
import { processEscalations } from '@/lib/escalate';
import { demoEnabled } from '@/lib/session';
import { ESCALATION_STEPS } from '@/lib/escalation';
import ShareButtons from '@/components/ShareButtons';
import ReviewForm from '@/components/ReviewForm';
import LiveTrack from '@/components/LiveTrack';
import { confirmHelped } from '@/app/actions';
import Avatar from '@/components/Avatar';
import Chat from '@/components/Chat';
import { contactLinks } from '@/lib/contact';
import { decryptPII } from '@/lib/crypto';
import StepStrip from '@/components/StepStrip';
import { anonymizeLocation } from '@/lib/geo';
import { regionName } from '@/lib/region';
import { helperLines, helpersOf } from '@/lib/incident-flow';
import Confetti from '@/components/Confetti';
import { CANCEL_REASONS, isFinished } from '@/lib/status';
import { trackRole } from '@/lib/tracking';

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTranslations();
  const f = await getFormatter();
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
  const cancelled = inc.status === 'CANCELLED';
  const open = inc.status !== 'CLOSED' && !cancelled;
  const [myReview] = await db.select().from(schema.reviews).where(eq(schema.reviews.incidentId, id))
    .then((rs) => rs.filter((r) => r.reviewerId === s.user.id));
  const links = hero?.sharePhone ? contactLinks(decryptPII(hero.phone)) : null;
  const helpers = await helpersOf(id);
  const lines = await helperLines(id);
  const helpersIn = helpers.filter((h) => h.status === 'ACCEPTED').length;
  const helpersAsked = helpers.filter((h) => h.status === 'NOTIFIED').length;
  const anon = anonymizeLocation(inc.vehicleLat, inc.vehicleLng, inc.visibilityRadiusM);
  const shareRegion = regionName(anon.lat, anon.lng) ?? `${anon.lat.toFixed(2)}, ${anon.lng.toFixed(2)}`;
  const done = isFinished(inc.status);
  const waiting = ['OPEN', 'MATCHING'].includes(inc.status);
  return (
    <div className="space-y-4">
      {open && <AutoRefresh seconds={3} />}
      <a href="/app" className="text-sm underline">&larr; {t('common.back')}</a>
      {inc.status === 'RESOLVED' && <Confetti />}
      {done && hero && (
        <div className="animate-pop card bg-gradient-to-br from-moss-100 to-white text-center">
          <p className="text-3xl">🏁🎉</p>
          <p className="text-xl font-extrabold">{t('game.celebrateTitle')}</p>
          <p className="text-sm">{t('game.celebrateOwner', { name: hero.name })}</p>
        </div>
      )}
      <div className="card">
        {!cancelled && <StepStrip status={inc.status} />}
        <p className="mt-3 text-sm text-slate-500">{t('incident.status')}</p>
        <p className="text-2xl font-bold">{t(`status.${inc.status}`)}</p>
        {cancelled && <p className="text-sm">{t('cancel.done')}</p>}
        {waiting && <p className="text-sm">{t('incident.notified', { n: responses.filter((r) => r.status !== 'QUEUED').length })}</p>}
        {waiting && responses.length === 0 && <p className="mt-2 rounded bg-amber-50 p-2 text-sm">{t('incident.nobodyYet')}</p>}
        {hero && !cancelled && (
          <div className="mt-2 flex items-center gap-3 rounded bg-emerald-50 p-2">
            <Avatar file={hero.avatarFile} name={hero.nickname ?? hero.name} className="h-12 w-12 text-lg" />
            <p>{t('incident.comes', { name: hero.name })}{inc.etaMinutes ? ` — ${t('incident.eta', { min: inc.etaMinutes })}` : ''}.{' '}
            <a className="text-xs underline" href={`/app/report?type=USER&id=${hero.id}`}>{t('incident.reportHero')}</a></p>
          </div>
        )}
        {!hero && open && <p className="mt-2 text-sm text-slate-600">{t('incident.waiting')}</p>}
        {(helpersIn > 0 || helpersAsked > 0) && !done && <p className="mt-2 rounded bg-moss-100 p-2 text-sm">🤝 {t('support.ownerStatus', { joined: helpersIn, asked: helpersAsked })}{lines.filter((l) => l.eta).map((l) => <span key={l.name} className="block">{t('support.helperLine', { name: l.name, min: l.eta! })}</span>)}</p>}
      </div>
      {trackRole(s.user.id, inc) && <LiveTrack incidentId={inc.id} role="owner" />}
      {trackRole(s.user.id, inc) && hero && <Chat incidentId={inc.id} role="owner" contact={links && { name: hero.nickname ?? hero.name.split(' ')[0], ...links }} hintShare={!s.user.sharePhone} />}
      <div className="flex gap-2 overflow-x-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photos.map((p) => <img key={p.id} src={`/api/photo/${p.file}`} alt={t('common.photoAlt')} className="h-32 rounded" />)}
      </div>
      <details className="fold">
        <summary>{t('incident.timeline')}</summary>
      <ol className="space-y-1 border-l-2 pl-3 text-sm">
        {events.map((e) => (
          <li key={e.id}>{f.dateTime(e.createdAt, { timeStyle: 'medium' })} — {t.has(`event.${e.eventType}`) ? t(`event.${e.eventType}`) : e.eventType}</li>
        ))}
      </ol>
      </details>
      {waiting && (
        <section className="space-y-2 rounded-lg border bg-white p-4 text-sm">
          <p className="font-semibold">{t('incident.escalation')}</p>
          <ol className="space-y-1">
            {ESCALATION_STEPS.map((st, i) => (
              <li key={st.step} className={inc.escalationStep >= st.step ? 'text-emerald-700' : 'text-slate-400'}>
                {inc.escalationStep >= st.step ? '✓' : '○'} {t(`incident.step${i + 1}`)}
              </li>
            ))}
          </ol>
          {demoEnabled() && inc.escalationStep < 4 && (
            <form action={demoFastForward}>
              <input type="hidden" name="incidentId" value={inc.id} />
              <button className="rounded border px-3 py-2">{t('incident.demoNext')}</button>
            </form>
          )}
        </section>
      )}
      {inc.shareSuggestedAt && waiting && (
        <p className="rounded border border-amber-300 bg-amber-50 p-3 text-sm font-semibold">
          {t('incident.sharePrompt')}
        </p>
      )}
      {waiting && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t('incident.shareTitle')}</h2>
          <a className="block text-sm underline" href={`/app/incident/${inc.id}/share`}>{t('sharePreview.link')}</a>
          <ShareButtons incidentId={inc.id} path={`/incident/${inc.id}`} photo={photos[0] ? `/api/photo/${photos[0].file}` : undefined} text={t('public.shareText', { vehicle: '', region: shareRegion })} />
          <a href={`/incident/${inc.id}`} className="text-sm underline">{t('incident.publicPage')}</a>
        </section>
      )}
      {done && hero && (myReview
        ? <p className="rounded bg-green-50 p-2 text-sm">{t('incident.rated', { name: hero.name, rating: myReview.rating })}</p>
        : <ReviewForm incidentId={inc.id} label={t('incident.reviewQuestion', { name: hero.name })} />)}
      {['ARRIVED', 'RECOVERING'].includes(inc.status) && (
        <form action={confirmHelped} className="dock">
          <input type="hidden" name="incidentId" value={inc.id} />
          <button className="btn-primary">{t('incident.helped')}</button>
        </form>
      )}
      {!done && !cancelled && (
        <details className="fold">
          <summary>{t('cancel.open')}</summary>
          <form action={cancelIncident} className="card space-y-2">
            <input type="hidden" name="incidentId" value={inc.id} />
            <p className="text-sm">{t(hero ? 'cancel.infoHero' : 'cancel.info')}</p>
            {CANCEL_REASONS.map((r, i) => (
              <label key={r} className="flex min-h-11 items-center gap-3"><input type="radio" name="reason" value={r} defaultChecked={i === 0} className="h-5 w-5" /> {t(`cancel.${r}`)}</label>
            ))}
            <button className="btn-secondary">{t('cancel.confirm')}</button>
          </form>
        </details>
      )}
      {inc.status === 'RESOLVED' && (
        <form action={closeIncident}>
          <input type="hidden" name="incidentId" value={inc.id} />
          <button className="w-full rounded bg-slate-800 p-3 text-white">{t('incident.confirmClose')}</button>
        </form>
      )}
    </div>
  );
}
