import { submitReport } from '@/app/report-actions';
import { TARGET_TYPES } from '@/lib/reports';

const LABEL: Record<string, string> = { USER: 'gebruiker', INCIDENT: 'incident', PHOTO: 'foto' };

export default async function Report({ searchParams }: { searchParams: Promise<{ type?: string; id?: string; done?: string; error?: string }> }) {
  const { type, id, done, error } = await searchParams;
  if (done) {
    return (
      <div className="space-y-3">
        <p className="rounded bg-green-50 p-3">Bedankt, je melding is ontvangen. Een moderator bekijkt ze.</p>
        <a href="/app" className="underline">Terug</a>
      </div>
    );
  }
  const t = TARGET_TYPES.includes(type as (typeof TARGET_TYPES)[number]) ? type! : 'INCIDENT';
  return (
    <form action={submitReport} className="space-y-3 rounded-lg border bg-white p-4">
      <h1 className="text-lg font-bold">Meld een {LABEL[t]}</h1>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      <input type="hidden" name="targetType" value={t} />
      <input type="hidden" name="targetId" value={id ?? ''} />
      <textarea name="reason" required minLength={3} rows={4} placeholder="Wat is er mis? (bv. valse oproep, ongepaste foto)" className="w-full rounded border p-2" />
      <button className="w-full rounded bg-red-600 p-3 text-white">Melding versturen</button>
    </form>
  );
}
