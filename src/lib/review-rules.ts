import { isFinished } from './status';

/** How long both sides can write a review; after that what was written becomes visible and nothing can be added. */
export const REVIEW_DAYS = 14;
export const reviewDeadline = (finishedAt: Date) => new Date(finishedAt.getTime() + REVIEW_DAYS * 86_400_000);
export const reviewOpen = (finishedAt: Date, now = new Date()) => now < reviewDeadline(finishedAt);
export const average = (ratings: number[]) => (ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : 0);

/** Who reviews whom: the adventurer and every hero who helped, in pairs. Heroes do not review each other. */
export function reviewPartners(userId: string, inc: { ownerId: string; assignedHeroId: string | null; status: string }, helpers: string[]): string[] {
  if (!isFinished(inc.status) || !inc.assignedHeroId) return [];
  const heroes = [inc.assignedHeroId, ...helpers];
  return userId === inc.ownerId ? heroes : heroes.includes(userId) ? [inc.ownerId] : [];
}
