/** Plate calculator and percentages of an estimated 1RM. Pure helpers for the gym screen. */

export const BAR_KG = 20;
/** Common plates in a gym, heaviest first (kg). */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export interface PlateLoad { perSide: number[]; total: number; exact: boolean; tooLight: boolean }

/**
 * Plates for each side of the bar, greedy from the heaviest (works for the standard set).
 * If the target can't be made exactly, it loads the closest weight below it.
 */
export function platesFor(target: number, bar = BAR_KG, plates = PLATES): PlateLoad {
  const t = Math.max(0, Number(target) || 0);
  if (t <= bar) return { perSide: [], total: bar, exact: t === bar, tooLight: t < bar };
  let side = Math.round(((t - bar) / 2) * 100) / 100;
  const perSide: number[] = [];
  for (const p of plates) {
    while (side >= p - 1e-9) { perSide.push(p); side = Math.round((side - p) * 100) / 100; }
  }
  const total = Math.round((bar + 2 * perSide.reduce((a, b) => a + b, 0)) * 100) / 100;
  return { perSide, total, exact: Math.abs(total - t) < 1e-9, tooLight: false };
}

/** Round to the nearest loadable step (2 × the smallest plate = 2.5 kg). */
export const roundTo = (kg: number, step = 2.5) => Math.round(kg / step) * step;

/** Working weights from 50% to 95% of an estimated 1RM, rounded to 2.5 kg. */
export function percentTable(oneRm: number, from = 50, to = 95, step = 5): { pct: number; kg: number }[] {
  const out: { pct: number; kg: number }[] = [];
  for (let p = from; p <= to; p += step) out.push({ pct: p, kg: roundTo((oneRm * p) / 100) });
  return out;
}
