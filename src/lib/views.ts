import { anonymizeLocation } from './geo';
import type { schema } from './db';

type Incident = typeof schema.incidents.$inferSelect;
type Vehicle = typeof schema.vehicles.$inferSelect;
type Photo = typeof schema.incidentPhotos.$inferSelect;
type Event = typeof schema.incidentEvents.$inferSelect;

export interface PublicIncidentView {
  id: string;
  status: string;
  vehicleType: string | null;
  region: string;
  map: { lat: number; lng: number; radiusM: number };
  photos: string[];
  timeline: { at: string; type: string }[];
}

/** Everything that may be shown to anyone with the link. Never add contact data or exact GPS here. */
export function toPublicIncidentView(i: Incident, v: Vehicle | null, photos: Photo[], events: Event[]): PublicIncidentView {
  const a = anonymizeLocation(i.vehicleLat, i.vehicleLng, i.visibilityRadiusM);
  return {
    id: i.id,
    status: i.status,
    vehicleType: v ? `${v.brand} ${v.model}` : null,
    region: `Nabij ${a.lat.toFixed(3)}, ${a.lng.toFixed(3)} (±${i.visibilityRadiusM} m)`,
    map: { lat: a.lat, lng: a.lng, radiusM: i.visibilityRadiusM },
    photos: photos.map((p) => `/api/photo/${p.file}`),
    timeline: events.map((e) => ({ at: e.createdAt.toISOString(), type: e.eventType })),
  };
}

export interface HeroIncidentView {
  id: string;
  status: string;
  vehicleType: string | null;
  vehicleWeightKg: number | null;
  description: string | null;
  urgency: string | null;
  /** Exact position, only for the hero that is assigned to this incident. */
  exactLocation: { lat: number; lng: number } | null;
}

export function toHeroIncidentView(i: Incident, v: Vehicle | null, viewerHeroId: string): HeroIncidentView {
  const assigned = i.assignedHeroId === viewerHeroId;
  return {
    id: i.id,
    status: i.status,
    vehicleType: v ? `${v.brand} ${v.model}` : null,
    vehicleWeightKg: v?.weightKg ?? null,
    description: i.description,
    urgency: i.urgency,
    exactLocation: assigned ? { lat: i.vehicleLat, lng: i.vehicleLng } : null,
  };
}
