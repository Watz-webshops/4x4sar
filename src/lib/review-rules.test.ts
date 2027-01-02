import { describe, expect, it } from 'vitest';
import { average, reviewOpen, reviewsVisible } from './review-rules';

const done = new Date('2026-05-01T12:00:00Z');
const day = (n: number) => new Date(done.getTime() + n * 86_400_000);

describe('review rules', () => {
  it('stays hidden while only one side wrote', () => expect(reviewsVisible(1, done, day(13))).toBe(false));
  it('opens when both wrote', () => expect(reviewsVisible(2, done, day(1))).toBe(true));
  it('opens after 14 days, and then nobody can add one', () => {
    expect(reviewsVisible(1, done, day(14))).toBe(true);
    expect(reviewOpen(done, day(14))).toBe(false);
  });
  it('average has one decimal', () => { expect(average([5, 4, 4])).toBe(4.3); expect(average([])).toBe(0); });
});
