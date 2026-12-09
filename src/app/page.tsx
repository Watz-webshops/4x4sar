import { getTranslations } from 'next-intl/server';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { demoEnabled } from '@/lib/session';
import { oauthProviders } from '@/auth';
import { oauthLogin, requestMagicLink } from './auth-actions';

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string; retry?: string; deleted?: string }> }) {
  const { error, retry, deleted } = await searchParams;
  const demo = demoEnabled();
  const t = await getTranslations();
  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <LanguageSwitcher back="/" />
      <h1 className="text-3xl font-bold">{t('common.appName')}</h1>
      <p className="text-lg">{t('common.tagline')}</p>

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="font-semibold">{t('landing.loginTitle')}</h2>
        {deleted && <p className="rounded bg-green-50 p-2 text-sm text-green-800">{t('landing.deleted')}</p>}
        {error === 'email' && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{t('landing.errorEmail')}</p>}
        {error === 'rate' && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{t('landing.errorRate', { minutes: retry ?? '?' })}</p>}
        <form action={requestMagicLink} className="space-y-2">
          <input name="email" type="email" required placeholder={t('landing.emailPlaceholder')} className="w-full rounded border p-3" />
          <button className="w-full rounded bg-slate-800 p-3 text-white">{t('landing.sendLink')}</button>
        </form>
        {(oauthProviders.google || oauthProviders.apple) && (
          <div className="space-y-2 border-t pt-3">
            {oauthProviders.google && (
              <form action={oauthLogin}><input type="hidden" name="provider" value="google" />
                <button className="w-full rounded border p-3">{t('landing.google')}</button></form>
            )}
            {oauthProviders.apple && (
              <form action={oauthLogin}><input type="hidden" name="provider" value="apple" />
                <button className="w-full rounded border p-3">{t('landing.apple')}</button></form>
            )}
          </div>
        )}
      </section>

      {demo && (
        <section className="space-y-3 rounded-lg border bg-white p-4">
          <h2 className="font-semibold">{t('landing.demoTitle')}</h2>
          <a href="/api/demo-login?as=adventurer" className="block rounded bg-red-600 p-3 text-center text-white">{t('landing.demoAdventurer')}</a>
          <a href="/api/demo-login?as=hero" className="block rounded bg-emerald-700 p-3 text-center text-white">{t('landing.demoHero')}</a>
          <a href="/api/demo-login?as=both" className="block rounded bg-slate-800 p-3 text-center text-white">{t('landing.demoBoth')}</a>
          <a href="/api/demo-login?as=farhero" className="block rounded border p-3 text-center">{t('landing.demoFar')}</a>
          <a href="/api/demo-login?as=admin" className="block rounded border p-3 text-center">{t('landing.demoAdmin')}</a>
          <p className="text-xs text-slate-500">{t('landing.demoTip')}</p>
        </section>
      )}
    </main>
  );
}
