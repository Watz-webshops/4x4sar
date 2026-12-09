import { getLocale, getTranslations } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { needsRegistrationDisclaimer } from '@/lib/consent';
import { completeRegistration } from '../auth-actions';

export const dynamic = 'force-dynamic';

export default async function Welcome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await getSession();
  if (!s) redirect('/');
  if (!needsRegistrationDisclaimer(s.user)) redirect('/app');
  const { error } = await searchParams;
  const t = await getTranslations();
  const locale = await getLocale();
  const input = 'w-full rounded border p-2';
  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('welcome.title')}</h1>
      <p className="text-sm text-slate-600">{t('welcome.intro', { email: s.user.email })}</p>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-800">{t('welcome.errorDisclaimer')}</p>}
      <form action={completeRegistration} className="space-y-3 rounded-lg border bg-white p-4">
        <input name="name" defaultValue={s.user.name} placeholder={t('welcome.name')} required className={input} />
        <input name="phone" placeholder={t('welcome.phone')} className={input} />
        <select name="language" defaultValue={locale} className={input}>
          <option value="nl">Nederlands</option><option value="fr">Français</option>
          <option value="en">English</option><option value="de">Deutsch</option>
        </select>
        <fieldset className="space-y-1 text-sm">
          <legend className="font-semibold">{t('welcome.iAm')}</legend>
          <label className="flex gap-2"><input type="checkbox" name="role_adventurer" defaultChecked /> {t('welcome.roleAdventurer')}</label>
          <label className="flex gap-2"><input type="checkbox" name="role_hero" /> {t('welcome.roleHero')}</label>
        </fieldset>
        <label className="flex gap-2 rounded bg-amber-50 p-3 text-sm">
          <input type="checkbox" name="disclaimer" required /> <span>{t('disclaimer.text')}</span>
        </label>
        <button className="w-full rounded bg-slate-800 p-3 text-white">{t('welcome.submit')}</button>
      </form>
    </main>
  );
}
