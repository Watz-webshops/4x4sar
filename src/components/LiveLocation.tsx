'use client';
import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

const KEY = 'liveLocation';
const INTERVAL_MS = 60_000;

/** Opt-in: while on (and the page is open) the Hero's position is refreshed every minute for better matching. */
export default function LiveLocation() {
  const t = useTranslations('hero');
  const [on, setOn] = useState(false);
  const [err, setErr] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  function push() {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        setErr(false);
        fetch('/api/hero/location', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude }) });
      },
      () => setErr(true),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 30_000 },
    );
  }
  function start() { push(); timer.current = setInterval(push, INTERVAL_MS); }

  useEffect(() => {
    try { if (localStorage.getItem(KEY) === '1') { setOn(true); start(); } } catch { /* storage blocked */ }
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    if (on) {
      if (timer.current) clearInterval(timer.current);
      fetch('/api/hero/location', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clear: true }) });
      try { localStorage.removeItem(KEY); } catch { /* ignore */ }
      setOn(false);
    } else {
      try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
      setOn(true); start();
    }
  }

  return (
    <div className="space-y-1">
      <button type="button" onClick={toggle} className={`min-h-11 rounded-lg border bg-white px-3 text-sm ${on ? 'bg-emerald-50' : ''}`}>
        📍 {on ? t('shareLocationOn') : t('shareLocation')}
      </button>
      {err && <p className="text-xs text-red-700">{t('locationFailed')}</p>}
      <p className="text-xs text-slate-500">{t('shareLocationHint')}</p>
    </div>
  );
}
