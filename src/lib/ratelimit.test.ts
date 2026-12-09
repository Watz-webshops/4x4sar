import { describe, expect, it } from 'vitest';
import { LIMITS, decide } from './ratelimit';

const now = new Date('2026-01-01T12:00:00Z');
const hourAgo = new Date(now.getTime() - 3600_000 + 60_000); // 59 min ago

describe('rate limit decision', () => {
  it('allows up to the limit and blocks after it', () => {
    expect(decide(4, 5, hourAgo, now, 86_400_000)).toEqual({ ok: true, remaining: 0 });
    expect(decide(5, 5, hourAgo, now, 86_400_000).ok).toBe(false);
  });
  it('reports when the oldest event leaves the window', () => {
    const d = decide(20, 20, hourAgo, now, 3600_000);
    expect(d).toEqual({ ok: false, retryAfterSec: 60 });
  });
  it('checks a batch of events at once (photos)', () => {
    expect(decide(48, 50, hourAgo, now, 86_400_000, 2).ok).toBe(true);
    expect(decide(48, 50, hourAgo, now, 86_400_000, 3).ok).toBe(false);
  });
  it('uses the limits from the PRD', () => {
    expect(LIMITS.register.limit).toBe(5);
    expect(LIMITS.login.limit).toBe(20);
    expect(LIMITS.incident.limit).toBe(10);
    expect(LIMITS.photo.limit).toBe(50);
  });
});
