export const DISCLAIMER_TEXT =
  'Recovery Heroes faciliteert uitsluitend contact tussen gebruikers. ' +
  'Alle interventies worden uitgevoerd onder eigen verantwoordelijkheid van de betrokken partijen.';

interface ConsentUser {
  disclaimerAcceptedAt: Date | null;
  incidentDisclaimerAcceptedAt: Date | null;
}

/** Must accept at registration before using the app. */
export const needsRegistrationDisclaimer = (u: ConsentUser) => !u.disclaimerAcceptedAt;
/** Must accept again with the first help request. */
export const needsIncidentDisclaimer = (u: ConsentUser) => !u.incidentDisclaimerAcceptedAt;
