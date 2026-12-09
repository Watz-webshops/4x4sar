import { describe, expect, it } from 'vitest';
import { computeKpis, median, type KpiIncident } from './kpi';

const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 12, min));
const inc = (id: string, status: string, hadResponses: boolean, ev: [string, number][]): KpiIncident =>
  ({ id, status, hadResponses, events: ev.map(([type, m]) => ({ type, at: t(m) })) });

describe('kpi', () => {
  it('median handles odd, even and empty', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it('computes time metrics from incident events', () => {
    const k = computeKpis([
      inc('a', 'CLOSED', true, [['INCIDENT_CREATED', 0], ['HERO_NOTIFIED', 0], ['HERO_ACCEPTED', 4], ['HERO_ARRIVED', 30], ['RECOVERY_COMPLETED', 50]]),
      inc('b', 'CLOSED', true, [['INCIDENT_CREATED', 0], ['HERO_NOTIFIED', 1], ['HERO_ACCEPTED', 6], ['HERO_ARRIVED', 20], ['RECOVERY_COMPLETED', 40]]),
    ]);
    expect(k.time_to_first_hero).toBe(30); // median of 0 s and 60 s
    expect(k.time_to_first_acceptance).toBe(300);
    expect(k.time_to_arrival).toBe(1500);
    expect(k.time_to_resolution).toBe(2700);
  });
  it('computes matching success and share conversion rates', () => {
    const k = computeKpis([
      inc('a', 'ASSIGNED', true, [['INCIDENT_CREATED', 0], ['SHARE_CLICKED', 16]]),
      inc('b', 'OPEN', false, [['INCIDENT_CREATED', 0], ['SHARE_CLICKED', 16]]),
      inc('c', 'OPEN', false, [['INCIDENT_CREATED', 0]]),
      inc('d', 'CLOSED', true, [['INCIDENT_CREATED', 0]]),
    ]);
    expect(k.matching_success_rate).toBe(0.5);
    expect(k.share_conversion_rate).toBe(0.5);
  });
  it('returns nulls without data', () => {
    const k = computeKpis([]);
    expect(k.matching_success_rate).toBeNull();
    expect(k.share_conversion_rate).toBeNull();
    expect(k.time_to_arrival).toBeNull();
  });
});
