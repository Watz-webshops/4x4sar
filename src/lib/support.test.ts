import { describe, expect, it } from 'vitest';
import { fitsNeed, parseNeed } from './support';
import type { HeroCandidate } from './matching';

const hero = (over: Partial<HeroCandidate> = {}): HeroCandidate => ({
  heroId: 'h', availability: 'ONLINE', radiusKm: 50, lat: 0, lng: 0, experience: 'GEVORDERD', rating: 4, equipment: [], ...over,
});

describe('support rules', () => {
  it('needs a usable winch for a winch request', () => {
    expect(fitsNeed('WINCH', hero({ equipment: ['winch'], winchCapacityKg: 5000 }), 2500)).toBe(true);
    expect(fitsNeed('WINCH', hero({ equipment: ['winch'], winchCapacityKg: 3000 }), 2500)).toBe(false); // below 1.5x
    expect(fitsNeed('WINCH', hero({ equipment: ['sand_tracks'] }), 2500)).toBe(false);
  });
  it('equipment request wants a well-stocked hero, hands anyone', () => {
    expect(fitsNeed('EQUIPMENT', hero({ equipment: ['winch', 'compressor', 'sand_tracks'] }))).toBe(true);
    expect(fitsNeed('EQUIPMENT', hero({ equipment: ['winch'] }))).toBe(false);
    expect(fitsNeed('HANDS', hero())).toBe(true);
    expect(fitsNeed('OTHER', hero())).toBe(true);
  });
  it('unknown needs fall back to OTHER', () => {
    expect(parseNeed('WINCH')).toBe('WINCH');
    expect(parseNeed('drop table')).toBe('OTHER');
    expect(parseNeed(undefined)).toBe('OTHER');
  });
});
