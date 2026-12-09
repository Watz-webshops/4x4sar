'use client';
import { useEffect, useState } from 'react';

type State = 'loading' | 'unsupported' | 'denied' | 'off' | 'on' | 'busy';

function keyToBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export default function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>('loading');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState('unsupported');
      if (Notification.permission === 'denied') return setState('denied');
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        const sub = await reg.pushManager.getSubscription();
        setState(sub ? 'on' : 'off');
      } catch {
        setState('unsupported');
      }
    })();
  }, []);

  async function enable() {
    setState('busy'); setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
      const res = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error(String(res.status));
      setState('on');
    } catch (e) {
      setMsg('Aanzetten mislukt'); setState('off'); console.error(e);
    }
  }

  async function disable() {
    setState('busy');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState('off');
  }

  if (state === 'loading') return null;
  if (state === 'unsupported') {
    return <span className="text-xs text-slate-500" title="iPhone: voeg de app eerst toe aan je beginscherm">Meldingen niet beschikbaar</span>;
  }
  if (state === 'denied') return <span className="text-xs text-slate-500">Meldingen geblokkeerd in je browser</span>;
  return state === 'on' ? (
    <button onClick={disable} className="rounded border bg-emerald-50 px-2 py-1" title="Meldingen staan aan">🔔 Aan</button>
  ) : (
    <button onClick={enable} disabled={state === 'busy'} className="rounded border px-2 py-1">{msg || '🔕 Meldingen aanzetten'}</button>
  );
}
