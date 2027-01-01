'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

/**
 * Share message = text with region + incident link + app link, and the photo when the device can share files.
 * Links only carry the public page (coarse region, no exact GPS, no contact data).
 */
export default function ShareButtons({ path, text, incidentId, photo }: { path: string; text: string; incidentId?: string; photo?: string }) {
  const tt = useTranslations('share');
  const [copied, setCopied] = useState(false);
  // Read after mount: on the server there is no window, and a server-rendered empty origin would stick in the links.
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}${path}`;
  const message = `${text}\n${url}\n\n${tt('app')} ${origin}/`;
  const u = encodeURIComponent(url);
  const m = encodeURIComponent(message);
  const track = () => { if (incidentId) navigator.sendBeacon?.('/api/kpi/share', incidentId); };
  const links = [
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${u}&quote=${encodeURIComponent(text)}`],
    ['WhatsApp', `https://wa.me/?text=${m}`],
    ['Messenger', `fb-messenger://share/?link=${u}`],
    ['Telegram', `https://t.me/share/url?url=${u}&text=${encodeURIComponent(text)}`],
  ];

  async function nativeShare() {
    track();
    try {
      let files: File[] = [];
      if (photo) {
        const blob = await (await fetch(photo)).blob();
        files = [new File([blob], 'recovery.jpg', { type: blob.type || 'image/jpeg' })];
      }
      const data: ShareData = files.length && navigator.canShare?.({ files }) ? { files, text: message } : { text: message, url };
      await navigator.share(data);
    } catch { /* cancelled */ }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {typeof navigator !== 'undefined' && 'share' in navigator && (
        <button type="button" data-testid="share-native" onClick={nativeShare} className="btn-primary !w-auto px-4 py-2 text-sm">{tt('native')}</button>
      )}
      {links.map(([name, href]) => (
        <a key={name} href={href} onClick={track} target="_blank" rel="noreferrer" className="rounded border bg-white px-3 py-2 text-sm">{name}</a>
      ))}
      <button
        type="button"
        data-testid="share-copy"
        className="rounded border bg-white px-3 py-2 text-sm"
        onClick={async () => {
          track();
          try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt(tt('prompt'), message); }
        }}
      >{copied ? tt('copied') : tt('copy')}</button>
    </div>
  );
}
