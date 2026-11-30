/** Pure helpers for the Pro screens (T64): weekly plan, monthly report, 12-week trend lines. */

export interface PlanDay { date: string; workout: string; meal: string; tip: string }
export interface WeeklyPlan { week: string; habit: string; days: PlanDay[] }
export interface WeeklyPlanResponse { plan: WeeklyPlan; cached: boolean; regenerationsLeft: number }

export interface MonthReport {
  month: string; days: number; fullDays: number; fullDaysPct: number;
  meals: Record<'breakfast' | 'lunch' | 'dinner', { v: number; x: number; pct: number | null }>; mealsPct: number | null;
  workouts: number; recorded: { count: number; minutes: number; km: number };
  weightChange: number | null; weighIns: number; bestStreak: number; topDay: number | null;
  previous: { month: string; fullDaysPct: number; mealsPct: number | null; workouts: number; minutes: number };
  change: { fullDaysPct: number | null; mealsPct: number | null; workouts: number; minutes: number };
}
export interface TrendWeek { weekStart: string; mealsPct: number | null; workouts: number; fullDays: number; weight: number | null; minutes: number; km: number }

/** Index of today's row in the plan, or -1 (a plan made mid-week is for the coming week). */
export const todayIndex = (plan: WeeklyPlan, today: string) => plan.days.findIndex((d) => d.date === today);

/** "+3", "−2" (real minus sign), "0"; null stays null. */
export function signed(n: number | null, digits = 0): string | null {
  if (n === null || !Number.isFinite(n)) return null;
  const v = digits ? Math.round(n * 10 ** digits) / 10 ** digits : Math.round(n);
  return v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '0';
}

/** Direction of a change, for words and icons (never colour alone). */
export const direction = (n: number | null): 'up' | 'down' | 'same' | null => (n === null ? null : n > 0 ? 'up' : n < 0 ? 'down' : 'same');

/**
 * SVG path for a line chart with gaps where a value is missing. Values map to [pad, h - pad];
 * a flat series sits in the middle (all zeros: on the baseline). Returns the path and the plotted points (for dots and labels).
 */
export function linePath(values: (number | null)[], w: number, h: number, pad = 6): { d: string; pts: ([number, number] | null)[]; min: number | null; max: number | null } {
  const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (!nums.length) return { d: '', pts: values.map(() => null), min: null, max: null };
  const min = Math.min(...nums), max = Math.max(...nums);
  const step = values.length > 1 ? (w - pad * 2) / (values.length - 1) : 0;
  // a flat series sits in the middle, except all zeros, which sit on the baseline
  const y = (v: number) => (max === min ? (v === 0 ? h - pad : h / 2) : h - pad - ((v - min) / (max - min)) * (h - pad * 2));
  const pts = values.map((v, i) => (v === null || !Number.isFinite(v) ? null : [Math.round((pad + i * step) * 10) / 10, Math.round(y(v) * 10) / 10] as [number, number]));
  let d = '', pen = false;
  for (const p of pts) {
    if (!p) { pen = false; continue; }
    d += (pen ? 'L' : 'M') + p[0] + ' ' + p[1] + ' ';
    pen = true;
  }
  return { d: d.trim(), pts, min, max };
}

/** Last non-null value and the change from the first non-null one. */
export function trendSummary(values: (number | null)[]): { last: number | null; change: number | null } {
  const nums = values.filter((v): v is number => v !== null);
  if (!nums.length) return { last: null, change: null };
  return { last: nums[nums.length - 1], change: nums.length > 1 ? Math.round((nums[nums.length - 1] - nums[0]) * 10) / 10 : null };
}

/** "2026-11" → the month before / after (never past `maxMonth`). */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}
