/** T62 parity: the last Supabase-port rules (logic.ts) against apps-script/server.js on the same data. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import { TEAM_DRIP, TEAM_IMAGE_POSTS, TEAM_WELCOME_POSTS, adminAnalyticsFor, adminChatContext, adminErrorsFor, chatSystemPrompt, siteConfigPatch, TOOLS_GUIDE, userSummaryFor, type UserSummary, type EventIn, listEventsFor, planEvent, stravaActivities, type DuelIn, duelOutFor, duelScore, duelWinners, inboxFor, type MsgRow, planDuel, rewardsFor, todayStr } from '../backend/supabase/functions/_shared/logic';

const NOW = '2026-12-09T10:00:00Z';

function world(now: any = NOW) {
  const be = createBackend({ now });
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: `${k} שם`, terms: true });
  return { be, reg, admin: reg('admin') };
}
const people = (be: any) => Object.fromEntries(be.sheets.Users.data.slice(1).map((r: any[]) => [r[0], { name: r[2], photoId: r[8] || null }]));

describe('T62: support messages', () => {
  it('admin inbox threads match adminInbox (users and visitors, unread counts, newest first)', () => {
    let t = Date.parse(NOW);
    const w = world(() => t);
    const a = w.reg('a'), b = w.reg('b');
    w.be.post({ action: 'contactAdmin', token: a.token, subject: 'שאלה', text: 'היי' }); t += 6e4;
    w.be.post({ action: 'publicContact', name: 'אורח', email: 'g@example.com', text: 'שלום' }); t += 6e4;
    w.be.post({ action: 'contactAdmin', token: b.token, subject: '', text: 'באג' }); t += 6e4;
    w.be.post({ action: 'adminReply', token: w.admin.token, userId: a.user.userId, text: 'בודקים' }); t += 6e4;
    w.be.post({ action: 'contactAdmin', token: a.token, subject: 'עוד', text: 'תודה' });
    const rows: MsgRow[] = w.be.sheets.Messages.data.slice(1).map((r: any[]) => ({ id: r[0], key: r[1], at: String(r[2]), from: r[3], subject: r[4], text: r[5], status: r[6] }));
    expect(inboxFor(rows, people(w.be))).toEqual(w.be.post({ action: 'adminInbox', token: w.admin.token }).threads);
  });
});

const json = (v: unknown, fb: any) => { try { return v ? JSON.parse(String(v)) : fb; } catch { return fb; } };

/** Port inputs for one duel read straight from the mock Sheet. */
function duelFromSheet(be: any, id: string): DuelIn {
  const r = be.sheets.Duels.data.slice(1).find((x: any[]) => x[0] === id);
  return { id: r[0], by: r[1], title: r[2], metric: r[3], start: String(r[4]), end: String(r[5]), members: json(r[6], []), code: r[7], status: r[8], winners: json(r[10], []) };
}
function scoreFromSheet(be: any, d: DuelIn, today: string) {
  return (uid: string) => {
    const weeks = be.sheets.Weeks.data.slice(1).filter((w: any[]) => w[0] === uid).map((w: any[]) => ({ sunday: String(w[1]), data: w[7] }));
    const u = be.sheets.Users.data.find((x: any[]) => x[0] === uid);
    const x = json(u[10], {});
    const ledger = (be.sheets.Ledger?.data.slice(1) ?? []).filter((l: any[]) => l[0] === uid).map((l: any[]) => ({ at: String(l[1]), amount: Number(l[2]), ref: String(l[3]), label: String(l[4]) }));
    const invitees = be.sheets.Users.data.slice(1).filter((y: any[]) => json(y[10], {}).invitedBy === uid)
      .map((y: any[]) => ({ id: y[0], name: y[2], createdAt: String(y[6]), weeks: be.sheets.Weeks.data.slice(1).filter((w: any[]) => w[0] === y[0]).map((w: any[]) => ({ sunday: String(w[1]), data: w[7] })) }));
    const rw = rewardsFor({ user: { id: uid, createdAt: String(u[6]), role: u[3], historyApproved: x.historyApproved === true, profile: json(u[9], {}), invitedBy: x.invitedBy || null, frame: x.frame || '', chatCredits: 0 },
      weeks, ledger, invitees, rewardsStart: be.properties.get('REWARDS_START'), referralSince: be.properties.get('REFERRAL_SINCE') || '', diaChallengeSince: be.properties.get('DIA_CHALLENGE_SINCE') || '', today });
    return duelScore(d.metric, d.start, d.end, weeks, rw.items, today);
  };
}

describe('T62: duels', () => {
  it('standings, scores (all metrics), team goals and settling match Apps Script', () => {
    let t = Date.parse('2026-12-01T10:00:00Z');
    const w = world(() => t);
    w.be.properties.set('REWARDS_START', '2026-11-01');
    const a = w.reg('a');
    const code = w.be.post({ action: 'myInvite', token: a.token }).code;
    const b = w.be.post({ action: 'register', email: 'b@example.com', password: 'secret12', name: 'b שם', invite: code });
    const day = (o: any = {}) => ({ breakfast: 'V', lunch: 'V', dinner: 'X', sport: { status: 'V', label: 'ריצה', countsAsWorkout: true }, ...o });
    const wk = (days: any[]) => [{ sundayDate: '2026-11-29', updatedAt: 5, summary: {}, data: { sundayDate: '2026-11-29', days } }];
    w.be.post({ action: 'putWeeks', token: a.token, weeks: wk([day(), day(), day({ sport: { status: 'V', label: 'כוח', countsAsWorkout: true } }), day()]) });
    w.be.post({ action: 'putWeeks', token: b.token, weeks: wk([day({ lunch: 'X' }), day({ breakfast: 'V', dinner: 'V' }), day()]) });
    const ids: string[] = [];
    for (const req of [{ metric: 'workouts' }, { metric: 'runs' }, { metric: 'healthy' }, { metric: 'fullDays' }, { metric: 'coins' }, { metric: 'workouts', team: true, target: 3 }]) {
      // at most 5 active challenges per creator: the team goal is created by b, inviting a
      const [by, other] = (req as any).team ? [b, a] : [a, b];
      const r = w.be.post({ action: 'createDuel', token: by.token, days: 3, invite: [other.user.userId], ...req });
      expect(r.error).toBeUndefined();
      ids.push(r.duel.id);
      w.be.post({ action: 'respondDuel', token: other.token, id: r.duel.id, accept: true });
    }
    t = Date.parse('2026-12-02T12:00:00Z');
    const today = todayStr(new Date(t));
    const people = Object.fromEntries(w.be.post({ action: 'leaderboard', token: a.token, period: 'all' }).leaders.map((l: any) => [l.userId, l]));
    const gas = w.be.post({ action: 'duels', token: a.token }).duels;
    for (const g of gas) {
      const d = duelFromSheet(w.be, g.id);
      expect(duelOutFor(d, a.user.userId, scoreFromSheet(w.be, d, today), people)).toEqual(g);
    }
    // after the end: settled the same way (winners), team goal paid to everyone who helped
    t = Date.parse('2026-12-05T12:00:00Z');
    const before = ids.map((id) => duelFromSheet(w.be, id));
    w.be.post({ action: 'duels', token: a.token });
    const end = todayStr(new Date(t));
    for (const d of before) {
      const score = scoreFromSheet(w.be, d, end);
      const port = duelWinners(d.metric, d.members.filter((m) => m.status === 'in').map((m) => ({ userId: m.userId, score: score(m.userId) })));
      expect(port.winners).toEqual(duelFromSheet(w.be, d.id).winners);
    }
    expect(duelFromSheet(w.be, ids[5]).winners.length).toBe(2);
  });

  it('validates new challenges with the same messages and dates', () => {
    const w = world();
    const a = w.reg('a');
    for (const req of [{ metric: 'nope' }, { metric: 'workouts', team: true, target: 0 }, { metric: 'workouts', team: true, target: 9999 }]) {
      const gasErr = w.be.post({ action: 'createDuel', token: a.token, ...req }).error;
      expect(() => planDuel(req, '2026-12-09')).toThrow(gasErr);
    }
    const g = w.be.post({ action: 'createDuel', token: a.token, metric: 'healthy', team: true, target: 30, days: 40, startToday: false }).duel;
    expect(planDuel({ metric: 'healthy', team: true, target: 30, days: 40, startToday: false }, '2026-12-09')).toEqual({ metric: 'team:healthy:30', title: g.title, start: g.start, end: g.end });
  });
});

describe('T62: events and Strava', () => {
  it('lists and validates events like Apps Script', () => {
    const w = world();
    const u = w.reg('u');
    const ev = (t: string, p: object) => w.be.post({ action: 'suggestEvent', token: t, ...p });
    ev(w.admin.token, { title: 'מרתון', date: '2027-01-10', type: 'run', url: 'https://x.example/m' });
    ev(u.token, { title: 'טריאתלון', date: '2026-12-20', type: 'triathlon', location: 'אילת' });
    ev(w.reg('v').token, { title: 'של מישהו אחר', date: '2026-12-25' });
    const rows: EventIn[] = w.be.sheets.Events.data.slice(1).map((r: any[]) => ({ id: r[0], title: r[1], date: String(r[2]), location: r[3], type: r[4], url: r[5], details: r[6], status: r[7], by: r[8] }));
    expect(listEventsFor(rows, u.user.userId, '2026-12-09')).toEqual(w.be.post({ action: 'events', token: u.token }).events);
    for (const req of [{ title: '' }, { title: 'x', date: '2020-01-01' }, { title: 'x', date: '2026-12-30', url: 'http://no' }]) {
      const gasErr = ev(u.token, req).error;
      expect(() => planEvent(req, false, '2026-12-09')).toThrow(gasErr);
    }
    expect(planEvent({ title: ' x ', date: '2026-12-30', type: 'bogus' }, true, '2026-12-09')).toMatchObject({ title: 'x', type: 'other', status: 'approved' });
  });

  it('maps Strava activities exactly like stravaImport', () => {
    const w = world();
    const u = w.reg('u');
    // connect through the mock's OAuth stub, then import (the mock returns a run and a yoga session)
    w.be.properties.set('STRAVA_CLIENT_ID', 'id'); w.be.properties.set('STRAVA_CLIENT_SECRET', 'secret');
    const url = w.be.post({ action: 'stravaAuthUrl', token: u.token }).url;
    const state = decodeURIComponent(/state=([^&]+)/.exec(url)![1]);
    w.be.get({ state, code: 'abc' });
    const gas = w.be.post({ action: 'stravaImport', token: u.token }).activities;
    const raw = [
      { id: 11, name: 'ריצת בוקר', sport_type: 'Run', start_date: '2026-11-20T05:00:00Z', moving_time: 1800, distance: 5012.3, map: { summary_polyline: '_p~iF~ps|U_ulLnnqC' } },
      { id: 12, name: 'יוגה', sport_type: 'Yoga', start_date: '2026-11-21T05:00:00Z', moving_time: 1200, distance: 0, map: {} },
    ];
    expect(stravaActivities(raw)).toEqual(gas);
    expect(gas).toHaveLength(1);
  });
});

describe('T62: admin screens', () => {
  function admWorld() {
    let t = Date.parse('2026-12-09T10:00:00Z');
    const w = world(() => t);
    w.be.properties.set('REWARDS_START', '2026-11-01');
    w.be.properties.set('OPENAI_API_KEY', 'k');
    const u = w.reg('u'), v = w.reg('v');
    const wk = (s: string, kg: number | undefined, wo: number, meals: number) => ({ sundayDate: s, updatedAt: 1, summary: { ...(kg ? { startWeight: kg } : {}), workouts: wo, mealsPct: meals }, data: { sundayDate: s, days: [], ...(kg ? { startWeight: kg } : {}) } });
    w.be.post({ action: 'putWeeks', token: u.token, weeks: [wk('2026-10-25', 82, 3, 70), wk('2026-11-01', 81.2, 2, 50), wk('2026-11-08', undefined, 4, 90), wk('2026-11-29', 80, 1, 40)] });
    return { ...w, u, v, setT: (x: number) => { t = x; } };
  }
  const summaryFromSheet = (be: any, id: string, gas: any): UserSummary => {
    const r = be.sheets.Users.data.find((x: any[]) => x[0] === id);
    const num = (x: unknown) => (x === '' || x === null || x === undefined ? null : Number(x));
    const weeks = be.sheets.Weeks.data.slice(1).filter((w: any[]) => w[0] === id).map((w: any[]) => ({ sunday: String(w[1]), weight: num(w[2]), workouts: num(w[3]), mealsPct: num(w[4]) }));
    // level/coins come from rewardsFor, already proven equal elsewhere; take them from the server's answer
    return userSummaryFor({ id, name: r[2], email: r[1], photoId: r[8] || null, createdAt: String(r[6]), lastSeen: String(r[7]), historyApproved: r[3] === 'admin' || json(r[10], {}).historyApproved === true },
      weeks, { level: { n: gas.level, name: gas.levelName, from: 0, to: 0 }, balance: gas.coins });
  };

  it('userSummary and the admin assistant context match Apps Script', () => {
    const w = admWorld();
    const gas = w.be.post({ action: 'userSummary', token: w.admin.token, userId: w.u.user.userId }).summary;
    expect(summaryFromSheet(w.be, w.u.user.userId, gas)).toEqual(gas);
    // admin chat about one user: same system prompt context
    w.be.post({ action: 'chat', token: w.admin.token, userId: w.u.user.userId, messages: [{ role: 'user', content: 'איך היא?' }] });
    const payload = JSON.parse(w.be.fetches.filter((f: any) => /openai/.test(f.url)).at(-1).opts.payload);
    const s = summaryFromSheet(w.be, w.u.user.userId, w.be.post({ action: 'userSummary', token: w.admin.token, userId: w.u.user.userId }).summary);
    expect(payload.messages[0].content).toBe(chatSystemPrompt('2026-12-09', NaN, adminChatContext([s], true)) + '\n\n' + TOOLS_GUIDE);
    expect(payload.tools.map((x: any) => x.function.name)).toEqual(['open_page']);
  });

  it('errors and analytics aggregate the same way', () => {
    const w = admWorld();
    for (const [screen, message] of [['week', 'boom a@b.com'], ['feed', 'boom a@b.com'], ['week', 'other']]) w.be.post({ action: 'clientError', token: w.u.token, version: '6.20', screen, message, stack: 's', agent: 'ua' });
    const errRows = w.be.sheets.Errors.data.slice(1).map((r: any[]) => ({ at: String(r[0]), version: String(r[1]), screen: r[2], message: r[3], stack: r[4], agent: r[5], userId: r[6] || null }));
    expect(adminErrorsFor(errRows, Date.parse('2026-12-09T10:00:00Z'))).toEqual(w.be.post({ action: 'adminErrors', token: w.admin.token }));
    w.be.post({ action: 'track', token: w.u.token, events: { 'screen:week': 2, 'mark:meal': 1 } });
    w.be.post({ action: 'track', token: w.v.token, events: { 'screen:week': 1 } });
    w.setT(Date.parse('2026-12-11T10:00:00Z'));
    w.be.post({ action: 'track', token: w.u.token, events: { 'screen:feed': 1 } });
    const rows = w.be.sheets.Analytics.data.slice(1).map((r: any[]) => ({ day: String(r[0]), event: String(r[1]), count: Number(r[2]), users: json(r[3], []) }));
    for (const days of [7, 30]) expect(adminAnalyticsFor(rows, days, 3, '2026-12-11')).toEqual(w.be.post({ action: 'adminAnalytics', token: w.admin.token, days }));
  });

  it('site settings validate with the same messages', () => {
    const w = admWorld();
    for (const req of [{ spotifyClientId: 'short' }, { aiBudget: 5000 }]) {
      const gasErr = w.be.post({ action: 'setSiteConfig', token: w.admin.token, ...req }).error;
      expect(() => siteConfigPatch({}, req)).toThrow(gasErr);
    }
    const ok = { a11yName: ' דנה ', spotifyClientId: 'a'.repeat(32), aiBudget: 7, verifyPosting: false };
    const gas = w.be.post({ action: 'setSiteConfig', token: w.admin.token, ...ok });
    const port = siteConfigPatch({}, ok);
    expect(gas.config).toMatchObject(port.config);
    expect([gas.ai.budget, gas.verifyPosting]).toEqual([port.aiBudget, port.verifyPosting]);
  });
});

describe('T62: team posts', () => {
  it('seeds the same welcome posts, image series and content calendar as Apps Script', () => {
    let t = Date.parse('2026-12-01T10:00:00Z');
    const w = world(() => t);
    w.be.properties.delete('TEAM_DRIP_N'); // the mock turns the calendar off by default
    const u = w.reg('u');
    const texts = () => w.be.sheets.Posts.data.slice(1).filter((r: any[]) => r[1] === 'team').map((r: any[]) => [r[5], json(r[6], {}).image || null]);
    w.be.post({ action: 'feed', token: u.token });
    t += 4 * 864e5; w.be.post({ action: 'feed', token: u.token });
    const expected = [
      ...TEAM_IMAGE_POSTS.map((x) => [x[1], 'team/' + x[0] + '.webp']),
      [TEAM_DRIP[0][1], 'team/' + TEAM_DRIP[0][0] + '.webp'],
      ...TEAM_WELCOME_POSTS.map((x) => [x, null]),
      [TEAM_DRIP[1][1], 'team/' + TEAM_DRIP[1][0] + '.webp'],
    ];
    expect(texts()).toEqual(expected);
  });
});

describe('T62: moving photos to Supabase Storage', () => {
  it('copies every photo the data points to, in resumable batches, to migrated/<id>.jpg', () => {
    const uploads: { url: string; headers: any; type: string }[] = [];
    const be = createBackend({
      now: NOW,
      fetchHandler: (url: string, opts: any) => {
        if (!url.startsWith('https://proj.supabase.test/storage/v1/object/photos/')) return undefined;
        uploads.push({ url, headers: opts.headers, type: opts.contentType });
        return url.includes('file-2') ? { code: 500, body: {} } : { body: { Key: 'ok' } };
      },
    });
    const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k });
    const admin = reg('admin'), u = reg('u');
    const img = 'data:image/jpeg;base64,' + btoa('fake-jpeg-bytes');
    be.post({ action: 'updateProfile', token: u.token, photo: img });
    be.post({ action: 'setWeekPhoto', token: u.token, sundayDate: '2026-12-06', photo: img, data: { days: [] } });
    be.post({ action: 'createPost', token: admin.token, text: 'x', photos: [img, img] });
    expect(be.post({ action: 'migratePhotos', token: u.token }).error).toBeTruthy(); // admin only
    expect(be.post({ action: 'migratePhotos', token: admin.token }).error).toMatch(/SUPABASE_URL/);
    be.properties.set('SUPABASE_URL', 'https://proj.supabase.test/');
    be.properties.set('SUPABASE_SERVICE_ROLE_KEY', 'service-key-test');
    expect(be.post({ action: 'migratePhotos', token: admin.token, limit: 3 })).toEqual({ done: 3, total: 4, failed: ['file-2'], finished: false });
    expect(be.post({ action: 'migratePhotos', token: admin.token, limit: 3 })).toEqual({ done: 4, total: 4, failed: [], finished: true });
    expect(uploads.map((x) => x.url.split('/photos/')[1]).sort()).toEqual(['migrated/file-1.jpg', 'migrated/file-2.jpg', 'migrated/file-3.jpg', 'migrated/file-4.jpg']);
    expect(uploads[0]).toMatchObject({ type: 'image/jpeg', headers: { Authorization: 'Bearer service-key-test', 'x-upsert': 'true' } });
    // run again from the start (e.g. to retry the failed one)
    expect(be.post({ action: 'migratePhotos', token: admin.token, restart: true, limit: 100 })).toMatchObject({ done: 4, failed: ['file-2'] });
  });
});
