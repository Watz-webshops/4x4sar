import { createTranslator } from 'next-intl';
import { DEFAULT_LOCALE, isLocale, type Locale } from './config';

/**
 * Translator for a specific recipient. Push/e-mail go out in the recipient's language, not the request's:
 * `getTranslations({ locale })` would still load the request's messages, so the catalogue is loaded explicitly.
 */
export async function translatorFor(language: string | null | undefined) {
  const locale: Locale = isLocale(language) ? language : DEFAULT_LOCALE;
  const messages = (await import(`../../messages/${locale}.json`)).default;
  return createTranslator({ locale, messages });
}
