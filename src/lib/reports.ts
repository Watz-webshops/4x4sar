export const TARGET_TYPES = ['USER', 'INCIDENT', 'PHOTO'] as const;
export const REPORT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export type TargetType = (typeof TARGET_TYPES)[number];

export function validateReport(input: { targetType: string; targetId: string; reason: string }):
  { ok: true; value: { targetType: TargetType; targetId: string; reason: string } } | { ok: false; error: string } {
  if (!(TARGET_TYPES as readonly string[]).includes(input.targetType)) return { ok: false, error: 'Ongeldig type' };
  const targetId = input.targetId.trim();
  if (!targetId || targetId.length > 100) return { ok: false, error: 'Ongeldig doel' };
  const reason = input.reason.trim();
  if (reason.length < 3) return { ok: false, error: 'Geef een reden (minstens 3 tekens)' };
  return { ok: true, value: { targetType: input.targetType as TargetType, targetId, reason: reason.slice(0, 500) } };
}
