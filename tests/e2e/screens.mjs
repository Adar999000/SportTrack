// Screenshot pack of the whole new-user journey at 390x844 (iPhone 13 viewport), for review. Not part of CI.
// Usage: npm run screens   → team/screens/*.jpg + team/screens/README.md
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../team/screens');
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (/\.(jpg|png)$/.test(f)) unlinkSync(resolve(OUT, f));

const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const PASS = 'password123', stamp = Date.now();
const list = [];
let n = 0;

const browser = await chromium.launch();
const mk = async (lang, scheme = 'light') => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang === 'he' ? 'he-IL' : 'en-US', colorScheme: scheme, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((l) => { try { localStorage.setItem('mishmaat-lang', l); } catch {} }, lang);
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  return p;
};
async function shot(p, name, caption, opts = {}) {
  await p.waitForTimeout(opts.wait ?? 700);
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`;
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

// seed: the team's community (another member's story, post and challenge) so the feed is not empty
await api('register', { name: 'מנהל', email: `scadmin${stamp}@example.com`, password: PASS, terms: true });
const o = await api('register', { name: 'עומר', email: `scomer${stamp}@example.com`, password: PASS, terms: true });

// ---- signed out (Hebrew)
let p = await mk('he');
await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor();
await shot(p, 'landing-top', 'Landing: hero (Hebrew)');
await shot(p, 'landing-full', 'Landing: the whole page', { full: true, wait: 1200 });
await p.goto(`${BASE}/#signup`); await p.locator('#reg-name').waitFor();
await shot(p, 'signup', 'Sign-up form');
await p.fill('#reg-name', 'דנה'); await p.fill('#auth-email', `dana${stamp}@example.com`); await p.fill('#auth-pass', PASS);
await p.click('button[type=submit]'); await p.locator('.form-error:not([hidden]), #reg-terms-err:not([hidden])').first().waitFor().catch(() => {});
await shot(p, 'signup-consent-error', 'Sign-up without the terms checkbox: the error next to it');
await p.check('#reg-terms'); await p.click('button[type=submit]');
await p.locator('button:has-text("שמור והמשך")').waitFor();
await shot(p, 'onboarding', 'Onboarding: name, gender, goals (everything optional)');
await p.click('.goal-chip:has-text("אישה")'); await p.click('.goal-chip:has-text("לשפר כושר")');
await shot(p, 'onboarding-filled', 'Onboarding with a choice made');
await p.click('button:has-text("שמור והמשך")'); await p.locator('.today-btn').first().waitFor();
await p.waitForTimeout(1200);
await shot(p, 'welcome', 'First launch: the welcome dialog');
await dismiss(p);
await shot(p, 'today-empty', 'Today on day 0: quest card below the Today panel');
await p.locator('.today-btn:not(.today-sport)').first().click();
await p.locator('.today-btn:not(.today-sport)').nth(1).click();
await shot(p, 'today-marked', 'Today after two meals marked');
await p.goto(`${BASE}/#week`); await dismiss(p);
await shot(p, 'week-full', 'Today / weekly table, full page', { full: true });
await p.goto(`${BASE}/#workout`); await dismiss(p);
await shot(p, 'workout', 'Workouts / GPS start');
await p.goto(`${BASE}/#feed`); await dismiss(p);
await shot(p, 'feed', 'Community: feed with the official team posts');
await p.goto(`${BASE}/#duels`); await dismiss(p);
await shot(p, 'challenges', 'Community: challenges');
await p.goto(`${BASE}/#rewards`); await dismiss(p);
await shot(p, 'store', 'Store / rewards');
await p.goto(`${BASE}/#profile`); await dismiss(p);
await shot(p, 'me', '"Me" tab: profile, invite, sections');
await p.goto(`${BASE}/#stats`); await dismiss(p);
await shot(p, 'progress', 'Progress / stats');
await p.goto(`${BASE}/#prefs`); await dismiss(p);
await shot(p, 'settings', 'Settings', { full: true });
await p.context().close();

// ---- English + dark samples
p = await mk('en');
await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor();
await shot(p, 'landing-en', 'Landing in English');
await p.goto(`${BASE}/#signup`); await p.locator('#reg-name').waitFor();
await shot(p, 'signup-en', 'Sign-up in English');
await p.context().close();
p = await mk('he', 'dark');
await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor();
await shot(p, 'landing-dark', 'Landing in dark mode');
await p.context().close();

await browser.close();
const md = ['# New-user journey screenshots', '', `Generated by \`npm run screens\` (390×844, iPhone 13 viewport, mock backend, ${new Date().toISOString().slice(0, 10)}). Open the files in order.`, '', ...list.map(([f, c]) => `- \`${f}\`: ${c}`), ''].join('\n');
writeFileSync(resolve(OUT, 'README.md'), md);
console.log(`${list.length} screenshots in team/screens/`);
