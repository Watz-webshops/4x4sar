/** How long both sides can write a review; after that what was written becomes visible and nothing can be added. */
export const REVIEW_DAYS = 14;
export const reviewDeadline = (finishedAt: Date) => new Date(finishedAt.getTime() + REVIEW_DAYS * 86_400_000);
export const reviewOpen = (finishedAt: Date, now = new Date()) => now < reviewDeadline(finishedAt);
/** Double blind: nobody can adapt their review to the other one. */
export const reviewsVisible = (written: number, finishedAt: Date, now = new Date()) => written >= 2 || !reviewOpen(finishedAt, now);
export const average = (ratings: number[]) => (ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : 0);
