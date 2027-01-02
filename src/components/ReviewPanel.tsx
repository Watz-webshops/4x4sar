import { getFormatter, getTranslations } from 'next-intl/server';
import { publicName, reviewState } from '@/lib/reviews';
import Avatar from './Avatar';
import ReviewForm from './ReviewForm';
import Stars from './Stars';

/** Writing and, once both sides wrote, reading the reviews of one call: one card per person, only the next form unfolded. */
export default async function ReviewPanel({ userId, incidentId }: { userId: string; incidentId: string }) {
  const st = await reviewState(userId, incidentId);
  if (!st) return null;
  const t = await getTranslations('review');
  const f = await getFormatter();
  const date = f.dateTime(st.deadline, { day: 'numeric', month: 'long' });
  const next = st.shown.find((p) => !p.mine && st.open)?.other.id;
  return st.shown.map(({ other, mine, theirs, otherWrote, extraHero }) => {
    const name = publicName(other);
    const write = !mine && st.open;
    const face = <Avatar file={other.avatarFile} name={name} className="h-11 w-11 text-lg" />;
    const title = <b>{t(!write ? 'title' : st.isOwner ? 'askOwner' : 'askHero', { name })}{extraHero && <span className="block text-xs font-normal">🤝 {t('extraHero')}</span>}</b>;
    if (write) {
      return (
        <details key={other.id} open={other.id === next} className="card" data-testid="review">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3">{face}{title}<span aria-hidden className="ml-auto">⭐</span></summary>
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-600">{t(otherWrote ? 'otherWrote' : 'blind', { name, date })}</p>
            <ReviewForm incidentId={incidentId} targetId={other.id} role={st.isOwner ? 'owner' : 'hero'} />
          </div>
        </details>
      );
    }
    return (
      <section key={other.id} className="card space-y-3" data-testid="review">
        <a href={`/app/user/${other.id}`} className="flex items-center gap-3">{face}{title}</a>
        {theirs && <div><p className="text-sm">{t('theirs', { name })}</p><Stars n={theirs.rating} />{theirs.comment && <p className="whitespace-pre-wrap break-words">{theirs.comment}</p>}
          <a className="text-xs underline" href={`/app/report?type=REVIEW&id=${theirs.id}`}>{t('report')}</a></div>}
        {mine && <div><p className="text-sm">{t('mine')}</p><Stars n={mine.rating} />{mine.comment && <p className="whitespace-pre-wrap break-words">{mine.comment}</p>}</div>}
        {mine && !mine.publishedAt && <p className="rounded bg-moss-100 p-2 text-sm">{t('waiting', { name, date })}</p>}
      </section>
    );
  });
}
