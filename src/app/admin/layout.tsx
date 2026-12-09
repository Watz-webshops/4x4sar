import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s?.user.isAdmin) redirect('/app');
  return (
    <>
      <nav className="flex gap-4 border-b bg-white px-4 py-3 text-sm">
        <a href="/admin/reports" className="underline">Meldingen</a>
        <a href="/admin/kpis" className="underline">KPI&apos;s</a>
        <a href="/admin/audit" className="underline">Audit</a>
        <a href="/app" className="ml-auto underline">Naar de app</a>
      </nav>
      {children}
    </>
  );
}
