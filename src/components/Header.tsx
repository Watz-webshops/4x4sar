import { getTranslations } from 'next-intl/server';
import type { Session } from '@/lib/session';
import PushToggle from './PushToggle';
import { pushConfigured } from '@/lib/notify';

export default async function Header({ s }: { s: Session }) {
  const t = await getTranslations();
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-trail-500 bg-slate-800 px-4 py-3 text-sm text-white">
      <nav className="flex items-center gap-3">
        <a href="/app" className="text-base font-extrabold">🛟 {t('common.appName')}</a>
        <a href="/app/profile" className="underline">{t('header.profile')}</a>
        <a href="/app/leaderboard" className="underline">{t('header.leaderboard')}</a>
        {s.user.isAdmin && <a href="/admin/reports" className="underline">{t('header.moderation')}</a>}
      </nav>
      <div className="flex items-center gap-2">
        {pushConfigured() && <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} />}
        <span>{s.user.name} ({t(`role.${s.view}`)})</span>
        {s.roles.length > 1 && (
          <a href={`/api/switch?to=${s.view === 'hero' ? 'adventurer' : 'hero'}`} className="rounded-lg border border-slate-500 px-2 py-1">
            {t('header.switchTo', { role: t(`role.${s.view === 'hero' ? 'adventurer' : 'hero'}`) })}
          </a>
        )}
        <a href="/api/switch?to=logout" className="rounded-lg border border-slate-500 px-2 py-1">{t('header.logout')}</a>
      </div>
    </header>
  );
}
