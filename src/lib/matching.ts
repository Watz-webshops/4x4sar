import { haversineKm } from './geo';

export type Experience = 'BEGINNER' | 'REGELMATIG' | 'GEVORDERD' | 'EXPERT';
export type Availability = 'ONLINE' | 'BUSY' | 'OFFLINE';

export interface HeroCandidate {
  heroId: string;
  availability: Availability;
  /** Radius in km, null = unlimited */
  radiusKm: number | null;
  lat: number;
  lng: number;
  experience: Experience;
  rating: number; // 0..5
  equipment: string[];
  /** Max weight the hero can recover; null = unknown/no limit */
  maxRecoveryWeightKg?: number | null;
  /** Pulling capacity of the winch in kg; null = unknown */
  winchCapacityKg?: number | null;
}

export interface IncidentInput {
  lat: number;
  lng: number;
  vehicleWeightKg?: number | null;
}

export const ALL_EQUIPMENT = [
  'winch',
  'snatch_strap',
  'kinetic_rope',
  'sand_tracks',
  'compressor',
  'high_lift_jack',
  'first_aid',
] as const;

const EXPERIENCE_SCORE: Record<Experience, number> = {
  BEGINNER: 25,
  REGELMATIG: 50,
  GEVORDERD: 75,
  EXPERT: 100,
};

export interface Match {
  heroId: string;
  distanceKm: number;
  score: number;
}

/** Filter: ONLINE, within radius. Returns distance or null when excluded. */
export function passesFilter(h: HeroCandidate, i: IncidentInput): number | null {
  if (h.availability !== 'ONLINE') return null;
  if (h.maxRecoveryWeightKg && i.vehicleWeightKg && i.vehicleWeightKg > h.maxRecoveryWeightKg) return null;
  const d = haversineKm(h.lat, h.lng, i.lat, i.lng);
  if (h.radiusKm !== null && d > h.radiusKm) return null;
  return d;
}

/** Rule of thumb: a winch should pull at least 1.5x the vehicle weight. */
export const WINCH_FACTOR = 1.5;

export function usableEquipment(h: HeroCandidate, vehicleWeightKg?: number | null): string[] {
  if (vehicleWeightKg && h.winchCapacityKg && h.winchCapacityKg < vehicleWeightKg * WINCH_FACTOR) {
    return h.equipment.filter((e) => e !== 'winch');
  }
  return h.equipment;
}

export function score(h: HeroCandidate, distanceKm: number, vehicleWeightKg?: number | null): number {
  const radius = h.radiusKm ?? 200;
  const distance = Math.max(0, 1 - distanceKm / radius) * 100;
  const equipment = (new Set(usableEquipment(h, vehicleWeightKg)).size / ALL_EQUIPMENT.length) * 100;
  const experience = EXPERIENCE_SCORE[h.experience];
  const rating = (Math.min(Math.max(h.rating, 0), 5) / 5) * 100;
  const total = distance * 0.4 + equipment * 0.3 + experience * 0.2 + rating * 0.1;
  return Math.round(total * 10) / 10;
}

export function matchHeroes(heroes: HeroCandidate[], incident: IncidentInput): Match[] {
  const out: Match[] = [];
  for (const h of heroes) {
    const d = passesFilter(h, incident);
    if (d === null) continue;
    out.push({ heroId: h.heroId, distanceKm: Math.round(d * 10) / 10, score: score(h, d, incident.vehicleWeightKg) });
  }
  return out.sort((a, b) => b.score - a.score);
}
