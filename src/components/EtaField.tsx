'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

const DELAYS = [5, 10, 20, 30];

/** Arrival time with quick "I cannot leave right away" steps on top of the suggested drive time. */
export default function EtaField({ base }: { base: number }) {
  const t = useTranslations('hero');
  const [delay, setDelay] = useState(0);
  const eta = Math.min(600, base + delay);
  return (
    <div className="space-y-2" data-testid="eta-field">
      <label className="flex items-center gap-2 text-sm">
        {t('etaAria')}
        <input name="eta" type="number" min={1} max={600} value={eta} onChange={(e) => setDelay((Number(e.target.value) || base) - base)}
          inputMode="numeric" className="min-h-11 w-20 rounded border p-2 text-base" />
      </label>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-600">{t('etaLater')}</span>
        {DELAYS.map((d) => (
          <button key={d} type="button" onClick={() => setDelay((x) => x + d)} className="min-h-11 min-w-12 rounded-full border bg-white px-3 font-semibold">+{d}</button>
        ))}
        {delay !== 0 && <button type="button" onClick={() => setDelay(0)} className="min-h-11 px-2 underline">{t('etaReset', { min: base })}</button>}
      </div>
    </div>
  );
}
