export type EscalationAction = 'NOTIFY_ROUND_1' | 'NOTIFY_ROUND_2' | 'EMAIL_FALLBACK' | 'SUGGEST_SHARING';

/** PRD: T+0 push, T+5 second round, T+10 e-mail fallback, T+15 suggest social sharing. */
export const ESCALATION_STEPS: { step: number; atMinutes: number; action: EscalationAction }[] = [
  { step: 1, atMinutes: 0, action: 'NOTIFY_ROUND_1' },
  { step: 2, atMinutes: 5, action: 'NOTIFY_ROUND_2' },
  { step: 3, atMinutes: 10, action: 'EMAIL_FALLBACK' },
  { step: 4, atMinutes: 15, action: 'SUGGEST_SHARING' },
];

/** `scale` shrinks minutes for testing (ESCALATION_SCALE=0.02 turns 5 min into 6 s). */
export function dueSteps(createdAt: Date, now: Date, completedStep: number, scale = 1) {
  const elapsedMin = (now.getTime() - createdAt.getTime()) / 60_000;
  return ESCALATION_STEPS.filter((s) => s.step > completedStep && elapsedMin >= s.atMinutes * scale);
}

export const FIRST_ROUND_SIZE = 3;

/** Best matches get the first round, everybody else the second. */
export function splitRounds<T>(ranked: T[], firstRound = FIRST_ROUND_SIZE): [T[], T[]] {
  return [ranked.slice(0, firstRound), ranked.slice(firstRound)];
}

export const escalationScale = () => {
  const n = Number(process.env.ESCALATION_SCALE);
  return Number.isFinite(n) && n > 0 ? n : 1;
};
