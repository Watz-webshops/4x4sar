import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import ReviewPanel from '@/components/ReviewPanel';
import { publishDueReviews, reviewState } from '@/lib/reviews';
import { requireSession } from '@/lib/session';

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await requireSession();
  await publishDueReviews();
  const st = await reviewState(s.user.id, id);
  if (!st) notFound();
  const t = await getTranslations();
  return (
    <div className="space-y-4">
      <a href={st.isOwner ? `/app/incident/${id}` : '/app/hero'} className="inline-flex min-h-11 items-center text-sm underline">&larr; {t('common.back')}</a>
      {st.mine || st.open || st.theirs ? <ReviewPanel userId={s.user.id} incidentId={id} /> : <p className="card">{t('review.closed')}</p>}
    </div>
  );
}
