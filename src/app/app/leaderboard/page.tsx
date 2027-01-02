import { getTranslations } from 'next-intl/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';
import Avatar from '@/components/Avatar';
import { adventurerTitle } from '@/lib/gamification';

type Row = { id: string; name: string; cnt: number; rating: number; avatar: string | null };

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams;
  const t = await getTranslations('leaderboard');
  const g = await getTranslations('game');
  const gt = await getTranslations('title');
  const month = period === 'month';
  const since = month ? sql`AND i.created_at >= date_trunc('month', now())` : sql``;
  // Shown as on the profile (plain average of visible reviews); the order uses the weighted rating.
  const rating = sql`COALESCE((SELECT round(avg(r.rating), 1)::float FROM reviews r WHERE r.target_id = u.id AND r.published_at IS NOT NULL AND r.removed_at IS NULL), 0) AS rating`;
  const db = await getDb();
  const heroes = await db.execute<Row>(sql`
    SELECT u.id, COALESCE(u.nickname, split_part(u.name, ' ', 1)) AS name, count(*)::int AS cnt, ${rating}, u.avatar_file AS avatar
    FROM incidents i JOIN users u ON u.id = i.assigned_hero_id
    WHERE i.status IN ('RESOLVED','CLOSED') AND u.show_in_leaderboard ${since}
    GROUP BY u.id ORDER BY cnt DESC, u.rating DESC LIMIT 10`);
  const unlucky = await db.execute<Row>(sql`
    SELECT u.id, COALESCE(u.nickname, split_part(u.name, ' ', 1)) AS name, count(*)::int AS cnt, ${rating}, u.avatar_file AS avatar
    FROM incidents i JOIN users u ON u.id = i.owner_id
    WHERE i.status <> 'CANCELLED' AND u.show_in_leaderboard ${since}
    GROUP BY u.id ORDER BY cnt DESC LIMIT 10`);

  const medal = ['🥇', '🥈', '🥉'];
  const List = ({ title, unit, rows, heroes: isHero }: { title: string; unit: string; rows: Row[]; heroes: boolean }) => {
    const podium = rows.slice(0, 3);
    const order = podium.length === 3 ? [1, 0, 2] : podium.map((_, i) => i); // 2nd, 1st, 3rd
    const height = ['h-24', 'h-16', 'h-12'];
    return (
      <section className="card space-y-3">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {rows.length === 0 && <p className="text-sm text-slate-500">{t('nobody')}</p>}
        {podium.length > 0 && (
          <div className="flex items-end justify-center gap-2" aria-label={g('podium')}>
            {order.map((i) => (
              <div key={podium[i].id} className="flex w-1/3 flex-col items-center text-center">
                <span className="animate-pop text-2xl">{medal[i]}</span>
                <Avatar file={podium[i].avatar} name={podium[i].name} className="h-12 w-12 text-lg" />
                <a href={`/app/user/${podium[i].id}`} className="w-full truncate text-sm font-bold underline">{podium[i].name}</a>
                <span className="text-xs text-slate-500">{podium[i].cnt} {unit}</span>
                <div className={`mt-1 w-full rounded-t-xl ${height[i]} ${i === 0 ? 'bg-trail-500' : i === 1 ? 'bg-slate-300' : 'bg-trail-400/60'}`} />
              </div>
            ))}
          </div>
        )}
        <ol className="space-y-1">
          {rows.slice(3).map((r, n) => (
            <li key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
              <span className="flex min-w-0 items-center gap-2">{n + 4}. <Avatar file={r.avatar} name={r.name} /> <span><a className="underline" href={`/app/user/${r.id}`}>{r.name}</a> {isHero && r.rating > 0 ? `(${r.rating}★)` : ''}{!isHero && adventurerTitle(r.cnt) > 0 ? ` · ${gt(`${adventurerTitle(r.cnt)}`)}` : ''}</span></span>
              <b>{r.cnt} {unit}</b>
            </li>
          ))}
        </ol>
        {!isHero && podium[0] && adventurerTitle(podium[0].cnt) > 0 && (
          <p className="text-center text-xs text-slate-500">🏷️ {podium[0].name}: <b>{gt(`${adventurerTitle(podium[0].cnt)}`)}</b></p>
        )}
      </section>
    );
  };
  return (
    <div className="space-y-4">
      <div className="flex gap-2 text-sm">
        <a href="/app/leaderboard" className={`rounded border px-3 py-1 ${!month ? 'bg-slate-800 text-white' : ''}`}>{t('always')}</a>
        <a href="/app/leaderboard?period=month" className={`rounded border px-3 py-1 ${month ? 'bg-slate-800 text-white' : ''}`}>{t('month')}</a>
      </div>
      <List title={t('heroes')} unit={t('recoveries')} rows={heroes.rows} heroes />
      <List title={t('unlucky')} unit={t('calls')} rows={unlucky.rows} heroes={false} />
      <p className="text-xs text-slate-500">{t('optOut')}</p>
    </div>
  );
}
