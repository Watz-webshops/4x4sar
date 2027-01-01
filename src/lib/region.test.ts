import { describe, expect, it } from 'vitest';
import { regionName } from './region';

describe('regionName', () => {
  it('names the nearest place', () => {
    expect(regionName(50.86, 4.36)).toBe('Brussel');
    expect(regionName(51.2, 4.41)).toBe('Antwerpen');
  });
  it('returns null far from any known place', () => {
    expect(regionName(45, 0)).toBeNull();
  });
});
