import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s?.user.isAdmin) redirect('/app');
  const t = await getTranslations('admin.nav');
  return (
    <>
      <nav className="flex gap-4 border-b bg-white px-4 py-3 text-sm">
        <a href="/admin/reports" className="underline">{t('reports')}</a>
        <a href="/admin/kpis" className="underline">{t('kpis')}</a>
        <a href="/admin/audit" className="underline">{t('audit')}</a>
        <a href="/app" className="ml-auto underline">{t('app')}</a>
      </nav>
      {children}
    </>
  );
}
