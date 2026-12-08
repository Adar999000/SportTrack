/** T54 (delete / cancel / export end to end, mocked Paddle API) and T60 (e-mail code capacity, mocked quota). */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';

const DAY = 864e5;
const T0 = Date.parse('2026-12-01T10:00:00Z');
const PRICE = 'pri_monthly000000000001';

function world({ paddleDown = false } = {}) {
  let now = T0;
  const subs: Record<string, any> = {};
  const calls: { path: string; body: any }[] = [];
  const be = createBackend({
    now: () => now,
    fetchHandler: (url: string, opts: any) => {
      const m = /^https:\/\/sandbox-api\.paddle\.com(\/.*)$/.exec(url);
      if (!m) return undefined;
      const path = m[1];
      calls.push({ path, body: opts.payload ? JSON.parse(opts.payload) : null });
      const c = /^\/subscriptions\/(sub_\w+)\/cancel$/.exec(path);
      if (c) {
        if (paddleDown) return { code: 500, body: {} };
        const s = subs[c[1]];
        if (!s) return { code: 404, body: {} };
        if (s.status === 'canceled') return { code: 400, body: { error: { code: 'subscription_update_when_canceled' } } };
        const body = JSON.parse(opts.payload);
        if (body.effective_from === 'immediately') Object.assign(s, { status: 'canceled', canceled_at: new Date(now).toISOString(), scheduled_change: null });
        else s.scheduled_change = { action: 'cancel', effective_at: s.current_billing_period.ends_at };
        return { body: { data: s } };
      }
      const g = /^\/subscriptions\/(sub_\w+)$/.exec(path);
      if (g) return subs[g[1]] ? { body: { data: subs[g[1]] } } : { code: 404, body: {} };
      return { code: 404, body: {} };
    },
  });
  for (const [k, v] of Object.entries({ PRO_ENABLED: '1', PADDLE_API_KEY: 'k', PADDLE_ENV: 'sandbox', PADDLE_PRICE_MONTHLY: PRICE, OPENAI_API_KEY: 'k' })) be.properties.set(k, v);
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const admin = reg('admin');
  const pay = (u: any, id: string) => {
    subs[id] = { id, status: 'active', custom_data: { userId: u.user.userId }, items: [{ price: { id: PRICE } }], current_billing_period: { ends_at: new Date(now + 30 * DAY).toISOString() } };
    be.post({ event_type: 'subscription.activated', data: { id } });
  };
  return { be, reg, admin, pay, subs, calls, at: (d: number) => { now = T0 + d * DAY; } };
}

describe('T54: deleting a paying account', () => {
  it('cancels the subscription immediately at Paddle, then deletes everything; a late webhook and a second delete are harmless', () => {
    const w = world();
    const u = w.reg('payer');
    w.pay(u, 'sub_payer0000001');
    w.be.post({ action: 'putWeeks', token: u.token, weeks: [{ sundayDate: '2026-11-29', updatedAt: 1, data: { days: [] }, summary: {} }] });
    w.be.post({ action: 'createPost', token: u.token, text: 'שלום' });
    expect(w.be.post({ action: 'deleteAccount', token: u.token, password: 'secret12' })).toEqual({ ok: true });
    expect(w.calls.find((c) => c.path === '/subscriptions/sub_payer0000001/cancel')!.body).toEqual({ effective_from: 'immediately' });
    expect(w.subs.sub_payer0000001.status).toBe('canceled');
    const uid = u.user.userId;
    expect(w.be.sheets.Users.data.some((r: any[]) => r[0] === uid)).toBe(false);
    expect(w.be.sheets.Weeks.data.some((r: any[]) => r[0] === uid)).toBe(false);
    expect(w.be.sheets.Posts.data.some((r: any[]) => r[1] === uid)).toBe(false);
    // the plan history keeps only the opaque id (accounting); nothing else about the person
    expect(w.be.sheets.Subscriptions.data.slice(1).map((r: any[]) => r[2])).toEqual(['activated', 'canceled_on_delete']);
    // Paddle's own canceled webhook arrives after the deletion: ignored, no error loop, nobody resurrected
    expect(w.be.post({ event_type: 'subscription.canceled', data: { id: 'sub_payer0000001' } })).toEqual({ ok: false });
    expect(w.be.sheets.Users.data.some((r: any[]) => r[0] === uid)).toBe(false);
    // deleting twice: the old token no longer works
    expect(w.be.post({ action: 'deleteAccount', token: u.token, password: 'secret12' }).error).toMatch(/^AUTH|התחברות|לא נמצא/);
  });

  it('does not delete when Paddle cannot confirm the cancel (so nobody is charged after deleting)', () => {
    const w = world({ paddleDown: true });
    const u = w.reg('payer');
    w.pay(u, 'sub_payer0000002');
    expect(w.be.post({ action: 'deleteAccount', token: u.token, password: 'secret12' }).error).toMatch(/החשבון לא נמחק/);
    expect(w.be.sheets.Users.data.some((r: any[]) => r[0] === u.user.userId)).toBe(true);
  });

  it('proceeds when the subscription was already canceled at Paddle; free users never call Paddle', () => {
    const w = world();
    const u = w.reg('payer');
    w.pay(u, 'sub_payer0000003');
    w.subs.sub_payer0000003.status = 'canceled'; // canceled in Paddle, webhook not yet received
    expect(w.be.post({ action: 'deleteAccount', token: u.token, password: 'secret12' })).toEqual({ ok: true });
    const f = w.reg('free');
    const before = w.calls.length;
    expect(w.be.post({ action: 'deleteAccount', token: f.token, password: 'secret12' })).toEqual({ ok: true });
    expect(w.calls.length).toBe(before);
  });
});

describe('T54: cancel renewal and export', () => {
  it('cancel keeps Pro to the end of the paid period, then the canceled webhook ends it', () => {
    const w = world();
    const u = w.reg('payer');
    expect(w.be.post({ action: 'cancelSubscription', token: u.token }).error).toMatch(/אין מנוי פעיל/);
    w.pay(u, 'sub_payer0000004');
    const r = w.be.post({ action: 'cancelSubscription', token: u.token });
    expect(w.calls.at(-1)!.body).toEqual({ effective_from: 'next_billing_period' });
    expect(r.plan).toMatchObject({ pro: true, cancelAt: new Date(T0 + 30 * DAY).toISOString() });
    expect(w.be.post({ event_type: 'subscription.updated', data: { id: 'sub_payer0000004' } })).toEqual({ ok: true, unchanged: true }); // replay
    w.at(30);
    Object.assign(w.subs.sub_payer0000004, { status: 'canceled', canceled_at: new Date(T0 + 30 * DAY).toISOString(), scheduled_change: null });
    w.be.post({ event_type: 'subscription.canceled', data: { id: 'sub_payer0000004' } });
    expect(w.be.post({ action: 'me', token: u.token }).user.plan).toMatchObject({ pro: false, cancelAt: null });
  });

  it('export returns the user\'s plan history and survey answers, nobody else\'s', () => {
    const w = world();
    const u = w.reg('payer');
    const other = w.reg('other');
    w.be.post({ action: 'startTrial', token: other.token });
    w.be.post({ action: 'startTrial', token: u.token });
    w.pay(u, 'sub_payer0000005');
    w.at(3);
    w.be.post({ action: 'submitSurvey', token: u.token, survey: 'd3', score: 5, text: 'מעולה' });
    const x = w.be.post({ action: 'exportData', token: u.token });
    expect(x.user).toMatchObject({ userId: u.user.userId, plan: { pro: true, source: 'paddle' } });
    expect(x.planHistory.map((h: any) => h.event)).toEqual(['trial_started', 'activated']);
    expect(x.planHistory[1]).toMatchObject({ status: 'active', plan: 'monthly', source: 'paddle' });
    expect(x.planHistory[0]).not.toHaveProperty('ref');
    expect(x.surveyAnswers).toEqual([expect.objectContaining({ survey: 'd3', score: 5, text: 'מעולה' })]);
    expect(JSON.stringify(x)).not.toContain(other.user.userId);
  });
});

describe('T60: e-mail code capacity', () => {
  it('admin sees quota left, % used and skipped mails, with a warning from 80% used', () => {
    const w = world();
    w.be.setMailQuota(30);
    let m = w.be.post({ action: 'adminSettings', token: w.admin.token }).mail;
    expect(m).toMatchObject({ left: 30, quota: 100, used: 70, usedPct: 70, reserve: 20, warning: false, exhausted: false });
    w.be.setMailQuota(20);
    m = w.be.post({ action: 'adminSettings', token: w.admin.token }).mail;
    expect(m).toMatchObject({ usedPct: 80, warning: true });
  });

  it('keeps the reserve for codes: ordinary mail stops, codes still go out', () => {
    const w = world();
    const u = w.reg('u');
    w.be.setMailQuota(20);
    const sent = w.be.mails.length;
    w.be.post({ action: 'contactAdmin', token: u.token, subject: 'שאלה', text: 'היי' }); // would e-mail the admin
    expect(w.be.mails.length).toBe(sent);
    expect(w.be.post({ action: 'adminSettings', token: w.admin.token }).mail.skippedToday).toBe(1);
    expect(w.be.post({ action: 'sendVerifyCode', token: u.token })).toEqual({ ok: true });
    expect(w.be.mails.length).toBe(sent + 1);
  });

  it('when the quota is gone, codes say "try again in an hour" and a retry works as soon as mail is back', () => {
    const w = world();
    const u = w.reg('u');
    w.be.setMailQuota(0);
    const msg = /נסו שוב בעוד שעה/;
    expect(w.be.post({ action: 'requestReset', email: 'u@example.com' }).error).toMatch(msg);
    expect(w.be.post({ action: 'sendVerifyCode', token: u.token }).error).toMatch(msg);
    expect(w.be.post({ action: 'login', email: 'admin@example.com', password: 'secret12' }).error).toMatch(msg); // admin 2FA code
    expect(w.be.post({ action: 'adminSettings', token: w.admin.token }).mail).toMatchObject({ exhausted: true, left: 0 });
    w.be.setMailQuota(50);
    const before = w.be.mails.length;
    expect(w.be.post({ action: 'requestReset', email: 'u@example.com' })).toEqual({ ok: true }); // no silent one-minute block
    expect(w.be.post({ action: 'sendVerifyCode', token: u.token })).toEqual({ ok: true });
    expect(w.be.mails.length).toBe(before + 2);
    expect(w.be.mails.at(-2).htmlBody).toContain('dir="rtl"');
  });
});
