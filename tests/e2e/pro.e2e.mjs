// Pro (T51 without real Paddle): mock backend with PRO_ENABLED=1 (run.mjs sets MOCK_PRO=1 for this file).
// Free limits (2 trackers, 5 AI messages a day), the #pro page, starting the 14-day trial, limits lifted.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const PASS = 'password123';
const stamp = Date.now();
const admin = { name: 'מנהל', email: `proadmin${stamp}@example.com` };
const free = { name: 'חינמית', email: `profree${stamp}@example.com` };

let browser, page;
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const tracker = (i) => ({ id: `t:trk${i}:def`, updatedAt: Date.now() + i, data: { id: `trk${i}`, name: `מעקב ${i}`, icon: '📋', mode: 'week', rows: [{ id: 'r1', label: 'שורה', type: 'check' }], cols: [], createdAt: Date.now() + i } });

async function dismiss() {
  for (let pass = 0; pass < 2; pass++) {
    await page.waitForTimeout(900);
    for (let i = 0; i < 8; i++) {
      const btn = page.locator('.welcome .link-btn, .tour-tip .link-btn').first();
      if (!(await btn.count())) break;
      await btn.click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(150);
    }
  }
}

before(async () => {
  browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  page = await ctx.newPage(); page.setDefaultTimeout(8000);
  const a = await api('register', { ...admin, password: PASS, terms: true });
  assert.ok(a.token, JSON.stringify(a));
  // subscriptions start counting from the first time the plan is read: do it before the test user exists
  const plan = await api('plan', {}, a.token);
  assert.equal(plan.plan?.enabled, true, 'PRO_ENABLED is on in this mock: ' + JSON.stringify(plan));
  await new Promise((r) => setTimeout(r, 30));
  const u = await api('register', { ...free, password: PASS, terms: true });
  assert.ok(u.token, JSON.stringify(u));
  free.token = u.token;
  await api('updateProfile', { profile: { completed: true, gender: 'female' } }, free.token);
});
afterEach(async (t) => {
  if (!t.passed && process.env.E2E_SHOTS) await page?.screenshot({ path: `${process.env.E2E_SHOTS}/pro-${t.name.replace(/\W+/g, '_').slice(0, 40)}.png` }).catch(() => {});
});
after(async () => { await browser?.close(); });

test('a new account is on the free plan with the trial available', async () => {
  const p = (await api('plan', {}, free.token)).plan;
  assert.deepEqual([p.tier, p.pro, p.trialAvailable, p.limits.trackers, p.limits.chatDaily], ['free', false, true, 2, 5]);
});

test('free: the API refuses a 3rd tracker with a "PRO:" reason, existing ones are untouched', async () => {
  const ok = await api('putDocs', { docs: [tracker(1), tracker(2)] }, free.token);
  assert.equal(ok.accepted, 2);
  const third = await api('putDocs', { docs: [tracker(3)] }, free.token);
  assert.deepEqual(third.refused, ['t:trk3:def']);
  assert.match(third.reason, /^PRO:/);
});

test('free: the "+ new tracker" button shows the upgrade line instead of the editor', async () => {
  await page.goto(`${BASE}/#login`);
  await page.fill('#auth-email', free.email); await page.fill('#auth-pass', PASS); await page.click('button[type=submit]');
  await page.locator('.today-btn').first().waitFor();
  await dismiss();
  await page.locator('.chip-add').click();
  const lock = page.locator('.pro-lock');
  await lock.waitFor();
  assert.match(await lock.innerText(), /2 מעקבים/);
  assert.ok(await lock.locator('a[href$="#pro"]').count(), 'links to the Pro page');
  await lock.locator('button:has-text("לא תודה")').click();
});

test('free: past the daily AI limit the chat explains the options instead of an error', async () => {
  let used = 0, err = '';
  for (; used < 12; used++) {
    const r = await api('chat', { messages: [{ role: 'user', content: 'שלום' }] }, free.token);
    if (r.error) { err = r.error; break; }
  }
  assert.ok(used >= 5 && used <= 8, `free limit reached after ${used} messages (5 + level bonus): ${err}`);
  assert.match(err, /מגבלת ההודעות היומית/);
  await page.goto(`${BASE}/#chat`);
  await page.locator('#chat-input-me').fill('עוד שאלה');
  await page.locator('.send-btn').click();
  await page.locator('.chat-log, [role=log]').first().waitFor().catch(() => {});
  await page.waitForFunction(() => /הגעת ל-\d+ הודעות היום/.test(document.body.innerText));
  assert.ok(await page.locator('a[href$="#pro"]:has-text("לשדרוג ל-Pro")').count(), 'upgrade link next to the limit message');
});

test('#pro shows the plan table, prices and the trial button (no card)', async () => {
  await page.goto(`${BASE}/#pro`);
  await page.locator('.pro-table').waitFor();
  const body = await page.innerText('body');
  assert.match(body, /משמעת פרו/);
  assert.match(body, /נסו 14 ימים בחינם/);
  assert.match(body, /בלי כרטיס אשראי/);
  assert.match(body, /19\.9|19,9/);
  assert.equal(await page.locator('.pro-state').count(), 0, 'no plan card while free');
  assert.equal(await page.locator('.pro-period[aria-checked=true]').innerText().then((s) => /חודשי/.test(s)), true, 'monthly is the default choice');
});

test('starting the trial unlocks Pro: state card, no more tracker or AI limit; the trial cannot restart', async () => {
  await page.locator('button:has-text("נסו 14 ימים בחינם")').click();
  await page.locator('.pro-state').waitFor();
  assert.match(await page.locator('.pro-state').innerText(), /ניסיון Pro/);
  const p = (await api('plan', {}, free.token)).plan;
  assert.deepEqual([p.tier, p.pro, p.source, p.trialAvailable, p.limits.trackers], ['pro', true, 'trial', false, null]);
  assert.ok(p.limits.chatDaily >= 60);
  const third = await api('putDocs', { docs: [tracker(3)] }, free.token);
  assert.equal(third.accepted, 1, 'third tracker allowed on Pro');
  const r = await api('chat', { messages: [{ role: 'user', content: 'שלום' }] }, free.token);
  assert.ok(!r.error, 'AI limit lifted: ' + r.error);
  assert.match((await api('startTrial', {}, free.token)).error ?? '', /כבר יש לך Pro|נוצלה/);
});

test('the "+ new tracker" button opens the editor now', async () => {
  await page.goto(`${BASE}/#week`);
  await page.locator('.today-btn').first().waitFor();
  await dismiss();
  await page.locator('.chip-add').click();
  assert.equal(await page.locator('.pro-lock').count(), 0);
  await page.locator('.backdrop').waitFor();
});
