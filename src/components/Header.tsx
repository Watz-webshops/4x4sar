import type { Session } from '@/lib/session';

export default function Header({ s }: { s: Session }) {
  return (
    <header className="flex items-center justify-between gap-2 border-b bg-white px-4 py-3 text-sm">
      <a href="/app" className="font-bold">Recovery Heroes</a>
      <div className="flex items-center gap-2">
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
