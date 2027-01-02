import { describe, expect, it } from 'vitest';
import { haversineKm, anonymizeLocation } from './geo';
import { toHeroIncidentView, toPublicIncidentView } from './views';

const inc = {
  id: 'i1', ownerId: 'u-secret-owner', vehicleId: 'v1', status: 'ASSIGNED',
  vehicleLat: 50.851234, vehicleLng: 4.352345, meetingLat: 50.9, meetingLng: 4.4, description: 'GEHEIME BESCHRIJVING', urgency: 'HOOG',
  assignedHeroId: 'hero1', assignedAt: new Date(), etaMinutes: 20, visibilityRadiusM: 500, escalationStep: 0, shareSuggestedAt: null, createdAt: new Date(),
};
const veh = { id: 'v1', userId: 'u-secret-owner', brand: 'Toyota', model: 'Land Cruiser', year: 1995, weightKg: 2300, plate: '1-ABC-123', photoFile: null, lezAllowed: false, deletedAt: null };

describe('privacy serializers', () => {
  it('public view never leaks contact data, plate or exact GPS', () => {
    const json = JSON.stringify(toPublicIncidentView(inc, veh, [], []));
    for (const forbidden of ['1-ABC-123', '50.851234', '4.352345', 'u-secret-owner', 'GEHEIME', '50.9', '4.4', 'phone', 'email', 'plate']) {
      expect(json).not.toContain(forbidden);
    }
    expect(json).toContain('Toyota Land Cruiser');
  });
  it('hero view only exposes exact location to the assigned hero', () => {
    expect(toHeroIncidentView(inc, veh, 'hero1').exactLocation).toEqual({ lat: 50.851234, lng: 4.352345 });
    expect(toHeroIncidentView(inc, veh, 'other').exactLocation).toBeNull();
    expect(toHeroIncidentView(inc, veh, 'hero1').meetingLocation).toEqual({ lat: 50.9, lng: 4.4 });
    expect(toHeroIncidentView(inc, veh, 'other').meetingLocation).toBeNull();
    expect(JSON.stringify(toHeroIncidentView(inc, veh, 'hero1'))).not.toContain('1-ABC-123');
  });
  it('anonymized location stays within the visibility radius but is not exact', () => {
    for (const r of [200, 500, 1000]) {
      const a = anonymizeLocation(inc.vehicleLat, inc.vehicleLng, r);
      const d = haversineKm(inc.vehicleLat, inc.vehicleLng, a.lat, a.lng) * 1000;
      expect(d).toBeLessThanOrEqual(r);
      expect(a.lat).not.toBe(inc.vehicleLat);
    }
  });
});
