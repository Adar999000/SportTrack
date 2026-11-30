/** T41 parity: the Supabase port's plan rules (logic.ts) give exactly what server.js gives. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import {
  entitlementsFor, grantPatch, launchGiftPatch, type Plan, subscriptionPatch, subscriptionStatsFor, trackerFilter, trialPatch, weeklyPlanPrompt,
} from '../backend/supabase/functions/_shared/logic';

const DAY = 864e5;
const T0 = Date.parse('2026-12-01T10:00:00Z');
const IDS = { monthly: 'pri_monthly000000000001', yearly: 'pri_yearly0000000000001', founding: 'pri_founding00000000001' };
const json = (s: unknown, fb: any) => { try { return s ? JSON.parse(String(s)) : fb; } catch { return fb; } };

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
  for (const [k, v] of Object.entries({ OPENAI_API_KEY: 'k', PADDLE_API_KEY: 'k', PADDLE_ENV: 'sandbox', PADDLE_PRICE_MONTHLY: IDS.monthly, PADDLE_PRICE_YEARLY: IDS.yearly, PADDLE_PRICE_FOUNDING: IDS.founding })) be.properties.set(k, v);
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const row = (id: string) => be.sheets.Users.data.find((r: any[]) => r[0] === id);
  const planOf = (id: string): Plan => json(row(id)[10], {}).plan || {};
  const foundingLeft = () => 100 - new Set((be.sheets.Subscriptions?.data.slice(1) ?? []).filter((r: any[]) => r[4] === 'founding' && r[2] === 'activated').map((r: any[]) => r[1])).size;
  const cfg = () => ({ enabled: be.properties.get('PRO_ENABLED') === '1', foundingLeft: foundingLeft(), launchAt: be.properties.get('PRO_LAUNCH') || '' });
  const strip = (p: Plan) => { const { updatedAt, ...rest } = p; return rest; };
  return { be, reg, row, planOf, cfg, strip, subs, at: (d: number) => { now = T0 + d * DAY; }, now: () => now };
}

describe('T41 parity: entitlements and plan changes', () => {
  it('matches server.js through launch gift, trial, activation, past_due, cancel and admin grant', () => {
    const w = world();
    const admin = w.reg('admin');
    const old = w.reg('old');
    w.at(1);
    w.be.properties.set('PRO_ENABLED', '1');
    const check = (t: string, id: string) => {
      const gas = w.be.post({ action: 'me', token: t }).user.plan; // applies the launch gift on the server
      expect(entitlementsFor(w.planOf(id), w.row(id)[3], w.cfg(), w.now())).toEqual(gas);
    };
    // launch gift computed the same way (before the server applies it)
    w.be.properties.set('PRO_LAUNCH', new Date(T0 + DAY).toISOString());
    expect(launchGiftPatch({}, String(w.row(old.user.userId)[6]), w.cfg().launchAt, w.now())).toEqual({ tier: 'pro', until: new Date(T0 + 31 * DAY).toISOString(), source: 'launch', launchGranted: true });
    check(old.token, old.user.userId);
    check(admin.token, admin.user.userId);
    w.at(2);
    const u = w.reg('u');
    check(u.token, u.user.userId);
    // trial
    const before = w.planOf(u.user.userId);
    w.be.post({ action: 'startTrial', token: u.token });
    expect(w.strip(w.planOf(u.user.userId))).toEqual({ ...before, ...trialPatch(before, w.now()) });
    expect(() => trialPatch(w.planOf(u.user.userId), w.now())).toThrow(w.be.post({ action: 'startTrial', token: u.token }).error);
    check(u.token, u.user.userId);
    // paddle: activate, past_due, cancel
    const sub = (o: any = {}) => (w.subs.sub_parity000001 = { id: 'sub_parity000001', status: 'active', custom_data: { userId: u.user.userId }, items: [{ price: { id: IDS.founding } }],
      current_billing_period: { ends_at: new Date(w.now() + 30 * DAY).toISOString() }, ...o });
    for (const o of [{}, { status: 'past_due' }, { status: 'canceled', canceled_at: new Date(T0 + 3 * DAY).toISOString() }]) {
      w.at(3);
      const prev = w.planOf(u.user.userId);
      const s = sub(o);
      const port = subscriptionPatch(prev, s, IDS, w.now());
      w.be.post({ event_type: 'subscription.updated', data: { id: s.id } });
      expect(port.kind).toBe('apply');
      if (port.kind === 'apply') {
        expect(w.strip(w.planOf(u.user.userId))).toEqual(w.strip({ ...prev, ...port.patch }));
        expect(w.be.sheets.Subscriptions.data.at(-1)[2]).toBe(port.event);
      }
      check(u.token, u.user.userId);
      expect(subscriptionPatch(w.planOf(u.user.userId), s, IDS, w.now())).toEqual({ kind: 'unchanged' }); // replay
    }
    expect(subscriptionPatch({}, { ...sub(), items: [{ price: { id: 'pri_other' } }] }, IDS)).toEqual({ kind: 'ignore' });
    // admin grant / revoke
    for (const days of [10, 5, 0]) {
      const prev = w.planOf(old.user.userId);
      w.be.post({ action: 'adminGrantPro', token: admin.token, userId: old.user.userId, days });
      expect(w.strip(w.planOf(old.user.userId))).toEqual(w.strip({ ...prev, ...grantPatch(prev, days, w.now()) }));
    }
    expect(() => grantPatch({}, 4000)).toThrow(w.be.post({ action: 'adminGrantPro', token: admin.token, userId: old.user.userId, days: 4000 }).error);
    // stats
    const plans = w.be.sheets.Users.data.slice(1).map((r: any[]) => json(r[10], {}).plan || {});
    expect(subscriptionStatsFor(plans, IDS, true, w.cfg().foundingLeft, w.now())).toEqual(w.be.post({ action: 'adminSubscriptions', token: admin.token }));
  });

  it('weekly plan asks the assistant the same thing', () => {
    const w = world();
    w.be.properties.set('PRO_ENABLED', '1');
    w.reg('admin');
    const u = w.reg('u');
    w.be.post({ action: 'startTrial', token: u.token });
    w.be.post({ action: 'weeklyPlan', token: u.token, goal: '  ריצת 10 ק"מ  ' });
    const payload = JSON.parse(w.be.fetches.filter((f: any) => /openai/.test(f.url)).at(-1).opts.payload);
    expect(payload.messages.at(-1)).toEqual({ role: 'user', content: weeklyPlanPrompt('  ריצת 10 ק"מ  ') });
  });

  it('tracker limit refuses the same documents as server.js', () => {
    const w = world();
    w.be.properties.set('PRO_ENABLED', '1');
    w.reg('admin');
    const u = w.reg('u');
    const def = (i: number, data: unknown = { id: i }) => ({ id: `t:x${i}:def`, updatedAt: 5, data });
    const batch = [def(1), def(2), { id: 't:x1:g', updatedAt: 1, data: {} }, def(3), def(4)];
    const gas = w.be.post({ action: 'putDocs', token: u.token, docs: batch });
    expect(trackerFilter(batch, new Set(), 2).refused).toEqual(gas.refused);
    expect(trackerFilter([def(1, null), def(5)], new Set(['t:x1:def', 't:x2:def']), 2).refused).toEqual([]);
    expect(trackerFilter(batch, new Set(), null).refused).toEqual([]);
  });
});

describe('T54/T60 parity', () => {
  it('mail capacity has the same shape and numbers as server.js mailStatus', async () => {
    const { mailStatusFor } = await import('../backend/supabase/functions/_shared/logic');
    for (const left of [100, 30, 20, 0]) {
      const w = world();
      const admin = w.reg('admin');
      w.be.setMailQuota(left);
      const gas = w.be.post({ action: 'adminSettings', token: admin.token }).mail;
      expect(mailStatusFor(left, 100, 20, gas.skippedToday)).toEqual(gas);
    }
  });

  it('a scheduled cancel (cancelAt) is applied the same way', () => {
    const w = world();
    w.be.properties.set('PRO_ENABLED', '1');
    w.reg('admin');
    const u = w.reg('u');
    const base = { id: 'sub_cancel000001', status: 'active', custom_data: { userId: u.user.userId }, items: [{ price: { id: IDS.monthly } }], current_billing_period: { ends_at: new Date(T0 + 30 * DAY).toISOString() } };
    w.subs.sub_cancel000001 = { ...base };
    w.be.post({ event_type: 'subscription.activated', data: { id: base.id } });
    const prev = w.planOf(u.user.userId);
    w.subs.sub_cancel000001 = { ...base, scheduled_change: { action: 'cancel', effective_at: base.current_billing_period.ends_at } };
    const port = subscriptionPatch(prev, w.subs.sub_cancel000001, IDS, w.now());
    w.be.post({ event_type: 'subscription.updated', data: { id: base.id } });
    expect(port.kind).toBe('apply');
    if (port.kind === 'apply') expect(w.strip(w.planOf(u.user.userId))).toEqual(w.strip({ ...prev, ...port.patch }));
    expect(entitlementsFor(w.planOf(u.user.userId), 'user', w.cfg(), w.now())).toEqual(w.be.post({ action: 'me', token: u.token }).user.plan);
    expect(w.be.post({ action: 'me', token: u.token }).user.plan.cancelAt).toBe(base.current_billing_period.ends_at);
  });
});

describe('public prices parity', () => {
  it('publicPricesFor matches siteConfig.prices', async () => {
    const { publicPricesFor } = await import('../backend/supabase/functions/_shared/logic');
    const w = world();
    w.be.properties.set('PRO_ENABLED', '1');
    expect(publicPricesFor(100)).toEqual(w.be.post({ action: 'siteConfig' }).config.prices);
    expect(publicPricesFor(0)).toMatchObject({ founding: null, foundingLeft: 0 });
  });
});
