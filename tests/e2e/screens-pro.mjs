// Screenshot pack of the journey with Pro ON (mock with PRO_ENABLED=1 switched on after the first accounts exist).
// 390x844, Hebrew. Usage: npm run screens:pro  →  team/screens/pro/*.jpg + README.md. On demand, not CI.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../team/screens/pro');
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/\.(jpg|png)$/.test(f)) unlinkSync(resolve(OUT, f));

const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const helper = (path) => fetch(API + path).then((r) => r.json());
const PASS = 'password123', stamp = Date.now();
const DAY = 864e5;
const list = [];
let n = 0;
const browser = await chromium.launch();

const mk = async (offsetDays = 0) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL', serviceWorkers: 'block', reducedMotion: 'reduce' });
  if (offsetDays) await ctx.clock.setFixedTime(new Date(Date.now() + offsetDays * DAY)); // the device clock follows the mock backend's
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  return p;
};
async function shot(p, name, caption, opts = {}) {
  await p.waitForTimeout(opts.wait ?? 700);
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
  if (opts.full) await p.addStyleTag({ content: '.tabbar, nav.tabs, .fab, .a11y-btn, .a11y-hide { position: absolute !important; }' }).catch(() => {});
  await p.screenshot({ path: resolve(OUT, file), type: 'jpeg', quality: 82, fullPage: !!opts.full });
  list.push([file, caption]);
}
async function dismiss(p) {
  for (let pass = 0; pass < 2; pass++) {
    await p.waitForTimeout(900);
    for (let i = 0; i < 8; i++) {
      const b = p.locator('.welcome .link-btn, .tour-tip .link-btn').first();
      if (!(await b.count())) break;
      await b.click({ timeout: 1500 }).catch(() => {});
      await p.waitForTimeout(120);
    }
  }
}
async function signIn(p, email, code) {
  await p.goto(`${BASE}/#login`);
  await p.fill('#auth-email', email); await p.fill('#auth-pass', PASS); await p.click('button[type=submit]');
  if (code) { await p.locator('#login-code').waitFor(); await p.fill('#login-code', await code()); await p.click('button[type=submit]'); }
  await p.locator('.today-btn, .admin-settings, h1').first().waitFor();
  await dismiss(p);
}
const adminCode = async () => {
  const m = [...(await helper('/__mails'))].reverse().find((x) => JSON.stringify(x).includes('קוד כניסה'));
  return JSON.stringify(m).match(/\b(\d{6})\b/)[1];
};

// ---- accounts that exist BEFORE Pro goes live (the admin and a long-time user), then Pro ON, then a brand-new user
const admin = { email: `padmin${stamp}@example.com` };
const vet = { email: `pvet${stamp}@example.com` };
const a = await api('register', { name: 'מנהל', email: admin.email, password: PASS, terms: true });
const v = await api('register', { name: 'ותיקה', email: vet.email, password: PASS, terms: true });
await api('updateProfile', { profile: { completed: true, gender: 'female' } }, v.token);
await api('updateProfile', { profile: { completed: true } }, a.token);
await api('setTwoFactor', { enabled: false, password: PASS }, a.token);
await helper('/__prop?name=VERIFY_POSTING&value=1');
await helper('/__prop?name=PRO_ENABLED&value=1');
await api('plan', {}, a.token); // starts the launch clock
await new Promise((r) => setTimeout(r, 40));
const o = await api('register', { name: 'עומר', email: `pomer${stamp}@example.com`, password: PASS, terms: true });
await api('createPost', { text: 'שלום מכולם', visibility: 'all' }, a.token);

// ---- a new user, free plan
let p = await mk();
await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor();
await shot(p, 'landing', 'Landing with Pro on (top)');
await shot(p, 'landing-full', 'Landing with Pro on (the whole page, look for the pricing/Pro section)', { full: true, wait: 1200 });
await p.goto(`${BASE}/#signup`); await p.locator('#reg-name').waitFor();
await p.fill('#reg-name', 'דנה'); await p.fill('#auth-email', `pdana${stamp}@example.com`); await p.fill('#auth-pass', PASS); await p.check('#reg-terms');
await p.click('button[type=submit]'); await p.locator('button:has-text("שמור והמשך")').waitFor();
await shot(p, 'onboarding', 'Onboarding');
await p.click('.goal-chip:has-text("אישה")'); await p.click('button:has-text("שמור והמשך")'); await p.locator('.today-btn').first().waitFor();
await p.waitForTimeout(1200);
await dismiss(p);
await shot(p, 'today-free', 'Today on the free plan');
const dana = (await api('login', { email: `pdana${stamp}@example.com`, password: PASS })).token;
await p.goto(`${BASE}/#profile`); await dismiss(p);
await shot(p, 'me-free', '"Me" tab on the free plan (Pro row)', { full: true });
await p.goto(`${BASE}/#pro`); await p.locator('.pro-table').waitFor();
await shot(p, 'pro-page', '#pro for a free user: trial button, prices, plan table', { full: true });
// tracker limit
await api('putDocs', { docs: [1, 2].map((i) => ({ id: `t:trk${i}:def`, updatedAt: Date.now() + i, data: { id: `trk${i}`, name: `מעקב ${i}`, icon: '📋', mode: 'week', rows: [{ id: 'r1', label: 'שורה', type: 'check' }], cols: [], createdAt: Date.now() + i } })) }, dana);
await p.goto(`${BASE}/#week`); await p.reload(); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
await p.locator('.chip-add').click(); await p.locator('.pro-lock').waitFor();
await shot(p, 'limit-trackers', 'Third tracker: the upgrade line instead of the editor');
await p.locator('.pro-lock button:has-text("לא תודה")').click().catch(() => {});
// AI limit
for (let i = 0; i < 12; i++) { const r = await api('chat', { messages: [{ role: 'user', content: 'שלום' }] }, dana); if (r.error) break; }
await p.goto(`${BASE}/#chat`); await p.locator('#chat-input-me').fill('עוד שאלה'); await p.locator('.send-btn').click();
await p.waitForFunction(() => /הגעת ל-\d+ הודעות היום/.test(document.body.innerText)).catch(() => {});
await shot(p, 'limit-ai', 'AI daily limit reached: options and the Pro link');
// trial
await p.goto(`${BASE}/#pro`); await p.locator('button:has-text("נסו 14 ימים בחינם")').click(); await p.locator('.pro-state').waitFor();
await shot(p, 'pro-page-trial', '#pro after starting the 14-day trial (plan state card)', { full: true });
await p.goto(`${BASE}/#week`); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
await shot(p, 'today-trial', 'Today with the trial banner');
await p.goto(`${BASE}/#report`); await p.waitForTimeout(800);
await shot(p, 'report', '#report (monthly report, Pro)', { full: true });
await p.goto(`${BASE}/#stats`); await dismiss(p);
await shot(p, 'progress-pro', 'Progress with Pro on', { full: true });
await p.goto(`${BASE}/#prefs`); await dismiss(p);
await shot(p, 'settings-pro', 'Settings with the plan row', { full: true });
await p.context().close();

// ---- the long-time user: launch gift, and its reminder a week before the end
p = await mk();
await signIn(p, vet.email);
await shot(p, 'today-gift', 'Today for an existing user: "Pro as a gift, N days left"');
await p.goto(`${BASE}/#pro`); await p.locator('.pro-table').waitFor();
await shot(p, 'pro-page-gift', '#pro for a user with the launch gift', { full: true });
await p.context().close();
await helper('/__advance?days=23');
p = await mk(23);
await signIn(p, vet.email); await p.waitForTimeout(1500);
await shot(p, 'today-gift-reminder', 'Day 23 of the gift: the "7 days left" reminder card');
await p.context().close();
await helper('/__advance?days=-23');

// ---- launch mode: a new account in its first 48 hours
await helper('/__prop?name=LAUNCH_MODE&value=1');
const ln = { email: `plaunch${stamp}@example.com` };
const l = await api('register', { name: 'חדשה', email: ln.email, password: PASS, terms: true });
await api('updateProfile', { profile: { completed: true } }, l.token);
p = await mk();
await signIn(p, ln.email);
await p.goto(`${BASE}/#feed`); await p.locator('.verify-card').waitFor().catch(() => {});
await shot(p, 'launch-verify-card', 'Launch mode, new account: the verify card on the feed');
await p.locator('.verify-card button').first().click().catch(() => {});
await p.locator('textarea').waitFor().catch(() => {});
await shot(p, 'launch-composer', 'Launch mode: after "send code" the composer opens (no mail, a short toast)');
await p.context().close();

// ---- admin: the Pro card and the launch switch
p = await mk();
await signIn(p, admin.email);
await p.goto(`${BASE}/#admin`); await p.waitForTimeout(1200); await dismiss(p); await p.waitForTimeout(600);
await shot(p, 'admin-top', 'Admin screen (top)');
await shot(p, 'admin-full', 'Admin screen: the Pro card and the rest (full page)', { full: true, wait: 800 });
await p.locator('.admin-settings summary').first().click().catch(() => {});
await p.waitForTimeout(500);
await p.locator('#launch-mode').scrollIntoViewIfNeeded().catch(() => {});
await shot(p, 'admin-launch-switch', 'Admin site settings: the launch-mode switch');
await p.context().close();

await browser.close();
const md = ['# New-user journey with Pro ON', '', `Generated by \`npm run screens:pro\` (390×844, Hebrew, mock backend with PRO_ENABLED=1, ${new Date().toISOString().slice(0, 10)}). Open in order.`, '', ...list.map(([f, c]) => `- \`${f}\`: ${c}`), ''].join('\n');
writeFileSync(resolve(OUT, 'README.md'), md);
console.log(`${list.length} screenshots in team/screens/pro/`);
