// T29 client half: the day-3 survey card on Today, snooze/answer/never, offline queue, second device.
// The mock backend's clock is moved with GET /__advance?days=N (scripts/mock-server.mjs).
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const PASS = 'password123';
const stamp = Date.now();
const mk = (k) => ({ key: k, name: `סקר${k}`, email: `sv${k}${stamp}@example.com` });
const admin = mk('admin'), a = mk('a'), b = mk('b'), c = mk('c');

let browser, page;
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const advance = (days) => fetch(`${API}/__advance?days=${days}`);
const track = (u) => api('track', { events: { 'screen:week': 1 } }, u.token);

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
async function newPage() {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); return p;
}
/** Accounts are made through the API (onboarding already done); the sign-in itself goes through the UI. */
async function makeUser(u) {
  const r = await api('register', { name: u.name, email: u.email, password: PASS, terms: true });
  assert.ok(r.token, JSON.stringify(r));
  u.token = r.token;
  await api('updateProfile', { profile: { completed: true } }, u.token);
  await track(u);
}
async function signIn(p, u) {
  await p.goto(`${BASE}/#login`);
  await p.fill('#auth-email', u.email); await p.fill('#auth-pass', PASS);
  await p.click('button[type=submit]');
  await p.locator('.today-btn').first().waitFor();
}
const card = (p) => p.locator('.survey-card:not(.sv-thanks)');
const ownAnswers = async (u) => (await api('surveyStatus', {}, u.token)).answers;

before(async () => {
  browser = await chromium.launch();
  page = await newPage();
  const r = await api('register', { name: admin.name, email: admin.email, password: PASS, terms: true });
  assert.ok(r.token, JSON.stringify(r)); // the first account is the admin (never surveyed)
  for (const u of [a, b, c]) await makeUser(u);
});
afterEach(async (t) => {
  if (!t.passed && process.env.E2E_SHOTS) await page?.screenshot({ path: `${process.env.E2E_SHOTS}/survey-${t.name.replace(/\W+/g, '_').slice(0, 40)}.png` }).catch(() => {});
});
after(async () => { await browser?.close(); });

test('day 0: no survey card on Today', async () => {
  await signIn(page, a); await dismiss();
  await page.waitForTimeout(1500);
  assert.equal(await card(page).count(), 0);
});

test('day 3 with two active days: the card shows five labelled radio buttons, a text field and "not now"', async () => {
  await advance(1); for (const u of [a, b, c]) await track(u);
  await advance(2);
  await page.reload(); await page.locator('.today-btn').first().waitFor();
  await card(page).waitFor();
  assert.match(await card(page).innerText(), /שתי שאלות קצרות/);
  assert.equal(await card(page).locator('[role=radiogroup] [role=radio]').count(), 5);
  assert.match(await card(page).innerText(), /כמה קל היה להתחיל/);
  assert.ok(await card(page).locator('button:has-text("לא עכשיו")').count());
});

test('sending without a score is refused with a message; keyboard picks a score; reply box only appears with text', async () => {
  await card(page).locator('button[type=submit]').click();
  assert.match(await card(page).locator('.field-error').innerText(), /1 עד 5|1 to 5/);
  await card(page).locator('[role=radio]').first().focus();
  await page.keyboard.press('ArrowLeft'); // RTL: "forward" is ArrowLeft → 2
  await page.keyboard.press('ArrowLeft'); // 3
  await page.keyboard.press('End');       // 5
  await page.keyboard.press('ArrowRight'); // back → 4
  assert.equal(await card(page).locator('[role=radio][aria-checked=true]').innerText(), '4');
  assert.equal(await card(page).locator('label.check').isVisible(), false);
  await card(page).locator('textarea').fill('לא מצאתי איפה מסמנים אימון');
  assert.equal(await card(page).locator('label.check').isVisible(), true);
  assert.equal(await card(page).locator('.sv-n').innerText(), String('לא מצאתי איפה מסמנים אימון'.length));
});

test('answering offline shows the thanks at once, queues, and delivers after "online"', async () => {
  await page.route(API + '/**', (r) => r.abort()); await page.route(API, (r) => r.abort());
  await card(page).locator('button[type=submit]').click();
  await page.locator('.sv-thanks').waitFor();
  assert.match(await page.locator('.sv-thanks').innerText(), /תודה/);
  assert.equal((await ownAnswers(a)).length, 0, 'nothing reached the server while offline');
  await page.unroute(API + '/**'); await page.unroute(API);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  let got = [];
  for (let i = 0; i < 20 && !got.length; i++) { await page.waitForTimeout(400); got = await ownAnswers(a); }
  assert.deepEqual(got.map((x) => [x.survey, x.score, x.text]), [['d3', 4, 'לא מצאתי איפה מסמנים אימון']]);
  assert.equal(got[0].wantsReply, false);
});

test('the thank-you disappears and the card stays gone, also on a second device', async () => {
  await page.waitForTimeout(6500);
  assert.equal(await page.locator('.survey-card').count(), 0);
  await page.reload(); await page.locator('.today-btn').first().waitFor(); await page.waitForTimeout(1500);
  assert.equal(await page.locator('.survey-card').count(), 0);
  const p2 = await newPage();
  await signIn(p2, a); await p2.waitForTimeout(2000);
  assert.equal(await p2.locator('.survey-card').count(), 0, 'second device does not ask again');
  await p2.context().close();
});

test('"not now" snoozes it on the server and hides it', async () => {
  const p = await newPage(); page = p;
  await signIn(p, b); await card(p).waitFor();
  await card(p).locator('button:has-text("לא עכשיו")').click();
  assert.equal(await card(p).count(), 0);
  let st;
  for (let i = 0; i < 10; i++) { await p.waitForTimeout(300); st = await api('surveyStatus', {}, b.token); if (st.snoozedUntil) break; }
  assert.ok(st.snoozedUntil, 'server snoozed it: ' + JSON.stringify(st));
  await p.reload(); await p.locator('.today-btn').first().waitFor(); await p.waitForTimeout(1500);
  assert.equal(await p.locator('.survey-card').count(), 0);
  await advance(2); // the snooze (2 days) is over: it comes back
  await p.reload(); await p.locator('.today-btn').first().waitFor();
  await card(p).waitFor();
});

test('the ✕ ("don\'t show again") closes it for good', async () => {
  const p = await newPage(); page = p;
  await signIn(p, c); await card(p).waitFor();
  await card(p).locator('button.sv-close').click();
  assert.equal(await card(p).count(), 0);
  await p.waitForTimeout(800);
  await p.reload(); await p.locator('.today-btn').first().waitFor(); await p.waitForTimeout(1500);
  assert.equal(await p.locator('.survey-card').count(), 0, 'gone after reload');
  await advance(3); // day 8: the day-3 survey stays closed, but the day-7 survey is now due (24 h after d3 was closed)
  await p.reload(); await p.locator('.today-btn').first().waitFor();
  await card(p).waitFor();
  const txt = await card(p).innerText();
  assert.match(txt, /כמה האפליקציה עוזרת/);
  assert.doesNotMatch(txt, /כמה קל היה להתחיל/);
});
