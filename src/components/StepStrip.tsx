import { getTranslations } from 'next-intl/server';
import { STEPS, stepIndex } from '@/lib/gamification';

const ICON: Record<string, string> = { OPEN: '📣', ASSIGNED: '🦸', EN_ROUTE: '🚙', ARRIVED: '📍', RECOVERING: '🪝', RESOLVED: '🏁' };

/** Progress strip of a call: done steps are green, the current one pulses. */
export default async function StepStrip({ status }: { status: string }) {
  const t = await getTranslations('game.step');
  const cur = stepIndex(status);
  return (
    <ol className="flex items-start justify-between gap-1" aria-label="progress">
      {STEPS.map((s, i) => {
        const finished = status === 'RESOLVED' || status === 'CLOSED';
        const done = i < cur || finished;
        const now = i === cur && !finished;
        return (
          <li key={s} className="flex w-full min-w-0 flex-col items-center gap-1 text-center">
            <span className={`flex h-9 w-9 items-center justify-center rounded-full text-lg ${
              done ? 'bg-moss-500 text-white' : now ? 'animate-ring bg-trail-500 text-white' : 'bg-slate-100 opacity-60'}`}>
              {done ? '✓' : ICON[s]}
            </span>
            <span className={`text-[10px] leading-tight ${now ? 'font-bold' : 'text-slate-500'}`}>{t(s)}</span>
          </li>
        );
      })}
    </ol>
  );
}
