import { getTranslations } from 'next-intl/server';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import { requireSession } from '@/lib/session';
import { MAX_VEHICLE_PHOTOS } from '@/lib/vehicle-photos';
import { addVehicle, addVehiclePhotos, deleteVehicle, deleteVehiclePhoto, toggleAvatar, saveHeroProfile, saveProfile } from '@/app/profile-actions';
import { sendPhoneCode, verifyPhoneCode } from '@/app/auth-actions';
import { deleteAccount } from '@/app/gdpr-actions';
import { AVAILABILITY_LABELS, EQUIPMENT_LABELS, EXPERIENCE_LABELS, RADIUS_OPTIONS } from '@/lib/labels';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import PhotoInput from '@/components/PhotoInput';
import HomeLocation from '@/components/HomeLocation';
import Avatar from '@/components/Avatar';
import AvatarUpload from '@/components/AvatarUpload';
import LevelCard from '@/components/LevelCard';
import { loadHeroStats } from '@/lib/gamification-data';

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; code?: string; delete?: string; photos?: string }> }) {
  const { saved, code, delete: del, photos: photosMsg } = await searchParams;
  const s = await requireSession();
  const t = await getTranslations();
  const word = t('profile.deleteWord');
  const db = await getDb();
  const vs = await db.select().from(schema.vehicles)
    .where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  const vphotos = vs.length ? await db.select().from(schema.vehiclePhotos).where(inArray(schema.vehiclePhotos.vehicleId, vs.map((x) => x.id))) : [];
  const [hp] = await db.select().from(schema.heroProfiles).where(eq(schema.heroProfiles.userId, s.user.id));
  const u = s.user;
  const input = 'w-full rounded border p-2';
  return (
    <div className="space-y-6">
      <LanguageSwitcher back="/app/profile" />
      <div className="flex items-center gap-3">
        <Avatar file={u.avatarFile} name={u.nickname ?? u.name} className="h-16 w-16 text-2xl" />
        <div className="min-w-0">
          <p className="truncate text-xl font-extrabold">{u.nickname ?? u.name}</p>
          <AvatarUpload hasAvatar={!!u.avatarFile} />
          <a href="#vehicles" className="inline-flex min-h-11 items-center text-sm underline">{t('profile.avatarPick')}</a>
        </div>
      </div>
      {s.roles.includes('hero') && <LevelCard stats={await loadHeroStats(s.user.id)} name={s.user.name} />}
      {photosMsg === 'type' && <p className="rounded bg-amber-50 p-2 text-sm">{t('profile.photosType')}</p>}
      {photosMsg === 'rate' && <p className="rounded bg-amber-50 p-2 text-sm">{t('profile.photosRate')}</p>}
      {photosMsg === 'max' && <p className="rounded bg-amber-50 p-2 text-sm">{t('profile.photosMax', { max: MAX_VEHICLE_PHOTOS })}</p>}
      {saved && <p className="rounded bg-green-50 p-2 text-sm text-green-800">{t('profile.saved')}</p>}

      <form action={saveProfile} className="space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">{t('profile.title')}</h2>
        <input name="name" defaultValue={u.name} placeholder={t('profile.name')} className={input} />
        <input name="nickname" defaultValue={u.nickname ?? ''} placeholder={t('profile.nickname')} className={input} />
        <input id="phone" name="phone" type="tel" defaultValue={u.phone ?? ''} placeholder={t('profile.phone')} className={input} />
        <select name="language" defaultValue={u.language} className={input}>
          <option value="nl">Nederlands</option><option value="fr">Français</option>
          <option value="en">English</option><option value="de">Deutsch</option>
        </select>
        <label className="flex gap-2"><input type="checkbox" name="role_adventurer" defaultChecked={s.roles.includes('adventurer')} /> {t('role.adventurer')}</label>
        <label className="flex gap-2"><input type="checkbox" name="role_hero" defaultChecked={s.roles.includes('hero')} /> {t('role.hero')}</label>
        <label className="flex gap-2"><input type="checkbox" name="sharePhone" defaultChecked={u.sharePhone} /> <span>{t('profile.sharePhone')}<span className="block text-xs text-slate-600">{t('profile.sharePhoneInfo')}</span></span></label>
        <label className="flex gap-2"><input type="checkbox" name="showInLeaderboard" defaultChecked={u.showInLeaderboard} /> {t('profile.showInLeaderboard')}</label>
        <button className="w-full rounded bg-slate-800 p-3 text-white">{t('common.save')}</button>
      </form>

      <section className="space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">{t('profile.verification')}</h2>
        <p className="text-sm">{u.emailVerified ? t('profile.emailVerified') : t('profile.emailNot')}</p>
        <p className="text-sm">{!u.phone ? t('profile.phoneNone') : u.phoneVerified ? t('profile.phoneVerified') : t('profile.phoneNot')}</p>
        {u.phone && !u.phoneVerified && (
          <div className="space-y-2">
            <form action={sendPhoneCode}><button className="rounded border px-3 py-2 text-sm">{t('profile.sendCode')}</button></form>
            {code === 'sent' && (
              <form action={verifyPhoneCode} className="flex gap-2">
                <input name="code" placeholder={t('profile.codePlaceholder')} className="flex-1 rounded border p-2" />
                <button className="rounded bg-slate-800 px-3 text-white">{t('profile.confirm')}</button>
              </form>
            )}
            {code === 'sent' && process.env.DEV_SHOW_MAGIC_LINK === 'true' && process.env.NODE_ENV !== 'production' && u.phoneCode && (
              <p className="rounded bg-amber-50 p-2 text-xs">{t('profile.devCode', { code: u.phoneCode })}</p>
            )}
            {code === 'rate' && <p className="text-sm text-red-700">{t('profile.codeRate')}</p>}
            {code === 'failed' && <p className="text-sm text-red-700">{t('profile.codeFailed')}</p>}
            {code === 'wrong' && <p className="text-sm text-red-700">{t('profile.wrongCode')}</p>}
          </div>
        )}
      </section>

      <section id="vehicles" className="scroll-mt-4 space-y-2 rounded-lg border bg-white p-4">
        <h2 className="font-bold">🚙 {t('profile.vehicles')}</h2>
        {vs.length === 0 && <p className="text-sm text-slate-500">{t('profile.noVehicles')}</p>}
        {vs.map((v) => {
          const ph = vphotos.filter((x) => x.vehicleId === v.id);
          return (
            <div key={v.id} className="space-y-2 rounded border p-2" data-testid="vehicle">
              <form action={deleteVehicle} className="flex items-center justify-between gap-2">
                <input type="hidden" name="vehicleId" value={v.id} />
                <span className="flex-1">{v.brand} {v.model} {v.year ?? ''} {v.weightKg ? `· ${v.weightKg} kg` : ''}</span>
                <button className="min-h-11 rounded border px-3 text-sm">{t('profile.remove')}</button>
              </form>
              {ph.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ph.map((x) => (
                    <form key={x.file} action={deleteVehiclePhoto} className="relative">
                      <input type="hidden" name="vehicleId" value={v.id} />
                      <input type="hidden" name="file" value={x.file} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/photo/${x.file}`} alt={`${v.brand} ${v.model}`} className={`h-20 w-24 rounded object-cover ${u.avatarFile === x.file ? 'ring-4 ring-trail-500' : ''}`} />
                      <button formAction={toggleAvatar} aria-pressed={u.avatarFile === x.file} className="min-h-11 w-24 text-xs underline">{t(u.avatarFile === x.file ? 'profile.avatarOn' : 'profile.avatarSet')}</button>
                      <button aria-label={t('profile.removePhoto')} className="absolute -right-2 -top-2 h-7 w-7 rounded-full bg-slate-800 text-xs text-white">✕</button>
                    </form>
                  ))}
                </div>
              )}
              {ph.length > 0 && <p className="text-xs text-slate-600">{t('profile.avatarInfo')}</p>}
              <p className="text-xs text-slate-500">{t('profile.photoCount', { n: ph.length, max: MAX_VEHICLE_PHOTOS })}</p>
              {ph.length < MAX_VEHICLE_PHOTOS && (
                <form action={addVehiclePhotos} className="flex items-center gap-2">
                  <input type="hidden" name="vehicleId" value={v.id} />
                  <PhotoInput name="photo" label={t('profile.addPhotos')} className="min-w-0 flex-1 text-sm" />
                  <button className="min-h-11 rounded border px-3 text-sm">{t('profile.addPhotos')}</button>
                </form>
              )}
            </div>
          );
        })}
        <form action={addVehicle} className="grid grid-cols-2 gap-2 border-t pt-3">
          <input name="brand" placeholder={t('profile.brand')} required className={input} />
          <input name="model" placeholder={t('profile.model')} required className={input} />
          <input name="year" type="number" placeholder={t('profile.year')} className={input} />
          <input name="weightKg" type="number" placeholder={t('profile.weight')} className={input} />
          <input name="plate" placeholder={t('profile.plate')} className={`${input} col-span-2`} />
          <label className="col-span-2 text-sm">{t('profile.vehiclePhoto')}
            <PhotoInput name="photo" className="mt-1 block w-full" />
            <span className="block text-xs text-slate-500">{t('profile.photosHint', { max: MAX_VEHICLE_PHOTOS })}</span>
          </label>
          <button className="col-span-2 rounded bg-slate-800 p-3 text-white">{t('profile.addVehicle')}</button>
        </form>
      </section>

      {s.roles.includes('hero') && hp && (
        <form action={saveHeroProfile} className="space-y-3 rounded-lg border bg-white p-4">
          <h2 className="font-bold">{t('profile.heroTitle')}</h2>
          <label className="block text-sm">{t('hero.availability')}
            <select name="availability" defaultValue={hp.availability} className={input}>
              {Object.keys(AVAILABILITY_LABELS).map((k) => <option key={k} value={k}>{t(`availability.${k}`)}</option>)}
            </select>
          </label>
          <label className="block text-sm">{t('profile.radius')}
            <select name="radiusKm" defaultValue={hp.radiusKm ?? 0} className={input}>
              {RADIUS_OPTIONS.map((r) => <option key={r} value={r}>{r === 0 ? t('radius.unlimited') : t('radius.km', { n: r })}</option>)}
            </select>
          </label>
          <label className="block text-sm">{t('profile.experience')}
            <select name="experience" defaultValue={hp.experience} className={input}>
              {Object.keys(EXPERIENCE_LABELS).map((k) => <option key={k} value={k}>{t(`experience.${k}`)}</option>)}
            </select>
          </label>
          <label className="block text-sm">{t('profile.maxWeight')}
            <input name="maxRecoveryWeightKg" type="number" defaultValue={hp.maxRecoveryWeightKg ?? ''} className={input} />
          </label>
          <label className="block text-sm">{t('profile.winchCapacity')}
            <input name="winchCapacityKg" type="number" defaultValue={hp.winchCapacityKg ?? ''} className={input} />
          </label>
          <fieldset className="grid grid-cols-2 gap-1 text-sm">
            <legend className="mb-1">{t('profile.equipment')}</legend>
            {Object.keys(EQUIPMENT_LABELS).map((k) => (
              <label key={k} className="flex gap-2"><input type="checkbox" name={`eq_${k}`} defaultChecked={hp.equipment.split(',').includes(k)} /> {t(`equipment.${k}`)}</label>
            ))}
          </fieldset>
          <HomeLocation lat={hp.homeLat} lng={hp.homeLng} />
          <button className="w-full rounded bg-emerald-700 p-3 text-white">{t('profile.saveHero')}</button>
        </form>
      )}

      <a href="/api/switch?to=logout" className="btn-secondary">{t('header.logoutLong')}</a>

      <section className="space-y-3 rounded-lg border border-red-200 bg-white p-4">
        <h2 className="font-bold">{t('profile.privacyTitle')}</h2>
        <a href="/app/profile/export" className="block rounded border p-3 text-center">{t('profile.export')}</a>
        <form action={deleteAccount} className="space-y-2">
          <p className="text-sm text-slate-600">
            {t.rich('profile.deleteIntro', { word, b: (c) => <b>{c}</b> })}
          </p>
          {del === 'confirm' && <p className="text-sm text-red-700">{t('profile.deleteConfirm', { word })}</p>}
          {del === 'OPEN_INCIDENT' && <p className="text-sm text-red-700">{t('profile.deleteOpenIncident')}</p>}
          {del === 'ACTIVE_INTERVENTION' && <p className="text-sm text-red-700">{t('profile.deleteActive')}</p>}
          <input name="confirm" placeholder={word} className="w-full rounded border p-2" />
          <button className="w-full rounded bg-red-700 p-3 text-white">{t('profile.deleteButton')}</button>
        </form>
      </section>
    </div>
  );
}
