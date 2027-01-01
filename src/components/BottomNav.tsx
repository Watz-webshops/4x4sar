'use client';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const TABS = [
  { href: '/app', icon: '🏠', key: 'home' },
  { href: '/app/leaderboard', icon: '🏆', key: 'leaderboard' },
  { href: '/app/profile', icon: '👤', key: 'profile' },
] as const;

export default function BottomNav() {
  const t = useTranslations('header');
  const path = usePathname();
  const active = path.startsWith('/app/profile') ? '/app/profile' : path.startsWith('/app/leaderboard') ? '/app/leaderboard' : '/app';
  return (
    <nav aria-label={t('nav')} className="fixed inset-x-0 bottom-0 z-20 border-t-2 bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md">
        {TABS.map((x) => (
          <li key={x.href} className="flex-1">
            <a href={x.href} aria-current={active === x.href ? 'page' : undefined}
              className={`flex min-h-14 flex-col items-center justify-center text-xs ${active === x.href ? 'font-bold text-trail-600' : 'text-slate-600'}`}>
              <span aria-hidden className="text-xl leading-6">{x.icon}</span>{t(x.key)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
