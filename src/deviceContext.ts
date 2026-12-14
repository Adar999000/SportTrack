/**
 * Today's facts for the assistant, computed on the device by the app's own modules and sent with each chat message
 * (the server validates them: server.js deviceLines). Only numbers and short names; photos and measurements only as
 * counts, never their content.
 */
import { activePlan, nextIndex, planDef, todayState, totalSessions } from './plans';
import { getFoodDay, getNutri, getWater, latestWeight, target, totals, waterGoal } from './food';
import { docsWithPrefix } from './docs';
import { listMeasurements } from './measurements';
import { todayISO } from './dates';

export interface DeviceContext {
  plan?: { name: string; state: string; next?: string; nextDate?: string; done: number; total: number };
  water?: { glasses: number; goal: number };
  protein?: { g: number; goal: number };
  photos?: number;
  measurements?: { count: number; last: string };
}

/** Plan, water and protein only when the user uses them (an active plan, any water day, a nutrition profile). */
export function planWaterProtein(today = todayISO()): DeviceContext {
  const out: DeviceContext = {};
  const a = activePlan();
  const p = a && planDef(a.planId);
  if (a && p) {
    const st = todayState(a, p, today);
    const idx = 'index' in st && typeof st.index === 'number' ? st.index : null;
    out.plan = {
      name: p.name(), state: st.state, done: Math.min(nextIndex(a), totalSessions(p)), total: totalSessions(p),
      ...(idx !== null && st.state !== 'doneToday' ? { next: p.session(idx).headline } : {}),
      ...('nextDate' in st && st.nextDate ? { nextDate: st.nextDate } : {}),
    };
  }
  if (docsWithPrefix('water:').length) out.water = { glasses: getWater(today), goal: waterGoal() };
  const goal = target(getNutri() ?? null, latestWeight());
  if (goal) out.protein = { g: Math.round(totals(getFoodDay(today).items).protein), goal: Math.round(goal.protein) };
  return out;
}

export async function deviceContext(today = todayISO()): Promise<DeviceContext> {
  const out = planWaterProtein(today);
  try { const { listPhotos } = await import('./progressPhotos'); const n = (await listPhotos()).length; if (n) out.photos = n; } catch { /* no local photos */ }
  const ms = listMeasurements();
  if (ms.length) out.measurements = { count: ms.length, last: ms.map((m) => m.date).sort().pop()! };
  return out;
}
