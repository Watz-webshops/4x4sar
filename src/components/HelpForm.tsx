'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createIncident } from '@/app/actions';

const TEST = { lat: 50.8503, lng: 4.3517 };
const MAX_PHOTOS = 5;

async function compress(file: File, max = 1600): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

export default function HelpForm({ vehicles, needsDisclaimer }: { vehicles: { id: string; label: string }[]; needsDisclaimer: boolean }) {
  const t = useTranslations();
  const [accepted, setAccepted] = useState(!needsDisclaimer);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locMsg, setLocMsg] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [meet, setMeet] = useState<{ lat: number; lng: number } | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [busy, setBusy] = useState(false);

  function gps() {
    setLocMsg(t('help.locating'));
    navigator.geolocation?.getCurrentPosition(
      (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocMsg(t('help.gpsFound')); },
      () => setLocMsg(t('help.gpsFailed')),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const done = await Promise.all(files.map((f) => compress(f)));
    setPhotos((p) => [...p, ...done].slice(0, MAX_PHOTOS));
    setInputKey((k) => k + 1); // reset the input so the same file can be picked again
  }

  async function action(fd: FormData) {
    if (!loc || photos.length === 0) return;
    setBusy(true);
    fd.set('lat', String(loc.lat));
    fd.set('lng', String(loc.lng));
    fd.delete('photo');
    for (const p of photos) fd.append('photo', p);
    if (meet) { fd.set('meetLat', String(meet.lat)); fd.set('meetLng', String(meet.lng)); }
    await createIncident(fd);
  }

  const ready = !!loc && photos.length > 0 && !busy && accepted;
  return (
    <form action={action} className="space-y-5">
      <section className="rounded-lg border p-4 space-y-2">
        <h2 className="font-semibold">{t('help.step1')}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={gps} className="flex-1 rounded bg-slate-800 px-3 py-3 text-white">{t('help.gps')}</button>
          <button type="button" onClick={() => { setLoc(TEST); setLocMsg(t('help.testLocationUsed')); }}
            className="flex-1 rounded border px-3 py-3">{t('help.testLocation')}</button>
        </div>
        <p className="text-sm text-slate-600">{loc ? `${locMsg}: ${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}` : locMsg}</p>
      </section>
      <section className="rounded-lg border p-4 space-y-2">
        <h2 className="font-semibold">{t('help.step2')}</h2>
        {photos.length < MAX_PHOTOS && (
          <input key={inputKey} type="file" accept="image/*" capture="environment" multiple onChange={onPhoto} className="block w-full" aria-label={t('help.addPhoto')} />
        )}
        <ul className="space-y-1">
          {photos.map((p, i) => (
            <li key={i} className="flex items-center justify-between text-sm text-green-700">
              <span>{t('help.photoReady', { kb: Math.round(p.size / 1024) })}</span>
              <button type="button" className="rounded border px-2 py-1 text-slate-700" onClick={() => setPhotos((all) => all.filter((_, j) => j !== i))}>{t('help.removePhoto')}</button>
            </li>
          ))}
        </ul>
        {photos.length > 0 && <p className="text-xs text-slate-500">{t('help.photosCount', { n: photos.length })}</p>}
      </section>
      <section className="space-y-2 rounded-lg border p-4">
        <h2 className="font-semibold">{t('help.meeting')}</h2>
        <p className="text-xs text-slate-600">{t('help.meetingHint')}</p>
        <div className="flex gap-2">
          <button type="button" className="flex-1 rounded border px-3 py-2 text-sm"
            onClick={() => navigator.geolocation?.getCurrentPosition((p) => setMeet({ lat: p.coords.latitude, lng: p.coords.longitude }))}>{t('help.meetingGps')}</button>
          <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => setMeet(null)}>{t('help.meetingClear')}</button>
        </div>
        {meet && <p className="text-sm text-slate-600">{t('help.meetingSet', { lat: meet.lat.toFixed(4), lng: meet.lng.toFixed(4) })}</p>}
      </section>
      {vehicles.length > 0 ? (
        <label className="block text-sm">{t('help.vehicle')}
          <select name="vehicleId" className="mt-1 w-full rounded border p-3">
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
      ) : (
        <p className="rounded-lg bg-moss-100 p-3 text-sm">{t('help.noVehicle')} <a className="underline" href="/app/profile#vehicles">{t('help.addVehicle')}</a></p>
      )}
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer font-semibold">{t('help.optional')}</summary>
        <div className="mt-3 space-y-3">
          <select name="urgency" className="w-full rounded border p-2">
            <option value="">{t('urgency.label')}</option>
            {['LAAG', 'NORMAAL', 'HOOG'].map((u) => <option key={u} value={u}>{t(`urgency.${u}`)}</option>)}
          </select>
          <textarea name="description" placeholder={t('help.description')} className="w-full rounded border p-2" rows={3} />
        </div>
      </details>
      {needsDisclaimer && (
        <label className="flex gap-2 rounded-lg border bg-amber-50 p-3 text-sm">
          <input type="checkbox" name="disclaimer" onChange={(e) => setAccepted(e.target.checked)} />
          <span>{t('disclaimer.text')}</span>
        </label>
      )}
      <button disabled={!ready} className="w-full rounded-lg bg-red-600 px-4 py-5 text-xl font-bold text-white disabled:opacity-40">
        {busy ? t('help.sending') : t('help.send')}
      </button>
    </form>
  );
}
