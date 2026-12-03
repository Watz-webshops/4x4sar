'use client';
import { useState } from 'react';

export default function HomeLocation({ lat, lng }: { lat: number; lng: number }) {
  const [pos, setPos] = useState({ lat, lng });
  return (
    <div className="space-y-2 text-sm">
      <p>Thuislocatie: {pos.lat.toFixed(4)}, {pos.lng.toFixed(4)}</p>
      <input type="hidden" name="homeLat" value={pos.lat} />
      <input type="hidden" name="homeLng" value={pos.lng} />
      <div className="flex gap-2">
        <button type="button" className="flex-1 rounded border p-2"
          onClick={() => navigator.geolocation?.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }))}>
          Gebruik mijn GPS
        </button>
        <button type="button" className="flex-1 rounded border p-2" onClick={() => setPos({ lat: 50.8503, lng: 4.3517 })}>
          Testlocatie (Brussel)
        </button>
      </div>
    </div>
  );
}
