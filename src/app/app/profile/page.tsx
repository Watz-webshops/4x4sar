import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import { addVehicle, deleteVehicle, saveHeroProfile, saveProfile } from '@/app/profile-actions';
import { sendPhoneCode, verifyPhoneCode } from '@/app/auth-actions';
import { deleteAccount } from '@/app/gdpr-actions';
import { AVAILABILITY_LABELS, EQUIPMENT_LABELS, EXPERIENCE_LABELS, RADIUS_OPTIONS } from '@/lib/labels';
import HomeLocation from '@/components/HomeLocation';

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; code?: string; delete?: string }> }) {
  const { saved, code, delete: del } = await searchParams;
  const s = await requireSession();
  const db = await getDb();
  const vs = await db.select().from(schema.vehicles)
    .where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  const [hp] = await db.select().from(schema.heroProfiles).where(eq(schema.heroProfiles.userId, s.user.id));
  const u = s.user;
  const input = 'w-full rounded border p-2';
  return (
    <div className="space-y-6">
      {saved && <p className="rounded bg-green-50 p-2 text-sm text-green-800">Opgeslagen.</p>}

      <form action={saveProfile} className="space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">Mijn profiel</h2>
        <input name="name" defaultValue={u.name} placeholder="Naam" className={input} />
        <input name="nickname" defaultValue={u.nickname ?? ''} placeholder="Bijnaam (voor ranglijsten)" className={input} />
        <input name="phone" defaultValue={u.phone ?? ''} placeholder="Telefoon (nooit publiek)" className={input} />
        <select name="language" defaultValue={u.language} className={input}>
          <option value="nl">Nederlands</option><option value="fr">Français</option>
          <option value="en">English</option><option value="de">Deutsch</option>
        </select>
        <label className="flex gap-2"><input type="checkbox" name="role_adventurer" defaultChecked={s.roles.includes('adventurer')} /> Avonturier</label>
        <label className="flex gap-2"><input type="checkbox" name="role_hero" defaultChecked={s.roles.includes('hero')} /> Hero</label>
        <label className="flex gap-2"><input type="checkbox" name="showInLeaderboard" defaultChecked={u.showInLeaderboard} /> Toon mij in ranglijsten</label>
        <button className="w-full rounded bg-slate-800 p-3 text-white">Opslaan</button>
      </form>

      <section className="space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">Verificatie</h2>
        <p className="text-sm">E-mail: {u.emailVerified ? 'geverifieerd ✓' : 'niet geverifieerd'}</p>
        <p className="text-sm">Telefoon: {!u.phone ? 'geen nummer ingevuld' : u.phoneVerified ? 'geverifieerd ✓' : 'niet geverifieerd'}</p>
        {u.phone && !u.phoneVerified && (
          <div className="space-y-2">
            <form action={sendPhoneCode}><button className="rounded border px-3 py-2 text-sm">Stuur verificatiecode</button></form>
            {code === 'sent' && (
              <form action={verifyPhoneCode} className="flex gap-2">
                <input name="code" placeholder="6-cijferige code" className="flex-1 rounded border p-2" />
                <button className="rounded bg-slate-800 px-3 text-white">Bevestig</button>
              </form>
            )}
            {code === 'sent' && process.env.DEV_SHOW_MAGIC_LINK === 'true' && process.env.NODE_ENV !== 'production' && u.phoneCode && (
              <p className="rounded bg-amber-50 p-2 text-xs">Testmodus: code {u.phoneCode}</p>
            )}
            {code === 'wrong' && <p className="text-sm text-red-700">Onjuiste code.</p>}
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">Mijn voertuigen</h2>
        {vs.length === 0 && <p className="text-sm text-slate-500">Nog geen voertuigen.</p>}
        {vs.map((v) => (
          <form key={v.id} action={deleteVehicle} className="flex items-center justify-between rounded border p-2">
            <input type="hidden" name="vehicleId" value={v.id} />
            <span>{v.brand} {v.model} {v.year ?? ''} {v.weightKg ? `· ${v.weightKg} kg` : ''}</span>
            <button className="rounded border px-2 py-1 text-sm">Verwijder</button>
          </form>
        ))}
        <form action={addVehicle} className="grid grid-cols-2 gap-2 border-t pt-3">
          <input name="brand" placeholder="Merk" required className={input} />
          <input name="model" placeholder="Model" required className={input} />
          <input name="year" type="number" placeholder="Bouwjaar" className={input} />
          <input name="weightKg" type="number" placeholder="Gewicht (kg)" className={input} />
          <input name="plate" placeholder="Nummerplaat (nooit publiek)" className={`${input} col-span-2`} />
          <button className="col-span-2 rounded bg-slate-800 p-3 text-white">Voertuig toevoegen</button>
        </form>
      </section>

      {s.roles.includes('hero') && hp && (
        <form action={saveHeroProfile} className="space-y-3 rounded-lg border bg-white p-4">
          <h2 className="font-bold">Hero-profiel</h2>
          <label className="block text-sm">Beschikbaarheid
            <select name="availability" defaultValue={hp.availability} className={input}>
              {Object.entries(AVAILABILITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block text-sm">Werkgebied
            <select name="radiusKm" defaultValue={hp.radiusKm ?? 0} className={input}>
              {RADIUS_OPTIONS.map((r) => <option key={r} value={r}>{r === 0 ? 'Onbeperkt' : `${r} km`}</option>)}
            </select>
          </label>
          <label className="block text-sm">Ervaring
            <select name="experience" defaultValue={hp.experience} className={input}>
              {Object.entries(EXPERIENCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="block text-sm">Max. te recoveren gewicht (kg)
            <input name="maxRecoveryWeightKg" type="number" defaultValue={hp.maxRecoveryWeightKg ?? ''} className={input} />
          </label>
          <fieldset className="grid grid-cols-2 gap-1 text-sm">
            <legend className="mb-1">Uitrusting</legend>
            {Object.entries(EQUIPMENT_LABELS).map(([k, l]) => (
              <label key={k} className="flex gap-2"><input type="checkbox" name={`eq_${k}`} defaultChecked={hp.equipment.split(',').includes(k)} /> {l}</label>
            ))}
          </fieldset>
          <HomeLocation lat={hp.homeLat} lng={hp.homeLng} />
          <button className="w-full rounded bg-emerald-700 p-3 text-white">Hero-profiel opslaan</button>
        </form>
      )}

      <section className="space-y-3 rounded-lg border border-red-200 bg-white p-4">
        <h2 className="font-bold">Privacy en gegevens</h2>
        <a href="/app/profile/export" className="block rounded border p-3 text-center">Download al mijn gegevens (JSON)</a>
        <form action={deleteAccount} className="space-y-2">
          <p className="text-sm text-slate-600">
            Account verwijderen wist je naam, e-mail, telefoon, nummerplaten en foto&apos;s. Je oproepen blijven anoniem bewaard voor statistiek.
            Typ <b>VERWIJDER</b> om te bevestigen.
          </p>
          {del === 'confirm' && <p className="text-sm text-red-700">Typ het woord VERWIJDER om te bevestigen.</p>}
          {del === 'OPEN_INCIDENT' && <p className="text-sm text-red-700">Je hebt nog een lopende oproep. Sluit die eerst af.</p>}
          {del === 'ACTIVE_INTERVENTION' && <p className="text-sm text-red-700">Je hebt nog een lopende interventie. Rond die eerst af.</p>}
          <input name="confirm" placeholder="VERWIJDER" className="w-full rounded border p-2" />
          <button className="w-full rounded bg-red-700 p-3 text-white">Account definitief verwijderen</button>
        </form>
      </section>
    </div>
  );
}
