'use client';
import { useState } from 'react';

export default function ShareButtons({ path, text, incidentId }: { path: string; text: string; incidentId?: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(`${text}\n${url}`);
  const track = () => { if (incidentId) navigator.sendBeacon?.('/api/kpi/share', incidentId); };
  const links = [
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}`],
    ['WhatsApp', `https://wa.me/?text=${t}`],
    ['Messenger', `fb-messenger://share/?link=${u}`],
    ['Telegram', `https://t.me/share/url?url=${u}&text=${encodeURIComponent(text)}`],
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {links.map(([name, href]) => (
        <a key={name} href={href} onClick={track} target="_blank" rel="noreferrer" className="rounded border bg-white px-3 py-2 text-sm">{name}</a>
      ))}
      <button
        type="button"
        className="rounded border bg-white px-3 py-2 text-sm"
        onClick={async () => {
          track();
          try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Kopieer link', url); }
        }}
      >{copied ? 'Gekopieerd!' : 'Kopieer link'}</button>
    </div>
  );
}
