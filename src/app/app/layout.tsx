import { redirect } from 'next/navigation';
import { getSession } from '@/lib/session';
import { needsRegistrationDisclaimer } from '@/lib/consent';
import Header from '@/components/Header';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect('/');
  if (needsRegistrationDisclaimer(s.user)) redirect('/welcome');
  return (
    <>
      <Header s={s} />
      <main className="mx-auto max-w-md p-4">{children}</main>
    </>
  );
}
