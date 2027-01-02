import { describe, expect, it } from 'vitest';
import { average, reviewOpen, reviewPartners } from './review-rules';

const done = new Date('2026-05-01T12:00:00Z');
const day = (n: number) => new Date(done.getTime() + n * 86_400_000);
const call = { ownerId: 'ann', assignedHeroId: 'hugo', status: 'RESOLVED' };

describe('review rules', () => {
  it('can be written for 14 days', () => { expect(reviewOpen(done, day(13))).toBe(true); expect(reviewOpen(done, day(14))).toBe(false); });
  it('the adventurer reviews every hero, each hero only the adventurer', () => {
    expect(reviewPartners('ann', call, ['bea'])).toEqual(['hugo', 'bea']);
    expect(reviewPartners('hugo', call, ['bea'])).toEqual(['ann']);
    expect(reviewPartners('bea', call, ['bea'])).toEqual(['ann']);
  });
  it('nobody else, and not before the end', () => {
    expect(reviewPartners('felix', call, ['bea'])).toEqual([]);
    expect(reviewPartners('ann', { ...call, status: 'RECOVERING' }, [])).toEqual([]);
    expect(reviewPartners('ann', { ...call, status: 'CANCELLED' }, [])).toEqual([]);
  });
  it('average has one decimal', () => { expect(average([5, 4, 4])).toBe(4.3); expect(average([])).toBe(0); });
});
