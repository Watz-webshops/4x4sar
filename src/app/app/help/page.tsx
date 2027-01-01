import { getTranslations } from 'next-intl/server';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { demoEnabled, requireSession } from '@/lib/session';
import HelpForm from '@/components/HelpForm';
import { needsIncidentDisclaimer } from '@/lib/consent';

export default async function Help() {
  const t = await getTranslations();
  const s = await requireSession();
  const db = await getDb();
  const vs = await db.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{t('help.title')}</h1>
      <p className="rounded-lg border-2 border-sos-600 bg-white p-3 text-sm">{t('help.emergency')} <a href="tel:112" className="font-bold text-sos-600 underline">{t('help.call112')}</a></p>
      <HelpForm allowTest={demoEnabled()} needsDisclaimer={needsIncidentDisclaimer(s.user)} vehicles={vs.map((v) => ({ id: v.id, label: `${v.brand} ${v.model}` }))} />
    </div>
  );
}
