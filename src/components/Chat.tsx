'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import Avatar from './Avatar';
import { compress } from '@/lib/compress';

interface Message { id: string; mine: boolean; name: string; avatar: string | null; text: string; photo: boolean; at: string }
interface View { messages: Message[]; seenBy: string[]; unread: number }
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
  const [{ messages, seenBy, unread }, setView] = useState<View>({ messages: [], seenBy: [], unread: 0 });
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'failed' | 'rate' | 'photo' | 'ended'>('idle');
  const list = useRef<HTMLOListElement>(null);
  const box = useRef<HTMLElement>(null);
  const inView = useRef(false);
  const picker = useRef<HTMLInputElement>(null);
  // Keeps its id until it arrived, so sending again after a lost answer never doubles the message.
  const pending = useRef<{ id?: string; text: string; photo?: File } | null>(null);
  const url = `/api/incident/${incidentId}/chat`;

  const load = useCallback(async () => {
    if (document.hidden || !navigator.onLine) return;
    const res = await fetch(`${url}${inView.current ? '?seen=1' : ''}`).catch(() => null);
    if (res?.status === 403) setState('ended');
    if (res?.ok) setView(await res.json());
  }, [url]);

  useEffect(() => {
    load();
    const i = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', load);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', load); };
  }, [load]);

  useEffect(() => {
    if (!list.current) return;
    const o = new IntersectionObserver(([e]) => { const was = inView.current; inView.current = e.isIntersecting; if (e.isIntersecting && !was) load(); }, { threshold: 0.5 });
    o.observe(list.current);
    return () => o.disconnect();
  }, [load]);

  const last = messages[messages.length - 1]?.id;
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [last]);

  /** A quick reply or a photo leaves a half-typed message alone. */
  async function send(value: string, photo?: File, typed = false) {
    const body = value.trim();
    if ((!body && !photo) || state === 'busy') return;
    const p = pending.current;
    if (!p || p.text !== body || p.photo !== photo) pending.current = { id: newId(), text: body, photo };
    setState('busy');
    const fd = new FormData();
    fd.set('id', pending.current!.id ?? ''); fd.set('text', body);
    if (photo) fd.set('photo', photo);
    const res = await fetch(url, { method: 'POST', body: fd }).catch(() => null);
    if (res?.ok) {
      setView(await res.json());
      pending.current = null; if (typed) setText(''); setState('idle');
    } else {
      if (res?.status === 415) pending.current = null;
      setState(res?.status === 403 ? 'ended' : res?.status === 429 ? 'rate' : res?.status === 415 ? 'photo' : 'failed');
    }
  }

  if (state === 'ended') return null;
  return (
    <section ref={box} id="chat" className="scroll-mt-4 space-y-3 rounded-lg border bg-white p-4" aria-label={t('title')} data-testid="chat">
      <h2 className="font-bold">💬 {t('title')}</h2>
      {unread > 0 && (
        <button type="button" data-testid="unread" onClick={() => box.current?.scrollIntoView({ block: 'start' })}
          className="fixed left-1/2 top-3 z-30 min-h-11 -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-white bg-trail-500 px-4 font-bold text-slate-900 shadow-card">💬 {t('unread', { n: unread })}</button>
      )}
      {contact && (
        <div className="flex gap-2">
          <a href={contact.tel} className="btn-secondary">📞 {t('call', { name: contact.name })}</a>
          {contact.whatsapp && <a href={contact.whatsapp} target="_blank" rel="noreferrer" className="btn-secondary">WhatsApp</a>}
        </div>
      )}
      <ol ref={list} aria-live="polite" className="max-h-64 space-y-2 overflow-y-auto">
        {messages.length === 0 && <li className="text-sm text-slate-600">{t('empty')}</li>}
        {messages.map((m) => (
          <li key={m.id} className={`flex items-end gap-2 ${m.mine ? 'justify-end' : ''}`}>
            {!m.mine && <Avatar file={m.avatar} name={m.name} />}
            <div className={`max-w-[85%] rounded-lg px-3 py-2 ${m.mine ? 'bg-moss-100' : 'bg-slate-100'}`}>
              {!m.mine && <p className="text-xs font-bold">{m.name}</p>}
              {m.photo && (
                <a href={`${url}/${m.id}`} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${url}/${m.id}`} alt={t('photoAlt', { name: m.name })} className="my-1 max-h-48 rounded"
                    onLoad={() => { if (m.id === last && list.current) list.current.scrollTop = list.current.scrollHeight; }} />
                </a>
              )}
              {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
              <p className="text-right text-xs text-slate-600">{f.dateTime(new Date(m.at), { timeStyle: 'short' })}</p>
            </div>
          </li>
        ))}
      </ol>
      {messages[messages.length - 1]?.mine && seenBy.length > 0 && <p className="text-right text-xs text-slate-600" data-testid="seen">✓ {t('seen', { names: seenBy.join(', ') })}</p>}
      <div className="flex flex-wrap gap-2">
        {QUICK[role].map((k) => (
          <button key={k} type="button" disabled={state === 'busy'} onClick={() => send(t(k))} className="min-h-11 rounded-full border bg-white px-3 text-sm">{t(k)}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text, undefined, true); }} className="flex gap-2">
        <input ref={picker} type="file" accept="image/*" hidden aria-label={t('photo')} onChange={async (e) => {
          const f0 = e.target.files?.[0]; e.target.value = '';
          if (f0) { const small = await compress(f0); send('', small); }
        }} />
        <button type="button" disabled={state === 'busy'} onClick={() => picker.current?.click()} aria-label={t('photo')} className="min-h-12 min-w-12 rounded-lg border bg-white text-xl">📷</button>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder={t('placeholder')} aria-label={t('placeholder')}
          enterKeyHint="send" autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-lg border px-3 text-base" />
        <button disabled={!text.trim() || state === 'busy'} className="min-h-12 rounded-xl bg-trail-500 px-4 font-bold text-slate-900 disabled:opacity-40">{t('send')}</button>
      </form>
      {(state === 'failed' || state === 'rate' || state === 'photo') && (
        <div role="alert" className="text-sm text-red-700">
          <p>{t(state === 'photo' ? 'photoBad' : state)}</p>
          {state !== 'photo' && pending.current && <button type="button" onClick={() => { const p = pending.current!; send(p.text, p.photo, p.text === text.trim()); }} className="min-h-11 font-bold underline">{t('retry')}</button>}
        </div>
      )}
      <p className="text-xs text-slate-600">{t('privacy')}{role === 'hero' ? ` ${t('driving')}` : ''} <a className="underline" href={`/app/report?type=INCIDENT&id=${incidentId}`}>{t('report')}</a></p>
      {hintShare && <a href="/app/profile#phone" className="block text-sm underline">{t('shareHint')}</a>}
    </section>
  );
}
