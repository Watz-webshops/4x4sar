import { describe, expect, it } from 'vitest';
import { adventurerTitle, brusselsHour, heroBadges, heroXp, isNightHour, levelFor, stepIndex, type HeroStats } from './gamification';

const base: HeroStats = { resolved: 0, fastArrivals: 0, nightRecoveries: 0, fiveStarReviews: 0, reviewCount: 0, avgRating: 0, hasWinch: false };

describe('xp and levels', () => {
  it('counts only finished work', () => {
    expect(heroXp(base)).toBe(0);
    expect(heroXp({ ...base, resolved: 2, fastArrivals: 1, nightRecoveries: 1, fiveStarReviews: 2 })).toBe(200 + 30 + 20 + 50);
  });
  it('levels and progress', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, progress: 0, xpForLevel: 150 });
    expect(levelFor(75).progress).toBe(0.5);
    expect(levelFor(150).level).toBe(2);
    expect(levelFor(399).level).toBe(2);
    expect(levelFor(1800)).toMatchObject({ level: 5, progress: 1, xpForLevel: null });
    expect(levelFor(-5).level).toBe(1);
  });
});

describe('badges and titles', () => {
  it('awards badges from stats', () => {
    const none = heroBadges(base).filter((b) => b.earned);
    expect(none).toHaveLength(0);
    const b = heroBadges({ ...base, resolved: 10, nightRecoveries: 1, fastArrivals: 1, hasWinch: true, reviewCount: 3, avgRating: 4.7 });
    expect(b.every((x) => x.earned)).toBe(true);
    expect(heroBadges({ ...base, hasWinch: true }).find((x) => x.id === 'winch')?.earned).toBe(false); // needs a real recovery
    expect(heroBadges({ ...base, reviewCount: 2, avgRating: 5 }).find((x) => x.id === 'star')?.earned).toBe(false);
  });
  it('adventurer titles are a wink', () => {
    expect([0, 1, 3, 5, 8, 20].map(adventurerTitle)).toEqual([0, 1, 2, 3, 4, 4]);
  });
});

describe('helpers', () => {
  it('night hours', () => {
    expect([21, 22, 3, 5, 6].map(isNightHour)).toEqual([false, true, true, true, false]);
  });
  it('Brussels hour (winter = UTC+1)', () => {
    expect(brusselsHour(new Date('2026-01-10T21:30:00Z'))).toBe(22);
  });
  it('step index', () => {
    expect([stepIndex('MATCHING'), stepIndex('ASSIGNED'), stepIndex('RECOVERING'), stepIndex('CLOSED')]).toEqual([0, 1, 4, 5]);
  });
});
