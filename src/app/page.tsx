import { demoEnabled } from '@/lib/session';
import { oauthProviders } from '@/auth';
import { oauthLogin, requestMagicLink } from './auth-actions';

export default async function Landing({ searchParams }: { searchParams: Promise<{ error?: string; retry?: string; deleted?: string }> }) {
  const { error, retry, deleted } = await searchParams;
  const demo = demoEnabled();
  return (
    <main className="mx-auto max-w-md space-y-6 p-6">
      <h1 className="text-3xl font-bold">Recovery Heroes</h1>
      <p className="text-lg">Van vastzitten naar hulp onderweg in enkele minuten.</p>

      <section className="space-y-3 rounded-lg border bg-white p-4">
        <h2 className="font-semibold">Inloggen of registreren</h2>
        {deleted && <p className="rounded bg-green-50 p-2 text-sm text-green-800">Je account is verwijderd.</p>}
        {error === 'email' && <p className="rounded bg-red-50 p-2 text-sm text-red-800">Controleer je e-mailadres.</p>}
        {error === 'rate' && <p className="rounded bg-red-50 p-2 text-sm text-red-800">Te veel pogingen. Probeer opnieuw over {retry ?? '?'} minuten.</p>}
        <form action={requestMagicLink} className="space-y-2">
          <input name="email" type="email" required placeholder="jouw@email.be" className="w-full rounded border p-3" />
          <button className="w-full rounded bg-slate-800 p-3 text-white">Stuur me een inloglink</button>
        </form>
        {(oauthProviders.google || oauthProviders.apple) && (
          <div className="space-y-2 border-t pt-3">
            {oauthProviders.google && (
              <form action={oauthLogin}><input type="hidden" name="provider" value="google" />
                <button className="w-full rounded border p-3">Doorgaan met Google</button></form>
            )}
            {oauthProviders.apple && (
              <form action={oauthLogin}><input type="hidden" name="provider" value="apple" />
                <button className="w-full rounded border p-3">Doorgaan met Apple</button></form>
            )}
          </div>
        )}
      </section>

      {demo && (
        <section className="space-y-3 rounded-lg border bg-white p-4">
          <h2 className="font-semibold">Demo-login</h2>
          <a href="/api/demo-login?as=adventurer" className="block rounded bg-red-600 p-3 text-center text-white">Login als Avonturier (Ann)</a>
          <a href="/api/demo-login?as=hero" className="block rounded bg-emerald-700 p-3 text-center text-white">Login als Hero (Hugo, in bereik)</a>
          <a href="/api/demo-login?as=both" className="block rounded bg-slate-800 p-3 text-center text-white">Login als Beide (Bea)</a>
          <a href="/api/demo-login?as=farhero" className="block rounded border p-3 text-center">Hero buiten bereik (Felix)</a>
          <a href="/api/demo-login?as=admin" className="block rounded border p-3 text-center">Moderator (Mo)</a>
          <p className="text-xs text-slate-500">Tip: open een tweede browserprofiel of incognito-venster om beide rollen tegelijk te testen.</p>
        </section>
      )}
    </main>
  );
}
