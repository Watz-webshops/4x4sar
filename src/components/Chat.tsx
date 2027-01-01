'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

interface Message { id: string; mine: boolean; name: string; text: string; at: string }
interface Props {
  incidentId: string;
  role: 'owner' | 'hero';
  /** Call links of the other side, only when they chose to show their number. */
  contact?: { name: string; tel: string; whatsapp: string | null } | null;
  /** My own number is not shown to the other side: offer the way to change that. */
  hintShare?: boolean;
}
const POLL_MS = 4000;
const QUICK = { owner: ['q1', 'q2', 'q3'], hero: ['h1', 'h2', 'h3'] } as const;
const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);

export default function Chat({ incidentId, role, contact, hintShare }: Props) {
  const t = useTranslations('chat');
  const f = useFormatter();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'rate' | 'ended'>('idle');
  const list = useRef<HTMLOListElement>(null);
  // Keeps its id until it arrived, so sending again after a lost answer never doubles the message.
  const pending = useRef<{ id?: string; text: string } | null>(null);
  const url = `/api/incident/${incidentId}/chat`;

  const load = useCallback(async () => {
    if (document.hidden || !navigator.onLine) return;
    const res = await fetch(url).catch(() => null);
    if (res?.status === 403) setState('ended');
    if (res?.ok) setMessages((await res.json()).messages);
  }, [url]);

  useEffect(() => {
    load();
    const i = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', load); };
  }, [load]);

  const last = messages[messages.length - 1]?.id;
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [last]);

  async function send(value: string) {
    const body = value.trim();
    if (!body || state === 'busy') return;
    if (pending.current?.text !== body) pending.current = { id: newId(), text: body };
    setState('busy');
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pending.current) }).catch(() => null);
    if (res?.ok) {
      setMessages((await res.json()).messages);
      pending.current = null; setText(''); setState('idle');
    } else {
      setText(body); // nothing typed gets lost
      setState(res?.status === 403 ? 'ended' : res?.status === 429 ? 'rate' : 'failed');
    }
  }

  if (state === 'ended') return null;
  return (
    <section className="space-y-3 rounded-lg border bg-white p-4" aria-label={t('title')} data-testid="chat">
      <h2 className="font-bold">💬 {t('title')}</h2>
      {contact && (
        <div className="flex gap-2">
          <a href={contact.tel} className="btn-secondary">📞 {t('call', { name: contact.name })}</a>
          {contact.whatsapp && <a href={contact.whatsapp} target="_blank" rel="noreferrer" className="btn-secondary">WhatsApp</a>}
        </div>
      )}
      <ol ref={list} aria-live="polite" className="max-h-64 space-y-2 overflow-y-auto">
        {messages.length === 0 && <li className="text-sm text-slate-600">{t('empty')}</li>}
        {messages.map((m) => (
          <li key={m.id} className={`flex ${m.mine ? 'justify-end' : ''}`}>
            <div className={`max-w-[85%] rounded-lg px-3 py-2 ${m.mine ? 'bg-moss-100' : 'bg-slate-100'}`}>
              {!m.mine && <p className="text-xs font-bold">{m.name}</p>}
              <p className="whitespace-pre-wrap break-words">{m.text}</p>
              <p className="text-right text-xs text-slate-600">{f.dateTime(new Date(m.at), { timeStyle: 'short' })}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {QUICK[role].map((k) => (
          <button key={k} type="button" disabled={state === 'busy'} onClick={() => send(t(k))} className="min-h-11 rounded-full border bg-white px-3 text-sm">{t(k)}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={t('placeholder')} aria-label={t('placeholder')}
          enterKeyHint="send" autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-lg border px-3 text-base" />
        <button disabled={!text.trim() || state === 'busy'} className="min-h-12 rounded-xl bg-trail-500 px-4 font-bold text-slate-900 disabled:opacity-40">{t('send')}</button>
      </form>
      {(state === 'failed' || state === 'rate') && <p role="alert" className="text-sm text-red-700">{t(state)}</p>}
      <p className="text-xs text-slate-600">{t('privacy')}{role === 'hero' ? ` ${t('driving')}` : ''}</p>
      {hintShare && <a href="/app/profile#phone" className="block text-sm underline">{t('shareHint')}</a>}
    </section>
  );
}
