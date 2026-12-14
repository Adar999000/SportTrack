/**
 * "Wrapped": a year-in-numbers summary built only from the user's own data. A card appears only when there is
 * real data behind it (nothing is invented), and the weight card only when the user chose to show their weight.
 * Pure functions: the screen is ui/wrapped.ts.
 */
import { isWorkout } from './model';
import { datedDays, lunchStreak, weightPoints, weightSummary, workoutWeekStreak } from './stats';
import { bests, exerciseById, type StrengthSession } from './strength';
import { t, tr } from './i18n';
import type { Week } from './types';

export type WrappedId = 'workouts' | 'streak' | 'weight' | 'strength' | 'coins';
export interface WrappedCard {
  id: WrappedId;
  /** Icon name from ui/icons.ts */
  icon: string;
  /** The headline number or phrase. */
  big: string;
  label: string;
  sub?: string;
  /** What "share as story" puts on the story card. */
  story: { title: string; emoji: string };
}
export interface WrappedInput {
  year: number;
  weeks: Week[];
  sessions: StrengthSession[];
  rewards?: { lifetime: number; level: { n: number; name: string } } | null;
  showWeight: boolean;
  /** ISO date of today (the year is cut there when it is the current year). */
  today: string;
}

/** Wrapped opens in December; an admin can preview it any time. */
export const wrappedOpen = (now: Date, admin = false) => admin || now.getMonth() === 11;

const full = (d: Week['days'][number]) => (['breakfast', 'lunch', 'dinner'] as const).every((k) => d[k] === 'V') && isWorkout(d.sport);

/** Days (with dates) that belong to the year. */
export function yearDays(weeks: Week[], year: number, today: string) {
  const end = today.startsWith(String(year)) ? today : `${year}-12-31`;
  return datedDays(weeks, end).filter((x) => x.date >= `${year}-01-01`);
}

const sessionsOf = (sessions: StrengthSession[], year: number) => sessions.filter((s) => s.end && new Date(s.start).getFullYear() === year);

export function buildWrapped(inp: WrappedInput): WrappedCard[] {
  const { year } = inp;
  const days = yearDays(inp.weeks, year, inp.today);
  const end = inp.today.startsWith(String(year)) ? inp.today : `${year}-12-31`;
  const weeksOfYear = inp.weeks.filter((w) => w.sundayDate >= `${year - 1}-12-25` && w.sundayDate <= end);
  const cards: WrappedCard[] = [];

  const workouts = days.filter((x) => isWorkout(x.day.sport)).length;
  const fullDays = days.filter((x) => full(x.day)).length;
  if (workouts > 0 || fullDays > 0) {
    cards.push({
      id: 'workouts', icon: 'play', big: String(workouts), label: t('אימונים השנה'),
      sub: tr`ו-${fullDays} ימים מלאים`,
      story: { title: tr`${workouts} אימונים ו-${fullDays} ימים מלאים ב-${year}`, emoji: '💪' },
    });
  }

  const lunch = lunchStreak(weeksOfYear, end).best;
  const wk = workoutWeekStreak(weeksOfYear, end, 3).best;
  if (lunch >= 2 || wk >= 2) {
    const useLunch = lunch >= wk * 3 || wk < 2; // days beat weeks when comparing like for like
    cards.push({
      id: 'streak', icon: 'flame', big: String(useLunch ? lunch : wk), label: useLunch ? t('ימים ברצף עם צהריים בריא') : t('שבועות ברצף עם 3+ אימונים'),
      sub: useLunch && wk >= 2 ? tr`ועוד ${wk} שבועות רצופים של אימונים` : undefined,
      story: { title: useLunch ? tr`הרצף הכי ארוך: ${lunch} ימים` : tr`הרצף הכי ארוך: ${wk} שבועות`, emoji: '🔥' },
    });
  }

  if (inp.showWeight) {
    const ws = weightSummary(weightPoints(weeksOfYear.filter((w) => w.sundayDate >= `${year}-01-01`)));
    if (ws && ws.first.date !== ws.current.date) {
      const c = ws.change;
      cards.push({
        id: 'weight', icon: 'stats', big: (c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c).toFixed(1), label: t('ק"ג בשנה הזאת'),
        sub: tr`מ-${ws.first.weight} ל-${ws.current.weight}`,
        story: { title: tr`${(c > 0 ? '+' : c < 0 ? '−' : '') + Math.abs(c).toFixed(1)} ק"ג ב-${year}`, emoji: '⚖️' },
      });
    }
  }

  const ss = sessionsOf(inp.sessions, year);
  if (ss.length) {
    const sets = new Map<string, number>();
    for (const s of ss) for (const e of s.exercises) { const n = e.sets.filter((x) => x.done).length; if (n) sets.set(e.id, (sets.get(e.id) ?? 0) + n); }
    const top = [...sets.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (top && exerciseById(top[0])) {
      const name = t(exerciseById(top[0])!.name);
      const pr = bests(ss)[top[0]];
      cards.push({
        id: 'strength', icon: 'trophy', big: name, label: t('התרגיל הכי נפוץ'),
        sub: pr ? tr`שיא: ${pr.kg} ק"ג × ${pr.reps}` : tr`${top[1]} סטים`,
        story: { title: pr ? tr`${name}: שיא ${pr.kg} ק"ג × ${pr.reps}` : tr`${name}: ${top[1]} סטים השנה`, emoji: '🏆' },
      });
    }
  }

  if (inp.rewards && inp.rewards.lifetime > 0) {
    const { level, lifetime } = inp.rewards;
    cards.push({
      id: 'coins', icon: 'coin', big: lifetime.toLocaleString('en-US'), label: t('מטבעות נצברו'),
      sub: tr`רמה ${level.n}`,
      story: { title: tr`רמה ${level.n} · ${lifetime.toLocaleString('en-US')} מטבעות`, emoji: '🪙' },
    });
  }
  return cards;
}
