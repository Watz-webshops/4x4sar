import { describe, expect, it } from 'vitest';
import { FINISHED, INACTIVE, isFinished, isInactive, isWaiting, parseCancelReason } from './status';

describe('status groups', () => {
  it('a cancelled call is inactive but never a finished recovery', () => {
    expect(isInactive('CANCELLED')).toBe(true);
    expect(isFinished('CANCELLED')).toBe(false);
  });
  it('every finished status is inactive', () => {
    expect(FINISHED.every((s) => (INACTIVE as readonly string[]).includes(s))).toBe(true);
    expect(isWaiting('MATCHING')).toBe(true);
    expect(isWaiting('ASSIGNED')).toBe(false);
  });
  it('unknown cancel reasons fall back', () => {
    expect(parseCancelReason('FREED')).toBe('FREED');
    expect(parseCancelReason('x')).toBe('MISTAKE');
    expect(parseCancelReason(null)).toBe('MISTAKE');
  });
});
