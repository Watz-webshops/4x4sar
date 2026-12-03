import { submitReview } from '@/app/profile-actions';

export default function ReviewForm({ incidentId, label }: { incidentId: string; label: string }) {
  return (
    <form action={submitReview} className="space-y-2 rounded-lg border bg-white p-4">
      <input type="hidden" name="incidentId" value={incidentId} />
      <p className="font-semibold">{label}</p>
      <div className="flex gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex items-center gap-1">
            <input type="radio" name="rating" value={n} required defaultChecked={n === 5} /> {n}★
          </label>
        ))}
      </div>
      <textarea name="comment" placeholder="Feedback (optioneel)" rows={2} className="w-full rounded border p-2" />
      <button className="w-full rounded bg-slate-800 p-3 text-white">Beoordeling versturen</button>
    </form>
  );
}
