/**
 * Pro features (T63), mirroring server.js: a structured weekly plan from the assistant (cached per user per plan week,
 * 2 rebuilds a week), a computed monthly report and 12-week trends. Pro-only when PRO_ENABLED=1.
 */
import { admin, fail, type Me, must, type Profile, type Req } from './ctx.ts';
import { requirePro } from './billing.ts';
import { apiKey, openai } from './chat.ts';
import {
  advancedStatsFor, chatUserContext, cleanPlan, monthlyReportFor, PLAN_REGENERATIONS, planText, planWeekStart, type RecordedWorkout, type RewardWeek,
  todayStr, weeklyPlanPrompt, weeklyPlanSystem, type WeeklyPlan,
} from './logic.ts';
import { rewardsOf } from './rewards.ts';

type Saved = { week: string; plan: WeeklyPlan; at: string; regenerations: number } | null;

export async function weeklyPlan(me: Me, req: Req) {
  await requirePro(me);
  const week = planWeekStart(todayStr());
  const saved = (me.p as Profile & { weekly_plan?: Saved }).weekly_plan || null;
  const sameWeek = !!saved && saved.week === week;
  const used = sameWeek ? Number(saved!.regenerations) || 0 : 0;
  if (sameWeek && !req.regenerate) return { plan: saved!.plan, cached: true, regenerationsLeft: PLAN_REGENERATIONS - used, reply: planText(saved!.plan) };
  if (sameWeek && req.regenerate && used >= PLAN_REGENERATIONS) fail('אפשר לבנות את התוכנית מחדש עד פעמיים בשבוע');
  const key = apiKey();
  const weeks = must(await me.db.from('weeks').select('sunday, start_weight, workouts, meals_pct, data').eq('user_id', me.id), 'weeks') as
    { sunday: string; start_weight: number | null; workouts: number | null; meals_pct: number | null; data: unknown }[];
  const rw = await rewardsOf(me.p).catch(() => null);
  const context = chatUserContext({ name: me.p.name, profile: me.p.profile || {} },
    weeks.map((w) => ({ sunday: String(w.sunday), weight: w.start_weight === null ? null : Number(w.start_weight), workouts: w.workouts, mealsPct: w.meals_pct === null ? null : Number(w.meals_pct), data: w.data })), rw, 6);
  const goal = String(req.goal || '').trim().slice(0, 200);
  const msg = await openai(key, [{ role: 'system', content: weeklyPlanSystem(context) }, { role: 'user', content: weeklyPlanPrompt(goal, week) }], null, { json: true, maxTokens: 900 });
  const plan = cleanPlan(msg.content, week);
  const regenerations = sameWeek ? used + 1 : 0;
  must(await admin().from('profiles').update({ weekly_plan: { week, plan, at: new Date().toISOString(), regenerations } }).eq('id', me.id), 'plan');
  return { plan, cached: false, regenerationsLeft: PLAN_REGENERATIONS - regenerations, reply: planText(plan) };
}

/** The caller's weeks and recorded workouts (docs "wo:<id>"). */
async function statsData(me: Me): Promise<{ weeks: RewardWeek[]; workouts: RecordedWorkout[] }> {
  const w = must(await me.db.from('weeks').select('sunday, data').eq('user_id', me.id), 'weeks') as { sunday: string; data: unknown }[];
  const d = must(await me.db.from('docs').select('data').eq('user_id', me.id).like('doc_id', 'wo:%').not('data', 'is', null), 'workouts') as { data: RecordedWorkout }[];
  return { weeks: w.map((x) => ({ sunday: String(x.sunday), data: x.data })), workouts: d.map((x) => x.data).filter(Boolean) };
}

export async function monthlyReport(me: Me, req: Req) {
  await requirePro(me);
  const today = todayStr();
  const m = String(req.month || '');
  const month = /^\d{4}-\d{2}$/.test(m) && m <= today.slice(0, 7) ? m : today.slice(0, 7);
  const d = await statsData(me);
  return { report: monthlyReportFor(d.weeks, d.workouts, month, today) };
}

export async function advancedStats(me: Me) {
  await requirePro(me);
  const d = await statsData(me);
  return advancedStatsFor(d.weeks, d.workouts, todayStr(), 12);
}
