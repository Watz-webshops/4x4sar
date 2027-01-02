/** The photo somebody picked from their vehicles, or the first letter of their name. Works in server and client components. */
export default function Avatar({ file, name, className = 'h-8 w-8 text-sm' }: { file: string | null | undefined; name: string; className?: string }) {
  const base = `inline-flex shrink-0 items-center justify-center rounded-full ${className}`;
  // Decorative: the name is always written next to it.
  // eslint-disable-next-line @next/next/no-img-element
  if (file) return <img src={`/api/photo/${file}`} alt="" data-testid="avatar" className={`${base} bg-slate-200 object-cover`} />;
  return <span aria-hidden="true" className={`${base} bg-trail-500 font-bold uppercase text-slate-900`}>{name.trim().charAt(0) || '?'}</span>;
}
