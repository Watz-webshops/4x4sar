import { anonymizeLocation } from './geo';
import { regionName } from './region';
import type { schema } from './db';

type Incident = typeof schema.incidents.$inferSelect;
type Vehicle = typeof schema.vehicles.$inferSelect;
type Photo = typeof schema.incidentPhotos.$inferSelect;
type Event = typeof schema.incidentEvents.$inferSelect;

export interface PublicIncidentView {
  id: string;
  status: string;
  vehicleType: string | null;
  map: { lat: number; lng: number; radiusM: number };
  /** Coarse region name derived from the already-anonymized position; never the exact spot. */
  region: string | null;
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
    map: { lat: a.lat, lng: a.lng, radiusM: i.visibilityRadiusM },
    region: regionName(a.lat, a.lng),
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
  /** Optional meeting point chosen by the adventurer, same visibility rule as the exact location. */
  meetingLocation: { lat: number; lng: number } | null;
}

export function toHeroIncidentView(i: Incident, v: Vehicle | null, viewerHeroId: string, viewerIsHelper = false): HeroIncidentView {
  // The assigned hero and heroes that accepted to help get the exact location; nobody else.
  const assigned = i.assignedHeroId === viewerHeroId || viewerIsHelper;
  return {
    id: i.id,
    status: i.status,
    vehicleType: v ? `${v.brand} ${v.model}` : null,
    vehicleWeightKg: v?.weightKg ?? null,
    description: i.description,
    urgency: i.urgency,
    exactLocation: assigned ? { lat: i.vehicleLat, lng: i.vehicleLng } : null,
    meetingLocation: assigned && i.meetingLat !== null && i.meetingLng !== null ? { lat: i.meetingLat, lng: i.meetingLng } : null,
  };
}
