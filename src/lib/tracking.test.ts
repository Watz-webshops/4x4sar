import { describe, expect, it } from 'vitest';
import { counterpartView, etaMinutes, isStale, otherRole, parsePosition, trackRole } from './tracking';

const inc = { ownerId: 'o', assignedHeroId: 'h', status: 'EN_ROUTE' };

describe('trackRole', () => {
  it('lets only the owner and the assigned hero participate', () => {
    expect(trackRole('o', inc)).toBe('owner');
    expect(trackRole('h', inc)).toBe('hero');
    expect(trackRole('x', inc)).toBeNull();
  });
  it('is closed before assignment and after resolution', () => {
    for (const status of ['OPEN', 'MATCHING', 'RESOLVED', 'CLOSED']) expect(trackRole('o', { ...inc, status })).toBeNull();
    expect(trackRole('h', { ...inc, assignedHeroId: null })).toBeNull();
  });
  it('maps to the counterpart', () => {
    expect(otherRole('owner')).toBe('hero');
    expect(otherRole('hero')).toBe('owner');
  });
});

describe('etaMinutes', () => {
  it('uses reported speed, falling back to 40 km/h when standing still or unknown', () => {
    expect(etaMinutes(60, 60)).toBe(60);
    expect(etaMinutes(40, 0)).toBe(60);
    expect(etaMinutes(40, null)).toBe(60);
  });
  it('never returns less than one minute', () => expect(etaMinutes(0.01, 80)).toBe(1));
});

describe('isStale', () => {
  const now = new Date('2026-01-01T12:00:00Z');
  it('flags positions older than three minutes', () => {
    expect(isStale(new Date('2026-01-01T11:58:00Z'), now)).toBe(false);
    expect(isStale(new Date('2026-01-01T11:56:00Z'), now)).toBe(true);
  });
});

describe('parsePosition', () => {
  it('accepts a valid position and drops implausible optional fields', () => {
    expect(parsePosition({ lat: 50.8, lng: 4.3, speedKmh: 500, heading: 90, accuracyM: 12 }))
      .toEqual({ lat: 50.8, lng: 4.3, accuracyM: 12, speedKmh: null, heading: 90 });
  });
  it('rejects garbage', () => {
    for (const b of [null, 'x', {}, { lat: 91, lng: 0 }, { lat: 0, lng: 181 }, { lat: '1', lng: 2 }, { lat: NaN, lng: 1 }]) expect(parsePosition(b)).toBeNull();
  });
});

describe('counterpartView', () => {
  it('exposes only position, distance, eta and freshness', () => {
    const v = counterpartView({ lat: 50.85, lng: 4.35 }, { lat: 50.95, lng: 4.35, speedKmh: 50, heading: 10, accuracyM: 5, updatedAt: new Date() });
    expect(Object.keys(v).sort()).toEqual(['distanceKm', 'etaMin', 'lat', 'lng', 'stale', 'updatedAt']);
    expect(v.distanceKm).toBeCloseTo(11.1, 0);
    expect(v.etaMin).toBe(13);
    expect(v.stale).toBe(false);
  });
});

import { autoStatus } from './tracking';
describe('autoStatus', () => {
  const car = { lat: 50.95, lng: 4.35 };
  it('needs no taps: moving hero becomes EN_ROUTE, close hero ARRIVED', () => {
    expect(autoStatus('ASSIGNED', car, { lat: 50.85, lng: 4.35, speedKmh: 50 })).toBe('EN_ROUTE');
    expect(autoStatus('ASSIGNED', car, { lat: 50.86, lng: 4.35 }, { lat: 50.85, lng: 4.35 })).toBe('EN_ROUTE'); // got closer
    expect(autoStatus('ASSIGNED', car, { lat: 50.85, lng: 4.35 }, { lat: 50.85, lng: 4.35 })).toBeNull(); // standing at home
    expect(autoStatus('EN_ROUTE', car, { lat: 50.9505, lng: 4.3501 })).toBe('ARRIVED');
    expect(autoStatus('ASSIGNED', car, { lat: 50.9501, lng: 4.35 })).toBe('ARRIVED'); // skipped EN_ROUTE
  });
  it('never moves other statuses', () => {
    expect(autoStatus('ARRIVED', car, { lat: 50.85, lng: 4.35, speedKmh: 60 })).toBeNull();
    expect(autoStatus('RECOVERING', car, car)).toBeNull();
    expect(autoStatus('OPEN', car, car)).toBeNull();
  });
});
