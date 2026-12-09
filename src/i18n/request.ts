import { cookies, headers } from 'next/headers';
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, fromAcceptLanguage, isLocale, type Locale } from './config';

/** Locale resolution: cookie `lang` (switcher, profile) -> signed-in user's language -> Accept-Language -> nl. */
export default getRequestConfig(async () => {
  const jar = await cookies();
  const c = jar.get('lang')?.value;
  let locale: Locale | undefined = isLocale(c) ? c : undefined;
  if (!locale) {
    // A signed-in user's stored language beats the browser default (e.g. on a new device).
    // Dynamic import: session -> auth -> next-intl would otherwise form an import cycle with this file.
    try { const { getSession } = await import('@/lib/session'); const l = (await getSession())?.user.language; if (isLocale(l)) locale = l; } catch { /* no session */ }
  }
  locale ??= fromAcceptLanguage((await headers()).get('accept-language')) ?? DEFAULT_LOCALE;
  return {
    locale,
    timeZone: 'Europe/Brussels',
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
