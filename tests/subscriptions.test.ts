/** T41: subscriptions (free/pro) on the Apps Script server, with a mocked Paddle Billing API. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';

const DAY = 864e5;
const T0 = Date.parse('2026-12-01T10:00:00Z');
const PRICES = { monthly: 'pri_monthly000000000001', yearly: 'pri_yearly0000000000001', founding: 'pri_founding00000000001' };

function world({ enabled = true } = {}) {
  let now = T0;
  const subs: Record<string, any> = {};
  const txns: Record<string, any> = {};
  const created: any[] = [];
  const be = createBackend({
    now: () => now,
    fetchHandler: (url: string, opts: any) => {
      const m = /^https:\/\/sandbox-api\.paddle\.com(\/.*)$/.exec(url);
      if (!m) return undefined;
      if (opts.headers?.Authorization !== 'Bearer test-paddle-key') return { code: 403, body: { error: { code: 'forbidden' } } };
      const path = m[1];
      if (path === '/transactions' && opts.method === 'post') {
        const body = JSON.parse(opts.payload);
        created.push(body);
        return { code: 201, body: { data: { id: 'txn_new0000000001', checkout: { url: 'https://pay.example.test/checkout?_ptxn=txn_new0000000001' } } } };
      }
      const s = /^\/subscriptions\/(sub_\w+)$/.exec(path);
      if (s) return subs[s[1]] ? { body: { data: subs[s[1]] } } : { code: 404, body: { error: { code: 'not_found' } } };
      const t = /^\/transactions\/(txn_\w+)$/.exec(path);
      if (t) return txns[t[1]] ? { body: { data: txns[t[1]] } } : { code: 404, body: { error: { code: 'not_found' } } };
      return { code: 404, body: {} };
    },
  });
  be.properties.set('OPENAI_API_KEY', 'test-openai-key');
  be.properties.set('PADDLE_API_KEY', 'test-paddle-key');
  be.properties.set('PADDLE_ENV', 'sandbox');
  be.properties.set('PADDLE_PRICE_MONTHLY', PRICES.monthly);
  be.properties.set('PADDLE_PRICE_YEARLY', PRICES.yearly);
  be.properties.set('PADDLE_PRICE_FOUNDING', PRICES.founding);
  const at = (days: number) => { now = T0 + days * DAY; };
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const admin = reg('admin');
  const enable = () => be.properties.set('PRO_ENABLED', '1');
  if (enabled) enable();
  const plan = (t: string) => be.post({ action: 'me', token: t }).user.plan;
  const sub = (id: string, userId: string, o: any = {}) => (subs[id] = {
    id, status: 'active', custom_data: { userId }, items: [{ price: { id: PRICES.monthly } }],
    current_billing_period: { starts_at: new Date(now).toISOString(), ends_at: new Date(now + 30 * DAY).toISOString() }, ...o,
  });
  const hook = (body: object) => be.post(body);
  const log = () => (be.sheets.Subscriptions?.data.slice(1) ?? []);
  return { be, at, reg, admin, enable, plan, sub, subs, txns, created, hook, log, now: () => now };
}

describe('off by default (PRO_ENABLED unset)', () => {
  it('changes nothing: everyone keeps today\'s limits and no plan actions work', () => {
    const w = world({ enabled: false });
    const u = w.reg('u');
    expect(w.plan(u.token)).toMatchObject({ enabled: false, pro: true, limits: { chatDaily: 20, trackers: null }, features: { weeklyPlan: true, gpsExport: true } });
    expect(w.be.post({ action: 'startTrial', token: u.token }).error).toMatch(/עוד לא פתוחים/);
    expect(w.be.post({ action: 'checkoutUrl', token: u.token, plan: 'monthly' }).error).toMatch(/עוד לא פתוחים/);
    const docs = [1, 2, 3].map((i) => ({ id: `t:x${i}:def`, updatedAt: 1, data: { id: `x${i}` } }));
    expect(w.be.post({ action: 'putDocs', token: u.token, docs })).toEqual({ accepted: 3 });
  });
});

describe('launch gift and trial', () => {
  it('existing users get 30 days of Pro once; new users start free with a trial available', () => {
    const w = world({ enabled: false });
    const old = w.reg('old');
    w.at(2); w.enable();
    expect(w.plan(old.token)).toMatchObject({ enabled: true, pro: true, source: 'launch', until: new Date(T0 + 32 * DAY).toISOString() });
    w.at(3);
    const fresh = w.reg('fresh');
    expect(w.plan(fresh.token)).toMatchObject({ pro: false, tier: 'free', trialAvailable: true, limits: { chatDaily: 5, trackers: 2 }, features: { weeklyPlan: false, gpsExport: false } });
    w.at(33);
    expect(w.plan(old.token)).toMatchObject({ pro: false, tier: 'free' }); // the gift ended and isn't given again
    expect(w.log().filter((r: any[]) => r[2] === 'launch_gift')).toHaveLength(1);
  });

  it('an existing user who asks for a trial first gets the launch gift and keeps the trial', () => {
    const w = world({ enabled: false });
    const old = w.reg('old');
    w.at(1); w.enable();
    expect(w.be.post({ action: 'startTrial', token: old.token }).error).toMatch(/כבר יש לך Pro/);
    expect(w.plan(old.token)).toMatchObject({ pro: true, source: 'launch', trialAvailable: false });
    w.at(32);
    expect(w.plan(old.token)).toMatchObject({ pro: false, trialAvailable: true });
  });

  it('a trial is 14 days and only once', () => {
    const w = world();
    const u = w.reg('u');
    const t = w.be.post({ action: 'startTrial', token: u.token });
    expect(t.plan).toMatchObject({ pro: true, source: 'trial', trialAvailable: false, until: new Date(T0 + 14 * DAY).toISOString() });
    expect(w.be.post({ action: 'startTrial', token: u.token }).error).toMatch(/כבר נוצלה/);
    w.at(15);
    expect(w.plan(u.token)).toMatchObject({ pro: false, trialAvailable: false });
    expect(w.be.post({ action: 'startTrial', token: u.token }).error).toMatch(/כבר נוצלה/);
  });
});

describe('checkout and webhook (verified by fetching from Paddle)', () => {
  it('builds a checkout link with the user id as custom_data', () => {
    const w = world();
    const u = w.reg('u');
    const r = w.be.post({ action: 'checkoutUrl', token: u.token, plan: 'yearly' });
    expect(r).toEqual({ url: 'https://pay.example.test/checkout?_ptxn=txn_new0000000001', plan: 'yearly' });
    expect(w.created[0]).toMatchObject({ items: [{ price_id: PRICES.yearly, quantity: 1 }], custom_data: { userId: u.user.userId } });
    w.be.properties.set('PADDLE_API_KEY', '');
    expect(w.be.post({ action: 'checkoutUrl', token: u.token }).error).toMatch(/לא הוגדרו/);
  });

  it('activates, ignores an exact replay, updates on renewal, and cancels', () => {
    const w = world();
    const u = w.reg('u');
    w.sub('sub_aaaaaaaaaa01', u.user.userId);
    // Paddle's own body has no "action": the server recognises event_type + data
    expect(w.hook({ event_type: 'subscription.activated', event_id: 'evt_1', data: { id: 'sub_aaaaaaaaaa01' } })).toEqual({ ok: true });
    expect(w.plan(u.token)).toMatchObject({ pro: true, source: 'paddle', status: 'active', until: new Date(T0 + 30 * DAY).toISOString() });
    expect(w.hook({ event_type: 'subscription.activated', event_id: 'evt_1', data: { id: 'sub_aaaaaaaaaa01' } })).toEqual({ ok: true, unchanged: true });
    expect(w.log().map((r: any[]) => r[2])).toEqual(['activated']);
    // renewal: a new period
    w.at(30); w.sub('sub_aaaaaaaaaa01', u.user.userId);
    w.hook({ action: 'paddleWebhook', event_type: 'subscription.updated', data: { id: 'sub_aaaaaaaaaa01' } });
    expect(w.plan(u.token).until).toBe(new Date(T0 + 60 * DAY).toISOString());
    // cancel
    w.at(40); w.sub('sub_aaaaaaaaaa01', u.user.userId, { status: 'canceled', canceled_at: new Date(w.now()).toISOString() });
    w.hook({ event_type: 'subscription.canceled', data: { id: 'sub_aaaaaaaaaa01' } });
    expect(w.plan(u.token)).toMatchObject({ pro: false, tier: 'free' });
    expect(w.log().map((r: any[]) => r[2])).toEqual(['activated', 'updated', 'canceled']);
  });

  it('past_due keeps Pro for 3 days after the period end', () => {
    const w = world();
    const u = w.reg('u');
    w.sub('sub_bbbbbbbbbb01', u.user.userId, { status: 'past_due' });
    w.hook({ event_type: 'subscription.past_due', data: { id: 'sub_bbbbbbbbbb01' } });
    expect(w.plan(u.token)).toMatchObject({ pro: true, status: 'past_due', until: new Date(T0 + 33 * DAY).toISOString() });
    w.at(34);
    expect(w.plan(u.token).pro).toBe(false);
  });

  it('resolves a transaction event to its subscription', () => {
    const w = world();
    const u = w.reg('u');
    w.sub('sub_cccccccccc01', u.user.userId, { items: [{ price: { id: PRICES.founding } }] });
    w.txns.txn_dddddddddd01 = { id: 'txn_dddddddddd01', subscription_id: 'sub_cccccccccc01' };
    w.hook({ event_type: 'transaction.completed', data: { id: 'txn_dddddddddd01' } });
    expect(w.plan(u.token)).toMatchObject({ pro: true, source: 'paddle' });
    expect(w.plan(u.token).prices.foundingLeft).toBe(99);
  });

  it('rejects forged webhooks: only the state fetched from Paddle counts', () => {
    const w = world();
    const victim = w.reg('victim');
    const attacker = w.reg('attacker');
    // the attacker points at someone else's (canceled) subscription and claims it as theirs and active
    w.sub('sub_eeeeeeeeee01', victim.user.userId, { status: 'canceled', canceled_at: new Date(T0).toISOString() });
    w.hook({ event_type: 'subscription.activated', data: { id: 'sub_eeeeeeeeee01', status: 'active', custom_data: { userId: attacker.user.userId } } });
    expect(w.plan(attacker.token).pro).toBe(false);
    expect(w.plan(victim.token).pro).toBe(false);
    // a made-up id: Paddle says 404, nothing changes
    expect(w.hook({ event_type: 'subscription.activated', data: { id: 'sub_doesnotexist01', custom_data: { userId: attacker.user.userId } } })).toEqual({ ok: false });
    // a subscription to a price that isn't ours
    w.sub('sub_ffffffffff01', attacker.user.userId, { items: [{ price: { id: 'pri_someone_else_00001' } }] });
    expect(w.hook({ event_type: 'subscription.activated', data: { id: 'sub_ffffffffff01' } })).toEqual({ ok: false });
    // junk ids are refused before any call to Paddle
    const before = w.be.fetches.length;
    expect(w.hook({ event_type: 'subscription.activated', data: { id: '../../admin' } })).toEqual({ ok: false });
    expect(w.be.fetches.length).toBe(before);
    expect(w.plan(attacker.token).pro).toBe(false);
    expect(w.log()).toHaveLength(0);
  });
});

describe('limits when subscriptions are on', () => {
  it('chat: 5 a day on free, 60 on Pro (plus level bonus and credits)', () => {
    const w = world();
    const u = w.reg('u');
    for (let i = 0; i < 5; i++) expect(w.be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'היי' }] }).reply).toBeTruthy();
    expect(w.be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'היי' }] }).error).toMatch(/\(5\)/);
    w.be.post({ action: 'startTrial', token: u.token });
    expect(w.plan(u.token).limits.chatDaily).toBe(60);
    expect(w.be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'היי' }] }).reply).toBeTruthy();
  });

  it('weekly AI plan is Pro only', () => {
    const w = world();
    const u = w.reg('u');
    expect(w.be.post({ action: 'weeklyPlan', token: u.token }).error).toMatch(/^PRO: /);
    w.be.post({ action: 'startTrial', token: u.token });
    // past the Pro gate (the mock's assistant doesn't answer JSON here; tests/pro-features.test.ts covers the plan itself)
    expect(w.be.post({ action: 'weeklyPlan', token: u.token, goal: 'ריצת 5 ק"מ' }).error ?? '').not.toMatch(/^PRO:/);
  });

  it('custom trackers: 2 on free (existing ones keep syncing), unlimited on Pro', () => {
    const w = world();
    const u = w.reg('u');
    const def = (i: number, at = 1) => ({ id: `t:x${i}:def`, updatedAt: at, data: { id: `x${i}` } });
    const r = w.be.post({ action: 'putDocs', token: u.token, docs: [def(1), def(2), def(3), { id: 't:x1:w:2026-11-29', updatedAt: 1, data: {} }] });
    expect(r).toEqual({ accepted: 3, refused: ['t:x3:def'], reason: 'PRO: במסלול החינמי אפשר עד 2 מעקבים מותאמים' });
    expect(w.be.post({ action: 'putDocs', token: u.token, docs: [def(1, 2)] })).toEqual({ accepted: 1 }); // edit an existing one
    expect(w.be.post({ action: 'putDocs', token: u.token, docs: [{ id: 't:x2:def', updatedAt: 3, data: null }, def(3, 3)] })).toEqual({ accepted: 2 }); // delete one, add another
    w.be.post({ action: 'startTrial', token: u.token });
    expect(w.be.post({ action: 'putDocs', token: u.token, docs: [def(4), def(5)] })).toEqual({ accepted: 2 });
  });
});

describe('admin', () => {
  it('grants and ends Pro by hand; counts and MRR in the overview', () => {
    const w = world();
    const a = w.reg('a'), b = w.reg('b'), c = w.reg('c'), d = w.reg('d');
    expect(w.be.post({ action: 'adminGrantPro', token: a.token, userId: b.user.userId, days: 10 }).error).toBeTruthy();
    expect(w.be.post({ action: 'adminGrantPro', token: w.admin.token, userId: a.user.userId, days: 10 })).toMatchObject({ ok: true, tier: 'pro' });
    w.sub('sub_gggggggggg01', b.user.userId);
    w.sub('sub_hhhhhhhhhh01', c.user.userId, { items: [{ price: { id: PRICES.yearly } }] });
    w.hook({ event_type: 'subscription.activated', data: { id: 'sub_gggggggggg01' } });
    w.hook({ event_type: 'subscription.activated', data: { id: 'sub_hhhhhhhhhh01' } });
    w.be.post({ action: 'startTrial', token: d.token });
    const s = w.be.post({ action: 'adminSettings', token: w.admin.token }).subscriptions;
    expect(s).toMatchObject({ enabled: true, pro: 4, paying: 2, trial: 1, admin: 1, byPlan: { monthly: 1, yearly: 1, founding: 0 }, mrr: 32.32, currency: 'ILS' });
    expect(JSON.stringify(s)).not.toMatch(/example\.com|userId/);
    expect(w.be.post({ action: 'adminGrantPro', token: w.admin.token, userId: a.user.userId, days: 0 })).toMatchObject({ tier: 'free' });
    expect(w.plan(a.token).pro).toBe(false);
    expect(w.be.post({ action: 'adminSubscriptions', token: w.admin.token }).pro).toBe(3);
  });
});

describe('public site config for the landing pricing section', () => {
  it('says whether Pro is on and gives the prices, without signing in; founding is null when sold out', () => {
    const off = world({ enabled: false });
    expect(off.be.post({ action: 'siteConfig' }).config).toMatchObject({ proEnabled: false, prices: { monthly: 19.9, yearly: 149, founding: 9.9, foundingLeft: 100, currency: 'ILS' } });
    const w = world();
    expect(w.be.post({ action: 'siteConfig' }).config).toMatchObject({ proEnabled: true, prices: { founding: 9.9, foundingLeft: 100 } });
    // 100 founding activations in the log: sold out
    w.be.post({ action: 'startTrial', token: w.reg('x').token }); // creates the Subscriptions sheet
    for (let i = 0; i < 100; i++) w.be.sheets.Subscriptions.data.push([new Date(T0).toISOString(), 'u' + i, 'activated', 'active', 'founding', '', 'paddle', '']);
    expect(w.be.post({ action: 'siteConfig' }).config.prices).toEqual({ monthly: 19.9, yearly: 149, founding: null, foundingLeft: 0, currency: 'ILS' });
  });
});
