import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import Header from '@/components/Header';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect('/');
  return (
    <>
      <Header s={s} />
      <main className="mx-auto max-w-md p-4">{children}</main>
    </>
  );
}
