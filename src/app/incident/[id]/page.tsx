import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { asc, eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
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
  if (!v) return { title: 'Incident niet gevonden' };
  const h = await headers();
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`;
  const title = `Recovery nodig${v.vehicleType ? `: ${v.vehicleType}` : ''} (${v.status})`;
  const description = 'Een 4x4-rijder zit vast en zoekt hulp. Kan jij helpen? Recovery Heroes.';
  return {
    metadataBase: new URL(origin),
    title,
    description,
    openGraph: { title, description, type: 'website', images: v.photos[0] ? [v.photos[0]] : [] },
  };
}

export default async function PublicIncident({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await load(id);
  if (!v) notFound();
  const active = !['RESOLVED', 'CLOSED'].includes(v.status);
  const pad = (v.map.radiusM * 3) / 111_320;
  const bbox = `${v.map.lng - pad * 1.5},${v.map.lat - pad},${v.map.lng + pad * 1.5},${v.map.lat + pad}`;
  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      {active && <AutoRefresh seconds={10} />}
      <h1 className="text-2xl font-bold">Recovery nodig</h1>
      <div className="rounded-lg border bg-white p-4">
        <p className="text-sm text-slate-500">Status</p>
        <p className="text-xl font-bold">{v.status}</p>
        <p className="text-sm">{v.vehicleType ?? 'Voertuig onbekend'}</p>
        <p className="text-sm text-slate-600">{v.region}</p>
      </div>
      <iframe
        title="Geanonimiseerde locatie"
        className="h-48 w-full rounded-lg border"
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${v.map.lat},${v.map.lng}`}
      />
      <div className="flex gap-2 overflow-x-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.photos.map((p) => <img key={p} src={p} alt="Foto van het incident" className="h-32 rounded" />)}
      </div>
      <ol className="space-y-1 border-l-2 pl-3 text-sm">
        {v.timeline.map((e, i) => (
          <li key={i}>{new Date(e.at).toLocaleTimeString('nl-BE')} — {e.type}</li>
        ))}
      </ol>
      {active && (
        <a href="/app/hero" className="block rounded-lg bg-emerald-700 p-4 text-center text-lg font-bold text-white">IK KAN HELPEN</a>
      )}
      <p className="text-sm"><a className="underline" href={`/app/report?type=INCIDENT&id=${v.id}`}>Meld dit incident</a>
        {v.photos.length > 0 && <> · <a className="underline" href={`/app/report?type=PHOTO&id=${v.photos[0].split('/').pop()}`}>Meld een foto</a></>}</p>
      <h2 className="font-semibold">Deel deze oproep</h2>
      <ShareButtons incidentId={v.id} path={`/incident/${v.id}`} text={`Recovery nodig${v.vehicleType ? `: ${v.vehicleType}` : ''}. Bekijk details:`} />
    </main>
  );
}
