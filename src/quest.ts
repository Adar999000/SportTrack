/** First-week quest timing (T13): the quest closes 14 days after sign-up, or at the server's `expiresAt`. */
export const QUEST_DAYS = 14;

/**
 * Whole days left until the quest closes, counted by calendar day on this device:
 * 0 = it closes today, negative = already closed. `expiresAt` (ISO) wins over the sign-up date.
 */
export function questDaysLeft(createdAt: string, expiresAt: string | undefined, now = new Date()): number {
  const end = expiresAt ? new Date(expiresAt) : new Date((Date.parse(createdAt) || 0) + QUEST_DAYS * 864e5);
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  if (now.getTime() >= end.getTime()) return -1;
  // the last day is the one the end moment falls on (or the day before, at midnight)
  const last = new Date(end.getTime() - 1);
  return Math.round((day(last) - day(now)) / 864e5);
}
