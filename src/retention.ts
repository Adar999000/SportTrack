/**
 * Retention notes from the assistant (spec: team/specs/retention-copy.md §1). Pure rules: given what the
 * app already knows (sign-up day, last mark, the first week, rewards events) pick at most one note.
 * Delivery, the daily cap and the on/off switch live in src/nudges.ts.
 */
import { addDays, daysBetween } from './dates';
import { tr } from './i18n';
import type { Week } from './types';

export interface RetentionCtx {
  today: string;
  hour: number;
  /** Local ISO date of sign-up. */
  created: string;
  name: string;
  weeks: Week[];
  /** key → ISO date it was last sent (persists across days). */
  sent: Record<string, string>;
  /** Coin items (rewards) to look for a new friend sign-up. */
  items?: { date: string; kind: string; label: string }[];
  /** Days covered by a bought freeze, and the lunch streak counting them. */
  frozenDays?: string[];
  streakWithFreeze?: number;
}
export interface RetentionNote { key: string; text: string; /** One-off events bypass the 2-a-day cap. */ event?: boolean }

/** Any mark on a day: a meal/sport mark or text, or the week's start weight (counted on Sunday). */
function dayMarked(w: Week, i: number): boolean {
  const d = w.days[i];
  if (!d) return false;
  return !!(d.breakfast || d.lunch || d.dinner || d.sport?.status || d.text?.breakfast || d.text?.lunch || d.text?.dinner || (i === 0 && typeof w.startWeight === 'number'));
}

/** The latest day with any mark, or null. */
export function lastMarkDate(weeks: Week[]): string | null {
  let last: string | null = null;
  for (const w of weeks) for (let i = 0; i < 7; i++) if (dayMarked(w, i)) { const d = addDays(w.sundayDate, i); if (!last || d > last) last = d; }
  return last;
}

function markedBetween(weeks: Week[], from: string, to: string): number {
  let n = 0;
  for (const w of weeks) for (let i = 0; i < 7; i++) { const d = addDays(w.sundayDate, i); if (d >= from && d <= to && dayMarked(w, i)) n++; }
  return n;
}

function dayOf(weeks: Week[], iso: string) {
  for (const w of weeks) { const i = daysBetween(w.sundayDate, iso); if (i >= 0 && i < 7) return w.days[i]; }
  return undefined;
}

/** First-week numbers for the day-7 note: workouts and full days between sign-up and day 6. */
function firstWeek(weeks: Week[], created: string) {
  let workouts = 0, full = 0;
  for (let k = 0; k < 7; k++) {
    const d = dayOf(weeks, addDays(created, k));
    if (!d) continue;
    if (d.sport?.status === 'V' && d.sport.countsAsWorkout) workouts++;
    if ((d.breakfast || d.text?.breakfast) && (d.lunch || d.text?.lunch) && (d.dinner || d.text?.dinner) && d.sport?.status) full++;
  }
  return { workouts, full };
}

export function retentionNote(c: RetentionCtx): RetentionNote | null {
  const age = daysBetween(c.created, c.today);
  if (age < 0) return null;
  const name = c.name;
  const last = lastMarkDate(c.weeks);
  const gap = daysBetween(last ?? c.created, c.today); // days since the last mark (or since sign-up)
  const markedToday = !!last && last >= c.today;
  const once = (k: string) => !c.sent[k];

  // one-off events first: a friend joined, a freeze kept the streak
  const ref = (c.items ?? []).find((x) => x.kind === 'referral' && x.label.startsWith('חבר הצטרף:') && once('ref:' + x.date + ':' + x.label));
  if (ref) {
    const friend = ref.label.slice('חבר הצטרף:'.length).trim().split(/\s+/)[0] || '';
    return { key: 'ref:' + ref.date + ':' + ref.label, event: true, text: tr`הצטרפות חדשה דרך הקישור שלך: ${friend}. קיבלת 50 מטבעות.` };
  }
  const frozen = (c.frozenDays ?? []).filter((d) => d <= c.today && daysBetween(d, c.today) <= 7 && once('freeze:' + d)).sort().pop();
  if (frozen && (c.streakWithFreeze ?? 0) > 0) {
    return { key: 'freeze:' + frozen, event: true, text: tr`הרצף נשמר, ${name}. ההקפאה כיסתה את היום שלא סומן, והרצף של ${c.streakWithFreeze!} ימים ממשיך. מסמנים את היום?` };
  }

  // 1.1 evening of the sign-up day, nothing for dinner or sport yet
  const td = dayOf(c.weeks, c.today);
  if (age === 0 && c.hour >= 19 && c.hour < 23 && once('d1') && !td?.dinner && !td?.sport?.status) {
    return { key: 'd1', text: tr`ערב טוב ${name}. היום הראשון שלך. סימון אחד מספיק כדי להתחיל.` };
  }
  // 1.2 morning of day 2 or later, nothing marked yesterday or today
  if (age >= 1 && c.hour >= 7 && c.hour < 11 && once('d2') && markedBetween(c.weeks, addDays(c.today, -1), c.today) === 0) {
    return { key: 'd2', text: tr`בוקר טוב ${name}. עוד אין סימונים, ואפשר להתחיל מאפס. מתחילים עם ארוחת בוקר אחת?` };
  }
  // 1.4 day 7: a look back at the first week (any day of the week, not only Saturday)
  if (c.hour >= 7 && c.hour < 23 && age >= 7 && age <= 13 && once('d7') && markedBetween(c.weeks, c.created, addDays(c.created, 6)) > 0) {
    const fw = firstWeek(c.weeks, c.created);
    return { key: 'd7', text: tr`שבוע אחד מאחורינו, ${name}: ${fw.workouts} אימונים ו-${fw.full} ימים מלאים. מה היה הכי קל השבוע, ומה הכי קשה?` };
  }
  if (c.hour < 7 || c.hour >= 23 || markedToday) return null;
  // 1.7 back after 5–14 days without a mark, once per gap
  if (last && gap >= 5 && gap <= 14 && once('back:' + last)) {
    return { key: 'back:' + last, text: tr`ברוך/ה השב/ה, ${name}. לא צריך לתקן כלום. סימון אחד היום, וממשיכים מכאן.` };
  }
  // 1.3 two empty days in a row (day 3 on), at most every 3 days
  const prev3 = c.sent.d3 ? daysBetween(c.sent.d3, c.today) : Infinity;
  if (age >= 2 && gap >= 3 && gap < 5 && c.hour >= 9 && c.hour < 20 && prev3 >= 3) {
    return { key: 'd3', text: tr`היי ${name}. אין צורך להשלים את מה שפספסת. מתחילים מהיום, ומסמנים מה שקורה עכשיו.` };
  }
  return null;
}
