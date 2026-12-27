import { getTranslations } from 'next-intl/server';
import { heroBadges, heroXp, levelFor, type HeroStats } from '@/lib/gamification';

export const BADGE_ICON: Record<string, string> = { first: '🥇', ten: '🔟', night: '🌙', fast: '⚡', winch: '🪝', star: '⭐' };
const LEVEL_ICON = ['🌱', '🧭', '🪝', '🛡️', '👑'];

/** Level, XP bar and badge shelf of a hero. Locked badges stay visible (greyed) so there is something to chase. */
export default async function LevelCard({ stats, name }: { stats: HeroStats; name: string }) {
  const t = await getTranslations();
  const xp = heroXp(stats);
  const lv = levelFor(xp);
  const badges = heroBadges(stats);
  return (
    <section className="card space-y-3 bg-gradient-to-br from-slate-800 to-slate-700 text-white" aria-label={t('game.badges')}>
      <div className="flex items-center gap-3">
        <div className="animate-pop flex h-14 w-14 items-center justify-center rounded-full bg-trail-500 text-3xl shadow-card">{LEVEL_ICON[lv.level - 1]}</div>
        <div className="min-w-0 flex-1">
          <p className="text-xs uppercase tracking-wide text-slate-300">{t('game.level', { n: lv.level })} · {name}</p>
          <p className="text-xl font-extrabold">{t(`game.level${lv.level}`)}</p>
          <p className="text-xs text-slate-300">{t('game.xp', { xp })} · {t('game.stats', { n: stats.resolved })}</p>
        </div>
      </div>
      <div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-900/60" role="progressbar" aria-valuenow={Math.round(lv.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full animate-fill rounded-full bg-gradient-to-r from-trail-400 to-yellow-300" style={{ width: `${Math.round(lv.progress * 100)}%` }} />
        </div>
        <p className="mt-1 text-xs text-slate-300">
          {lv.xpForLevel === null ? t('game.maxLevel') : t('game.toNext', { n: lv.xpForLevel - lv.xpIntoLevel })}
        </p>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {badges.map((b) => (
          <li key={b.id} title={t(`badge.${b.id}_d`)}
            className={`rounded-xl p-2 text-center text-xs ${b.earned ? 'bg-white/15' : 'bg-black/20 opacity-50 grayscale'}`}>
            <div className="text-2xl">{BADGE_ICON[b.id]}</div>
            <div className="font-semibold">{t(`badge.${b.id}`)}</div>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-slate-400">{t('game.howXp')}</p>
    </section>
  );
}
