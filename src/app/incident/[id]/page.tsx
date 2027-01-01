import { getFormatter, getTranslations } from 'next-intl/server';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { isInactive, isWaiting } from '@/lib/status';
import { toPublicIncidentView } from '@/lib/views';
import ShareButtons from '@/components/ShareButtons';
import AutoRefresh from '@/components/AutoRefresh';

export const dynamic = 'force-dynamic';

async function load(id: string) {
  const db = await getDb();
  const [inc] = await db.select().from(schema.incidents).where(eq(schema.incidents.id, id));
  if (!inc) return null;
  const [veh] = inc.vehicleId ? await db.select().from(schema.vehicles).where(eq(schema.vehicles.id, inc.vehicleId)) : [];
  const photos = await db.select().from(schema.incidentPhotos).where(eq(schema.incidentPhotos.incidentId, id));
  const events = await db.select().from(schema.incidentEvents)
    .where(eq(schema.incidentEvents.incidentId, id)).orderBy(asc(schema.incidentEvents.createdAt));
  return toPublicIncidentView(inc, veh ?? null, photos, events);
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const v = await load(id);
  const t = await getTranslations('public');
  if (!v) return { title: t('notFound') };
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const tt = await getTranslations();
  const title = t('ogTitle', { vehicle: v.vehicleType ? `: ${v.vehicleType}` : '', status: tt(`status.${v.status}`) });
  const description = `${v.region ? `📍 ${v.region} · ` : ''}${t('ogDescription')}`;
  return {
    metadataBase: new URL(origin),
    title,
    description,
    openGraph: { title, description, type: 'website', siteName: 'Recovery Heroes', images: v.photos[0] ? [v.photos[0]] : [] },
    twitter: { card: v.photos[0] ? 'summary_large_image' : 'summary', title, description, images: v.photos[0] ? [v.photos[0]] : [] },
  };
}

export default async function PublicIncident({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await load(id);
  if (!v) notFound();
  const t = await getTranslations();
  const f = await getFormatter();
  const active = !isInactive(v.status);
  const pad = (v.map.radiusM * 3) / 111_320;
  const bbox = `${v.map.lng - pad * 1.5},${v.map.lat - pad},${v.map.lng + pad * 1.5},${v.map.lat + pad}`;
  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      {active && <AutoRefresh seconds={10} />}
      <h1 className="text-2xl font-bold">{t('public.title')}</h1>
      <div className="rounded-lg border bg-white p-4">
        <p className="text-sm text-slate-500">{t('incident.status')}</p>
        <p className="text-xl font-bold">{t(`status.${v.status}`)}</p>
        <p className="text-sm">{v.vehicleType ?? t('common.unknownVehicle')}</p>
        <p className="text-sm font-semibold">📍 {v.region ?? t('public.regionUnknown')}</p>
        <p className="text-sm text-slate-600">{t('public.region', { lat: v.map.lat.toFixed(3), lng: v.map.lng.toFixed(3), radius: v.map.radiusM })}</p>
      </div>
      <iframe
        title={t('public.mapTitle')}
        className="h-48 w-full rounded-lg border"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${v.map.lat},${v.map.lng}`}
      />
      <div className="flex gap-2 overflow-x-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.photos.map((p) => <img key={p} src={p} alt={t('public.photoAlt')} className="h-32 rounded" />)}
      </div>
      <ol className="space-y-1 border-l-2 pl-3 text-sm">
        {v.timeline.map((e, i) => (
          <li key={i}>{f.dateTime(new Date(e.at), { timeStyle: 'medium' })} — {t.has(`event.${e.type}`) ? t(`event.${e.type}`) : e.type}</li>
        ))}
      </ol>
      {isWaiting(v.status) && (
        <a href="/app/hero" className="block rounded-lg bg-emerald-700 p-4 text-center text-lg font-bold text-white">{t('public.cta')}</a>
      )}
      <p className="text-sm"><a className="underline" href={`/app/report?type=INCIDENT&id=${v.id}`}>{t('public.reportIncident')}</a>
        {v.photos.length > 0 && <> · <a className="underline" href={`/app/report?type=PHOTO&id=${v.photos[0].split('/').pop()}`}>{t('public.reportPhoto')}</a></>}</p>
      {active && <h2 className="font-semibold">{t('public.share')}</h2>}
      {active && <ShareButtons incidentId={v.id} path={`/incident/${v.id}`} photo={v.photos[0]} text={t('public.shareText', { vehicle: v.vehicleType ? `: ${v.vehicleType}` : '', region: v.region ?? `${v.map.lat.toFixed(2)}, ${v.map.lng.toFixed(2)}` })} />}
    </main>
  );
}
