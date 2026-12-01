// T67 launch-capacity behaviour on the mock (Pro on): the shared AI cap, analytics under lock contention, launch mode.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const PASS = 'password123';
const stamp = Date.now();
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const helper = (path) => fetch(API + path).then((r) => r.json());
const mails = () => helper('/__mails');
const reg = async (key) => {
  const r = await api('register', { name: key, email: `${key}${stamp}@example.com`, password: PASS, terms: true });
  assert.ok(r.token, JSON.stringify(r));
  return { key, email: `${key}${stamp}@example.com`, token: r.token };
};

let admin;
before(async () => {
  await helper('/__prop?name=VERIFY_POSTING&value=1'); // the production default (the mock turns it off)
  admin = await reg('ladmin');
  const p = await api('plan', {}, admin.token);
  assert.equal(p.plan?.enabled, true, 'Pro is on in this mock');
});
after(async () => { await helper('/__lock?busy=0'); });

test('40 free users chatting do not exhaust the shared daily cap; each only meets their own limit', async () => {
  const users = [];
  for (let i = 0; i < 40; i++) users.push(await reg(`chat${i}-`));
  const errors = [];
  let replies = 0;
  await Promise.all(users.map(async (u) => {
    for (let k = 0; k < 5; k++) {
      const r = await api('chat', { messages: [{ role: 'user', content: 'שלום' }] }, u.token);
      if (r.error) errors.push(r.error); else replies++;
    }
  }));
  assert.equal(errors.length, 0, 'five messages each are allowed: ' + errors.slice(0, 2));
  assert.equal(replies, 200);
  const sixth = await api('chat', { messages: [{ role: 'user', content: 'עוד אחת' }] }, users[0].token);
  assert.match(sixth.error ?? '', /מגבלת ההודעות היומית/, 'the 6th message meets the personal limit');
  assert.doesNotMatch(sixth.error ?? '', /הכללית/, 'not the shared cap');
  const last = await api('chat', { messages: [{ role: 'user', content: 'עוד אחת' }] }, users[39].token);
  assert.doesNotMatch(last.error ?? '', /הכללית/, 'the 40th user is not locked out by the others');
});

test('analytics under lock contention is skipped at once; the user\'s own saves fail loudly and work again after', async () => {
  const u = await reg('lockuser');
  const sunday = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); })();
  const week = (w) => ({ sundayDate: sunday, updatedAt: Date.now(), data: { sundayDate: sunday, startWeight: w, days: [] }, summary: { startWeight: w } });
  assert.equal((await api('putWeeks', { weeks: [week(80)] }, u.token)).accepted, 1);
  await helper('/__lock?busy=1');
  try {
    const t0 = Date.now();
    const tr = await api('track', { events: { 'screen:week': 1 } }, u.token);
    const lh = await api('landing', { event: 'landing:view' });
    assert.deepEqual([tr.ok, tr.skipped], [true, true], 'track: ' + JSON.stringify(tr));
    assert.equal(lh.ok !== false && !lh.error, true, 'landing counter does not error: ' + JSON.stringify(lh));
    assert.ok(Date.now() - t0 < 1500, 'skipped without waiting');
    const save = await api('putWeeks', { weeks: [week(79)] }, u.token);
    assert.match(save.error ?? '', /Lock|נעילה|lock/i, 'a user write is not silently dropped while the lock is busy: ' + JSON.stringify(save));
  } finally { await helper('/__lock?busy=0'); }
  const tr2 = await api('track', { events: { 'screen:week': 1 } }, u.token);
  assert.equal(tr2.skipped, undefined, 'track works again once the lock is free');
  assert.equal((await api('putWeeks', { weeks: [{ ...week(79), updatedAt: Date.now() + 5 }] }, u.token)).accepted, 1);
  const weeks = (await api('getWeeks', {}, u.token)).weeks;
  assert.equal(weeks.length, 1);
  assert.equal(weeks[0].data.startWeight, 79, 'the saved week is intact and updated');
});

test('LAUNCH_MODE: a new account can post without verifying and gets no verification mail; 2FA and reset codes still arrive', async () => {
  await helper('/__prop?name=LAUNCH_MODE&value=1');
  const n = await reg('newbie');
  assert.equal((await api('me', {}, n.token)).user.emailVerified, false);
  // control: without launch mode this account could not post yet
  await helper('/__prop?name=LAUNCH_MODE&value=0');
  assert.match((await api('createPost', { text: 'לפני', visibility: 'all' }, n.token)).error ?? '', /VERIFY|לאמת/, 'verification is required outside launch mode');
  await helper('/__prop?name=LAUNCH_MODE&value=1');
  const before = (await mails()).length;
  const sv = await api('sendVerifyCode', {}, n.token);
  assert.equal(sv.launchMode, true, JSON.stringify(sv));
  assert.equal((await mails()).length, before, 'no verification mail during launch mode');
  const post = await api('createPost', { text: 'שלום מהיום הראשון', visibility: 'all' }, n.token);
  assert.ok(post.post, 'posting without verification: ' + JSON.stringify(post));
  // 2FA sign-in codes are not affected
  const f = await reg('twofa');
  assert.ok((await api('setTwoFactor', { enabled: true, password: PASS }, f.token)).user);
  const m0 = (await mails()).length;
  const l = await api('login', { email: f.email, password: PASS });
  assert.equal(l.needCode, true, JSON.stringify(l));
  const mail = [...(await mails())].slice(m0).find((x) => JSON.stringify(x).includes('קוד כניסה'));
  assert.ok(mail, 'sign-in code mail was sent');
  const ok = await api('login2fa', { challenge: l.challenge, code: JSON.stringify(mail).match(/\b(\d{6})\b/)[1] });
  assert.ok(ok.token, 'the code works: ' + JSON.stringify(ok));
  // password-reset codes too
  const m1 = (await mails()).length;
  await api('requestReset', { email: n.email });
  assert.ok((await mails()).length > m1, 'reset code mail was sent');
  n.token2 = n.token; globalThis.__newbie = n;
});

test('after the 48-hour grace the usual verification rule applies again', async () => {
  const n = globalThis.__newbie;
  await helper('/__advance?days=3');
  const post = await api('createPost', { text: 'אחרי שלושה ימים', visibility: 'all' }, n.token);
  assert.match(post.error ?? '', /VERIFY|לאמת/, JSON.stringify(post));
  const sv = await api('sendVerifyCode', {}, n.token);
  assert.notEqual(sv.launchMode, true, 'the verification mail is sent again for older accounts');
});

test('UI: in launch mode the verify card hands over to the composer (no code, no mail), and stays away after a reload', async () => {
  await helper('/__advance?days=-3'); // back inside the grace window for a fresh account
  const u = await reg('uinew');
  await api('updateProfile', { profile: { completed: true } }, u.token);
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    await p.goto(`${BASE}/#login`);
    await p.fill('#auth-email', u.email); await p.fill('#auth-pass', PASS); await p.click('button[type=submit]');
    await p.locator('.today-btn').first().waitFor();
    for (let pass = 0; pass < 2; pass++) {
      await p.waitForTimeout(900);
      for (let i = 0; i < 8; i++) { const b = p.locator('.welcome .link-btn, .tour-tip .link-btn').first(); if (!(await b.count())) break; await b.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(150); }
    }
    await p.goto(`${BASE}/#feed`);
    const m0 = (await mails()).length;
    await p.locator('.verify-card button').first().click(); // "send me a code"
    await p.locator('textarea').waitFor(); // answered launchMode: the composer replaces the card
    assert.equal(await p.locator('.verify-card').count(), 0);
    assert.equal((await mails()).length, m0, 'no verification mail');
    await p.fill('textarea', 'פוסט ראשון בימי ההשקה');
    await p.locator('button[type=submit].btn-primary').first().click();
    let ok = false;
    for (let i = 0; i < 10 && !ok; i++) { await p.waitForTimeout(400); ok = JSON.stringify(await api('feed', {}, u.token)).includes('פוסט ראשון בימי ההשקה'); }
    assert.ok(ok, 'the post went through without verification');
    await p.reload(); await p.locator('textarea').waitFor();
    assert.equal(await p.locator('.verify-card').count(), 0, 'the card does not come back after a reload');
  } finally { await browser.close(); }
});

test('terms: an account without consent sees the consent screen, accepts, and the acceptance is recorded', async () => {
  const email = `consent${stamp}@example.com`;
  const r = await api('register', { name: 'נועה', email, password: PASS });
  assert.ok(r.token, 'registered without terms: ' + JSON.stringify(r));
  assert.equal(r.user.termsVersion, '', 'no consent yet');
  assert.ok(r.user.termsCurrent, 'server says which version is current');
  const bad = await api('acceptTerms', { version: r.user.termsCurrent, items: ['terms'] }, r.token);
  assert.ok(bad.error, 'all items are required');
  const ok = await api('acceptTerms', { version: r.user.termsCurrent, items: ['terms', 'privacy', 'health', 'age'], ua: 'e2e' }, r.token);
  assert.equal(ok.user.termsVersion, r.user.termsCurrent, 'accepted: ' + JSON.stringify(ok));
  const reg = await api('register', { name: 'יעל', email: `consent2${stamp}@example.com`, password: PASS, terms: true });
  assert.equal(reg.user.termsVersion, reg.user.termsCurrent, 'sign-up with the checkbox counts as acceptance');
});
