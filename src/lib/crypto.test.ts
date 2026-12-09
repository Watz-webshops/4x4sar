import { beforeAll, describe, expect, it } from 'vitest';
import { decryptPII, encryptPII, isEncrypted } from './crypto';

beforeAll(() => { process.env.PII_KEY = 'a'.repeat(64); });

describe('PII encryption', () => {
  it('round-trips and never stores plain text', () => {
    const enc = encryptPII('+32 470 11 22 33')!;
    expect(isEncrypted(enc)).toBe(true);
    expect(enc).not.toContain('470');
    expect(decryptPII(enc)).toBe('+32 470 11 22 33');
  });
  it('uses a fresh IV per value', () => {
    expect(encryptPII('1-ABC-123')).not.toBe(encryptPII('1-ABC-123'));
  });
  it('passes legacy plain values through and keeps empty values empty', () => {
    expect(decryptPII('0470 11 22 33')).toBe('0470 11 22 33');
    expect(encryptPII('')).toBeNull();
    expect(encryptPII(null)).toBeNull();
    expect(decryptPII(null)).toBeNull();
  });
  it('does not double encrypt', () => {
    const enc = encryptPII('x')!;
    expect(encryptPII(enc)).toBe(enc);
  });
  it('detects tampering', () => {
    const enc = encryptPII('geheim')!;
    const parts = enc.split(':');
    parts[4] = Buffer.from('tampered').toString('base64');
    expect(() => decryptPII(parts.join(':'))).toThrow();
  });
});
