/** Kudos ("פירגון"): monthly allowance, friends only, real coins for the receiver, no effect on level. Mock server only. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS mock
import { createBackend } from './gas/mock.mjs';
import {
  KUDOS_MONTHLY, kudosAdminFor, kudosBlocker, type KudosGift, kudosOf, kudosProblem, kudosStateFor, rewardsFor,
} from '../backend/supabase/functions/_shared/logic';

const day = (o: any = {}) => ({ breakfast: '', lunch: '', dinner: '', sport: { status: '', countsAsWorkout: false }, ...o });
const full = () => day({ breakfast: 'V', lunch: 'V', dinner: 'V', sport: { status: 'V', label: 'ריצה', countsAsWorkout: true } });

function verify(be: any, token: string) {
  be.post({ action: 'sendVerifyCode', token });
  const code = /(\d{6})/.exec(be.mails[be.mails.length - 1].body)![1];
  be.post({ action: 'verifyEmail', token, code });
}

/** An admin (first user), Dana with an invite code, two friends who joined with it, and a stranger. */
function world(start = '2026-12-01T09:00:00Z') {
  let clock = Date.parse(start);
  const be = createBackend({ now: () => clock });
  const adm = be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
  const dana = be.post({ action: 'register', email: 'd@x.com', password: 'secret12', name: 'דנה' });
  const { code } = be.post({ action: 'myInvite', token: dana.token });
  const noa = be.post({ action: 'register', email: 'n@x.com', password: 'secret12', name: 'נועה', invite: code });
  const ron = be.post({ action: 'register', email: 'r@x.com', password: 'secret12', name: 'רון', invite: code });
  const stranger = be.post({ action: 'register', email: 's@x.com', password: 'secret12', name: 'זר' });
  verify(be, dana.token);
  clock += 3 * 864e5 + 60_000; // accounts are 3 days old
  return { be, adm, dana, noa, ron, stranger, tick: (ms: number) => { clock += ms; }, now: () => clock };
}
const give = (be: any, from: any, to: any, amount: unknown) => be.post({ action: 'giveKudos', token: from.token, to: to.user.userId, amount });
const gifts = (be: any): KudosGift[] => be.sheets.Ledger.data.slice(1).map((r: any[]) => {
  const k = kudosOf(String(r[3]));
  return k && { from: k.from, to: k.to, amount: Number(r[2]), at: String(r[1]) };
}).filter(Boolean);

describe('kudos: giving', () => {
  it('splits the 100-coin monthly allowance between friends; the receiver gets real coins, the sender keeps theirs', () => {
    const { be, dana, noa, ron } = world();
    const before = be.post({ action: 'rewards', token: dana.token }).rewards.balance;
    const noaBefore = be.post({ action: 'rewards', token: noa.token }).rewards.balance;
    expect(give(be, dana, noa, 30)).toEqual({ ok: true, to: noa.user.userId, amount: 30, left: 70, allowance: 100 });
    expect(give(be, dana, ron, 50).left).toBe(20);
    expect(give(be, dana, noa, 21).error).toBe('נשארו לך רק 20 מטבעות פירגון החודש');
    expect(give(be, dana, noa, 20).left).toBe(0);
    expect(give(be, dana, ron, 1).error).toMatch(/נגמרה/);

    expect(be.post({ action: 'rewards', token: dana.token }).rewards.balance).toBe(before);
    const nr = be.post({ action: 'rewards', token: noa.token }).rewards;
    expect(nr.balance).toBe(noaBefore + 50);
    expect(nr.kudosReceived).toBe(50);
    expect(nr.items.filter((x: any) => x.kind === 'kudos').map((x: any) => [x.amount, x.label]).sort()).toEqual([[20, 'פירגון מדנה'], [30, 'פירגון מדנה']]);
    expect(be.sheets.Ledger.data.slice(1).every((r: any[]) => /^kudos:[^:]+:[^:]+:[^:]+$/.test(r[3]))).toBe(true);
  });

  it('only between friends, never to yourself, and not after a block', () => {
    const { be, dana, noa, stranger } = world();
    expect(give(be, dana, stranger, 10).error).toBe('אפשר לפרגן רק לחברים');
    expect(give(be, dana, dana, 10).error).toBe('אפשר לפרגן רק לחברים');
    be.post({ action: 'blockUser', token: noa.token, userId: dana.user.userId });
    expect(give(be, dana, noa, 10).error).toBe('אפשר לפרגן רק לחברים');
  });

  it('needs a verified email and a 3-day-old account; amounts are whole coins from 1 to 100', () => {
    const { be, dana, noa } = world();
    expect(give(be, noa, dana, 10).error).toBe('כדי לפרגן צריך לאמת את כתובת המייל'); // Noa is not verified
    for (const bad of [0, -5, 2.5, 101, 'abc', null]) expect(give(be, dana, noa, bad).error).toBe('סכום לא תקין');

    const fresh = world('2026-12-01T09:00:00Z');
    fresh.tick(-3 * 864e5); // back to sign-up time
    expect(give(fresh.be, fresh.dana, fresh.noa, 10).error).toBe('אפשר לפרגן אחרי 3 ימים באפליקציה');
    expect(fresh.be.post({ action: 'kudosState', token: fresh.dana.token })).toMatchObject({ canGive: false, reason: 'אפשר לפרגן אחרי 3 ימים באפליקציה' });
  });

  it('the allowance renews on the 1st and does not accumulate', () => {
    const { be, dana, noa, tick } = world('2026-11-26T09:00:00Z'); // + 3 days → Nov 29th
    expect(give(be, dana, noa, 60).left).toBe(40); // 40 unused in November
    tick(3 * 864e5); // Dec 2nd
    const st = be.post({ action: 'kudosState', token: dana.token });
    expect(st).toMatchObject({ month: '2026-12', given: 0, left: 100, allowance: 100 }); // not 140
    expect(give(be, dana, noa, 101).error).toBe('סכום לא תקין');
    expect(give(be, dana, noa, 100).left).toBe(0);
  });
});

describe('kudos: level and league', () => {
  it('kudos coins never count toward the level, XP, lifetime or the weekly/monthly totals', () => {
    const { be, dana, noa } = world();
    be.post({ action: 'putWeeks', token: noa.token, weeks: [{ sundayDate: '2026-11-29', updatedAt: Date.now(), data: { sundayDate: '2026-11-29', days: [full(), full()] }, summary: {} }] });
    const a = be.post({ action: 'rewards', token: noa.token }).rewards;
    give(be, dana, noa, 100);
    const b = be.post({ action: 'rewards', token: noa.token }).rewards;
    expect(b.balance).toBe(a.balance + 100);
    expect([b.xp, b.level, b.lifetime, b.week, b.month]).toEqual([a.xp, a.level, a.lifetime, a.week, a.month]);
  });
});

describe('kudos: state, notifications and admin', () => {
  it('kudosState lists recent gifts both ways and the new ones until they are marked seen', () => {
    const { be, dana, noa, ron, tick } = world();
    give(be, dana, noa, 10); tick(1000); give(be, dana, ron, 15);
    let st = be.post({ action: 'kudosState', token: noa.token });
    expect(st.newReceived).toEqual([expect.objectContaining({ name: 'דנה', amount: 10 })]);
    expect(st.receivedTotal).toBe(10);
    be.post({ action: 'kudosState', token: noa.token, markSeen: true });
    expect(be.post({ action: 'kudosState', token: noa.token }).newReceived).toEqual([]);
    st = be.post({ action: 'kudosState', token: dana.token });
    expect(st.recentGiven.map((g: any) => [g.name, g.amount])).toEqual([['רון', 15], ['נועה', 10]]);
    expect(st.left).toBe(75);
  });

  it('admin summary: totals and this month, counts only; admins only', () => {
    const { be, adm, dana, noa, ron } = world();
    give(be, dana, noa, 10); give(be, dana, ron, 30);
    const s = be.post({ action: 'adminKudos', token: adm.token });
    expect(s).toMatchObject({ allowance: 100, total: { coins: 40, gifts: 2, givers: 1, receivers: 2 }, month: { month: '2026-12', coins: 40, avgPerGiver: 40 } });
    expect(JSON.stringify(s)).not.toMatch(/דנה|נועה/);
    expect(be.post({ action: 'adminKudos', token: dana.token }).error).toBeTruthy();
  });
});

describe('kudos: Supabase port parity', () => {
  it('state and admin summary match Apps Script on the same ledger', () => {
    const { be, adm, dana, noa, ron, tick, now } = world();
    give(be, dana, noa, 10); tick(5000); give(be, dana, ron, 25); tick(5000); give(be, dana, noa, 5);
    const all = gifts(be);
    const names: Record<string, string> = Object.fromEntries(be.sheets.Users.data.slice(1).map((r: any[]) => [r[0], r[2]]));
    const today = new Date(now()).toISOString().slice(0, 10);
    for (const [who, blocker] of [[dana, ''], [noa, 'כדי לפרגן צריך לאמת את כתובת המייל']] as const) {
      expect(kudosStateFor(all, who.user.userId, names, '', blocker, today)).toEqual(be.post({ action: 'kudosState', token: who.token }));
    }
    expect(kudosAdminFor(all, today)).toEqual(be.post({ action: 'adminKudos', token: adm.token }));
  });

  it('refusals are the same rules and messages', () => {
    const base = { blocker: '', amount: 10, to: 'b', uid: 'a', friend: true, hidden: false, left: 100 };
    expect(kudosProblem(base)).toBe('');
    expect(kudosProblem({ ...base, friend: false })).toBe('אפשר לפרגן רק לחברים');
    expect(kudosProblem({ ...base, hidden: true })).toBe('אפשר לפרגן רק לחברים');
    expect(kudosProblem({ ...base, to: 'a' })).toBe('אפשר לפרגן רק לחברים');
    expect(kudosProblem({ ...base, amount: 3.5 })).toBe('סכום לא תקין');
    expect(kudosProblem({ ...base, left: 4 })).toBe('נשארו לך רק 4 מטבעות פירגון החודש');
    expect(kudosProblem({ ...base, left: 0 })).toMatch(/נגמרה/);
    const now = Date.parse('2026-12-10T00:00:00Z');
    expect(kudosBlocker({ role: 'user', verified: false, createdAt: '2026-11-01' }, now)).toMatch(/לאמת/);
    expect(kudosBlocker({ role: 'user', verified: true, createdAt: '2026-12-08T00:00:00Z' }, now)).toMatch(/3 ימים/);
    expect(kudosBlocker({ role: 'admin', verified: false, createdAt: '2026-12-09T00:00:00Z' }, now)).toBe('');
    expect(KUDOS_MONTHLY).toBe(100);
  });
});

describe('diamonds from challenges (VP 2026-12-09)', () => {
  const wo = () => day({ breakfast: 'V', lunch: 'V', dinner: 'V', sport: { status: 'V', label: 'ריצה', countsAsWorkout: true } });
  const weekOf = (sunday: string, n = 7) => ({ sundayDate: sunday, updatedAt: Date.now(), data: { sundayDate: sunday, days: Array.from({ length: 7 }, (_, i) => (i < n ? wo() : day())) }, summary: {} });

  it('+1 diamond for a month with completed challenges (once, even with both), nothing for months before the start', () => {
    const be = createBackend({ now: Date.parse('2026-12-20T09:00:00Z') });
    const adm = be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' }); // admin: whole history counts
    be.properties.set('DIA_CHALLENGE_SINCE', '2026-12-05');
    // November: 4 full weeks of workouts (completed before the start, not paid); December: 14 workout days, 12th on Dec 12
    be.post({ action: 'putWeeks', token: adm.token, weeks: ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22'].map((w) => weekOf(w)).concat([weekOf('2026-11-29'), weekOf('2026-12-06'), weekOf('2026-12-13', 1)]) });
    const r1 = be.post({ action: 'rewards', token: adm.token }).rewards;
    const r2 = be.post({ action: 'rewards', token: adm.token }).rewards;
    const rows = be.sheets.Ledger.data.slice(1).filter((r: any[]) => String(r[3]).startsWith('dia:challenge:'));
    expect(rows.map((r: any[]) => [r[3], r[2]])).toEqual([['dia:challenge:2026-12', 0]]);
    expect(r2.diamonds).toMatchObject({ fromChallenges: 1, due: [] });
    expect(r2.diamonds.balance).toBe(r2.diamonds.fromLevels + 1);
    expect(r1.diamonds.fromChallenges).toBe(1);
    expect(r2.items.some((x: any) => /dia:|יהלום/.test(x.label))).toBe(false); // not a coin item
    expect(r2.badges.month12).toBeGreaterThanOrEqual(2); // coins and badges for challenges unchanged
  });

  it('+3 for the yearly challenge reached after the start; nothing reached before the first rewards look counts', () => {
    const be = createBackend({ now: Date.parse('2026-12-09T09:00:00Z') });
    const adm = be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    const sundays: string[] = [];
    for (let d = Date.parse('2026-06-28T00:00:00Z'); d <= Date.parse('2026-12-06T00:00:00Z'); d += 7 * 864e5) sundays.push(new Date(d).toISOString().slice(0, 10));
    be.post({ action: 'putWeeks', token: adm.token, weeks: sundays.map((w) => weekOf(w)) }); // ~160 workouts by Dec 9
    be.properties.set('DIA_CHALLENGE_SINCE', '2026-11-20'); // the 150th workout falls after this
    const rw = be.post({ action: 'rewards', token: adm.token }).rewards;
    const refs = be.sheets.Ledger.data.slice(1).map((r: any[]) => String(r[3])).filter((x: string) => x.startsWith('dia:challenge:')).sort();
    // November's 12th workout (Nov 12) came before the start, and December isn't complete yet: only the year pays
    expect(refs).toEqual(['dia:challenge:2026']);
    expect(rw.diamonds.fromChallenges).toBe(3);
    // parity: the port computes the same rewards from the same rows
    const users: any[][] = be.sheets.Users.data.slice(1);
    const port = rewardsFor({
      user: { id: adm.user.userId, createdAt: String(users[0][6]), role: 'admin', historyApproved: false, profile: {}, invitedBy: null, frame: '', chatCredits: 0 },
      weeks: be.sheets.Weeks.data.slice(1).map((r: any[]) => ({ sunday: String(r[1]), data: r[7] })),
      ledger: be.sheets.Ledger.data.slice(1).map((r: any[]) => ({ at: String(r[1]), amount: Number(r[2]), ref: String(r[3]), label: String(r[4]) })),
      invitees: [], rewardsStart: be.properties.get('REWARDS_START'), referralSince: '', diaChallengeSince: '2026-11-20', today: '2026-12-09',
    });
    expect(port.diamonds).toEqual(rw.diamonds);

    const fresh = createBackend({ now: Date.parse('2026-12-09T09:00:00Z') });
    const a2 = fresh.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    fresh.post({ action: 'putWeeks', token: a2.token, weeks: sundays.map((w) => weekOf(w)) });
    expect(fresh.post({ action: 'rewards', token: a2.token }).rewards.diamonds.fromChallenges).toBe(0); // all reached before the first look
    expect(fresh.properties.get('DIA_CHALLENGE_SINCE')).toBe('2026-12-09');
  });
});
