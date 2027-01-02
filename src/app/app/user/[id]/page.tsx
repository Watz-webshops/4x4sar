import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import Avatar from '@/components/Avatar';
import Stars from '@/components/Stars';
import { publicProfile, publishDueReviews } from '@/lib/reviews';
import { requireSession } from '@/lib/session';

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  await publishDueReviews();
  const p = await publicProfile(s.user.id, id);
  if (!p) notFound();
  const t = await getTranslations('review');
  const f = await getFormatter();
  return (
    <div className="space-y-4">
      <header className="card flex items-center gap-4">
        <Avatar file={p.avatar} name={p.name} className="h-16 w-16 text-2xl" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold">{p.name}</h1>
          <p>{p.count ? <><b>★ {f.number(p.average, { minimumFractionDigits: 1 })}</b> · {t('count', { n: p.count })}</> : t('none')}</p>
          {p.helped > 0 && <p className="text-sm text-slate-600">{t('helped', { n: p.helped })}</p>}
        </div>
      </header>
      <ul className="space-y-3">
        {p.reviews.map((r) => (
          <li key={r.id} className="card space-y-1" data-testid="public-review">
            <div className="flex items-center gap-2">
              <Avatar file={r.byAvatar} name={r.by} />
              <b className="min-w-0 truncate">{r.by}</b>
              <span className="ml-auto shrink-0 text-xs text-slate-600">{f.dateTime(r.at, { month: 'long', year: 'numeric' })}</span>
            </div>
            <p><Stars n={r.rating} /> <span className="text-xs text-slate-600">{t(r.asHero ? 'asHero' : 'asAdventurer')}</span></p>
            {r.comment && <p className="whitespace-pre-wrap break-words">{r.comment}</p>}
            {id === s.user.id && <a className="inline-flex min-h-11 items-center text-xs underline" href={`/app/report?type=REVIEW&id=${r.id}`}>{t('report')}</a>}
          </li>
        ))}
      </ul>
    </div>
  );
}
