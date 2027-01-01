import { haversineKm } from './geo';

/** Statuses during which both parties may share their position. */
export const TRACKABLE = ['ASSIGNED', 'EN_ROUTE', 'ARRIVED', 'RECOVERING'] as const;
export const STALE_AFTER_MS = 3 * 60_000;
/** Average speed assumed for the ETA when no usable speed is reported (4x4 on mixed roads/trails). */
export const FALLBACK_SPEED_KMH = 40;
export const MIN_SPEED_KMH = 5;

export type TrackRole = 'owner' | 'hero' | `helper:${string}`;
export const isHelperRole = (r: string): r is `helper:${string}` => r.startsWith('helper:');

/** Which side of the incident a user is on; null = not a participant (no access at all). */
export function trackRole(userId: string, inc: { ownerId: string; assignedHeroId: string | null; status: string }, helperIds: string[] = []): TrackRole | null {
  if (!(TRACKABLE as readonly string[]).includes(inc.status)) return null;
  if (userId === inc.ownerId) return 'owner';
  if (inc.assignedHeroId && userId === inc.assignedHeroId) return 'hero';
  if (helperIds.includes(userId)) return `helper:${userId}`;
  return null;
}

/** Whose position a party sees: owner <-> lead hero; extra heroes see the lead hero only (never the adventurer's live position). */
export const otherRole = (r: TrackRole): TrackRole => (r === 'owner' ? 'hero' : r === 'hero' ? 'owner' : 'hero');

export const isStale = (updatedAt: Date, now = new Date()) => now.getTime() - updatedAt.getTime() > STALE_AFTER_MS;

/** Minutes until arrival; a reported speed below MIN_SPEED_KMH (standing still) falls back to the average. */
export function etaMinutes(distanceKm: number, speedKmh?: number | null): number {
  const v = speedKmh && speedKmh >= MIN_SPEED_KMH ? speedKmh : FALLBACK_SPEED_KMH;
  return Math.max(1, Math.round((distanceKm / v) * 60));
}

export interface Position { lat: number; lng: number; accuracyM?: number | null; speedKmh?: number | null; heading?: number | null }

/** Validate an incoming position update; returns null when it is not plausible. */
export function parsePosition(body: unknown): Position | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const lat = num(b.lat), lng = num(b.lng);
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const speed = num(b.speedKmh);
  const heading = num(b.heading);
  const acc = num(b.accuracyM);
  return {
    lat, lng,
    accuracyM: acc !== null && acc >= 0 ? acc : null,
    speedKmh: speed !== null && speed >= 0 && speed < 400 ? speed : null,
    heading: heading !== null && heading >= 0 && heading <= 360 ? heading : null,
  };
}

/** What one side gets to see about the other. Never includes more than position, distance and ETA. */
export function counterpartView(mine: Position, theirs: Position & { updatedAt: Date }, now = new Date()) {
  const distanceKm = haversineKm(mine.lat, mine.lng, theirs.lat, theirs.lng);
  return {
    lat: theirs.lat, lng: theirs.lng,
    distanceKm: Math.round(distanceKm * 10) / 10,
    etaMin: etaMinutes(distanceKm, theirs.speedKmh),
    updatedAt: theirs.updatedAt.toISOString(),
    stale: isStale(theirs.updatedAt, now),
  };
}

/**
 * Suggested arrival time when a hero accepts: straight-line distance at the average speed, plus a little margin for
 * tracks and parking, rounded up to 5 minutes (minimum 5). The hero can change it; live tracking replaces it once sharing.
 */
export function suggestEta(distanceKm: number | null | undefined): number {
  if (distanceKm == null || !Number.isFinite(distanceKm) || distanceKm < 0) return 30;
  const minutes = (distanceKm / FALLBACK_SPEED_KMH) * 60 + 5;
  return Math.min(600, Math.max(5, Math.ceil(minutes / 5) * 5));
}

/** A hero within this distance of the vehicle counts as "arrived" (GPS in the bush is rough, so not too tight). */
export const ARRIVE_KM = 0.12;
/** Distance the hero must have closed since the previous fix to count as "on the way" when no speed is reported. */
export const APPROACH_KM = 0.05;

/**
 * The hero should not have to report every step: while sharing position, the status follows the movement.
 * ASSIGNED -> EN_ROUTE when moving towards the vehicle, any of ASSIGNED/EN_ROUTE -> ARRIVED close to the vehicle.
 * Returns the new status or null. The last step (recovery finished) is always a deliberate tap.
 */
export function autoStatus(
  status: string,
  vehicle: { lat: number; lng: number },
  now: Position,
  prev?: { lat: number; lng: number } | null,
): 'EN_ROUTE' | 'ARRIVED' | null {
  if (status !== 'ASSIGNED' && status !== 'EN_ROUTE') return null;
  const d = haversineKm(now.lat, now.lng, vehicle.lat, vehicle.lng);
  if (d <= ARRIVE_KM) return 'ARRIVED';
  if (status === 'ASSIGNED') {
    const moving = !!now.speedKmh && now.speedKmh >= MIN_SPEED_KMH;
    const closer = !!prev && haversineKm(prev.lat, prev.lng, vehicle.lat, vehicle.lng) - d >= APPROACH_KM;
    if (moving || closer) return 'EN_ROUTE';
  }
  return null;
}

/** The hero stays near the vehicle this long after arriving, and the status moves to "recovery in progress" by itself. */
export const RECOVER_AFTER_MS = 60_000;
export const RECOVER_RADIUS_KM = 0.3;

export function autoRecovering(
  status: string,
  arrivedAt: Date | null,
  now: Date,
  pos: { lat: number; lng: number },
  vehicle: { lat: number; lng: number },
): boolean {
  if (status !== 'ARRIVED' || !arrivedAt) return false;
  if (now.getTime() - arrivedAt.getTime() < RECOVER_AFTER_MS) return false;
  return haversineKm(pos.lat, pos.lng, vehicle.lat, vehicle.lng) <= RECOVER_RADIUS_KM;
}
