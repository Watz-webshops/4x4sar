'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { createIncident, type CreateError } from '@/app/actions';
import { compress } from '@/lib/compress';

const TEST = { lat: 50.8503, lng: 4.3517 };
const MAX_PHOTOS = 5;

/** randomUUID only exists on https/localhost; on plain http (testing over wifi) the server makes the id. */
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '');

const ERROR_TEXT: Record<CreateError | 'offline', string> = {
  disclaimer: 'errDisclaimer', location: 'errLocation', photo: 'errPhoto', active: 'activeLimit', rate: 'rateLimit', offline: 'errOffline',
};

export default function HelpForm({ vehicles, needsDisclaimer, allowTest }: { vehicles: { id: string; label: string }[]; needsDisclaimer: boolean; allowTest: boolean }) {
  const t = useTranslations();
  const [accepted, setAccepted] = useState(!needsDisclaimer);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locMsg, setLocMsg] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [meet, setMeet] = useState<{ lat: number; lng: number } | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CreateError | 'offline' | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const requestId = useRef('');

  const gps = useCallback(() => {
    setLocMsg(t('help.locating'));
    navigator.geolocation?.getCurrentPosition(
      (p) => { setLoc({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocMsg(t('help.gpsFound')); },
      () => setLocMsg(t('help.gpsFailed')),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }, [t]);

  // Opening this page means "I need help": look for the position right away instead of waiting for a tap.
  useEffect(() => { requestId.current = newId(); gps(); }, [gps]);

  // Sending failed without connection: try again by itself as soon as there is one.
  useEffect(() => {
    if (error !== 'offline') return;
    const again = () => form.current?.requestSubmit();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [error]);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const done = await Promise.all(files.map((f) => compress(f)));
    setPhotos((p) => [...p, ...done].slice(0, MAX_PHOTOS));
    setInputKey((k) => k + 1); // reset the input so the same file can be picked again
  }

  async function action(fd: FormData) {
    if (!loc || photos.length === 0) return;
    setBusy(true); setError(null);
    fd.set('requestId', requestId.current);
    fd.set('lat', String(loc.lat));
    fd.set('lng', String(loc.lng));
    fd.delete('photo');
    for (const p of photos) fd.append('photo', p);
    if (meet) { fd.set('meetLat', String(meet.lat)); fd.set('meetLng', String(meet.lng)); }
    try {
      const r = await createIncident(fd);
      if (r?.error) setError(r.error);
    } catch (e) {
      unstable_rethrow(e); // the redirect to the new call
      setError('offline');
    }
    setBusy(false);
  }

  const ready = !!loc && photos.length > 0 && !busy && accepted;
  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); if (!busy) void action(new FormData(e.currentTarget)); }} className="space-y-4">
      <section className="rounded-lg border p-4 space-y-2">
        <h2 className="font-semibold">{t('help.step1')}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={gps} className="flex-1 rounded bg-slate-800 px-3 py-3 text-white">{t('help.gps')}</button>
          {allowTest && <button type="button" onClick={() => { setLoc(TEST); setLocMsg(t('help.testLocationUsed')); }}
            className="flex-1 rounded border px-3 py-3">{t('help.testLocation')}</button>}
        </div>
        <p className="text-sm text-slate-600" role="status">{loc ? `${locMsg}: ${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}` : locMsg}</p>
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
      <div className="space-y-2 border-t pt-3">
        <p className="font-semibold">{t('help.meeting')}</p>
        <p className="text-xs text-slate-600">{t('help.meetingHint')}</p>
        <div className="flex gap-2">
          <button type="button" className="flex-1 rounded border min-h-11 px-3 text-sm"
            onClick={() => navigator.geolocation?.getCurrentPosition((p) => setMeet({ lat: p.coords.latitude, lng: p.coords.longitude }))}>{t('help.meetingGps')}</button>
          <button type="button" className="rounded border min-h-11 px-3 text-sm" onClick={() => setMeet(null)}>{t('help.meetingClear')}</button>
        </div>
        {meet && <p className="text-sm text-slate-600">{t('help.meetingSet', { lat: meet.lat.toFixed(4), lng: meet.lng.toFixed(4) })}</p>}
      </div>
        </div>
      </details>
      {needsDisclaimer && (
        <label className="flex gap-2 rounded-lg border bg-amber-50 p-3 text-sm">
          <input type="checkbox" name="disclaimer" onChange={(e) => setAccepted(e.target.checked)} />
          <span>{t('disclaimer.text')}</span>
        </label>
      )}
      {error && (
        <div role="alert" className="space-y-2 rounded-lg border-2 border-sos-600 bg-white p-3 text-sm">
          <p>{t(`help.${ERROR_TEXT[error]}`)}</p>
          {error === 'offline' && loc && (
            <a className="btn-secondary" href={`sms:?&body=${encodeURIComponent(t('help.smsText', { url: `https://www.google.com/maps?q=${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}` }))}`}>{t('help.sms')}</a>
          )}
        </div>
      )}
      <div className="dock space-y-1">
        {!ready && !busy && <p className="rounded-lg bg-slate-100 px-3 py-1 text-center text-sm">{t(!loc ? 'help.needLocation' : photos.length === 0 ? 'help.needPhoto' : 'help.needDisclaimer')}</p>}
        <button disabled={!ready} className="w-full rounded-xl bg-red-600 px-4 py-4 text-xl font-bold text-white shadow-card disabled:bg-slate-300 disabled:text-slate-600">
          {busy ? t('help.sending') : t('help.send')}
        </button>
      </div>
    </form>
  );
}
