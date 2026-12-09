import Link from 'next/link';
import { devShowLinks, magicLinks } from '@/auth';

export default async function Check({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const link = email && devShowLinks() ? magicLinks.get(email.toLowerCase()) : undefined;
  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-bold">Check je mailbox</h1>
      <p>We stuurden een inloglink naar {email ?? 'je e-mailadres'}. De link is 15 minuten geldig.</p>
      {link && (
        <div className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-semibold">Testmodus (DEV_SHOW_MAGIC_LINK)</p>
          <a href={link} className="break-all underline">Klik hier om in te loggen</a>
        </div>
      )}
      <Link href="/" className="text-sm underline">&larr; Terug</Link>
    </main>
  );
}
