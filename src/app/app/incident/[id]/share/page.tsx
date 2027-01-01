import { asc, eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import { toPublicIncidentView } from '@/lib/views';
import { buildShareMessage } from '@/lib/share';
import ShareButtons from '@/components/ShareButtons';

export const dynamic = 'force-dynamic';

/** Shows what a shared call looks like on social media: the message text and the link card, without sending anything. */
export default async function SharePreview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  const t = await getTranslations();
  const db = await getDb();
  const [inc] = await db.select().from(schema.incidents).where(eq(schema.incidents.id, id));
  if (!inc || inc.ownerId !== s.user.id) notFound();
  const [veh] = inc.vehicleId ? await db.select().from(schema.vehicles).where(eq(schema.vehicles.id, inc.vehicleId)) : [];
  const photos = await db.select().from(schema.incidentPhotos).where(eq(schema.incidentPhotos.incidentId, id));
  const events = await db.select().from(schema.incidentEvents).where(eq(schema.incidentEvents.incidentId, id)).orderBy(asc(schema.incidentEvents.createdAt));
  const v = toPublicIncidentView(inc, veh ?? null, photos, events);

  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const vehicle = v.vehicleType ? `: ${v.vehicleType}` : '';
  const text = t('public.shareText', { vehicle, region: v.region ?? `${v.map.lat.toFixed(2)}, ${v.map.lng.toFixed(2)}` });
  const url = `${origin}/incident/${v.id}`;
  const message = buildShareMessage(text, url, t('share.app'), `${origin}/`);
  const ogTitle = t('public.ogTitle', { vehicle, status: t(`status.${v.status}`) });
  const ogDescription = `${v.region ? `📍 ${v.region} · ` : ''}${t('public.ogDescription')}`;
  const host = new URL(origin).host;

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">{t('sharePreview.title')}</h1>
      <p className="text-sm text-slate-600">{t('sharePreview.intro')}</p>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('sharePreview.message')}</h2>
        <div className="rounded-2xl rounded-tr-sm bg-[#d9fdd3] p-3 text-sm shadow" data-testid="preview-message">
          <p className="whitespace-pre-line break-words">{message}</p>
        </div>
        <p className="text-xs text-slate-500">{t('sharePreview.messageNote')}</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('sharePreview.card')}</h2>
        <div className="overflow-hidden rounded-lg border bg-white shadow" data-testid="preview-card">
          {v.photos[0]
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={v.photos[0]} alt="" className="h-44 w-full object-cover" />
            : <div className="flex h-44 items-center justify-center bg-slate-100 text-sm text-slate-500">{t('sharePreview.noPhoto')}</div>}
          <div className="space-y-1 bg-slate-50 p-3">
            <p className="text-xs uppercase text-slate-500">{host}</p>
            <p className="font-semibold">{ogTitle}</p>
            <p className="text-sm text-slate-600">{ogDescription}</p>
          </div>
        </div>
        <p className="text-xs text-slate-500">{t('sharePreview.cardNote')}</p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('sharePreview.privacy')}</h2>
        <ul className="list-disc pl-5 text-sm">
          <li>{t('sharePreview.p1', { radius: v.map.radiusM })}</li>
          <li>{t('sharePreview.p2')}</li>
        </ul>
      </section>

      <ShareButtons incidentId={inc.id} path={`/incident/${v.id}`} photo={v.photos[0]} text={text} />
      <a className="block text-sm underline" href={`/app/incident/${id}`}>{t('sharePreview.back')}</a>
    </div>
  );
}
