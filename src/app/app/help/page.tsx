import { getTranslations } from 'next-intl/server';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import HelpForm from '@/components/HelpForm';
import { needsIncidentDisclaimer } from '@/lib/consent';

export default async function Help({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const t = await getTranslations();
  const s = await requireSession();
  const db = await getDb();
  const vs = await db.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('help.title')}</h1>
      {error === 'active' && <p className="rounded bg-red-50 p-3 text-sm text-red-800">{t('help.activeLimit')}</p>}
      {error === 'rate' && <p className="rounded bg-red-50 p-3 text-sm text-red-800">{t('help.rateLimit')}</p>}
      <HelpForm needsDisclaimer={needsIncidentDisclaimer(s.user)} vehicles={vs.map((v) => ({ id: v.id, label: `${v.brand} ${v.model}` }))} />
    </div>
  );
}
