import { demoEnabled } from '@/lib/session';

export default function Landing() {
  const demo = demoEnabled();
  return (
    <main className="mx-auto max-w-md p-6 space-y-6">
      <h1 className="text-3xl font-bold">Recovery Heroes</h1>
      <p className="text-lg">Van vastzitten naar hulp onderweg in enkele minuten.</p>
      {demo ? (
        <section className="rounded-lg border bg-white p-4 space-y-3">
          <h2 className="font-semibold">Demo-login</h2>
          <a href="/api/demo-login?as=adventurer" className="block rounded bg-red-600 p-3 text-center text-white">Login als Avonturier (Ann)</a>
          <a href="/api/demo-login?as=hero" className="block rounded bg-emerald-700 p-3 text-center text-white">Login als Hero (Hugo, in bereik)</a>
          <a href="/api/demo-login?as=both" className="block rounded bg-slate-800 p-3 text-center text-white">Login als Beide (Bea)</a>
          <a href="/api/demo-login?as=farhero" className="block rounded border p-3 text-center">Hero buiten bereik (Felix)</a>
          <p className="text-xs text-slate-500">Tip: open een tweede browserprofiel of incognito-venster om beide rollen tegelijk te testen.</p>
        </section>
      ) : (
        <p>Login volgt (Auth.js).</p>
      )}
    </main>
  );
}
