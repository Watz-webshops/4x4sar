'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { navLinks } from '@/lib/nav';

interface Helper extends Other { name: string }
interface Other { lat: number; lng: number; distanceKm: number; etaMin: number; updatedAt: string; stale: boolean }
interface Props {
  incidentId: string;
  /** Which side the viewer is on; decides the labels and whether navigation buttons show. */
  role: 'owner' | 'hero' | 'helper';
  /** Fallback destination for navigation (hero: the exact vehicle location). */
  target?: { lat: number; lng: number } | null;
  /** Start sharing on load: only set right after the user pressed "accept and share". */
  autoStart?: boolean;
}

declare global {
  interface Window { RHAndroid?: { startTracking(incidentId: string): void; stopTracking(): void } }
}

const POST_EVERY_MS = 10_000;
const POLL_EVERY_MS = 5_000;

/** Two-way live position: share my own (opt-in, stops when the call ends) and see the counterpart approaching. */
export default function LiveTrack({ incidentId, role, target, autoStart }: Props) {
  const t = useTranslations('track');
  const storageKey = `track:${incidentId}`;
  const [sharing, setSharing] = useState(false);
  const [other, setOther] = useState<Other | null>(null);
  const [helpers, setHelpers] = useState<Helper[]>([]);
  const [mine, setMine] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const lastPost = useRef(0);
  const latest = useRef<GeolocationPosition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const post = useCallback(async (p: GeolocationPosition) => {
    const here = { lat: p.coords.latitude, lng: p.coords.longitude };
    setMine(here);
    const wait = POST_EVERY_MS - (Date.now() - lastPost.current);
    if (wait > 0) {
      // Too soon: keep only the newest fix and send it when the window is over, so a change is never lost.
      latest.current = p;
      if (!timer.current) timer.current = setTimeout(() => { timer.current = null; const l = latest.current; latest.current = null; if (l) post(l); }, wait);
      return;
    }
    lastPost.current = Date.now();
    const res = await fetch(`/api/incident/${incidentId}/track`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...here,
        accuracyM: p.coords.accuracy ?? undefined,
        speedKmh: p.coords.speed != null ? p.coords.speed * 3.6 : undefined,
        heading: p.coords.heading != null && !Number.isNaN(p.coords.heading) ? p.coords.heading : undefined,
      }),
    }).catch(() => null);
    if (res?.status === 403) { setEnded(true); stop(false); return; }
    if (res?.ok) { const j = await res.json(); if (j.other) setOther(j.other); if (j.helpers) setHelpers(j.helpers); setError(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentId]);

  function start() {
    setError(''); setSharing(true);
    try { localStorage.setItem(storageKey, '1'); } catch { /* storage blocked */ }
    if (window.RHAndroid) { window.RHAndroid.startTracking(incidentId); return; } // native service keeps going with the screen off
    if (!navigator.geolocation) { setError(t('noGps')); setSharing(false); return; }
    watchId.current = navigator.geolocation.watchPosition(post, () => setError(t('gpsFailed')), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 });
  }

  function stop(tellServer = true) {
    setSharing(false); setMine(null);
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    latest.current = null;
    try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    if (watchId.current !== null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; }
    window.RHAndroid?.stopTracking();
    if (tellServer) fetch(`/api/incident/${incidentId}/track`, { method: 'DELETE' }).catch(() => null);
  }

  // Resume after a reload when the user had switched sharing on.
  useEffect(() => {
    try { if (autoStart || localStorage.getItem(storageKey) === '1') start(); } catch { /* ignore */ }
    return () => { if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the counterpart; a 403 means the call ended (or I have no access any more).
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const q = mine ? `?lat=${mine.lat}&lng=${mine.lng}` : '';
      const res = await fetch(`/api/incident/${incidentId}/track${q}`).catch(() => null);
      if (!alive || !res) return;
      if (res.status === 403) { setEnded(true); if (sharing) stop(false); return; }
      if (res.ok) { const j = await res.json(); setOther(j.other); setHelpers(j.helpers ?? []); }
    };
    tick();
    const a = setInterval(tick, POLL_EVERY_MS);
    const b = setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; clearInterval(a); clearInterval(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentId, mine?.lat, mine?.lng, sharing]);

  if (ended) return <p className="rounded bg-slate-100 p-3 text-sm">{t('ended')}</p>;

  const otherLabel = role === 'hero' ? t('otherOwner') : t('otherHero');
  const secs = other ? Math.max(0, Math.round((now - new Date(other.updatedAt).getTime()) / 1000)) : 0;
  const ago = secs < 90 ? t('agoSeconds', { n: secs }) : t('agoMinutes', { n: Math.round(secs / 60) });
  const dest = other && !other.stale ? { lat: other.lat, lng: other.lng } : target ?? null;

  let map: string | null = null;
  if (other) {
    const pts = [other, ...(mine ? [mine] : [])];
    const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
    const pad = 0.01;
    map = `https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(...lngs) - pad},${Math.min(...lats) - pad},${Math.max(...lngs) + pad},${Math.max(...lats) + pad}&layer=mapnik&marker=${other.lat},${other.lng}`;
  }

  return (
    <section className="space-y-3 rounded-lg border bg-white p-4" aria-label={t('title')}>
      <h2 className="font-bold">📡 {t('title')}</h2>
      {other ? (
        <div className="space-y-1" data-testid="track-other">
          <p className="text-lg font-semibold">{otherLabel}: {t('distance', { km: other.distanceKm })} · {t('eta', { min: other.etaMin })}</p>
          <p className={`text-xs ${other.stale ? 'text-amber-700' : 'text-slate-500'}`}>{other.stale ? `${t('stale')} · ` : ''}{t('seen', { ago })}</p>
        </div>
      ) : (
        <p className="text-sm text-slate-600">{t('waiting', { who: otherLabel })}</p>
      )}
      {helpers.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-moss-100 p-2 text-sm" data-testid="track-helpers">
          <li className="font-semibold">🤝 {t('helpersTitle')}</li>
          {helpers.map((h) => (
            <li key={h.name + h.updatedAt}>{h.name}: {t('distance', { km: h.distanceKm })} · {t('eta', { min: h.etaMin })}{h.stale ? ` · ${t('stale')}` : ''}</li>
          ))}
        </ul>
      )}
      {map && <iframe title={t('mapTitle')} className="h-48 w-full rounded-lg border" src={map} />}
      {role !== 'owner' && dest && (
        <div className="flex flex-wrap gap-2" data-testid="nav-links">
          <span className="w-full text-sm font-semibold">{t('navigate')}</span>
          {navLinks(dest.lat, dest.lng).map(([name, href]) => (
            <a key={name} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="flex min-h-11 items-center rounded-lg border bg-white px-3 text-sm">{name}</a>
          ))}
        </div>
      )}
      <div className="space-y-1">
        {!sharing && <p className="rounded-lg bg-moss-100 p-2 text-xs" data-testid="track-benefit">💡 {t(role === 'owner' ? 'benefitOwner' : 'benefitHero')}</p>}
        <button type="button" onClick={() => (sharing ? stop() : start())}
          className={`w-full rounded p-3 text-white ${sharing ? 'bg-slate-700' : 'bg-emerald-700'}`}>
          {sharing ? t('stop') : t('start')}
        </button>
        {error && <p className="text-xs text-red-700">{error}</p>}
        <p className="text-xs text-slate-500">{sharing ? t('sharingNote', { who: otherLabel }) : t('privacyNote', { who: otherLabel })}</p>
      </div>
    </section>
  );
}
