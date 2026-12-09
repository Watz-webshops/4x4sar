import { inArray } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { computeKpis, type KpiIncident } from '@/lib/kpi';

export const dynamic = 'force-dynamic';

const fmtTime = (s: number | null) => {
  if (s === null) return '–';
  if (s < 90) return `${Math.round(s)} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} u`;
};
const fmtPct = (r: number | null) => (r === null ? '–' : `${Math.round(r * 100)}%`);

export default async function KpiPage() {
  const db = await getDb();
  const incs = await db.select().from(schema.incidents);
  // Seeded demo history has no timeline; only real incidents count.
  const real = incs.filter((i) => !i.id.startsWith('seed-'));
  const ids = real.map((i) => i.id);
  const events = ids.length ? await db.select().from(schema.incidentEvents).where(inArray(schema.incidentEvents.incidentId, ids)) : [];
  const responses = ids.length ? await db.select().from(schema.heroResponses).where(inArray(schema.heroResponses.incidentId, ids)) : [];
  const withResponses = new Set(responses.map((r) => r.incidentId));
  const data: KpiIncident[] = real.map((i) => ({
    id: i.id,
    status: i.status,
    hadResponses: withResponses.has(i.id),
    events: events.filter((e) => e.incidentId === i.id).map((e) => ({ type: e.eventType, at: e.createdAt })),
  }));
  const k = computeKpis(data);
  const rows: [string, string, string][] = [
    ['time_to_first_hero', fmtTime(k.time_to_first_hero), 'Mediaan: oproep tot eerste Hero gemeld'],
    ['time_to_first_acceptance', fmtTime(k.time_to_first_acceptance), 'Mediaan: oproep tot eerste acceptatie'],
    ['time_to_arrival', fmtTime(k.time_to_arrival), 'Mediaan: oproep tot Hero ter plaatse'],
    ['time_to_resolution', fmtTime(k.time_to_resolution), 'Mediaan: oproep tot recovery voltooid'],
    ['matching_success_rate', fmtPct(k.matching_success_rate), 'Oproepen met minstens één gematchte Hero'],
    ['share_conversion_rate', fmtPct(k.share_conversion_rate), 'Gedeelde oproepen die alsnog een Hero kregen'],
  ];
  return (
    <main className="mx-auto max-w-2xl space-y-3 p-4">
      <h1 className="text-xl font-bold">KPI&apos;s ({k.incidents} oproepen)</h1>
      <div className="space-y-2">
        {rows.map(([name, value, help]) => (
          <div key={name} className="flex items-center justify-between rounded-lg border bg-white p-3">
            <div><p className="font-mono text-sm">{name}</p><p className="text-xs text-slate-500">{help}</p></div>
            <p className="text-xl font-bold">{value}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
