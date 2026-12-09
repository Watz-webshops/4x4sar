import { describe, expect, it } from 'vitest';
import { validateReport } from './reports';

describe('validateReport', () => {
  it('accepts a valid report and trims the reason', () => {
    const r = validateReport({ targetType: 'INCIDENT', targetId: ' abc ', reason: '  Nep oproep  ' });
    expect(r).toEqual({ ok: true, value: { targetType: 'INCIDENT', targetId: 'abc', reason: 'Nep oproep' } });
  });
  it('rejects unknown type, empty target and short reason', () => {
    expect(validateReport({ targetType: 'CHAT', targetId: 'a', reason: 'xxx' }).ok).toBe(false);
    expect(validateReport({ targetType: 'USER', targetId: ' ', reason: 'xxx' }).ok).toBe(false);
    expect(validateReport({ targetType: 'USER', targetId: 'a', reason: 'x' }).ok).toBe(false);
  });
});
