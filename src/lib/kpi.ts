export interface KpiIncident {
  id: string;
  status: string;
  hadResponses: boolean;
  events: { type: string; at: Date }[];
}

const first = (i: KpiIncident, type: string) => i.events.find((e) => e.type === type)?.at;
const created = (i: KpiIncident) => first(i, 'INCIDENT_CREATED');

function seconds(i: KpiIncident, type: string): number | null {
  const c = created(i);
  const t = first(i, type);
  return c && t ? Math.max(0, (t.getTime() - c.getTime()) / 1000) : null;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const ASSIGNED_OR_LATER = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'RECOVERING', 'RESOLVED', 'CLOSED'];

export interface Kpis {
  incidents: number;
  time_to_first_hero: number | null; // median seconds
  time_to_first_acceptance: number | null;
  time_to_arrival: number | null;
  time_to_resolution: number | null;
  matching_success_rate: number | null; // share of incidents with at least one matched hero
  share_conversion_rate: number | null; // of incidents that were shared, share that got a hero
}

export function computeKpis(incidents: KpiIncident[]): Kpis {
  const med = (type: string) => median(incidents.map((i) => seconds(i, type)).filter((n): n is number => n !== null));
  const shared = incidents.filter((i) => first(i, 'SHARE_CLICKED'));
  return {
    incidents: incidents.length,
    time_to_first_hero: med('HERO_NOTIFIED'),
    time_to_first_acceptance: med('HERO_ACCEPTED'),
    time_to_arrival: med('HERO_ARRIVED'),
    time_to_resolution: med('RECOVERY_COMPLETED'),
    matching_success_rate: incidents.length ? incidents.filter((i) => i.hadResponses).length / incidents.length : null,
    share_conversion_rate: shared.length ? shared.filter((i) => ASSIGNED_OR_LATER.includes(i.status)).length / shared.length : null,
  };
}
