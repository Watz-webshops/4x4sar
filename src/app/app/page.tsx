import { getFormatter, getTranslations } from 'next-intl/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import AutoRefresh from '@/components/AutoRefresh';
import { processEscalations } from '@/lib/escalate';
import { reviewable } from '@/lib/reviews';
import { unreadCount } from '@/lib/chat';
import { isInactive } from '@/lib/status';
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
  const real = mine.filter((i) => i.status !== 'CANCELLED').length;
  const active = mine.filter((i) => !isInactive(i.status));
  const unread = new Map(await Promise.all(active.map(async (i) => [i.id, await unreadCount(s.user.id, i.id)] as const)));
  const toReview = await reviewable(s.user.id, mine);
  const title = adventurerTitle(real);
  const cars = await db.select().from(schema.vehicles).where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <div className="space-y-4">
      <AutoRefresh seconds={5} />
      {active.map((i) => (
        <a key={i.id} href={`/app/incident/${i.id}`} data-testid="active-call" className="card flex items-center justify-between border-trail-500">
          <span><b className="block text-lg">{t(`status.${i.status}`)}</b><span className="text-sm">{t('dashboard.openCall')}</span>{!!unread.get(i.id) && <b className="block text-sm text-trail-600">💬 {t('chat.unread', { n: unread.get(i.id)! })}</b>}</span><span aria-hidden className="text-2xl">›</span>
        </a>
      ))}
      <a href="/app/help" className="animate-ring block rounded-xl border-b-4 border-sos-700 bg-sos-600 px-4 py-9 text-center text-2xl font-extrabold text-white shadow-card active:translate-y-px">
        🆘 {t('dashboard.needHelp')}
      </a>
      <a href="/app/profile#vehicles" data-testid="my-cars" className="card flex min-h-12 items-center justify-between py-3 text-sm">
        <span>🚙 <b>{t('profile.vehicles')}</b></span>
        <span className="text-slate-500">{cars.length ? cars.map((c) => `${c.brand} ${c.model}`).join(', ') : t('profile.addFirst')} ›</span>
      </a>
      {title > 0 && (
        <p className="card flex items-center justify-between py-3 text-sm">
          <span>🏷️ <b>{t(`title.${title}`)}</b></span><span className="text-slate-500">{t('game.calls', { n: real })}</span>
        </p>
      )}
      <h2 className="font-semibold">{t('dashboard.myCalls')}</h2>
      {mine.length === active.length && <p className="text-slate-500">{t('dashboard.none')}</p>}
      <ul className="space-y-2">
        {mine.filter((i) => isInactive(i.status)).map((i) => (
          <li key={i.id}>
            <a href={`/app/incident/${i.id}`} className="card flex justify-between py-3">
              <span>{f.dateTime(i.createdAt, { dateStyle: 'short', timeStyle: 'short' })}</span><b>{toReview.has(i.id) ? `⭐ ${t('review.write')}` : t(`status.${i.status}`)}</b>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
