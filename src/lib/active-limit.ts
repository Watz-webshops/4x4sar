/** Maximum simultaneously open calls per adventurer (env MAX_ACTIVE_INCIDENTS, default 2). */
export const maxActiveIncidents = () => {
  const n = Number(process.env.MAX_ACTIVE_INCIDENTS);
  return Number.isInteger(n) && n >= 1 ? n : 2;
};
export const canCreateIncident = (activeCount: number, max = maxActiveIncidents()) => activeCount < max;
