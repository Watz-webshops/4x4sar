/**
 * Game layer, derived purely from data we already store (no extra tables, nothing to cheat on):
 * XP only counts for RESOLVED/CLOSED recoveries, so speed is never rewarded before the adventurer confirms the help.
 */
export interface HeroStats {
  resolved: number;
  fastArrivals: number; // arrived within FAST_MINUTES of the assignment
  nightRecoveries: number; // call placed between 22:00 and 06:00 (Belgian time)
  fiveStarReviews: number;
  reviewCount: number;
  avgRating: number; // plain average of received reviews, 0 when none
  hasWinch: boolean;
}

export const FAST_MINUTES = 15;
export const XP = { resolved: 100, fast: 30, night: 20, fiveStar: 25 } as const;
export const LEVEL_THRESHOLDS = [0, 150, 400, 900, 1800] as const;

export function heroXp(s: HeroStats): number {
  return s.resolved * XP.resolved + s.fastArrivals * XP.fast + s.nightRecoveries * XP.night + s.fiveStarReviews * XP.fiveStar;
}

export interface LevelInfo {
  level: number; // 1..5
  xp: number;
  xpIntoLevel: number;
  xpForLevel: number | null; // null at max level
  progress: number; // 0..1, 1 at max
}

export function levelFor(xp: number): LevelInfo {
  const safe = Math.max(0, Math.floor(xp));
  let idx = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) if (safe >= LEVEL_THRESHOLDS[i]) idx = i;
  const start = LEVEL_THRESHOLDS[idx];
  const next = LEVEL_THRESHOLDS[idx + 1];
  if (next === undefined) return { level: idx + 1, xp: safe, xpIntoLevel: safe - start, xpForLevel: null, progress: 1 };
  return { level: idx + 1, xp: safe, xpIntoLevel: safe - start, xpForLevel: next - start, progress: (safe - start) / (next - start) };
}

export type BadgeId = 'first' | 'ten' | 'night' | 'fast' | 'winch' | 'star';
export interface Badge { id: BadgeId; earned: boolean }

export function heroBadges(s: HeroStats): Badge[] {
  return [
    { id: 'first', earned: s.resolved >= 1 },
    { id: 'ten', earned: s.resolved >= 10 },
    { id: 'night', earned: s.nightRecoveries >= 1 },
    { id: 'fast', earned: s.fastArrivals >= 1 },
    { id: 'winch', earned: s.hasWinch && s.resolved >= 1 },
    { id: 'star', earned: s.reviewCount >= 3 && s.avgRating >= 4.5 },
  ];
}

/** A wink, not a reward: 0 = no title yet. Calls are never worth points. */
export function adventurerTitle(calls: number): 0 | 1 | 2 | 3 | 4 {
  if (calls >= 8) return 4; // Pechvogel-legende
  if (calls >= 5) return 3; // Vaste klant
  if (calls >= 3) return 2; // Modder-magneet
  if (calls >= 1) return 1; // Nieuwkomer
  return 0;
}

/** Whether a night recovery: hour in Belgian time. */
export function isNightHour(hour: number): boolean {
  return hour >= 22 || hour < 6;
}

export function brusselsHour(d: Date): number {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Europe/Brussels' }).format(d)) % 24;
}

/** Steps shown in the progress strip of a call (index of the current one, -1 when nothing started). */
export const STEPS = ['OPEN', 'ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'RECOVERING', 'RESOLVED'] as const;
export function stepIndex(status: string): number {
  if (status === 'MATCHING') return 0;
  if (status === 'CLOSED') return STEPS.length - 1;
  return STEPS.indexOf(status as (typeof STEPS)[number]);
}
