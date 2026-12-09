import { getTranslations } from 'next-intl/server';
import { sql } from 'drizzle-orm';
import { getDb } from '@/lib/db';

type Row = { id: string; name: string; cnt: number; rating: number };

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { period } = await searchParams;
  const t = await getTranslations('leaderboard');
  const month = period === 'month';
  const since = month ? sql`AND i.created_at >= date_trunc('month', now())` : sql``;
  const db = await getDb();
  const heroes = await db.execute<Row>(sql`
    SELECT u.id, COALESCE(u.nickname, split_part(u.name, ' ', 1)) AS name, count(*)::int AS cnt, u.rating
    FROM incidents i JOIN users u ON u.id = i.assigned_hero_id
    WHERE i.status IN ('RESOLVED','CLOSED') AND u.show_in_leaderboard ${since}
    GROUP BY u.id ORDER BY cnt DESC, u.rating DESC LIMIT 10`);
  const unlucky = await db.execute<Row>(sql`
    SELECT u.id, COALESCE(u.nickname, split_part(u.name, ' ', 1)) AS name, count(*)::int AS cnt, u.rating
    FROM incidents i JOIN users u ON u.id = i.owner_id
    WHERE u.show_in_leaderboard ${since}
    GROUP BY u.id ORDER BY cnt DESC LIMIT 10`);

  const List = ({ title, unit, rows }: { title: string; unit: string; rows: Row[] }) => (
    <section className="rounded-lg border bg-white p-4">
      <h2 className="mb-2 font-bold">{title}</h2>
      {rows.length === 0 && <p className="text-sm text-slate-500">{t('nobody')}</p>}
      <ol className="space-y-1">
        {rows.map((r, n) => (
          <li key={r.id} className="flex justify-between">
            <span>{n + 1}. {r.name} {unit === t('recoveries') && r.rating > 0 ? `(${r.rating}★)` : ''}</span>
            <b>{r.cnt} {unit}</b>
          </li>
        ))}
      </ol>
    </section>
  );
  return (
    <div className="space-y-4">
      <div className="flex gap-2 text-sm">
        <a href="/app/leaderboard" className={`rounded border px-3 py-1 ${!month ? 'bg-slate-800 text-white' : ''}`}>{t('always')}</a>
        <a href="/app/leaderboard?period=month" className={`rounded border px-3 py-1 ${month ? 'bg-slate-800 text-white' : ''}`}>{t('month')}</a>
      </div>
      <List title={t('heroes')} unit={t('recoveries')} rows={heroes.rows} />
      <List title={t('unlucky')} unit={t('calls')} rows={unlucky.rows} />
      <p className="text-xs text-slate-500">{t('optOut')}</p>
    </div>
  );
}
