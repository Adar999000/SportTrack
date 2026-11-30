/** T66: Pro analytics events (allow-list) and the admin "Pro" card (adminPro). */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import { proKpisFor, todayStr, trackAllowed } from '../backend/supabase/functions/_shared/logic';

const DAY = 864e5;
const T0 = Date.parse('2026-11-01T10:00:00Z');
const PRICE = 'pri_monthly000000000001';

function world() {
  let now = T0;
  const subs: Record<string, any> = {};
  const be = createBackend({
    now: () => now,
    fetchHandler: (url: string) => {
      const s = /^https:\/\/sandbox-api\.paddle\.com\/subscriptions\/(sub_\w+)$/.exec(url);
      if (s) return subs[s[1]] ? { body: { data: subs[s[1]] } } : { code: 404, body: {} };
      return undefined;
    },
  });
  for (const [k, v] of Object.entries({ PRO_ENABLED: '1', PADDLE_API_KEY: 'k', PADDLE_ENV: 'sandbox', PADDLE_PRICE_MONTHLY: PRICE })) be.properties.set(k, v);
  const at = (d: number) => { now = T0 + d * DAY; };
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const admin = reg('admin');
  const track = (t: string, events: Record<string, number>) => be.post({ action: 'track', token: t, events });
  const pay = (u: any, id: string, o: any = {}) => {
    subs[id] = { id, status: 'active', custom_data: { userId: u.user.userId }, items: [{ price: { id: PRICE } }], current_billing_period: { ends_at: new Date(now + 30 * DAY).toISOString() }, ...o };
    be.post({ event_type: 'subscription.activated', data: { id } });
  };
  return { be, at, reg, admin, track, pay, subs, now: () => now };
}

describe('track allow-list for Pro events', () => {
  it('keeps the exact Pro names and moments m1–m8, drops other pro:* names; other events unchanged', () => {
    const w = world();
    const u = w.reg('u');
    w.track(u.token, {
      'pro:view': 1, 'pro:prompt:m3': 1, 'pro:prompt-dismiss': 1, 'pro:prompt-dismiss:m3': 1, 'pro:trial-start': 1, 'pro:checkout-start': 1, 'pro:paid': 1, 'pro:cancel': 1,
      'pro:prompt:m9': 1, 'pro:prompt:M1': 1, 'pro:hack': 1, 'onboarding:done': 1, 'onboarding:skip': 1, 'invite:share': 1,
    });
    const names = w.be.sheets.Analytics.data.slice(1).map((r: any[]) => r[1]).sort();
    expect(names).toEqual(['invite:share', 'onboarding:done', 'onboarding:skip', 'pro:cancel', 'pro:checkout-start', 'pro:paid', 'pro:prompt-dismiss',
      'pro:prompt-dismiss:m3', 'pro:prompt:m3', 'pro:trial-start', 'pro:view'].sort());
  });
});

describe('adminPro', () => {
  function scenario() {
    const w = world();
    const users = ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => w.reg(k));
    const [a, b, c, d, e, f] = users;
    // day 1: prompts and views
    w.at(1);
    for (const x of [a, b, c, d, e]) w.track(x.token, { 'screen:today': 1, 'pro:prompt:m1': 1 });
    w.track(a.token, { 'pro:prompt-dismiss:m1': 1 }); w.track(b.token, { 'pro:prompt-dismiss:m1': 1 });
    w.track(c.token, { 'pro:view': 1, 'pro:prompt:m7': 1 }); // same day: m1 and m7 → m7 (higher) wins
    w.track(f.token, { 'screen:today': 1 });
    // day 2: trials (a after m1 only, c after m1+m7 same day, f with no prompt)
    w.at(2);
    for (const x of [a, c, f]) w.be.post({ action: 'startTrial', token: x.token });
    // day 5: a pays during the trial; c pays 2 days after its trial ended (day 16+2=18); f never pays
    w.at(5); w.track(a.token, { 'pro:checkout-start': 1 }); w.pay(a, 'sub_aaaaaaaaaaa1');
    w.at(18); w.pay(c, 'sub_ccccccccccc1');
    // day 25: a cancels
    w.at(25);
    Object.assign(w.subs.sub_aaaaaaaaaaa1, { status: 'canceled', canceled_at: new Date(w.now()).toISOString() });
    w.be.post({ event_type: 'subscription.canceled', data: { id: 'sub_aaaaaaaaaaa1' } });
    w.at(29);
    return { w, users };
  }

  it('counts trials, trial→paid, paid now, MRR, founding, prompts by moment with attribution (counts only)', () => {
    const { w, users } = scenario();
    const k = w.be.post({ action: 'adminPro', token: w.admin.token, days: 30 });
    expect(k).toMatchObject({
      days: 30, from: '2026-11-01', to: '2026-11-30',
      activeUsers: 6, proViewers: 1, proViewRate: 17, sawPromptOrPage: 5,
      trialStarts: 3, trialStartRate: 40, checkoutStarts: 1, checkoutUsers: 1,
      trialsEnded: 3, trialsConverted: 2, trialToPaid: null, // fewer than 5 ended: no percentage
      paidNow: 1, mrr: 19.9, currency: 'ILS', foundingUsed: 0, foundingSeats: 100,
      cancels: 1,
      prompts: { shown: 6, dismissed: 2, dismissRate: 33, trialsWithoutPrompt: 1 },
    });
    expect(k.prompts.byMoment.m1).toEqual({ shown: 5, users: 5, dismissed: 2, dismissRate: 40, trials: 1 });
    expect(k.prompts.byMoment.m7).toEqual({ shown: 1, users: 1, dismissed: 0, dismissRate: null, trials: 1 });
    const text = JSON.stringify(k);
    for (const u of users) { expect(text).not.toContain(u.user.userId); expect(text).not.toContain(u.user.email); }
  });

  it('churn over 30 days: paying at the start and not paying now', () => {
    const { w } = scenario();
    w.at(40); // a was paying on day 10 and canceled on day 25; c started paying on day 18
    expect(w.be.post({ action: 'adminPro', token: w.admin.token, days: 30 }).churn30d).toEqual({ payingAtStart: 1, lost: 1, rate: null });
  });

  it('7-day window, admin-only, cached 10 minutes', () => {
    const { w, users } = scenario();
    expect(w.be.post({ action: 'adminPro', token: users[0].token }).error).toBeTruthy();
    const k7 = w.be.post({ action: 'adminPro', token: w.admin.token, days: 7 });
    expect(k7).toMatchObject({ days: 7, trialStarts: 0, activeUsers: 0, cancels: 1 });
    w.track(users[1].token, { 'pro:view': 1 });
    expect(w.be.post({ action: 'adminPro', token: w.admin.token, days: 7 }).proViewers).toBe(0); // cached
  });
});

describe('T66 parity: the Supabase port gives the same', () => {
  const json = (v: unknown, fb: any) => { try { return v ? JSON.parse(String(v)) : fb; } catch { return fb; } };

  it('allow-list', () => {
    for (const k of ['pro:view', 'pro:prompt:m8', 'pro:prompt-dismiss:m2', 'pro:paid', 'onboarding:done', 'screen:week']) expect(trackAllowed(k)).toBe(true);
    for (const k of ['pro:prompt:m0', 'pro:prompt:m9', 'pro:x', 'pro:prompt-dismiss:m9']) expect(trackAllowed(k)).toBe(false);
  });

  it('adminPro KPIs for 7/30/90 days', () => {
    const w = world();
    const users = ['a', 'b', 'c', 'd', 'e', 'f'].map((k) => w.reg(k));
    const [a, b, c, , e, f] = users;
    w.at(1);
    for (const x of users.slice(0, 5)) w.track(x.token, { 'screen:today': 1, 'pro:prompt:m1': 1 });
    w.track(a.token, { 'pro:prompt-dismiss:m1': 1 }); w.track(b.token, { 'pro:prompt-dismiss': 1 });
    w.track(c.token, { 'pro:view': 1, 'pro:prompt:m7': 1 }); w.track(e.token, { 'pro:prompt:m4': 2 });
    w.at(2); for (const x of [a, c, e, f]) w.be.post({ action: 'startTrial', token: x.token });
    w.at(6); w.pay(a, 'sub_aaaaaaaaaaa1');
    w.at(17); w.pay(e, 'sub_eeeeeeeeeee1', { status: 'past_due' });
    w.at(25);
    Object.assign(w.subs.sub_aaaaaaaaaaa1, { status: 'canceled', canceled_at: new Date(w.now()).toISOString() });
    w.be.post({ event_type: 'subscription.canceled', data: { id: 'sub_aaaaaaaaaaa1' } });
    for (const d of [29, 38]) {
      w.at(d);
      const today = todayStr(new Date(w.now()));
      const cohort: Record<string, boolean> = {};
      w.be.sheets.Users.data.slice(1).forEach((r: any[]) => { if (r[3] !== 'admin' && json(r[10], {}).testAccount !== true) cohort[r[0]] = true; });
      const analytics = w.be.sheets.Analytics.data.slice(1).map((r: any[]) => ({ day: String(r[0]), event: String(r[1]), count: Number(r[2]), users: json(r[3], []) }));
      const log = w.be.sheets.Subscriptions.data.slice(1).map((r: any[]) => ({ at: String(r[0]), userId: String(r[1]), event: String(r[2]) }));
      const subs = w.be.post({ action: 'adminSubscriptions', token: w.admin.token });
      for (const days of [7, 30, 90]) expect(proKpisFor(analytics, log, cohort, subs, days, today)).toEqual(w.be.post({ action: 'adminPro', token: w.admin.token, days }));
    }
  });
});
