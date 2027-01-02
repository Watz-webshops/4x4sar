export default function Stars({ n }: { n: number }) {
  return <span role="img" aria-label={`${n}/5`} className="text-trail-500">{'★'.repeat(n)}<span className="text-slate-300">{'★'.repeat(5 - n)}</span></span>;
}
