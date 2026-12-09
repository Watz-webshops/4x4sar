import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import HelpForm from '@/components/HelpForm';
import { needsIncidentDisclaimer } from '@/lib/consent';

export default async function Help({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const s = await requireSession();
  const db = await getDb();
  const vs = await db.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Hulp nodig</h1>
      {error === 'rate' && <p className="rounded bg-red-50 p-3 text-sm text-red-800">Je hebt de daglimiet bereikt (10 oproepen of 50 foto&apos;s per dag). Probeer het morgen opnieuw, of deel je nood via sociale media.</p>}
      <HelpForm needsDisclaimer={needsIncidentDisclaimer(s.user)} vehicles={vs.map((v) => ({ id: v.id, label: `${v.brand} ${v.model}` }))} />
    </div>
  );
}
