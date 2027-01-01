import { getFormatter, getTranslations } from 'next-intl/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { processEscalations } from '@/lib/escalate';
import { adventurerTitle } from '@/lib/gamification';

export default async function Dashboard() {
  const s = await requireSession();
  if (s.view === 'hero') redirect('/app/hero');
  await processEscalations();
  const t = await getTranslations();
  const f = await getFormatter();
  const db = await getDb();
  const mine = await db.select().from(schema.incidents)
    .where(eq(schema.incidents.ownerId, s.user.id)).orderBy(desc(schema.incidents.createdAt));
  const title = adventurerTitle(mine.length);
  const cars = await db.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <div className="space-y-4">
      <AutoRefresh seconds={5} />
      <a href="/app/help" className="animate-ring block rounded-xl border-b-4 border-sos-700 bg-sos-600 px-4 py-9 text-center text-2xl font-extrabold text-white shadow-card active:translate-y-px">
        🆘 {t('dashboard.needHelp')}
      </a>
      <a href="/app/profile#vehicles" data-testid="my-cars" className="card flex min-h-12 items-center justify-between py-3 text-sm">
        <span>🚙 <b>{t('profile.vehicles')}</b></span>
        <span className="text-slate-500">{cars.length ? cars.map((c) => `${c.brand} ${c.model}`).join(', ') : t('profile.addFirst')} ›</span>
      </a>
      {title > 0 && (
        <p className="card flex items-center justify-between py-3 text-sm">
          <span>🏷️ <b>{t(`title.${title}`)}</b></span><span className="text-slate-500">{t('game.calls', { n: mine.length })}</span>
        </p>
      )}
      <h2 className="font-semibold">{t('dashboard.myCalls')}</h2>
      {mine.length === 0 && <p className="text-slate-500">{t('dashboard.none')}</p>}
      <ul className="space-y-2">
        {mine.map((i) => (
          <li key={i.id}>
            <a href={`/app/incident/${i.id}`} className="card flex justify-between py-3">
              <span>{f.dateTime(i.createdAt, { dateStyle: 'short', timeStyle: 'short' })}</span><b>{t(`status.${i.status}`)}</b>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
