import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations('error');
  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pt-12 text-center">
      <p className="text-4xl">🧭</p>
      <h1 className="text-xl font-bold">{t('notFound')}</h1>
      <p className="text-slate-600">{t('notFoundBody')}</p>
      <a href="/app" className="btn-primary">{t('home')}</a>
    </main>
  );
}
