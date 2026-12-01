// T59: one existing user followed through day 0, 3, 7, 12, 14, 15, 23, 29 and 31 on the mock clock
// (GET /__advance): survey windows and snooze, first-week quest expiry, launch-gift reminders and the end of the gift.
// Subscriptions are switched on after the user exists (GET /__prop), so they get the 30-day launch gift.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const PASS = 'password123';
const stamp = Date.now();
const DAY = 864e5;
const vet = { name: 'ותיקה', email: `vet${stamp}@example.com` };

let browser, day = 0;

const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
/** Move the mock backend's clock to "day N" since the start of the run. */
async function goToDay(n) { await fetch(`${API}/__advance?days=${n - day}`); day = n; }
const track = () => api('track', { events: { 'screen:week': 1 } }, vet.token);
const survey = async () => (await api('surveyStatus', {}, vet.token));
const plan = async () => (await api('plan', {}, vet.token)).plan;

/** A browser whose own clock shows day N too (the app computes "days left" on the device). */
async function todayAt(n, check) {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  await ctx.clock.setFixedTime(new Date(Date.now() + n * DAY)) // same offset as the mock backend;
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  try {
    await p.goto(`${BASE}/#login`);
    await p.fill('#auth-email', vet.email); await p.fill('#auth-pass', PASS); await p.click('button[type=submit]');
    await p.locator('.today-btn').first().waitFor();
    for (let pass = 0; pass < 2; pass++) {
      await p.waitForTimeout(900);
      for (let i = 0; i < 8; i++) {
        const b = p.locator('.welcome .link-btn, .tour-tip .link-btn').first();
        if (!(await b.count())) break;
        await b.click({ timeout: 2000 }).catch(() => {});
        await p.waitForTimeout(150);
      }
    }
    await p.waitForTimeout(1200);
    try { return await check(p); } catch (e) { console.log('# prompt log:', await p.evaluate(() => Object.entries(localStorage).filter(([k]) => /pro-prompts/.test(k)).map(([k, v]) => v).join(' '))); if (process.env.E2E_SHOTS) await p.screenshot({ path: `${process.env.E2E_SHOTS}/timeline-day${n}.png` }).catch(() => {}); throw e; }
  } finally { await ctx.close(); }
}

before(async () => {
  browser = await chromium.launch();
  const a = await api('register', { name: 'מנהל', email: `tladmin${stamp}@example.com`, password: PASS, terms: true });
  assert.ok(a.token, JSON.stringify(a));
  const u = await api('register', { ...vet, password: PASS, terms: true });
  assert.ok(u.token, JSON.stringify(u));
  vet.token = u.token;
  await api('updateProfile', { profile: { completed: true } }, vet.token);
});
afterEach(async (t) => { if (!t.passed) console.log(`# failed at mock day ${day}: ${t.name}`); });
after(async () => { await browser?.close(); });

test('day 0: subscriptions go live, the existing user gets 30 days of Pro; quest open; no survey', async () => {
  await track();
  await fetch(`${API}/__prop?name=PRO_ENABLED&value=1`);
  const p = await plan();
  assert.deepEqual([p.enabled, p.pro, p.source], [true, true, 'launch']);
  const left = Math.round((Date.parse(p.until) - Date.now()) / DAY);
  assert.ok(left >= 29 && left <= 30, 'gift lasts about 30 days: ' + left);
  assert.equal((await api('questStatus', {}, vet.token)).open, true);
  assert.equal((await survey()).survey, null);
});

test('day 3: the day-3 survey is due; "not now" snoozes it two days, then it returns', async () => {
  await goToDay(1); await track();
  await goToDay(3);
  assert.equal((await survey()).survey, 'd3');
  const s = await api('dismissSurvey', { survey: 'd3' }, vet.token);
  assert.equal(s.survey, null);
  assert.ok(s.snoozedUntil, 'snoozed');
  await goToDay(4);
  assert.deepEqual([(await survey()).survey], [null], 'still snoozed on day 4');
  await goToDay(5);
  assert.equal((await survey()).survey, 'd3', 'back after two days');
  assert.equal((await api('submitSurvey', { survey: 'd3', score: 4 }, vet.token)).ok, true);
});

test('day 7: the day-7 survey follows the answered day-3 one', async () => {
  await goToDay(7);
  assert.equal((await survey()).survey, 'd7');
});

test('day 12: the quest is still open and Pro is still the launch gift', async () => {
  await goToDay(12);
  assert.equal((await api('questStatus', {}, vet.token)).open, true);
  const p = await plan();
  assert.deepEqual([p.pro, p.source], [true, 'launch']);
  assert.equal((await survey()).survey, 'd7', 'day-7 window runs to day 14');
});

test('day 14: the quest has expired (claiming is refused); the day-7 survey is still offered', async () => {
  await goToDay(14);
  const q = await api('questStatus', {}, vet.token);
  assert.equal(q.open, false);
  assert.equal(q.paid, false);
  assert.ok((await api('claimQuest', {}, vet.token)).error, 'claim refused after the window');
  assert.equal((await survey()).survey, 'd7');
});

test('day 15: both surveys are closed for good', async () => {
  await goToDay(15);
  assert.equal((await survey()).survey, null);
});

test('day 22: no gift reminder yet (8 days left)', async () => {
  await goToDay(22);
  await todayAt(22, async (p) => { assert.equal(await p.locator('.pro-card').count(), 0); });
});

test('day 23: a week before the end Today shows the gift reminder', async () => {
  await goToDay(23);
  await todayAt(23, async (p) => {
    await p.locator('.pro-card').waitFor();
    assert.match(await p.locator('.pro-card').innerText(), /המתנה מסתיימת בעוד 7 ימים/);
    assert.ok(await p.locator('.pro-card a[href$="#pro"]').count());
  });
});

test('day 29: on the last day the reminder says "tomorrow"', async () => {
  await goToDay(29);
  await todayAt(29, async (p) => {
    await p.locator('.pro-card').waitFor();
    assert.match(await p.locator('.pro-card').innerText(), /המתנה מסתיימת מחר/);
  });
});

test('day 31: the gift is over: free plan and free limits, nothing deleted', async () => {
  await goToDay(31);
  const p = await plan();
  assert.deepEqual([p.pro, p.tier, p.limits.trackers, p.limits.chatDaily], [false, 'free', 2, 5]);
  assert.equal(p.trialAvailable, true, 'the trial is still available after the gift');
  assert.ok((await api('me', {}, vet.token)).user, 'account intact');
});
