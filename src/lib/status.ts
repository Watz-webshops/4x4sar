/** A recovery took place: counts for XP, reviews and the leaderboard. */
export const FINISHED = ['RESOLVED', 'CLOSED'] as const;
/** Nothing happens any more on these calls. CANCELLED never counts as a recovery. */
export const INACTIVE = ['RESOLVED', 'CLOSED', 'CANCELLED'] as const;
export const WAITING = ['OPEN', 'MATCHING'] as const;

export const isFinished = (s: string) => (FINISHED as readonly string[]).includes(s);
export const isInactive = (s: string) => (INACTIVE as readonly string[]).includes(s);
export const isWaiting = (s: string) => (WAITING as readonly string[]).includes(s);

export const CANCEL_REASONS = ['FREED', 'OTHER_HELP', 'NOT_POSSIBLE', 'MISTAKE'] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
export const parseCancelReason = (v: unknown): CancelReason =>
  (CANCEL_REASONS as readonly unknown[]).includes(v) ? (v as CancelReason) : 'MISTAKE';
