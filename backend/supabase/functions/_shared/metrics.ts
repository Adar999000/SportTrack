/**
 * Beta metrics and feedback, ported from server.js 6.10.0: anonymous landing counters (T21), adminFunnel and
 * setTestAccount (T22), the day-3/day-7 survey and adminFeedback (T26). The rules are in logic.ts and are
 * checked against the Apps Script server in tests/supabase-metrics.test.ts.
 */
import { admin, audit, bump, fail, getSetting, type Me, must, type Profile, type Req, requireAdmin, selectAll, setSetting } from './ctx.ts';
import {
  type AnalyticsRow, checkSurveyAnswer, dismissPatch, feedbackSummary, type FeedbackRow, funnelDays, funnelFor, LANDING_EVENTS, LANDING_HOURLY_CAP,
  type SurveyState, SURVEYS, surveyPick, todayStr,
} from './logic.ts';
import { createMessage } from './messages.ts';

// ------------------------------------------------------------------ landing counters (no sign-in, no user data)

export async function landing(req: Req) {
  const e = String(req.event || '');
  if (LANDING_EVENTS.indexOf(e) < 0) return { ok: true };
  try { await bump('land-' + e + '-' + new Date().toISOString().slice(0, 13), LANDING_HOURLY_CAP, 3700, 'flood'); } catch { return { ok: true }; }
  must(await admin().rpc('bump_analytics', { p_day: todayStr(), p_event: e, p_n: 1 }), 'landing');
  return { ok: true };
}

// ------------------------------------------------------------------ funnel

const funnelKey = (days: number, today: string) => 'funnel-v1-' + days + '-' + today;

/** Analytics rows with their distinct users, in the Sheet's shape. */
export async function analyticsRows(): Promise<AnalyticsRow[]> {
  const counts = await selectAll<{ day: string; event: string; count: number }>('analytics', 'day, event, count');
  const users = await selectAll<{ day: string; event: string; user_id: string }>('analytics_users', 'day, event, user_id');
  const by: Record<string, string[]> = {};
  users.forEach((u) => (by[u.day + '|' + u.event] ||= []).push(u.user_id));
  return counts.map((c) => ({ day: String(c.day), event: c.event, count: c.count, users: by[c.day + '|' + c.event] || [] }));
}

/** Cohort funnel, counts only; cached 10 minutes per period and day (adminFunnel). */
export async function adminFunnel(me: Me, req: Req) {
  requireAdmin(me);
  const days = funnelDays(req.days);
  const today = todayStr();
  const key = funnelKey(days, today);
  const hit = await getSetting<{ at: number; out: unknown } | null>(key, null);
  if (hit && Date.now() - hit.at < 600_000) return hit.out;
  // TODO (scale): restrict weeks/analytics to the cohort window with SQL instead of reading everything.
  const profiles = await selectAll<Profile & { test_account: boolean }>('profiles', 'id, role, test_account, created_at, profile, invited_by');
  const weeks = await selectAll<{ user_id: string; updated_at: number; data: unknown }>('weeks', 'user_id, updated_at, data');
  const out = funnelFor({
    users: profiles.map((p) => ({ id: p.id, role: p.role, testAccount: !!p.test_account, createdAt: p.created_at, completed: (p.profile || {}).completed === true, invitedBy: p.invited_by })),
    weeks: weeks.map((w) => ({ userId: w.user_id, updatedAt: Number(w.updated_at), data: w.data })),
    analytics: await analyticsRows(),
    days, today,
  });
  await setSetting(key, { at: Date.now(), out });
  return out;
}

export async function setTestAccount(me: Me, req: Req) {
  requireAdmin(me);
  const id = String(req.userId || '');
  const found = must(await admin().from('profiles').update({ test_account: !!req.on }).eq('id', id).select('id'), 'profile') as unknown[];
  if (!found.length) fail('המשתמש לא נמצא');
  await audit(me.id, 'test_account', id + ' ' + !!req.on);
  const today = todayStr();
  await admin().from('settings').delete().in('key', [7, 30, 90].map((d) => funnelKey(d, today)));
  return { ok: true };
}

// ------------------------------------------------------------------ beta survey

const surveyOf = (me: Me): SurveyState => ((me.p as Profile & { survey?: SurveyState }).survey || {});

async function saveSurvey(me: Me, state: SurveyState) {
  must(await admin().from('profiles').update({ survey: state }).eq('id', me.id), 'survey');
  (me.p as Profile & { survey?: SurveyState }).survey = state;
}

/** Which survey to show, plus the user's own answers (for their data export). */
export async function surveyStatus(me: Me) {
  const rows = must(await me.db.from('feedback').select('survey, at, score, text, wants_reply').eq('user_id', me.id).order('id'), 'feedback') as
    { survey: string; at: string; score: number; text: string; wants_reply: boolean }[];
  const answers = rows.map((r) => ({ survey: r.survey, at: r.at, score: r.score, text: r.text || '', wantsReply: !!r.wants_reply }));
  // Distinct days the user was active (opened the app); one small indexed query.
  const act = must(await admin().from('analytics_users').select('day').eq('user_id', me.id), 'active') as { day: string }[];
  const activeDays = new Set(act.map((x) => String(x.day))).size;
  return { ...surveyPick({ role: me.p.role, createdAt: me.p.created_at, state: surveyOf(me), activeDays: () => activeDays }), answers };
}

export async function submitSurvey(me: Me, req: Req) {
  const a = checkSurveyAnswer(req, me.p.created_at);
  const prev = must(await admin().from('feedback').select('id').eq('user_id', me.id).eq('survey', a.id).limit(1), 'feedback') as unknown[];
  if (prev.length) return { ok: true, duplicate: true };
  // No email for an answer. Only a reply request opens a thread in the support inbox (daily limit: the answer is saved anyway).
  let messageId: string | null = null;
  if (a.wantsReply) { try { messageId = (await createMessage(me, SURVEYS[a.id].subject, a.text)).id; } catch { /* limit reached */ } }
  const ins = await admin().from('feedback').insert({ user_id: me.id, survey: a.id, score: a.score, text: a.text, wants_reply: a.wantsReply, message_id: messageId });
  if (ins.error) {
    if (/duplicate/i.test(ins.error.message)) return { ok: true, duplicate: true }; // a parallel request won
    fail('שגיאת שרת. נסו שוב.');
  }
  const st = surveyOf(me);
  await saveSurvey(me, { ...st, [a.id]: { ...(st[a.id] || {}), state: 'answered', at: new Date().toISOString() } });
  return { ok: true };
}

/** "לא עכשיו" (snooze 2 days, the second closes it) or "לא להציג שוב" (forever). */
export async function dismissSurvey(me: Me, req: Req) {
  const id = String(req.survey || '');
  if (!SURVEYS[id]) fail('סקר לא מוכר');
  const st = surveyOf(me);
  const next = dismissPatch(st[id] || {}, !!req.forever);
  if (!next) return { ok: true };
  await saveSurvey(me, { ...st, [id]: next });
  return surveyStatus(me);
}

/** Admin aggregates: counts, 1–5 distribution, average from 5 answers, latest texts with first name only. */
export async function adminFeedback(me: Me) {
  requireAdmin(me);
  const rows = await selectAll<{ user_id: string; at: string; survey: string; score: number; text: string; wants_reply: boolean; message_id: string | null }>(
    'feedback', 'user_id, at, survey, score, text, wants_reply, message_id');
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const people: Record<string, { name: string; createdAt: string }> = {};
  if (ids.length) {
    const ps = must(await admin().from('profiles').select('id, name, created_at').in('id', ids), 'people') as { id: string; name: string; created_at: string }[];
    ps.forEach((p) => (people[p.id] = { name: p.name, createdAt: p.created_at }));
  }
  const fb: FeedbackRow[] = rows.map((r) => ({ userId: r.user_id, at: r.at, survey: r.survey, score: r.score, text: r.text || '', wantsReply: !!r.wants_reply, messageId: r.message_id }));
  return feedbackSummary(fb, people);
}

