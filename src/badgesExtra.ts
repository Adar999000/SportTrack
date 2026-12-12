/**
 * Badges computed on the device from synced docs (strength sessions, water, food log) plus the kudos history.
 * They join the server's badges in the rewards screen. Badges carry no coins, so computing them here is safe.
 */
import { docsWithPrefix } from './docs';
import { bests, doneSets, listSessions, type StrengthSession } from './strength';
import { waterGoal } from './food';
import { addDays, todayISO } from './dates';

export const EXTRA_BADGES: Record<string, { name: string; icon: string }> = {
  strength1: { name: 'אימון כוח ראשון', icon: '🏋️‍♀️' },
  strength10: { name: '10 אימוני כוח', icon: '💪' },
  strengthPR: { name: 'שיא ראשון', icon: '🥇' },
  water7: { name: '7 ימים עם יעד מים', icon: '💧' },
  food7: { name: '7 ימים עם תיעוד תזונה', icon: '🍽️' },
  kudos1: { name: 'פירגון ראשון', icon: '🎁' },
};

/** Longest run of consecutive dates (YYYY-MM-DD) in `dates`. */
export function longestRun(dates: string[]): number {
  const set = new Set(dates);
  let best = 0;
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue; // not the start of a run
    let n = 1, x = d;
    while (set.has((x = addDays(x, 1)))) n++;
    best = Math.max(best, n);
  }
  return best;
}

export interface ExtraBadgeInput {
  sessions: StrengthSession[];
  /** date → glasses */
  water: Record<string, number>;
  waterGoal: number;
  /** dates with at least one food item logged */
  foodDays: string[];
  kudosGiven: number;
  today?: string;
}

/** Badge id → count (0 = not earned). Water and food need 7 days in a row (today counts once it is reached). */
export function extraBadges(i: ExtraBadgeInput): Record<string, number> {
  const today = i.today ?? todayISO();
  const done = i.sessions.filter((s) => s.end && doneSets(s).length > 0);
  // a record = beating an earlier best on the same exercise (the very first session sets bests, it doesn't beat any)
  const hadPR = done.some((s) => {
    const prev = bests(done.filter((x) => x.id !== s.id), s.start), now = bests([s]);
    return Object.keys(now).some((id) => prev[id] && now[id].e1rm > prev[id].e1rm);
  });
  const waterDays = Object.entries(i.water).filter(([d, g]) => d <= today && g >= i.waterGoal).map(([d]) => d);
  return {
    strength1: done.length >= 1 ? 1 : 0,
    strength10: done.length >= 10 ? 1 : 0,
    strengthPR: hadPR ? 1 : 0,
    water7: longestRun(waterDays) >= 7 ? 1 : 0,
    food7: longestRun(i.foodDays.filter((d) => d <= today)) >= 7 ? 1 : 0,
    kudos1: i.kudosGiven > 0 ? 1 : 0,
  };
}

/** The same, from this device's synced docs. */
export function localExtraBadges(kudosGiven: number): Record<string, number> {
  const water: Record<string, number> = {};
  docsWithPrefix<{ glasses: number }>('water:').forEach(([k, d]) => { water[k.slice(6)] = Number(d?.glasses) || 0; });
  const foodDays = docsWithPrefix<{ items: unknown[] }>('food:').filter(([, d]) => Array.isArray(d?.items) && d.items.length > 0).map(([k]) => k.slice(5));
  return extraBadges({ sessions: listSessions(), water, waterGoal: waterGoal(), foodDays, kudosGiven });
}
