import { getLocale } from 'next-intl/server';
import { LANG_NAMES, LOCALES } from '@/i18n/config';

export default async function LanguageSwitcher({ back }: { back: string }) {
  const current = await getLocale();
  return (
    <nav aria-label="Language" className="flex gap-2 text-sm">
      {LOCALES.map((l) => (
        <a key={l} href={`/api/lang?to=${l}&back=${encodeURIComponent(back)}`} hrefLang={l} lang={l}
          className={l === current ? 'font-bold underline' : 'underline'} aria-current={l === current}>
          {LANG_NAMES[l]}
        </a>
      ))}
    </nav>
  );
}
