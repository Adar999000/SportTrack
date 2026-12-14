// Targeted review of the 6.49 features (kudos limits, view-as-user, exercise library/timer/plates, progress photos privacy,
// partner, ready-made challenges, offline gym, first-load weight). Records PASS/FAIL to JSON like review43.mjs.
// Usage: E2E_BASE=… E2E_API=… SHOTS_DIR=team/qa/shots-1214 node tests/e2e/review49.mjs out.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const AXE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../node_modules/axe-core/axe.min.js'), 'utf8');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR ?? '';
const OUT = process.argv[2] ?? 'review49.json';
const PASS = 'password123', stamp = Date.now();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC', 'base64');
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const helper = (p) => fetch(API + p).then((r) => r.json());
const results = [];
const note = (id, area, ok, detail = '', shot = '') => { results.push({ id, area, ok, detail: String(detail).slice(0, 500), shot }); console.log(ok ? 'PASS' : 'FAIL', id, detail ? '- ' + String(detail).slice(0, 150) : ''); };
const browser = await chromium.launch();
const mkctx = async (o = {}) => {
  const ctx = await browser.newContext({ ...(o.desktop ? { viewport: { width: 1280, height: 800 } } : devices['iPhone 13']), deviceScaleFactor: 1, locale: o.lang === 'en' ? 'en-US' : 'he-IL', colorScheme: o.dark ? 'dark' : 'light', serviceWorkers: o.sw ? 'allow' : 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((l) => { try { if (!localStorage.getItem('mishmaat-lang')) localStorage.setItem('mishmaat-lang', l); } catch {} }, o.lang ?? 'he');
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  return p;
};
const shot = async (p, name) => { if (!SHOTS) return ''; const f = name + '.png'; await p.screenshot({ path: resolve(SHOTS, f) }).catch(() => {}); return f; };
async function dismiss(p) {
  for (let pass = 0; pass < 2; pass++) {
    await p.waitForTimeout(900);
    for (let i = 0; i < 8; i++) { const b = p.locator('.welcome .link-btn, .tour-tip .link-btn, .tour-layer .link-btn').first(); if (!(await b.count())) break; await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(120); }
  }
}
async function signIn(p, email) {
  await p.goto(`${BASE}/#login`);
  await p.fill('#auth-email', email); await p.fill('#auth-pass', PASS); await p.click('button[type=submit]');
  await p.locator('.today-btn').first().waitFor(); await dismiss(p);
}
async function axe(p) {
  await p.evaluate(AXE);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  return r.violations.map((v) => `${v.id}(${v.nodes.length})`);
}
const guard = async (id, area, fn) => { if (process.env.REV_ONLY && process.env.REV_ONLY !== id) return; try { await fn(); } catch (e) { note(id, area, false, 'script error: ' + e.message.split('\n').filter((l) => /intercepts|waiting for|locator|Timeout|expect/.test(l)).slice(0, 6).join(' | ')); } };
const mk = async (key, o = {}) => {
  const email = `${key}${stamp}@example.com`;
  const r = await api('register', { name: o.name ?? 'לבנה', email, password: PASS, terms: true, invite: o.invite ?? '' });
  if (!r.token) throw new Error('register ' + JSON.stringify(r));
  await api('updateProfile', { profile: { completed: true, gender: o.gender ?? 'female' } }, r.token);
  return { email, token: r.token, id: r.user.userId };
};
const verify = async (u) => {
  await api('sendVerifyCode', {}, u.token);
  const m = [...(await helper('/__mails'))].reverse().find((x) => JSON.stringify(x).includes(u.email) && /קוד אימות|\d{6}/.test(JSON.stringify(x)));
  await api('verifyEmail', { code: JSON.stringify(m).match(/\b(\d{6})\b/)[1] }, u.token);
};
const admin = await mk('first', { name: 'מנהל', gender: 'male' });
await helper('/__prop?name=VERIFY_POSTING&value=1');

// ---------------------------------------------------------------- A. kudos limits
await guard('A', 'kudos', async () => {
  const inviter = await mk('kinv');
  const code = (await api('myInvite', {}, inviter.token)).code;
  const giver = await mk('kgive', { invite: code });   // friends: the invitee and the inviter
  const stranger = await mk('kstr');
  await verify(giver);
  const rw0 = await api('rewards', {}, inviter.token);
  const lvl0 = JSON.stringify([rw0.rewards?.level, rw0.rewards?.xp]);
  const young = await api('giveKudos', { to: inviter.id, amount: 10 }, giver.token);
  note('A.age', 'kudos', /3 ימים/.test(young.error ?? ''), 'new account: ' + (young.error ?? 'allowed!'));
  const unv = await mk('kunv', { invite: code });
  await helper('/__advance?days=4');
  const unvRes = await api('giveKudos', { to: inviter.id, amount: 10 }, unv.token);
  note('A.verify', 'kudos', /לאמת/.test(unvRes.error ?? ''), 'unverified sender: ' + (unvRes.error ?? 'allowed!'));
  const st = await api('kudosState', {}, giver.token);
  note('A.state', 'kudos', st.canGive === true && st.allowance === 100 && st.left === 100, JSON.stringify({ canGive: st.canGive, allowance: st.allowance, left: st.left, reason: st.reason }));
  const a1 = await api('giveKudos', { to: inviter.id, amount: 60 }, giver.token);
  note('A.give60', 'kudos', a1.ok && a1.left === 40, JSON.stringify(a1));
  const a2 = await api('giveKudos', { to: inviter.id, amount: 50 }, giver.token);
  note('A.over', 'kudos', /נשארו לך רק 40/.test(a2.error ?? ''), a2.error ?? 'allowed over the limit!');
  note('A.zero', 'kudos', /סכום לא תקין/.test((await api('giveKudos', { to: inviter.id, amount: 0 }, giver.token)).error ?? '') && /סכום לא תקין/.test((await api('giveKudos', { to: inviter.id, amount: -5 }, giver.token)).error ?? '') && /סכום לא תקין/.test((await api('giveKudos', { to: inviter.id, amount: 1.5 }, giver.token)).error ?? '') && /סכום לא תקין/.test((await api('giveKudos', { to: inviter.id, amount: 101 }, giver.token)).error ?? ''), '0, -5, 1.5 and 101 are refused');
  note('A.self', 'kudos', /רק לחברים/.test((await api('giveKudos', { to: giver.id, amount: 5 }, giver.token)).error ?? ''), 'giving to yourself refused');
  note('A.stranger', 'kudos', /רק לחברים/.test((await api('giveKudos', { to: stranger.id, amount: 5 }, giver.token)).error ?? ''), 'a non-friend refused');
  const a3 = await api('giveKudos', { to: inviter.id, amount: 40 }, giver.token);
  note('A.exact', 'kudos', a3.ok && a3.left === 0, JSON.stringify(a3));
  const a4 = await api('giveKudos', { to: inviter.id, amount: 1 }, giver.token);
  note('A.exhausted', 'kudos', /נגמרה/.test(a4.error ?? ''), a4.error ?? 'allowed past 100!');
  const rw1 = await api('rewards', {}, inviter.token);
  const lvl1 = JSON.stringify([rw1.rewards?.level, rw1.rewards?.xp]);
  note('A.level', 'kudos', lvl0 === lvl1, `level/xp before ${lvl0} after ${lvl1} (kudos must not raise the level)`);
  const coins = (r) => r.rewards?.coins ?? r.rewards?.balance ?? r.coins ?? r.balance;
  note('A.receiver', 'kudos', Number(coins(rw1)) - Number(coins(rw0)) >= 100, `receiver coins ${coins(rw0)} → ${coins(rw1)}`);
  const gcoins = await api('rewards', {}, giver.token);
  note('A.sender', 'kudos', Number(coins(gcoins)) >= 0, `sender coins untouched: ${coins(gcoins)}`);
  // blocked pair
  const inv2 = await mk('kinv2'); const code2 = (await api('myInvite', {}, inv2.token)).code;
  const g2 = await mk('kg2', { invite: code2 }); await verify(g2); await helper('/__advance?days=4');
  await api('blockUser', { userId: g2.id, on: true }, inv2.token);
  note('A.blocked', 'kudos', /רק לחברים/.test((await api('giveKudos', { to: inv2.id, amount: 5 }, g2.token)).error ?? ''), 'blocked pair refused');
  // the month renews
  await helper('/__advance?days=20');
  const st2 = await api('kudosState', {}, giver.token);
  note('A.renew', 'kudos', st2.left === 100, `next month: left=${st2.left} month=${st2.month}`);
  // UI: kudos from the friends list / profile (smoke)
  const p = await mkctx();
  await signIn(p, giver.email);
  await p.goto(`${BASE}/#share`); await p.reload(); await p.waitForTimeout(1200); await dismiss(p);
  const share = await p.innerText('main');
  const hasKudos = /פירגון|פרגן|Kudos/i.test(share);
  note('A.ui', 'kudos', hasKudos, hasKudos ? 'friends list with a kudos action on #share' : 'no kudos action for a friend on #share: ' + share.replace(/\s+/g, ' ').slice(0, 120), await shot(p, 'kudos-friends'));
  await p.context().close();
});

// ---------------------------------------------------------------- B. admin view as a regular user
await guard('B', 'view-as', async () => {
  await api('setTwoFactor', { enabled: false, password: PASS }, admin.token);
  const p = await mkctx();
  await signIn(p, admin.email);
  await p.goto(`${BASE}/#admin`); await p.waitForTimeout(1500); await dismiss(p);
  const btn = p.locator('button:has-text("תצוגה כמשתמש רגיל")');
  note('B.button', 'view-as', (await btn.count()) === 1, 'admin screen has the view-as button', await shot(p, 'admin-viewas-button'));
  await btn.click(); await p.waitForLoadState('domcontentloaded'); await p.locator('#view-as-bar').waitFor(); await p.waitForTimeout(1200); await dismiss(p);
  note('B.bar', 'view-as', /תצוגה כמשתמש רגיל/.test(await p.innerText('#view-as-bar')), 'top bar shown', await shot(p, 'view-as-bar'));
  const menu = await p.evaluate(() => [...document.querySelectorAll('a[href="#admin"], .acct-item')].map((e) => e.textContent.trim()).join('|'));
  await p.goto(`${BASE}/#admin`); await p.waitForTimeout(1000);
  const adminVisible = (await p.locator('.admin-settings, .admin-analytics, .inbox-card').count()) > 0;
  note('B.hidden', 'view-as', !adminVisible, adminVisible ? 'admin cards still visible in view-as mode' : 'admin screen not shown while viewing as a user', await shot(p, 'view-as-admin-route'));
  const real = await api('adminSettings', {}, admin.token);
  note('B.server', 'view-as', !!real && !real.error, 'the server still treats the account as admin: ' + (real.error ?? 'ok'));
  const p2 = await p.context().newPage(); await p2.goto(`${BASE}/#week`); await p2.waitForTimeout(1500);
  note('B.tab', 'view-as', (await p2.locator('#view-as-bar').count()) === 0, 'a new tab is back in admin mode (sessionStorage)'); await p2.close();
  const pro = await api('plan', {}, admin.token);
  note('B.pro', 'view-as', pro.plan?.pro === true || pro.plan?.enabled === false, 'server plan for the admin unchanged: ' + JSON.stringify({ enabled: pro.plan?.enabled, pro: pro.plan?.pro }));
  await p.locator('#view-as-bar button').click(); await p.waitForLoadState('domcontentloaded'); await p.waitForTimeout(1200);
  note('B.exit', 'view-as', (await p.locator('#view-as-bar').count()) === 0 && /#admin/.test(p.url()), 'exit returns to #admin: ' + p.url());
  await p.context().close();
});

// ---------------------------------------------------------------- C. before/after photos never leave the device
await guard('C', 'photos', async () => {
  const u = await mk('photo');
  const p = await mkctx();
  const bodies = [];
  p.on('request', (r) => { if (r.method() !== 'GET') bodies.push((r.postData() ?? '').slice(0, 200000)); });
  await signIn(p, u.email);
  await p.goto(`${BASE}/#stats`); await p.locator('.prog-tabs').waitFor(); await dismiss(p);
  await p.locator('.prog-tabs button', { hasText: 'תמונות' }).click(); await p.waitForTimeout(500);
  const hint = await p.innerText('body');
  note('C.copy', 'photos', /במכשיר|מכשיר/.test(hint), 'the photos tab says they stay on the device');
  for (const d of ['2026-12-01', '2026-12-10']) {
    await p.fill('#pp-date', d);
    const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.locator('button:has-text("מהגלריה")').click()]);
    await ch.setFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
    await p.locator('.toast').filter({ hasText: 'נשמרה במכשיר' }).first().waitFor();
  }
  await p.waitForTimeout(3000);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  await p.waitForTimeout(2500);
  const leaked = bodies.filter((b) => /data:image|\/9j\/|iVBORw0KGgo/.test(b)).length;
  note('C.requests', 'photos', leaked === 0, `${bodies.length} write requests made, ${leaked} contain image data`);
  const docs = JSON.stringify(await api('getDocs', {}, u.token)), weeks = JSON.stringify(await api('getWeeks', {}, u.token));
  note('C.server', 'photos', !/data:image|\/9j\/|iVBORw0KGgo|pp:/.test(docs + weeks), 'no photo data in the server docs or weeks');
  // the JSON export must not carry the photos either
  await p.goto(`${BASE}/#prefs`); await p.waitForTimeout(700); await dismiss(p);
  await p.locator('button.chip:has-text("גיבוי")').click().catch(() => {});
  const dl = p.waitForEvent('download', { timeout: 6000 }).catch(() => null);
  await p.locator('button:has-text("ייצוא JSON")').first().click({ timeout: 4000 }).catch(() => {});
  const d = await dl;
  if (d) { const txt = readFileSync(await d.path(), 'utf8'); note('C.export', 'photos', !/data:image|\/9j\/|iVBORw0KGgo/.test(txt), `JSON export ${Math.round(txt.length / 1024)} KB, no embedded photos`); }
  else note('C.export', 'photos', false, 'JSON export download did not start');
  await p.context().close();
});

// ---------------------------------------------------------------- D. gym: library filters, timer, plates, templates, offline
await guard('D', 'gym', async () => {
  const u = await mk('gymmer');
  const p = await mkctx({ sw: true });
  await signIn(p, u.email);
  await p.goto(`${BASE}/#gym`); await p.waitForTimeout(800); await dismiss(p);
  note('D.templates', 'gym', (await p.locator('.gym-tpl').count()) >= 6, `${await p.locator('.gym-tpl').count()} templates (home + gym tabs)`, await shot(p, 'gym-home'));
  const tabs = await p.locator('button:has-text("בבית"), button:has-text("חדר כושר")').count();
  note('D.location', 'gym', tabs >= 2, 'location filter buttons present');
  await p.click('button:has-text("בבית")').catch(() => {}); await p.waitForTimeout(400);
  const homeTpl = await p.locator('.gym-tpl').allInnerTexts();
  note('D.hometemplates', 'gym', homeTpl.length > 0, homeTpl.map((s) => s.split('\n')[0]).join(' | '));
  // start a workout, open the exercise picker and filter
  await p.click('button:has-text("התחלת אימון")'); await p.waitForTimeout(700);
  const chips = await p.locator('.chip').allInnerTexts();
  note('D.filters', 'gym', ['חזה', 'גב', 'רגליים'].every((m) => chips.some((c) => c.includes(m))), 'muscle chips: ' + chips.slice(0, 9).join(','));
  const items0 = await p.locator('.ex-pick-item').count();
  await p.locator('.chip', { hasText: 'חזה' }).first().click(); await p.waitForTimeout(300);
  const itemsChest = await p.locator('.ex-pick-item').count();
  note('D.filter.muscle', 'gym', itemsChest > 0 && itemsChest < items0, `all=${items0} chest=${itemsChest}`);
  await p.locator('input[aria-label="חיפוש תרגיל"], input.input').first().fill('סקוואט').catch(() => {}); await p.waitForTimeout(300);
  note('D.search', 'gym', (await p.locator('.ex-pick-item').count()) >= 1, 'search "סקוואט" finds results');
  await p.locator('.ex-pick-item').first().click(); await p.waitForTimeout(900);
  const imgs = await p.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /exercises\//.test(i.src)).map((i) => ({ src: i.src.split('/exercises/')[1], ok: i.complete && i.naturalWidth > 0 })));
  note('D.images', 'gym', imgs.length > 0 && imgs.every((i) => i.ok), JSON.stringify(imgs.slice(0, 4)), await shot(p, 'gym-exercise'));
  // offline: the service worker has installed; reload offline and look at exercise images and the timer
  await p.evaluate(() => navigator.serviceWorker?.ready).catch(() => {});
  await p.waitForTimeout(1500);
  const swReady = await p.evaluate(async () => { try { return !!(await navigator.serviceWorker.getRegistration()); } catch { return false; } });
  note('D.sw', 'gym', swReady, 'service worker registered in the production build');
  await p.context().setOffline(true);
  await p.reload().catch(() => {}); await p.waitForTimeout(1500);
  const offlineLoaded = (await p.locator('.today-btn, .gym-tpl, h2, .gym-ex-head, .card').count()) > 0;
  const offImg = await p.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /exercises\//.test(i.src)).map((i) => i.complete && i.naturalWidth > 0));
  note('D.offline.reload', 'gym', offlineLoaded && offImg.length > 0 && offImg.every(Boolean), `offline reload ok=${offlineLoaded}; exercise photos visible offline: ${JSON.stringify(offImg)}`, await shot(p, 'gym-offline-reload'));
  await dismiss(p);
  await p.context().setOffline(false);
  await p.context().close();
});

// D2: tools offline (a fresh visit so no workout is open)
await guard('D2', 'gym', async () => {
  const u = await mk('tooler');
  const p = await mkctx({ sw: true });
  await signIn(p, u.email);
  await p.goto(`${BASE}/#gym`); await p.reload(); await dismiss(p); await p.waitForTimeout(3500);
  await p.context().setOffline(true);
  await p.reload().catch(() => {}); await p.waitForTimeout(1500); await dismiss(p);
  const tool = p.locator('.gym-tool').first();
  if (!(await tool.count())) { note('D2.timer', 'gym', false, 'no timer tool offline', await shot(p, 'gym-tools-offline')); }
  else {
    await tool.click(); await p.waitForTimeout(500);
    const modes = await p.locator('.backdrop button[aria-pressed]').allInnerTexts();
    await p.locator('.backdrop button:has-text("התחלה")').first().click(); await p.waitForTimeout(3200);
    const run = await p.locator('.it-run').innerText().catch(() => '');
    note('D2.timer', 'gym', /\d/.test(run), `offline timer, modes ${modes.join('/')}: ` + run.replace(/\s+/g, ' ').slice(0, 70), await shot(p, 'gym-timer-offline'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.reload().catch(() => {}); await p.waitForTimeout(1200);
    await p.locator('.gym-tool').nth(1).click(); await p.waitForTimeout(400);
    await p.fill('#pc-kg', '100'); await p.waitForTimeout(300);
    const plates = await p.locator('.pc-out').innerText();
    note('D2.plates', 'gym', /\d/.test(plates), '100 kg offline: ' + plates.replace(/\s+/g, ' ').slice(0, 90), await shot(p, 'gym-plates-offline'));
  }
  await p.context().setOffline(false);
  await p.context().close();
});

// ---------------------------------------------------------------- E. food: water, quick add, saved meals, macros
await guard('E', 'food', async () => {
  const u = await mk('foodie');
  const p = await mkctx();
  await signIn(p, u.email);
  await p.goto(`${BASE}/#food`); await p.waitForTimeout(800); await dismiss(p);
  const water0 = await p.locator('.water-add').count();
  await p.locator('.water-add').click(); await p.locator('.water-add').click(); await p.waitForTimeout(400);
  const wtxt = await p.locator('h2:has-text("מים")').locator('xpath=ancestor::section[1]').innerText().catch(() => '');
  note('E.water', 'food', water0 === 1 && /2/.test(wtxt), 'two glasses added: ' + wtxt.replace(/\s+/g, ' ').slice(0, 90), await shot(p, 'food-water'));
  await p.reload(); await p.waitForTimeout(900); await dismiss(p);
  const wtxt2 = await p.locator('h2:has-text("מים")').locator('xpath=ancestor::section[1]').innerText().catch(() => '');
  note('E.water.persist', 'food', /2/.test(wtxt2), 'water survives a reload: ' + wtxt2.replace(/\s+/g, ' ').slice(0, 70));
  // targets, then a free-text meal
  await p.fill('#np-age', '30'); await p.fill('#np-h', '165'); await p.fill('#np-w', '65'); await p.click('button:has-text("שמירה")'); await p.waitForTimeout(600);
  await p.locator('.food-act:has-text("כתיבה חופשית")').click(); await p.waitForTimeout(500);
  await p.locator('textarea').first().fill('חזה עוף 150 גרם ואורז 100 גרם'); await p.locator('.backdrop button:has-text("חישוב")').click();
  await p.waitForTimeout(1200);
  const toast = (await p.locator('.toast').allInnerTexts().catch(() => [])).join(' | ');
  const sheet = (await p.locator('.backdrop').innerText().catch(() => '')) + ' ' + (await p.innerText('main'));
  note('E.freetext', 'food', /\d{2,} ?קק"ל|\d{3}/.test(sheet.replace(/0 קק"ל/g, '')) || toast.length > 0, 'free text result (mock AI answers with canned text): toast="' + toast.slice(0, 80) + '" ' + sheet.replace(/\s+/g, ' ').slice(0, 80), await shot(p, 'food-freetext'));
  await p.close();
});

// ---------------------------------------------------------------- F. partner + ready-made challenges
await guard('F', 'community', async () => {
  const a = await mk('pa'); const code = (await api('myInvite', {}, a.token)).code;
  const b = await mk('pb', { invite: code });
  const c = await mk('pc');
  const r1 = await api('partnerRequest', { to: c.id }, a.token);
  note('F.partner.stranger', 'community', /רק מבין החברים/.test(r1.error ?? ''), r1.error ?? 'a non-friend can be a partner!');
  const r2 = await api('partnerRequest', { to: b.id }, a.token);
  note('F.partner.request', 'community', !r2.error, JSON.stringify(r2).slice(0, 100));
  const st = await api('partnerState', {}, b.token);
  const r3 = await api('partnerRespond', { accept: true, id: st.incoming?.id ?? st.request?.id ?? st.pending?.id, from: a.id }, b.token);
  const st2 = await api('partnerState', {}, a.token);
  note('F.partner.accept', 'community', !r3.error && JSON.stringify(st2).includes(b.id), (r3.error ?? '') + ' ' + JSON.stringify(st2).slice(0, 110));
  // second partner not allowed while one is active
  const d = await mk('pd', { invite: code });
  const r4 = await api('partnerRequest', { to: d.id }, a.token);
  note('F.partner.one', 'community', !!r4.error, 'a second partner: ' + (r4.error ?? 'allowed'));
  const nudge = await api('partnerNudge', {}, a.token);
  const nudge2 = await api('partnerNudge', {}, a.token);
  note('F.partner.nudge', 'community', !nudge.error && !!nudge2.error, `first nudge: ${nudge.error ?? 'ok'}; second the same day: ${nudge2.error ?? 'allowed (no limit)'}`);
  // block ends the partnership?
  await api('blockUser', { userId: b.id, on: true }, a.token);
  const nudgeB = await api('partnerNudge', {}, b.token);
  note('F.partner.blockednudge', 'community', !!nudgeB.error, 'the blocked user nudging the blocker: ' + (nudgeB.error ?? 'ALLOWED'));
  const st3 = await api('partnerState', {}, a.token);
  note('F.partner.block', 'community', st3.status !== 'active', 'after blocking the partner: ' + JSON.stringify(st3).slice(0, 110));
  // ready-made challenge from the UI
  const p = await mkctx();
  await signIn(p, c.email);
  await p.goto(`${BASE}/#duels`); await p.reload(); await dismiss(p); await p.waitForTimeout(600);
  const tpl = p.locator('.template-btn').first();
  note('F.templates', 'community', (await p.locator('.template-btn').count()) >= 5, `${await p.locator('.template-btn').count()} ready-made challenges`, await shot(p, 'duels-templates'));
  await tpl.click(); await p.waitForTimeout(800);
  const ver = await p.innerText('body');
  await p.screenshot({ path: SHOTS ? resolve(SHOTS, 'duels-template-open.png') : undefined }).catch(() => {});
  note('F.template.open', 'community', /צ'?ק|check|התחל|הצטרפ|צור|יצירה/i.test(ver), 'after tapping a ready-made challenge: ' + ver.replace(/\s+/g, ' ').slice(0, 120));
  await p.context().close();
});

// ---------------------------------------------------------------- G. first-load weight
await guard('G', 'performance', async () => {
  for (const [name, hash, signed] of [['landing', '', false], ['today', '#week', true]]) {
    const u = signed ? await mk('perf' + name) : null;
    const p = await mkctx();
    const sizes = { js: 0, css: 0, img: 0, font: 0, other: 0, n: 0 };
    const sw = [];
    p.on('response', async (r) => { try { const len = (await r.body().catch(() => Buffer.alloc(0))).length; const t = r.request().resourceType(); sizes.n++; if (/script/.test(t)) { sizes.js += len; sw.push([r.url().split('/').pop(), len]); } else if (t === 'stylesheet') sizes.css += len; else if (t === 'image') sizes.img += len; else if (t === 'font') sizes.font += len; else sizes.other += len; } catch {} });
    if (signed) { await signIn(p, u.email); const t0 = Date.now(); await p.reload(); await p.locator('.today-btn').first().waitFor(); sizes.reloadMs = Date.now() - t0; }
    else { const t0 = Date.now(); await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor(); sizes.loadMs = Date.now() - t0; }
    await p.waitForTimeout(2500);
    const kb = (n) => Math.round(n / 1024);
    const top = sw.sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, l]) => `${n} ${kb(l)}KB`).join(', ');
    note(`G.weight.${name}`, 'performance', sizes.js < 700 * 1024, `JS ${kb(sizes.js)} KB, CSS ${kb(sizes.css)} KB, images ${kb(sizes.img)} KB, ${sizes.n} requests; biggest: ${top}; ${sizes.loadMs ?? sizes.reloadMs} ms to content (local server, uncompressed)`);
    await p.context().close();
  }
});

// ---------------------------------------------------------------- H. axe on the new sheets and screens (he/en x light/dark x 390/1280)
await guard('H', 'a11y', async () => {
  const inv = await mk('hinv'); const code = (await api('myInvite', {}, inv.token)).code;
  const u = await mk('hacc', { invite: code });
  for (const [lang, dark, desktop] of [['he', false, false], ['he', true, false], ['en', false, false], ['en', true, true], ['he', false, true]]) {
    const p = await mkctx({ lang, dark, desktop });
    const tag = `${lang}${dark ? '.dark' : ''}${desktop ? '.1280' : '.390'}`;
    await signIn(p, u.email);
    const bad = [];
    const check = async (label) => { const v = await axe(p); if (v.length) bad.push(`${label}: ${v.join(',')}`); };
    await p.goto(`${BASE}/#gym`); await p.reload(); await dismiss(p); await p.waitForTimeout(500); await check('gym');
    await p.locator('.gym-tool').first().click(); await p.waitForTimeout(500); await check('timer');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.reload(); await dismiss(p);
    await p.locator('.gym-tool').nth(1).click(); await p.waitForTimeout(500); await check('plates');
    await p.reload(); await dismiss(p);
    await p.locator('button.btn-lg').first().click(); await p.waitForTimeout(900); await check('exercise-picker');
    await p.goto(`${BASE}/#food`); await p.reload(); await dismiss(p); await p.waitForTimeout(500); await check('food');
    await p.goto(`${BASE}/#share`); await p.reload(); await dismiss(p); await p.waitForTimeout(900); await check('friends');
    await p.goto(`${BASE}/#duels`); await p.reload(); await dismiss(p); await p.waitForTimeout(700); await check('challenges');
    note(`H.axe.${tag}`, 'a11y', bad.length === 0, bad.join(' ; '), bad.length ? await shot(p, `axe-${tag}`) : '');
    await p.context().close();
  }
});

await browser.close();
writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log(`\n${results.filter((r) => r.ok).length} pass, ${results.filter((r) => !r.ok).length} fail`);
