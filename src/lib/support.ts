import { usableEquipment, type HeroCandidate } from './matching';

export const SUPPORT_NEEDS = ['WINCH', 'EQUIPMENT', 'HANDS', 'OTHER'] as const;
export type SupportNeed = (typeof SUPPORT_NEEDS)[number];
/** At most this many extra heroes per call, and this many are asked at once. */
export const MAX_HELPERS = 2;
export const ASK_AT_ONCE = 5;
/** Extra help only makes sense once the lead hero is on site. */
export const SUPPORT_STATUSES = ['ARRIVED', 'RECOVERING'] as const;

export const parseNeed = (v: unknown): SupportNeed => ((SUPPORT_NEEDS as readonly string[]).includes(String(v)) ? (String(v) as SupportNeed) : 'OTHER');

/** Which heroes can actually supply what the lead asks for. A weak winch does not count for a heavy vehicle. */
export function fitsNeed(need: SupportNeed, h: HeroCandidate, vehicleWeightKg?: number | null): boolean {
  const kit = usableEquipment(h, vehicleWeightKg);
  switch (need) {
    case 'WINCH': return kit.includes('winch');
    case 'EQUIPMENT': return kit.length >= 3;
    default: return true;
  }
}
