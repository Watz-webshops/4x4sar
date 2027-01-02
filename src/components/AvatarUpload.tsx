'use client';
import { useRef, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { removeAvatar, uploadAvatar } from '@/app/profile-actions';
import { compress } from '@/lib/compress';

/** Own photo as avatar: picking one is enough, no separate save button. */
export default function AvatarUpload({ hasAvatar }: { hasAvatar: boolean }) {
  const t = useTranslations('profile');
  const picker = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  return (
    <form className="flex flex-wrap gap-2">
      <input ref={picker} type="file" accept="image/*" hidden aria-label={t('avatarUpload')} onChange={(e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        // In a transition, so Next handles the redirect at the end of the action.
        start(async () => {
          const fd = new FormData();
          fd.set('photo', await compress(f));
          await uploadAvatar(fd);
        });
      }} />
      <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="min-h-11 rounded border bg-white px-3 text-sm">📷 {t(busy ? 'photosBusy' : 'avatarUpload')}</button>
      {hasAvatar && <button formAction={removeAvatar} className="min-h-11 px-2 text-sm underline">{t('avatarClear')}</button>}
    </form>
  );
}
