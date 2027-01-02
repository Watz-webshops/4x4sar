import { getFormatter, getTranslations } from 'next-intl/server';
import { publicName, reviewState } from '@/lib/reviews';
import Avatar from './Avatar';
import ReviewForm from './ReviewForm';
import Stars from './Stars';

/** Writing and, once both sides wrote, reading the two reviews of one call. */
export default async function ReviewPanel({ userId, incidentId }: { userId: string; incidentId: string }) {
  const st = await reviewState(userId, incidentId);
  if (!st) return null;
  const t = await getTranslations('review');
  const f = await getFormatter();
  const name = publicName(st.other);
  const date = f.dateTime(st.deadline, { day: 'numeric', month: 'long' });
  const shown = !!st.mine?.publishedAt || !!st.theirs;
  if (!st.mine && !st.open && !st.theirs) return null;
  return (
    <section id="review" className="card space-y-3" data-testid="review">
      <a href={`/app/user/${st.other.id}`} className="flex items-center gap-3">
        <Avatar file={st.other.avatarFile} name={name} className="h-11 w-11 text-lg" />
        <b>{t(st.mine || !st.open ? 'title' : st.isOwner ? 'askOwner' : 'askHero', { name })}</b>
      </a>
      {st.theirs && <div><p className="text-sm">{t('theirs', { name })}</p><Stars n={st.theirs.rating} />{st.theirs.comment && <p className="whitespace-pre-wrap break-words">{st.theirs.comment}</p>}
        <a className="text-xs underline" href={`/app/report?type=REVIEW&id=${st.theirs.id}`}>{t('report')}</a></div>}
      {st.mine && <div><p className="text-sm">{t('mine')}</p><Stars n={st.mine.rating} />{st.mine.comment && <p className="whitespace-pre-wrap break-words">{st.mine.comment}</p>}</div>}
      {!st.mine && st.open && (
        <>
          <p className="text-sm text-slate-600">{t(st.otherWrote ? 'otherWrote' : 'blind', { name, date })}</p>
          <ReviewForm incidentId={incidentId} role={st.isOwner ? 'owner' : 'hero'} />
        </>
      )}
      {st.mine && !shown && <p className="rounded bg-moss-100 p-2 text-sm">{t('waiting', { name, date })}</p>}
    </section>
  );
}
