import { describe, expect, it } from 'vitest';
import { matchHeroes, score, type HeroCandidate } from './matching';

const base: HeroCandidate = {
  heroId: 'h1',
  availability: 'ONLINE',
  radiusKm: 50,
  lat: 50.85,
  lng: 4.35,
  experience: 'GEVORDERD',
  rating: 4,
  equipment: ['winch', 'snatch_strap'],
};
const incident = { lat: 50.85, lng: 4.35 };

describe('matching', () => {
  it('excludes offline and busy heroes', () => {
    expect(matchHeroes([{ ...base, availability: 'OFFLINE' }], incident)).toHaveLength(0);
    expect(matchHeroes([{ ...base, availability: 'BUSY' }], incident)).toHaveLength(0);
  });
  it('excludes heroes outside radius, keeps unlimited', () => {
    const far = { ...base, lat: 48.85, lng: 2.35 };
    expect(matchHeroes([{ ...far, radiusKm: 25 }], incident)).toHaveLength(0);
    expect(matchHeroes([{ ...far, radiusKm: null }], incident)).toHaveLength(1);
  });
  it('excludes heroes whose recovery capacity is too low', () => {
    const light = { ...base, maxRecoveryWeightKg: 2000 };
    expect(matchHeroes([light], { ...incident, vehicleWeightKg: 2500 })).toHaveLength(0);
    expect(matchHeroes([light], { ...incident, vehicleWeightKg: 1800 })).toHaveLength(1);
    expect(matchHeroes([light], incident)).toHaveLength(1);
  });
  it('scores with 40/30/20/10 weights', () => {
    const perfect: HeroCandidate = {
      ...base,
      experience: 'EXPERT',
      rating: 5,
      equipment: ['winch', 'snatch_strap', 'kinetic_rope', 'sand_tracks', 'compressor', 'high_lift_jack', 'first_aid'],
    };
    expect(score(perfect, 0)).toBe(100);
  });
  it('sorts best first', () => {
    const better = { ...base, heroId: 'h2', experience: 'EXPERT' as const, rating: 5 };
    expect(matchHeroes([base, better], incident)[0].heroId).toBe('h2');
  });
});

describe('winch capacity', () => {
  const heavy = { lat: 50.85, lng: 4.35, vehicleWeightKg: 3000 };
  const h = { heroId: 'w', availability: 'ONLINE' as const, radiusKm: 50, lat: 50.85, lng: 4.35, experience: 'REGELMATIG' as const, rating: 4, equipment: ['winch'] };
  it('does not count a winch that is too weak for the vehicle', () => {
    const weak = matchHeroes([{ ...h, winchCapacityKg: 3500 }], heavy)[0].score;
    const strong = matchHeroes([{ ...h, winchCapacityKg: 5000 }], heavy)[0].score;
    expect(strong).toBeGreaterThan(weak);
  });
  it('counts the winch when capacity or weight is unknown', () => {
    const a = matchHeroes([h], heavy)[0].score;
    const b = matchHeroes([{ ...h, winchCapacityKg: 9000 }], heavy)[0].score;
    expect(a).toBe(b);
  });
});
