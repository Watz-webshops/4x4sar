'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { createIncident } from '@/app/actions';

const TEST = { lat: 50.8503, lng: 4.3517 };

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
  const [photo, setPhoto] = useState<File | null>(null);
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
    const f = e.target.files?.[0];
    if (f) setPhoto(await compress(f));
  }

  async function action(fd: FormData) {
    if (!loc || !photo) return;
    setBusy(true);
    fd.set('lat', String(loc.lat));
    fd.set('lng', String(loc.lng));
    fd.delete('photo');
    fd.append('photo', photo);
    await createIncident(fd);
  }

  const ready = !!loc && !!photo && !busy && accepted;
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
        <input type="file" accept="image/*" capture="environment" onChange={onPhoto} className="block w-full" />
        {photo && <p className="text-sm text-green-700">{t('help.photoReady', { kb: Math.round(photo.size / 1024) })}</p>}
      </section>
      <details className="rounded-lg border p-4">
        <summary className="cursor-pointer font-semibold">{t('help.optional')}</summary>
        <div className="mt-3 space-y-3">
          {vehicles.length > 0 && (
            <select name="vehicleId" className="w-full rounded border p-2">
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          )}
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
