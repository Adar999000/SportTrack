/**
 * December round 2: ready-made group challenges (check-ins), accountability partner, weekly backup, admin
 * "view as a regular user" (client plan), new badges. Mock server only.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS mock
import { createBackend } from './gas/mock.mjs';
import { checkinProblem, checkinScore, DUEL_TEMPLATES, markedTodayFrom, partnerRequestPlan, planDuel } from '../backend/supabase/functions/_shared/logic';
import { DUEL_TEMPLATES as CLIENT_TEMPLATES } from '../src/ui/duelsView';
import { asRegularUser, type Entitlements } from '../src/plan';
import { extraBadges, longestRun } from '../src/badgesExtra';

const day = (o: any = {}) => ({ breakfast: '', lunch: '', dinner: '', sport: { status: '', countsAsWorkout: false }, ...o });

function verify(be: any, token: string) {
  be.post({ action: 'sendVerifyCode', token });
  const code = /(\d{6})/.exec(be.mails[be.mails.length - 1].body)![1];
  be.post({ action: 'verifyEmail', token, code });
}

/** Admin, Dana (verified) with two friends who joined with her code, and a stranger. Wednesday 2026-12-09. */
function world(start = '2026-12-09T09:00:00Z') {
  let clock = Date.parse(start);
  const be = createBackend({ now: () => clock });
  const adm = be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
  const dana = be.post({ action: 'register', email: 'd@x.com', password: 'secret12', name: 'דנה' });
  const { code } = be.post({ action: 'myInvite', token: dana.token });
  const noa = be.post({ action: 'register', email: 'n@x.com', password: 'secret12', name: 'נועה', invite: code });
  const ron = be.post({ action: 'register', email: 'r@x.com', password: 'secret12', name: 'רון', invite: code });
  const stranger = be.post({ action: 'register', email: 's@x.com', password: 'secret12', name: 'זר' });
  verify(be, dana.token);
  return { be, adm, dana, noa, ron, stranger, tick: (ms: number) => { clock += ms; } };
}

describe('ready-made group challenges', () => {
  it('opens a template in one tap; members check in once a day; the score is days checked in', () => {
    const { be, dana, noa, tick } = world();
    const { duel } = be.post({ action: 'createDuel', token: dana.token, template: 'nosugar30', invite: [noa.user.userId] });
    expect(duel).toMatchObject({ title: '30 יום בלי סוכר', metric: 'checkin', start: '2026-12-09', end: '2027-01-07', checkedToday: false });
    let d = be.post({ action: 'duelCheckin', token: dana.token, id: duel.id }).duel;
    expect(d.checkedToday).toBe(true);
    d = be.post({ action: 'duelCheckin', token: dana.token, id: duel.id }).duel; // twice the same day counts once
    expect(d.standings.find((s: any) => s.userId === dana.user.userId).score).toBe(1);
    expect(be.post({ action: 'duelCheckin', token: noa.token, id: duel.id }).error).toBe('האתגר לא נמצא'); // invited, not in yet
    be.post({ action: 'respondDuel', token: noa.token, id: duel.id, accept: true });
    tick(864e5);
    be.post({ action: 'duelCheckin', token: dana.token, id: duel.id });
    d = be.post({ action: 'duelCheckin', token: noa.token, id: duel.id }).duel;
    expect(d.standings.map((s: any) => [s.name, s.score])).toEqual([['דנה', 2], ['נועה', 1]]);
    expect(d.checkedToday).toBe(true);
  });

  it('check-ins only in check-in challenges and only while they run; templates match on both sides', () => {
    const { be, dana, tick } = world();
    const tableDuel = be.post({ action: 'createDuel', token: dana.token, metric: 'workouts', days: 7 }).duel;
    expect(be.post({ action: 'duelCheckin', token: dana.token, id: tableDuel.id }).error).toBe('באתגר הזה הניקוד מחושב מהטבלה');
    const later = be.post({ action: 'createDuel', token: dana.token, template: 'water8', startToday: false }).duel;
    expect(be.post({ action: 'duelCheckin', token: dana.token, id: later.id }).error).toBe('האתגר לא פעיל היום');
    tick(40 * 864e5);
    expect(be.post({ action: 'duelCheckin', token: dana.token, id: later.id }).error).toBe('האתגר לא פעיל היום');
    expect(CLIENT_TEMPLATES.map((x) => [x.id, x.title, x.days])).toEqual(Object.entries(DUEL_TEMPLATES).map(([id, x]) => [id, x.title, x.days]));
  });

  it('Supabase port: same plan, score and refusals', () => {
    const { be, dana } = world();
    const { duel } = be.post({ action: 'createDuel', token: dana.token, template: 'strength3' });
    const plan = planDuel({ template: 'strength3' }, '2026-12-09');
    expect([plan.metric, plan.title, plan.start, plan.end]).toEqual([duel.metric, duel.title, duel.start, duel.end]);
    expect(checkinScore(['2026-12-01', '2026-12-09', '2026-12-10', '2027-02-01'], '2026-12-09', '2027-01-05', '2026-12-10')).toBe(2);
    const d = { id: 'x', by: 'a', title: 't', metric: 'checkin', start: '2026-12-09', end: '2026-12-20', code: 'C', status: 'active', winners: [],
      members: [{ userId: 'a', status: 'in' }, { userId: 'b', status: 'invited' }] };
    expect(checkinProblem(d, 'a', '2026-12-10')).toBe('');
    expect(checkinProblem(d, 'b', '2026-12-10')).toBe('האתגר לא נמצא');
    expect(checkinProblem(d, 'a', '2026-12-21')).toBe('האתגר לא פעיל היום');
    expect(checkinProblem({ ...d, metric: 'workouts' }, 'a', '2026-12-10')).toBe('באתגר הזה הניקוד מחושב מהטבלה');
  });
});

describe('accountability partner', () => {
  it('needs both sides: request, accept, see if the partner marked today, one gentle reminder a day, either can end', () => {
    const { be, dana, noa, ron, stranger, tick } = world();
    expect(be.post({ action: 'partnerRequest', token: dana.token, to: stranger.user.userId }).error).toBe('אפשר לבחור שותף רק מבין החברים');
    expect(be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId })).toMatchObject({ status: 'out', partner: { name: 'נועה' }, markedToday: null });
    expect(be.post({ action: 'partnerState', token: noa.token })).toMatchObject({ status: 'in', partner: { name: 'דנה' } });
    expect(be.post({ action: 'partnerNudge', token: dana.token }).error).toBe('אין שותף אחריות פעיל'); // not accepted yet
    expect(be.post({ action: 'partnerRequest', token: ron.token, to: noa.user.userId }).error).toBe('אפשר לבחור שותף רק מבין החברים'); // ron & noa aren't friends

    expect(be.post({ action: 'partnerRespond', token: noa.token, accept: true })).toMatchObject({ status: 'active', partner: { name: 'דנה' }, markedToday: false });
    // Dana marks today (Wednesday = index 3) → Noa sees it
    be.post({ action: 'putWeeks', token: dana.token, weeks: [{ sundayDate: '2026-12-06', updatedAt: Date.now(), data: { sundayDate: '2026-12-06', days: [day(), day(), day(), day({ breakfast: 'V' }), day(), day(), day()] }, summary: {} }] });
    expect(be.post({ action: 'partnerState', token: noa.token }).markedToday).toBe(true);
    expect(be.post({ action: 'partnerState', token: dana.token }).markedToday).toBe(false);

    expect(be.post({ action: 'partnerNudge', token: dana.token })).toEqual({ ok: true });
    expect(be.post({ action: 'partnerNudge', token: dana.token }).error).toMatch(/כבר שלחת תזכורת היום/);
    expect(be.post({ action: 'partnerState', token: noa.token, markSeen: true }).newNudges).toEqual([expect.objectContaining({ name: 'דנה' })]);
    expect(be.post({ action: 'partnerState', token: noa.token }).newNudges).toEqual([]);
    tick(864e5);
    expect(be.post({ action: 'partnerNudge', token: dana.token })).toEqual({ ok: true });

    expect(be.post({ action: 'partnerEnd', token: noa.token }).status).toBe('none');
    expect(be.post({ action: 'partnerState', token: dana.token })).toMatchObject({ status: 'none', partner: null });
  });

  it('declining clears both sides; a mutual request becomes active; one active partner at a time', () => {
    const { be, dana, noa, ron } = world();
    be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId });
    expect(be.post({ action: 'partnerRespond', token: noa.token, accept: false }).status).toBe('none');
    expect(be.post({ action: 'partnerState', token: dana.token }).status).toBe('none');
    be.post({ action: 'partnerRequest', token: noa.token, to: dana.user.userId });
    expect(be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId }).status).toBe('active'); // she already asked
    expect(be.post({ action: 'partnerRequest', token: dana.token, to: ron.user.userId }).error).toMatch(/כבר יש לך שותף/);
    expect(be.post({ action: 'partnerRequest', token: ron.token, to: dana.user.userId }).error).toBe('לחבר הזה כבר יש שותף אחריות');
  });
});

describe('accountability partner: Supabase port rules', () => {
  it('request plan and "marked today" match Apps Script', () => {
    expect(partnerRequestPlan('a', 'x', null, null, false, false)).toEqual({ error: 'אפשר לבחור שותף רק מבין החברים' });
    expect(partnerRequestPlan('a', 'b', null, null, true, true)).toEqual({ error: 'אפשר לבחור שותף רק מבין החברים' });
    expect(partnerRequestPlan('a', 'b', null, null, true, false)).toEqual({ do: 'request', withdraw: false });
    expect(partnerRequestPlan('a', 'b', { with: 'c', status: 'out' }, null, true, false)).toEqual({ do: 'request', withdraw: true });
    expect(partnerRequestPlan('a', 'b', { with: 'b', status: 'in' }, { with: 'a', status: 'out' }, true, false)).toEqual({ do: 'accept', withdraw: false });
    expect(partnerRequestPlan('a', 'b', { with: 'c', status: 'active' }, null, true, false)).toEqual({ error: 'כבר יש לך שותף אחריות. אפשר לבטל ולבחור אחר' });
    expect(partnerRequestPlan('a', 'b', null, { with: 'c', status: 'in' }, true, false)).toEqual({ error: 'לחבר הזה כבר יש שותף אחריות' });
    const week = { sunday: '2026-12-06', data: { days: [day(), day(), day(), day({ sport: { status: 'V', label: 'ריצה', countsAsWorkout: true } }), day(), day(), day()] } };
    expect(markedTodayFrom([week], '2026-12-09')).toBe(true);
    expect(markedTodayFrom([week], '2026-12-10')).toBe(false);
    expect(markedTodayFrom([], '2026-12-09')).toBe(false);
  });
});

describe('weekly backup from the hourly trigger', () => {
  it('copies once every 7 days, keeps the last 8 weekly copies and leaves the daily copies alone', () => {
    let clock = Date.parse('2026-12-01T09:00:00Z');
    const be = createBackend({ now: () => clock });
    be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    be.run('backupNow');
    be.run('autoUpdate');
    be.run('autoUpdate'); // same hour: nothing new
    const weekly = () => be.backups.filter((b: any) => !b.trashed && b.name.startsWith('גיבוי שבועי Konjo '));
    expect(weekly()).toHaveLength(1);
    for (let i = 0; i < 10; i++) { clock += 7 * 864e5; be.run('autoUpdate'); clock += 3600e3; be.run('autoUpdate'); }
    expect(weekly()).toHaveLength(8);
    expect(be.backups.filter((b: any) => !b.trashed && !b.name.startsWith('גיבוי שבועי')).length).toBe(1); // the daily copy survives
    be.run('backupNow');
    expect(weekly()).toHaveLength(8); // daily trimming never touches weekly copies
  });
});

describe('admin view as a regular user (client)', () => {
  it('drops only the admin-granted Pro; real trials and paid plans stay', () => {
    const admin: Entitlements = { enabled: true, tier: 'pro', pro: true, source: 'admin', limits: { chatDaily: 60, trackers: null }, features: { weeklyPlan: true, gpsExport: true } };
    expect(asRegularUser(admin)).toMatchObject({ tier: 'free', pro: false, source: null, limits: { trackers: 2 }, features: { weeklyPlan: false, gpsExport: false } });
    const paid: Entitlements = { enabled: true, pro: true, source: 'paddle' };
    expect(asRegularUser(paid)).toBe(paid);
  });
});

describe('new badges', () => {
  const set = (kg: number, reps: number) => ({ kg, reps, done: true });
  const session = (id: string, at: number, kg: number) => ({ id, name: 'כוח', start: at, end: at + 3600e3, exercises: [{ id: 'bench', sets: [set(kg, 5)] }] });

  it('strength: first workout, 10 workouts, first personal record', () => {
    const one = extraBadges({ sessions: [session('a', 1, 40)], water: {}, waterGoal: 8, foodDays: [], kudosGiven: 0, today: '2026-12-09' });
    expect([one.strength1, one.strength10, one.strengthPR]).toEqual([1, 0, 0]);
    const ten = Array.from({ length: 10 }, (_, i) => session('s' + i, i * 864e5, 40 + (i === 9 ? 5 : 0)));
    const r = extraBadges({ sessions: ten, water: {}, waterGoal: 8, foodDays: [], kudosGiven: 0, today: '2026-12-09' });
    expect([r.strength1, r.strength10, r.strengthPR]).toEqual([1, 1, 1]);
    const unfinished = { ...session('u', 1, 40), end: undefined };
    expect(extraBadges({ sessions: [unfinished], water: {}, waterGoal: 8, foodDays: [], kudosGiven: 0 }).strength1).toBe(0);
  });

  it('water and food need 7 days in a row; kudos needs one gift', () => {
    const days = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `2026-12-${String(from + i).padStart(2, '0')}`);
    const water = Object.fromEntries(days(7).map((d) => [d, 8]));
    expect(extraBadges({ sessions: [], water, waterGoal: 8, foodDays: days(6), kudosGiven: 1, today: '2026-12-09' })).toMatchObject({ water7: 1, food7: 0, kudos1: 1 });
    expect(extraBadges({ sessions: [], water: { ...water, '2026-12-04': 7 }, waterGoal: 8, foodDays: [...days(3), ...days(7, 10)], kudosGiven: 0, today: '2026-12-20' }))
      .toMatchObject({ water7: 0, food7: 1, kudos1: 0 });
    expect(longestRun(['2026-12-30', '2026-12-31', '2027-01-01'])).toBe(3);
  });
});

describe('accountability partner and blocking', () => {
  it('a block ends the partnership (either side blocks), and blocked users cannot nudge or ask again', () => {
    const { be, dana, noa } = world();
    be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId });
    be.post({ action: 'partnerRespond', token: noa.token, accept: true });
    expect(be.post({ action: 'partnerState', token: dana.token }).status).toBe('active');
    be.post({ action: 'blockUser', token: noa.token, userId: dana.user.userId }); // Noa blocks Dana
    for (const u of [dana, noa]) expect(be.post({ action: 'partnerState', token: u.token })).toMatchObject({ status: 'none', partner: null });
    expect(be.post({ action: 'partnerNudge', token: dana.token }).error).toBe('אין שותף אחריות פעיל');
    expect(be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId }).error).toBe('אפשר לבחור שותף רק מבין החברים');
    expect(be.post({ action: 'partnerRequest', token: noa.token, to: dana.user.userId }).error).toBe('אפשר לבחור שותף רק מבין החברים');
  });

  it('a block also cancels a pending request in either direction', () => {
    const { be, dana, noa } = world();
    be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId });
    be.post({ action: 'blockUser', token: dana.token, userId: noa.user.userId }); // the asker blocks
    expect(be.post({ action: 'partnerState', token: noa.token }).status).toBe('none');
    expect(be.post({ action: 'partnerRespond', token: noa.token, accept: true }).error).toBe('אין בקשה פתוחה');
  });

  it('nudging is refused while a block exists, even if a link was left behind', () => {
    const { be, dana, noa } = world();
    be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId });
    be.post({ action: 'partnerRespond', token: noa.token, accept: true });
    // a block stored directly (as if from before this fix) leaves the links in place
    const row = be.sheets.Users.data.find((r: any[]) => r[0] === noa.user.userId);
    row[10] = JSON.stringify({ ...JSON.parse(row[10] || '{}'), blocks: [dana.user.userId] });
    expect(be.post({ action: 'partnerNudge', token: dana.token }).error).toBe('אין שותף אחריות פעיל');
    expect(be.post({ action: 'partnerNudge', token: noa.token }).error).toBe('אין שותף אחריות פעיל');
  });
});

describe('accountability partner: a left-behind link is hidden by a block', () => {
  it('partnerState shows no partner while either side blocks', () => {
    const { be, dana, noa } = world();
    be.post({ action: 'partnerRequest', token: dana.token, to: noa.user.userId });
    be.post({ action: 'partnerRespond', token: noa.token, accept: true });
    const row = be.sheets.Users.data.find((r: any[]) => r[0] === noa.user.userId);
    row[10] = JSON.stringify({ ...JSON.parse(row[10] || '{}'), blocks: [dana.user.userId] });
    for (const u of [dana, noa]) expect(be.post({ action: 'partnerState', token: u.token })).toMatchObject({ status: 'none', partner: null, markedToday: null });
  });
});
