/**
 * Hero/adventurer rating: Bayesian average, so one 5-star review does not outrank
 * thirty 4.8s. Starts at PRIOR_MEAN and moves toward the real average as reviews come in.
 * Returns 0 when there are no reviews (the UI hides the rating then).
 */
export const PRIOR_MEAN = 4;
export const PRIOR_WEIGHT = 3;

export function computeRating(ratings: number[]): number {
  const valid = ratings.filter((r) => r >= 1 && r <= 5);
  if (valid.length === 0) return 0;
  const sum = valid.reduce((a, b) => a + b, 0);
  return Math.round(((PRIOR_MEAN * PRIOR_WEIGHT + sum) / (PRIOR_WEIGHT + valid.length)) * 10) / 10;
}
