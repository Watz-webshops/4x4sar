'use client';
import { useRef, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { chooseAvatar, removeAvatar, uploadAvatar } from '@/app/profile-actions';
import { compress } from '@/lib/compress';
import Avatar from './Avatar';

/**
 * The round photo in the header: leads to the profile, and on the profile it is the button that opens a small menu
 * with own photo, photos of my vehicles and clear.
 */
export default function AvatarButton({ file, name, vehiclePhotos }: { file: string | null; name: string; vehiclePhotos: string[] }) {
  const t = useTranslations('profile');
  const onProfile = usePathname() === '/app/profile';
  const menu = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  // In a transition, so Next handles the redirect at the end of the action.
  const run = (action: () => Promise<void>) => { menu.current?.close(); start(action); };
  const row = 'flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 text-left';
  if (!onProfile) {
    return <a href="/app/profile" aria-label={t('title')} className="flex min-h-11 min-w-11 items-center justify-center"><Avatar file={file} name={name} className="h-9 w-9 text-base" /></a>;
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => menu.current?.showModal()} aria-label={t('avatarButton')} aria-haspopup="dialog"
        className={`relative shrink-0 rounded-full ${busy ? 'animate-pulse opacity-60' : ''}`}>
        <Avatar file={file} name={name} className="h-11 w-11 text-xl" />
        <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border bg-white text-[10px]">📷</span>
      </button>
      <dialog ref={menu} aria-label={t('avatarButton')} onClick={(e) => { if (e.target === menu.current) menu.current.close(); }}
        className="mb-0 mt-auto w-full max-w-lg rounded-t-2xl bg-white p-0 text-base text-slate-900 backdrop:bg-black/50 sm:mb-auto sm:rounded-2xl">
        <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <p className="font-bold">{t('avatarButton')}</p>
          <input ref={picker} type="file" accept="image/*" hidden aria-label={t('avatarUpload')} onChange={(e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (f) run(async () => { const fd = new FormData(); fd.set('photo', await compress(f)); await uploadAvatar(fd); });
          }} />
          <button type="button" onClick={() => picker.current?.click()} className={row}>📷 {t('avatarUpload')}</button>
          {vehiclePhotos.length > 0 && (
            <div>
              <p className="text-sm">🚙 {t('avatarPick')}</p>
              <div className="flex gap-2 overflow-x-auto p-1">
                {vehiclePhotos.map((x, i) => (
                  <button key={x} type="button" aria-pressed={x === file} aria-label={t('avatarPhoto', { n: i + 1 })} onClick={() => run(() => chooseAvatar(x))}
                    className={`shrink-0 rounded-full ${x === file ? 'ring-4 ring-trail-500' : ''}`}>
                    <Avatar file={x} name="" className="h-16 w-16" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {file && <button type="button" onClick={() => run(removeAvatar)} className={row}>🗑️ {t('avatarClear')}</button>}
          <p className="text-xs text-slate-600">{t('avatarInfo')}</p>
          <button type="button" onClick={() => menu.current?.close()} className="min-h-11 w-full underline">{t('avatarClose')}</button>
        </div>
      </dialog>
    </>
  );
}
