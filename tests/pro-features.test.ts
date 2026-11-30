/** T63: Pro features on the server — structured weekly plan (cached), monthly report and 12-week trends. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import {
  advancedStatsFor, chatUserContext, cleanPlan, monthlyReportFor, rewardsFor, weeklyPlanPrompt, weeklyPlanSystem,
} from '../backend/supabase/functions/_shared/logic';

const DAY = 864e5;
const planJson = (tag = 'A') => JSON.stringify({
  habit: 'כוס מים ליד המיטה ' + tag,
  days: Array.from({ length: 8 }, (_, i) => ({ date: '1999-01-0' + i, workout: i === 6 ? '' : 'ריצה ' + (20 + i) + ' דקות '.repeat(i === 2 ? 30 : 1), meal: 'סלט ' + tag, tip: 'שתו מים' })),
});

function world({ reply, enabled = true, now = '2026-12-09T10:00:00Z' }: { reply?: (p: any) => any; enabled?: boolean; now?: any } = {}) {
  const calls: any[] = [];
  const be = createBackend({ now, openaiReply: (p: any) => { calls.push(p); return reply ? reply(p) : { content: planJson() }; } });
  be.properties.set('OPENAI_API_KEY', 'test-key');
  if (enabled) be.properties.set('PRO_ENABLED', '1');
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const admin = reg('admin');
  const u = reg('u');
  return { be, admin, u, calls, reg };
}

describe('weeklyPlan: structured JSON, cached per week, 2 rebuilds', () => {
  it('asks for JSON and returns 7 clean days on the right dates plus a habit', () => {
    const w = world();
    w.be.post({ action: 'startTrial', token: w.u.token });
    const r = w.be.post({ action: 'weeklyPlan', token: w.u.token, goal: 'ריצת 5 ק"מ' });
    expect(r.error).toBeUndefined();
    expect(w.calls[0]).toMatchObject({ response_format: { type: 'json_object' }, max_tokens: 900 });
    expect(w.calls[0].messages.at(-1).content).toContain('ריצת 5 ק"מ');
    expect(r.cached).toBe(false);
    expect(r.regenerationsLeft).toBe(2);
    expect(r.plan.week).toBe('2026-12-13'); // Wednesday → the coming Sunday
    expect(r.plan.days.map((d: any) => d.date)).toEqual(['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']);
    expect(r.plan.days[2].workout.length).toBeLessThanOrEqual(140);
    expect(r.plan.days[6].workout).toBe('מנוחה');
    expect(r.plan.habit).toBe('כוס מים ליד המיטה A');
    expect(r.reply).toContain('ראשון:');
  });

  it('re-opening uses the saved plan (no AI call); rebuild at most twice a week; a new week starts fresh', () => {
    let t = Date.parse('2026-12-09T10:00:00Z');
    let n = 0;
    const w = world({ now: () => t, reply: () => ({ content: planJson(String.fromCharCode(65 + n++)) }) });
    w.be.post({ action: 'startTrial', token: w.u.token });
    w.be.post({ action: 'weeklyPlan', token: w.u.token });
    const again = w.be.post({ action: 'weeklyPlan', token: w.u.token });
    expect(again).toMatchObject({ cached: true, regenerationsLeft: 2, plan: { habit: 'כוס מים ליד המיטה A' } });
    expect(w.calls).toHaveLength(1);
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token, regenerate: true })).toMatchObject({ cached: false, regenerationsLeft: 1, plan: { habit: 'כוס מים ליד המיטה B' } });
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token, regenerate: true }).regenerationsLeft).toBe(0);
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token, regenerate: true }).error).toMatch(/עד פעמיים בשבוע/);
    expect(w.calls).toHaveLength(3);
    t += 4 * DAY; // Sunday 13/12: the planned week has started, the same plan is shown
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token })).toMatchObject({ cached: true, regenerationsLeft: 0, plan: { week: '2026-12-13' } });
    t += 3 * DAY; // Wednesday 16/12: the next plan is for 20/12, fresh with 2 rebuilds
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token })).toMatchObject({ cached: false, regenerationsLeft: 2, plan: { week: '2026-12-20' } });
  });

  it('a broken answer gives a clear error and saves nothing; free users are refused when Pro is on', () => {
    const w = world({ reply: () => ({ content: 'not json' }) });
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token }).error).toMatch(/^PRO:/);
    w.be.post({ action: 'startTrial', token: w.u.token });
    expect(w.be.post({ action: 'weeklyPlan', token: w.u.token }).error).toMatch(/לא הצלחנו לבנות תוכנית/);
    expect(JSON.parse(w.be.sheets.Users.data[2][10]).weeklyPlan).toBeUndefined();
  });
});

const day = (o: any = {}) => ({ breakfast: null, lunch: null, dinner: null, sport: { status: null, countsAsWorkout: false }, ...o });
const full = (wo = false, meals = ['V', 'V', 'X']) => day({ breakfast: meals[0], lunch: meals[1], dinner: meals[2], sport: wo ? { status: 'V', label: 'ריצה', countsAsWorkout: true } : { status: '-', countsAsWorkout: false } });
const wk = (sunday: string, days: any[], weight?: number) => ({ sundayDate: sunday, updatedAt: 1, summary: {}, data: { sundayDate: sunday, days, ...(weight ? { startWeight: weight } : {}) } });

describe('monthlyReport (computed, Pro-only when on)', () => {
  it('full days, meals by type, workouts + recorded minutes/km, weight change, best streak, top day, change from last month', () => {
    const w = world({ enabled: false });
    // November: 1 full day; December 1–9: a 3-day full streak (Tue–Thu) and more
    w.be.post({ action: 'putWeeks', token: w.u.token, weeks: [
      wk('2026-11-22', [full(true), day(), day(), day(), day(), day(), day()], 82),
      wk('2026-11-29', [day(), day(), full(true), full(false, ['V', 'V', 'V']), full(true), day({ breakfast: 'X' }), day()], 81.5),
      wk('2026-12-06', [full(true), day({ lunch: 'V' }), day(), day()], 80.7),
    ] });
    w.be.post({ action: 'putDocs', token: w.u.token, docs: [
      { id: 'wo:a', updatedAt: 1, data: { id: 'a', type: 'run', start: Date.parse('2026-12-01T05:00:00Z'), durationS: 1800, distanceM: 5000 } },
      { id: 'wo:b', updatedAt: 1, data: { id: 'b', type: 'run', start: Date.parse('2026-12-06T05:00:00Z'), durationS: 1500, distanceM: 4250 } },
      { id: 'wo:c', updatedAt: 1, data: { id: 'c', type: 'walk', start: Date.parse('2026-11-10T05:00:00Z'), durationS: 600, distanceM: 1000 } },
    ] });
    const r = w.be.post({ action: 'monthlyReport', token: w.u.token, month: '2026-12' }).report;
    expect(r).toMatchObject({
      month: '2026-12', days: 9, fullDays: 4, fullDaysPct: 44,
      meals: { breakfast: { v: 4, x: 1, pct: 80 }, lunch: { v: 5, x: 0, pct: 100 }, dinner: { v: 1, x: 3, pct: 25 } },
      mealsPct: 71, workouts: 3, recorded: { count: 2, minutes: 55, km: 9.3 }, weightChange: -0.8, weighIns: 2, bestStreak: 3, topDay: 0,
      previous: { month: '2026-11', fullDaysPct: 3, workouts: 1, minutes: 10 },
      change: { fullDaysPct: 41, workouts: 2, minutes: 45 },
    });
    // a future month falls back to this month
    expect(w.be.post({ action: 'monthlyReport', token: w.u.token, month: '2030-01' }).report.month).toBe('2026-12');
  });

  it('is Pro-only when subscriptions are on', () => {
    const w = world();
    expect(w.be.post({ action: 'monthlyReport', token: w.u.token }).error).toMatch(/^PRO:/);
    expect(w.be.post({ action: 'advancedStats', token: w.u.token }).error).toMatch(/^PRO:/);
    w.be.post({ action: 'startTrial', token: w.u.token });
    expect(w.be.post({ action: 'monthlyReport', token: w.u.token }).report.month).toBe('2026-12');
  });
});

describe('advancedStats: 12 weekly points for the charts', () => {
  it('meals %, workouts, full days, weight, minutes and km per week, oldest first', () => {
    const w = world({ enabled: false });
    w.be.post({ action: 'putWeeks', token: w.u.token, weeks: [
      wk('2026-09-27', [full(true)], 85), // the second of the 12 weeks
      wk('2026-11-29', [full(true), full(false), day({ breakfast: 'X' })], 81),
      wk('2026-12-06', [full(true, ['V', 'V', 'V']), day(), day(), day(), full(true)], 80.4), // Thursday is in the future
    ] });
    w.be.post({ action: 'putDocs', token: w.u.token, docs: [{ id: 'wo:a', updatedAt: 1, data: { start: Date.parse('2026-12-07T05:00:00Z'), durationS: 1260, distanceM: 4040 } }] });
    const s = w.be.post({ action: 'advancedStats', token: w.u.token }).weeks;
    expect(s).toHaveLength(12);
    expect(s[0].weekStart).toBe('2026-09-20');
    expect(s.find((x: any) => x.weekStart === '2026-09-27')).toMatchObject({ workouts: 1, weight: 85 });
    expect(s.at(-2)).toEqual({ weekStart: '2026-11-29', mealsPct: 57, workouts: 1, fullDays: 2, weight: 81, minutes: 0, km: 0 });
    expect(s.at(-1)).toEqual({ weekStart: '2026-12-06', mealsPct: 100, workouts: 1, fullDays: 1, weight: 80.4, minutes: 21, km: 4 });
    expect(s[0]).toMatchObject({ mealsPct: null, workouts: 0, weight: null });
    expect(s[2]).toMatchObject({ mealsPct: null, workouts: 0, weight: null });
  });
});

describe('T63 parity: the Supabase port computes the same', () => {
  const json = (v: unknown, fb: any) => { try { return v ? JSON.parse(String(v)) : fb; } catch { return fb; } };
  const sheetData = (be: any, uid: string) => ({
    weeks: be.sheets.Weeks.data.slice(1).filter((r: any[]) => r[0] === uid).map((r: any[]) => ({ sunday: String(r[1]), data: r[7] })),
    workouts: (be.sheets.Docs?.data.slice(1) ?? []).filter((r: any[]) => r[0] === uid && /^wo:/.test(String(r[1])) && r[3]).map((r: any[]) => json(r[3], null)),
  });

  it('monthly report and 12-week trends', () => {
    const w = world({ enabled: false });
    w.be.post({ action: 'putWeeks', token: w.u.token, weeks: [
      wk('2026-10-25', [full(true), full(true), day({ breakfast: 'V' })], 83),
      wk('2026-11-22', [full(true), day(), full(false), day(), day(), day(), full(true)], 82),
      wk('2026-11-29', [day(), day(), full(true), full(false, ['V', 'V', 'V']), full(true), day({ breakfast: 'X' }), day()], 81.5),
      wk('2026-12-06', [full(true), day({ lunch: 'V' }), day(), day()], 80.7),
    ] });
    w.be.post({ action: 'putDocs', token: w.u.token, docs: [
      { id: 'wo:a', updatedAt: 1, data: { start: Date.parse('2026-11-30T21:30:00Z'), durationS: 1800, distanceM: 5000 } }, // Israel: 1 Dec
      { id: 'wo:b', updatedAt: 1, data: { start: Date.parse('2026-11-12T05:00:00Z'), durationS: 999, distanceM: 2222 } },
    ] });
    const d = sheetData(w.be, w.u.user.userId);
    for (const month of ['2026-10', '2026-11', '2026-12']) {
      expect(monthlyReportFor(d.weeks, d.workouts, month, '2026-12-09')).toEqual(w.be.post({ action: 'monthlyReport', token: w.u.token, month }).report);
    }
    expect(advancedStatsFor(d.weeks, d.workouts, '2026-12-09', 12)).toEqual(w.be.post({ action: 'advancedStats', token: w.u.token }));
  });

  it('weekly plan: same request (system + user prompt, JSON mode) and the same cleaned plan', () => {
    const w = world();
    w.be.properties.set('REWARDS_START', '2026-11-01');
    w.be.post({ action: 'putWeeks', token: w.u.token, weeks: [wk('2026-12-06', [full(true)], 80)] });
    w.be.post({ action: 'startTrial', token: w.u.token });
    const r = w.be.post({ action: 'weeklyPlan', token: w.u.token, goal: '  חצי מרתון  ' });
    const sent = w.calls[0];
    const row = w.be.sheets.Users.data.find((x: any[]) => x[0] === w.u.user.userId);
    const weeks = w.be.sheets.Weeks.data.slice(1).filter((x: any[]) => x[0] === row[0]);
    const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
    const rw = rewardsFor({ user: { id: row[0], createdAt: String(row[6]), role: row[3], historyApproved: false, profile: json(row[9], {}), invitedBy: null, frame: '', chatCredits: 0 },
      weeks: weeks.map((x: any[]) => ({ sunday: String(x[1]), data: x[7] })), ledger: [], invitees: [], rewardsStart: '2026-11-01', today: '2026-12-09' });
    const context = chatUserContext({ name: row[2], profile: json(row[9], {}) }, weeks.map((x: any[]) => ({ sunday: String(x[1]), weight: num(x[2]), workouts: num(x[3]), mealsPct: num(x[4]), data: x[7] })), rw, 6);
    expect(sent.messages).toEqual([{ role: 'system', content: weeklyPlanSystem(context) }, { role: 'user', content: weeklyPlanPrompt('חצי מרתון', '2026-12-13') }]);
    expect(cleanPlan(planJson(), '2026-12-13')).toEqual(r.plan);
    expect(() => cleanPlan('nope', '2026-12-13')).toThrow(/לא הצלחנו לבנות תוכנית/);
  });
});
