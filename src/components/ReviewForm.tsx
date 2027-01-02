import { useTranslations } from 'next-intl';
import { submitReview } from '@/app/profile-actions';

/** Plain form: stars and sending also work while the page's scripts are still loading on a bad connection. */
export default function ReviewForm({ incidentId, targetId, role }: { incidentId: string; targetId: string; role: 'owner' | 'hero' }) {
  const t = useTranslations('review');
  return (
    <form action={submitReview} className="space-y-3">
      <input type="hidden" name="incidentId" value={incidentId} />
      <input type="hidden" name="targetId" value={targetId} />
      <fieldset className="star-input flex items-center">
        <legend className="sr-only">{t('stars')}</legend>
        {[1, 2, 3, 4, 5].map((x) => (
          <label key={x} className="relative flex h-12 w-12 cursor-pointer items-center justify-center rounded-lg focus-within:ring-2 focus-within:ring-trail-500">
            <input type="radio" name="rating" value={x} required className="sr-only" aria-label={`${x} ★`} />
            <span aria-hidden="true" className="text-4xl leading-none">★</span>
          </label>
        ))}
      </fieldset>
      <textarea name="comment" maxLength={500} placeholder={t(role === 'owner' ? 'placeholderOwner' : 'placeholderHero')} aria-label={t('comment')} rows={3} className="w-full rounded-lg border p-3 text-base" />
      <button className="btn-primary">{t('submit')}</button>
    </form>
  );
}
