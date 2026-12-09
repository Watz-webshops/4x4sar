import { describe, expect, it } from 'vitest';
import { computeRating } from './rating';

describe('computeRating', () => {
  it('is 0 without reviews', () => expect(computeRating([])).toBe(0));
  it('does not let one 5-star review outrank many good ones', () => {
    expect(computeRating([5])).toBeLessThan(computeRating(Array(30).fill(4.8).map(Math.round)));
  });
  it('converges to the real average', () => {
    expect(computeRating(Array(100).fill(2))).toBeCloseTo(2.1, 1);
  });
  it('ignores invalid values', () => expect(computeRating([0, 7])).toBe(0));
});
