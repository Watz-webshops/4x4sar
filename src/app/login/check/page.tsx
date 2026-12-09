import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { devShowLinks, magicLinks } from '@/auth';

export default async function Check({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const t = await getTranslations('check');
  const link = email && devShowLinks() ? magicLinks.get(email.toLowerCase()) : undefined;
  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p>{t('body', { email: email ?? '…' })}</p>
      {link && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-semibold">{t('devTitle')}</p>
          <a href={link} className="break-all underline">{t('devLink')}</a>
        </div>
      )}
      <Link href="/" className="text-sm underline">&larr; {(await getTranslations('common'))('back')}</Link>
    </main>
  );
}
