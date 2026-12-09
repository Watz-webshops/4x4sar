'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

export default function HomeLocation({ lat, lng }: { lat: number; lng: number }) {
  const t = useTranslations('profile');
  const [pos, setPos] = useState({ lat, lng });
  return (
    <div className="space-y-2 text-sm">
      <p>{t('home', { lat: pos.lat.toFixed(4), lng: pos.lng.toFixed(4) })}</p>
      <input type="hidden" name="homeLat" value={pos.lat} />
      <input type="hidden" name="homeLng" value={pos.lng} />
      <div className="flex gap-2">
        <button type="button" className="flex-1 rounded border p-2"
          onClick={() => navigator.geolocation?.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }))}>
          {t('useGps')}
        </button>
        <button type="button" className="flex-1 rounded border p-2" onClick={() => setPos({ lat: 50.8503, lng: 4.3517 })}>
          {t('useTest')}
        </button>
      </div>
    </div>
  );
}
