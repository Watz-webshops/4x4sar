import { describe, expect, it } from 'vitest';
import { parseLatLng } from './geo';

describe('parseLatLng', () => {
  it('reads form values', () => expect(parseLatLng('50.85', '4.35')).toEqual({ lat: 50.85, lng: 4.35 }));
  it('a missing value is not the equator', () => {
    expect(parseLatLng(null, null)).toBeNull();
    expect(parseLatLng('', '4.35')).toBeNull();
    expect(parseLatLng('50', undefined)).toBeNull();
  });
  it('rejects nonsense and out-of-range values', () => {
    expect(parseLatLng('abc', '4')).toBeNull();
    expect(parseLatLng('91', '4')).toBeNull();
    expect(parseLatLng('50', '-181')).toBeNull();
  });
});
