import { describe, expect, it } from 'vitest';
import { dueSteps, splitRounds } from './escalation';

const t0 = new Date('2026-01-01T12:00:00Z');
const at = (min: number) => new Date(t0.getTime() + min * 60_000);

describe('escalation', () => {
  it('fires step 1 immediately and later steps at 5, 10 and 15 minutes', () => {
    expect(dueSteps(t0, at(0), 0).map((s) => s.step)).toEqual([1]);
    expect(dueSteps(t0, at(4.9), 1)).toHaveLength(0);
    expect(dueSteps(t0, at(5), 1).map((s) => s.step)).toEqual([2]);
    expect(dueSteps(t0, at(10), 2).map((s) => s.step)).toEqual([3]);
    expect(dueSteps(t0, at(15), 3).map((s) => s.step)).toEqual([4]);
  });
  it('catches up on missed steps and never repeats completed ones', () => {
    expect(dueSteps(t0, at(20), 1).map((s) => s.step)).toEqual([2, 3, 4]);
    expect(dueSteps(t0, at(20), 4)).toHaveLength(0);
  });
  it('supports a time scale for testing', () => {
    expect(dueSteps(t0, at(0.1), 1, 0.02).map((s) => s.step)).toEqual([2]);
  });
  it('splits the ranked heroes into two rounds', () => {
    expect(splitRounds([1, 2, 3, 4, 5])).toEqual([[1, 2, 3], [4, 5]]);
    expect(splitRounds([1])).toEqual([[1], []]);
  });
});
