import { describe, expect, it } from 'vitest';
import { needsIncidentDisclaimer, needsRegistrationDisclaimer } from './consent';

describe('disclaimer gating', () => {
  it('requires acceptance at registration and again at the first incident', () => {
    const fresh = { disclaimerAcceptedAt: null, incidentDisclaimerAcceptedAt: null };
    expect(needsRegistrationDisclaimer(fresh)).toBe(true);
    expect(needsIncidentDisclaimer(fresh)).toBe(true);
    const registered = { disclaimerAcceptedAt: new Date(), incidentDisclaimerAcceptedAt: null };
    expect(needsRegistrationDisclaimer(registered)).toBe(false);
    expect(needsIncidentDisclaimer(registered)).toBe(true);
    const done = { disclaimerAcceptedAt: new Date(), incidentDisclaimerAcceptedAt: new Date() };
    expect(needsIncidentDisclaimer(done)).toBe(false);
  });
});
