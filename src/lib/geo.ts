export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Test location used when GPS is unavailable (Brussels). */
export const TEST_LOCATION = { lat: 50.8503, lng: 4.3517 };

/**
 * Snap a coordinate to the centre of a grid cell of roughly `radiusM` metres,
 * so the public page never reveals the exact position.
 */
export function anonymizeLocation(lat: number, lng: number, radiusM: number) {
  const latStep = radiusM / 111_320;
  const lngStep = radiusM / (111_320 * Math.max(0.01, Math.cos((lat * Math.PI) / 180)));
  return {
    lat: (Math.floor(lat / latStep) + 0.5) * latStep,
    lng: (Math.floor(lng / lngStep) + 0.5) * lngStep,
  };
}

/** Coordinates from a form; null when one is missing or impossible (an empty field must never become 0,0). */
export function parseLatLng(lat: unknown, lng: unknown): { lat: number; lng: number } | null {
  if (typeof lat !== 'string' || typeof lng !== 'string' || !lat.trim() || !lng.trim()) return null;
  const a = Number(lat), b = Number(lng);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 ? { lat: a, lng: b } : null;
}
