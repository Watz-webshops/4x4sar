import { describe, expect, it } from 'vitest';
import { canCreateIncident } from './active-limit';

describe('canCreateIncident', () => {
  it('allows below the limit and blocks at it', () => {
    expect(canCreateIncident(0, 2)).toBe(true);
    expect(canCreateIncident(1, 2)).toBe(true);
    expect(canCreateIncident(2, 2)).toBe(false);
  });
});
