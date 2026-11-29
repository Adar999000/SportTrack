/**
 * T31 parity: the Supabase port's pure rules (backend/supabase/functions/_shared/logic.ts) for the funnel,
 * landing counters and the beta survey give exactly what apps-script/server.js gives on the same data.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import {
  type AnalyticsRow, checkSurveyAnswer, listUserRow, rewardsFor, dismissPatch, feedbackSummary, type FeedbackRow, funnelFor, type FunnelUser, type FunnelWeek, surveyPick, todayStr,
} from '../backend/supabase/functions/_shared/logic';

const DAY = 864e5;
const D0 = Date.parse('2026-10-01T09:00:00Z');
const json = (s: unknown, fb: any) => { try { return s ? JSON.parse(String(s)) : fb; } catch { return fb; } };

/** Sheet rows -> the port's inputs (same mapping as migrate-from-sheets.mjs). */
const users = (be: any): FunnelUser[] => be.sheets.Users.data.slice(1).map((r: any[]) => {
  const x = json(r[10], {});
  return { id: r[0], role: r[3], testAccount: x.testAccount === true, createdAt: String(r[6]), completed: json(r[9], {}).completed === true, invitedBy: x.invitedBy || null };
});
const weeks = (be: any): FunnelWeek[] => be.sheets.Weeks.data.slice(1).map((r: any[]) => ({ userId: r[0], updatedAt: Number(r[6]), data: r[7] }));
const analytics = (be: any): AnalyticsRow[] => (be.sheets.Analytics?.data.slice(1) ?? []).map((r: any[]) => ({ day: String(r[0]), event: String(r[1]), count: Number(r[2]), users: json(r[3], []) }));
const extraOf = (be: any, id: string) => json(be.sheets.Users.data.find((r: any[]) => r[0] === id)[10], {});
const created = (be: any, id: string) => String(be.sheets.Users.data.find((r: any[]) => r[0] === id)[6]);

function world() {
  let now = D0;
  const be = createBackend({ now: () => now });
  const at = (d: number, h = 0) => { now = D0 + d * DAY + h * 36e5; };
  const reg = (k: string, extra: object = {}) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: `${k} שם משפחה`, terms: true, ...extra });
  const track = (t: string, d: number, ev = 'screen:today') => { at(d); be.post({ action: 'track', token: t, events: { [ev]: 1 } }); };
  return { be, at, reg, track, now: () => now };
}

const week = (d: number, days: any[], weight?: number) => {
  const t = new Date(D0 + d * DAY); t.setUTCDate(t.getUTCDate() - t.getUTCDay());
  const sunday = t.toISOString().slice(0, 10);
  return { sundayDate: sunday, updatedAt: D0 + d * DAY + 3600e3, summary: {}, data: { sundayDate: sunday, days, ...(weight ? { startWeight: weight } : {}) } };
};

describe('T31: adminFunnel parity', () => {
  it('matches Apps Script for 7/30/90 days and on a later day', () => {
    const w = world();
    const admin = w.reg('admin');
    w.be.post({ action: 'putWeeks', token: admin.token, weeks: [week(0, [{ breakfast: 'V', lunch: 'V', dinner: 'V', sport: { status: 'V' } }])] });
    const a = w.reg('a');
    w.be.post({ action: 'updateProfile', token: a.token, profile: { completed: true } });
    w.be.post({ action: 'putWeeks', token: a.token, weeks: [week(0, [{ breakfast: 'V', lunch: 'X', dinner: 'V', sport: { status: '-' } }], 80)] });
    w.track(a.token, 3); w.track(a.token, 7); w.track(a.token, 8, 'invite:share');
    w.at(2);
    const code = w.be.post({ action: 'myInvite', token: a.token }).code;
    const b = w.reg('b', { invite: code });
    w.be.post({ action: 'putWeeks', token: b.token, weeks: [week(2, [{ breakfast: 'V' }])] });
    w.track(b.token, 6); w.track(b.token, 10);
    w.at(5); const t = w.reg('t'); w.track(t.token, 8);
    w.be.post({ action: 'setTestAccount', token: admin.token, userId: t.user.userId, on: true });
    w.at(9); const c = w.reg('c'); w.be.post({ action: 'updateProfile', token: c.token, profile: { completed: true } });
    w.be.post({ action: 'putWeeks', token: c.token, weeks: [week(9, [], 70)] });
    for (const e of ['landing:view', 'landing:view', 'landing:cta', 'landing:signup-open']) w.be.post({ action: 'landing', event: e });
    w.be.post({ action: 'landing', event: 'nope' });
    for (const day of [12, 13]) {
      w.at(day);
      for (const days of [7, 30, 90]) {
        const gas = w.be.post({ action: 'adminFunnel', token: admin.token, days });
        const port = funnelFor({ users: users(w.be), weeks: weeks(w.be), analytics: analytics(w.be), days, today: todayStr(new Date(w.now())) });
        expect(port).toEqual(gas);
      }
    }
    const f = funnelFor({ users: users(w.be), weeks: weeks(w.be), analytics: analytics(w.be), days: 30, today: todayStr(new Date(w.now())) });
    expect(f.cohort).toMatchObject({ signedUp: 3, invitedConverted: 1, invitedAny: 1 });
    expect(f.visitors).toEqual({ landing: 2, signupOpen: 1 });
  });
});

describe('T31: survey parity', () => {
  const pick = (w: ReturnType<typeof world>, id: string) => surveyPick({
    role: users(w.be).find((u) => u.id === id)!.role, createdAt: created(w.be, id), state: extraOf(w.be, id).survey || {},
    activeDays: () => new Set(analytics(w.be).filter((r) => r.users.includes(id)).map((r) => r.day)).size, now: w.now(),
  });

  it('chooses the same survey as surveyStatus at every step, with the same stored state after dismissals', () => {
    const w = world();
    w.reg('admin');
    const u = w.reg('u');
    const id = u.user.userId;
    const same = () => {
      const gas = w.be.post({ action: 'surveyStatus', token: u.token });
      expect(pick(w, id)).toEqual({ survey: gas.survey, snoozedUntil: gas.snoozedUntil });
      return gas;
    };
    w.at(2); same();
    w.at(3); expect(same().survey).toBeNull(); // not active on 2 days
    w.track(u.token, 1); w.track(u.token, 3);
    expect(same().survey).toBe('d3');
    // "not now": same stored state as dismissPatch
    const before = extraOf(w.be, id).survey?.d3 || {};
    w.be.post({ action: 'dismissSurvey', token: u.token, survey: 'd3' });
    expect(extraOf(w.be, id).survey.d3).toEqual(dismissPatch(before, false, w.now()));
    expect(same().snoozedUntil).toBeTruthy();
    w.at(5); expect(same().survey).toBe('d3');
    const b2 = extraOf(w.be, id).survey.d3;
    w.be.post({ action: 'dismissSurvey', token: u.token, survey: 'd3' });
    expect(extraOf(w.be, id).survey.d3).toEqual(dismissPatch(b2, false, w.now()));
    w.at(6); expect(same().survey).toBeNull();
    w.at(7); expect(same().survey).toBe('d7');
    const b3 = extraOf(w.be, id).survey.d7 || {};
    w.be.post({ action: 'dismissSurvey', token: u.token, survey: 'd7', forever: true });
    expect(extraOf(w.be, id).survey.d7).toEqual(dismissPatch(b3, true, w.now()));
    expect(same().survey).toBeNull();
    expect(dismissPatch({ state: 'answered' }, true)).toBeNull();
  });

  it('never picks a survey for an admin', () => {
    const w = world();
    const admin = w.reg('admin');
    w.track(admin.token, 1); w.track(admin.token, 3);
    expect(pick(w, admin.user.userId)).toEqual({ survey: null, snoozedUntil: null });
  });

  it('refuses answers with the same messages', () => {
    const w = world();
    w.reg('admin');
    const u = w.reg('u');
    w.at(3);
    const today = todayStr(new Date(w.now()));
    for (const req of [{ survey: 'x', score: 3 }, { survey: 'd3', score: 0 }, { survey: 'd3', score: 2.5 }, { survey: 'd3', score: 3, text: 'x'.repeat(501) }, { survey: 'd7', score: 3 }]) {
      const gasErr = w.be.post({ action: 'submitSurvey', token: u.token, ...req }).error;
      expect(() => checkSurveyAnswer(req, created(w.be, u.user.userId), today)).toThrow(gasErr);
    }
    expect(checkSurveyAnswer({ survey: 'd3', score: 4, text: ' hi ', wantsReply: true }, created(w.be, u.user.userId), today))
      .toEqual({ id: 'd3', score: 4, text: 'hi', wantsReply: true });
    expect(checkSurveyAnswer({ survey: 'd3', score: 4, wantsReply: true }, created(w.be, u.user.userId), today).wantsReply).toBe(false);
  });

  it('summarises feedback exactly like adminFeedback (incl. messageId, average from 5)', () => {
    const w = world();
    const admin = w.reg('admin');
    const people = ['a', 'b', 'c', 'd', 'e'].map((k) => w.reg(k));
    w.at(3);
    people.forEach((p, i) => w.be.post({ action: 'submitSurvey', token: p.token, survey: 'd3', score: i + 1, text: i % 2 ? `טקסט ${i}` : '', wantsReply: i === 1 }));
    const gas = w.be.post({ action: 'adminFeedback', token: admin.token });
    const rows: FeedbackRow[] = w.be.sheets.Feedback.data.slice(1).map((r: any[]) => ({
      userId: r[0], at: String(r[1]), survey: r[2], score: Number(r[3]), text: String(r[4] || ''), wantsReply: String(r[5]) === '1', messageId: r[6] ? String(r[6]) : null,
    }));
    const ppl: Record<string, { name: string; createdAt: string }> = {};
    w.be.sheets.Users.data.slice(1).forEach((r: any[]) => (ppl[r[0]] = { name: r[2], createdAt: String(r[6]) }));
    expect(feedbackSummary(rows, ppl)).toEqual(gas);
    expect(gas.feedback.d3).toMatchObject({ count: 5, average: 3 });
    expect(gas.feedback.d3.latest.find((x: any) => x.wantsReply).messageId).toBeTruthy();
  });
});

describe('T31 follow-up: listUsers parity (incl. testAccount)', () => {
  it('builds the same rows as Apps Script listUsers', () => {
    const w = world();
    const admin = w.reg('admin');
    const a = w.reg('a');
    w.be.post({ action: 'updateProfile', token: a.token, profile: { goalWeight: 70 } });
    w.at(10);
    w.be.post({ action: 'putWeeks', token: a.token, weeks: [
      { ...week(3, [{ breakfast: 'V', lunch: 'V', dinner: 'V', sport: { status: 'V', countsAsWorkout: true } }], 80), summary: { startWeight: 80, workouts: 1, mealsPct: 100 } },
      { ...week(10, [{ breakfast: 'X', sport: { status: '-' } }], 78.4), summary: { startWeight: 78.4, workouts: 0, mealsPct: 33 } },
    ] });
    w.be.post({ action: 'setTestAccount', token: admin.token, userId: a.user.userId, on: true });
    w.be.properties.set('REWARDS_START', '2026-10-01');
    const gas = w.be.post({ action: 'listUsers', token: admin.token }).users;
    const sheetUsers: any[][] = w.be.sheets.Users.data.slice(1);
    const sheetWeeks: any[][] = w.be.sheets.Weeks.data.slice(1);
    const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
    const port = sheetUsers.map((r) => {
      const x = json(r[10], {});
      const mine = sheetWeeks.filter((wr) => wr[0] === r[0]);
      const rw = rewardsFor({
        user: { id: r[0], createdAt: String(r[6]), role: r[3], historyApproved: x.historyApproved === true, profile: json(r[9], {}), invitedBy: x.invitedBy || null, frame: x.frame || '', chatCredits: 0 },
        weeks: mine.map((wr) => ({ sunday: String(wr[1]), data: wr[7] })), ledger: [], invitees: [], rewardsStart: '2026-10-01', today: todayStr(new Date(w.now())),
      });
      return listUserRow({ id: r[0], email: r[1], name: r[2], role: r[3], createdAt: String(r[6]), lastSeen: String(r[7]), photoId: r[8] || null, testAccount: x.testAccount === true },
        mine.map((wr) => ({ sunday: String(wr[1]), weight: num(wr[2]), workouts: num(wr[3]), mealsPct: num(wr[4]) })), rw);
    });
    expect(port).toEqual(gas);
    expect(port.find((u) => u.userId === a.user.userId)).toMatchObject({ testAccount: true, weeks: 2, weightChange: -1.6, recentWorkouts: 1, recentMealsPct: 67 });
  });
});
