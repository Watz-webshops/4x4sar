import type { Session } from '@/lib/session';
import PushToggle from './PushToggle';
import { pushConfigured } from '@/lib/notify';

export default function Header({ s }: { s: Session }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b bg-white px-4 py-3 text-sm">
      <nav className="flex items-center gap-3">
        <a href="/app" className="font-bold">Recovery Heroes</a>
        <a href="/app/profile" className="underline">Profiel</a>
        <a href="/app/leaderboard" className="underline">Ranglijst</a>
        {s.user.isAdmin && <a href="/admin/reports" className="underline">Moderatie</a>}
      </nav>
      <div className="flex items-center gap-2">
        {pushConfigured() && <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} />}
        <span>{s.user.name} ({s.view === 'hero' ? 'Hero' : 'Avonturier'})</span>
        {s.roles.length > 1 && (
          <a href={`/api/switch?to=${s.view === 'hero' ? 'adventurer' : 'hero'}`} className="rounded border px-2 py-1">
            Wissel naar {s.view === 'hero' ? 'Avonturier' : 'Hero'}
          </a>
        )}
        <a href="/api/switch?to=logout" className="rounded border px-2 py-1">Uit</a>
      </div>
    </header>
  );
}
