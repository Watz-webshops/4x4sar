'use client';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { compress } from '@/lib/compress';

/** File input for plain forms that swaps phone photos (5-10 MB each) for small copies before the form is sent. */
export default function PhotoInput({ name, className, label }: { name: string; className?: string; label?: string }) {
  const t = useTranslations('profile');
  const sendWhenReady = useRef(false);
  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const el = e.currentTarget;
    const files = Array.from(el.files ?? []);
    if (!files.length) return;
    sendWhenReady.current = false;
    el.setCustomValidity(t('photosBusy')); // the form waits until the small copies are ready
    try {
      const dt = new DataTransfer();
      for (const f of files) dt.items.add(await compress(f));
      el.files = dt.files;
    } finally {
      el.setCustomValidity('');
    }
    // Somebody already tapped the button while the photos were being shrunk.
    if (sendWhenReady.current) { sendWhenReady.current = false; el.form?.requestSubmit(); }
  }
  return <input name={name} type="file" accept="image/*" multiple onChange={onChange} onInvalid={() => { sendWhenReady.current = true; }} className={className} aria-label={label} />;
}
