'use client';
import { useTranslations } from 'next-intl';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('error');
  return (
    <main className="mx-auto max-w-md space-y-4 p-4 pt-12 text-center">
      <p className="text-4xl">🛠️</p>
      <h1 className="text-xl font-bold">{t('title')}</h1>
      <p className="text-slate-600">{t('body')}</p>
      <button onClick={reset} className="btn-primary">{t('retry')}</button>
      <a href="/app" className="btn-secondary">{t('home')}</a>
    </main>
  );
}
