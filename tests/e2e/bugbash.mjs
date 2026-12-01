// Bug-bash sweep (not part of `npm run e2e`): visits every screen at 390 and 1280 px, light/dark, he/en, male/female
// and records page errors, failed requests, horizontal overflow, broken images, untranslated Hebrew in English mode
// and axe WCAG 2.x A/AA (+2.2 AA target size) violations. Usage: E2E_BASE=… E2E_API=… node tests/e2e/bugbash.mjs out.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const AXE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../node_modules/axe-core/axe.min.js'), 'utf8');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const OUT = process.argv[2] ?? 'bugbash.json';
const SHOTS = process.env.SHOTS_DIR ?? '';
const shotted = new Set();
const BRANDS = /^(konjo|pro|gps|gpx|ai|spotify|strava|paddle|google|apple|github|whatsapp|instagram|email|csv|json|word|docx|ok|vs|km|kg|min|pdf|webp|iphone|android|safari|chrome|ios|v|x|xl)$/i;
const PASS = 'password123', stamp = Date.now();
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const mails = async () => (await fetch(API + '/__mails')).json();

const SIGNED_OUT = ['', '#login', '#signup', '#terms', '#privacy', '#accessibility', '#about', '#story', '#copyright'];
const SIGNED_IN = ['#week', '#history', '#stats', '#prefs', '#profile', '#profile-edit', '#feed', '#events', '#duels', '#workout', '#music', '#goals', '#rewards', '#chat', '#share', '#report', '#food', '#gym', '#plans', '#pro', '#chat-all'];
const ADMIN_ONLY = ['#admin'];

const users = {};
async function mkUser(key, gender, admin = false) {
  const email = `${key}${stamp}@example.com`;
  const r = await api('register', { name: gender === 'female' ? 'לבנה' : 'גלעד', email, password: PASS, terms: true });
  if (!r.token) throw new Error('register ' + JSON.stringify(r));
  await api('updateProfile', { profile: { completed: true, gender, goals: ['fit', 'eat'] } }, r.token);
  users[key] = { email, token: r.token, gender, admin };
  return users[key];
}
async function seed() {
  await mkUser('admin', 'male', true);
  await mkUser('f', 'female'); await mkUser('m', 'male');
  const o = await mkUser('omer', 'male');
  await api('sendVerifyCode', {}, o.token);
  const code = JSON.stringify([...(await mails())].reverse().find((x) => JSON.stringify(x).includes(o.email))).match(/\b(\d{6})\b/)[1];
  await api('verifyEmail', { code }, o.token);
  await api('createPost', { kind: 'story', visibility: 'all', text: 'ריצת בוקר', data: { tpl: 'workout', bg: 'lime', type: 'run', distanceM: 5200, durationS: 1680, name: 'ריצה בפארק', route: [[10, 80], [30, 40], [60, 55], [90, 15]] } }, o.token);
  await api('createPost', { text: 'שלום מכולם! התחלתי היום', visibility: 'all' }, o.token);
  await api('createDuel', { metric: 'workouts', days: 7, title: 'אתגר בדיקה' }, o.token);
  for (const k of ['f', 'm']) {
    const today = new Date(); const sun = new Date(today); sun.setDate(today.getDate() - today.getDay());
    const sunday = sun.toISOString().slice(0, 10);
    const days = Array.from({ length: 7 }, (_, i) => ({ breakfast: i < 3 ? 'V' : null, lunch: i < 2 ? 'X' : null, dinner: null, sport: { status: i === 1 ? 'V' : null, label: i === 1 ? 'ריצה' : '', countsAsWorkout: i === 1 } }));
    await api('putWeeks', { weeks: [{ sundayDate: sunday, updatedAt: Date.now(), data: { sundayDate: sunday, startWeight: 72, days }, summary: { startWeight: 72, workouts: 1, mealsPct: 30 } }] }, users[k].token);
  }
}

const findings = [];
const add = (combo, route, kind, detail) => findings.push({ combo, route, kind, detail: String(detail).slice(0, 400) });

async function dismiss(p) {
  for (let pass = 0; pass < 2; pass++) {
    await p.waitForTimeout(800);
    for (let i = 0; i < 8; i++) {
      const b = p.locator('.welcome .link-btn, .tour-tip .link-btn').first();
      if (!(await b.count())) break;
      await b.click({ timeout: 1500 }).catch(() => {});
      await p.waitForTimeout(120);
    }
  }
}

async function snap(p, combo, route, kind) {
  if (!SHOTS || shotted.size >= 60) return;
  const key = route + '|' + kind;
  if (shotted.has(key)) return;
  shotted.add(key);
  const name = `${(route || 'landing').replace(/[^a-z0-9]+/gi, '') || 'landing'}-${kind.replace(/[^a-z0-9]+/gi, '_')}-${combo.replace(/[^a-z0-9]+/gi, '_')}.png`;
  await p.screenshot({ path: resolve(SHOTS, name) }).catch(() => {});
  findings.filter((x) => x.route === route && x.kind === kind && !x.shot).forEach((x) => { x.shot = name; });
}
async function check(p, combo, route, lang) {
  const url = `${BASE}/${route}`;
  await p.goto(url); await p.waitForTimeout(700); await dismiss(p); await p.waitForTimeout(300);
  const info = await p.evaluate(({ lang }) => {
    const vw = document.documentElement.clientWidth;
    const over = document.documentElement.scrollWidth > vw + 1
      ? [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > vw + 1 || r.left < -1) && !e.closest('.sr-only, [hidden], .tour-overlay, .a11y-panel') && getComputedStyle(e).position !== 'fixed'; }).slice(0, 3).map((e) => e.tagName + '.' + String(e.className).slice(0, 40)) : [];
    const broken = [...document.querySelectorAll('img')].filter((i) => i.complete && i.naturalWidth === 0 && i.src && !i.closest('[hidden]')).map((i) => i.src.slice(-60));
    const text = document.body.innerText;
    const latin = lang === 'he' ? [...new Set((text.match(/\b[A-Za-z][A-Za-z'’-]{3,}\b/g) ?? []))].filter((w) => !/^(konjo|spotify|strava|paddle|google|apple|github|whatsapp|instagram|email|json|docx|word|iphone|android|safari|chrome|english|gmail|support|example|https?|www|com)$/i.test(w)).slice(0, 8) : [];
    const legacy = (text.match(/משמעת אישית|Personal Discipline|Mishmaat|משקל התחלתי|Starting weight|הקפא(ה|ת) רצף|streak freeze|freeze/gi) ?? []).slice(0, 4);
    const consent = /לפני שמתחילים|Before we start/.test(text);
    const heb = lang === 'en' ? (document.body.innerText.match(/[֐-׿][֐-׿ \'"-]{2,40}/g) ?? []).filter((s) => !/^(עברית)$/.test(s.trim())).slice(0, 5) : [];
    const empties = [...document.querySelectorAll('button, a[href]')].filter((e) => e.offsetParent && !(e.textContent || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('title') && !e.querySelector('img[alt]:not([alt=""])')).length;
    return { latin, legacy, consent, over, overflow: document.documentElement.scrollWidth > vw + 1, broken, heb, empties, title: document.title, h1: document.querySelectorAll('h1').length };
  }, { lang });
  if (info.overflow) add(combo, route, 'overflow-x', info.over.join(', ') || 'scrollWidth > viewport');
  if (info.broken.length) add(combo, route, 'broken-image', info.broken.join(', '));
  if (info.heb.length) add(combo, route, 'untranslated', info.heb.join(' | '));
  if (info.latin.length) add(combo, route, 'english-in-hebrew', info.latin.join(' | '));
  if (info.legacy.length) add(combo, route, 'legacy-text', [...new Set(info.legacy)].join(' | '));
  if (info.consent) add(combo, route, 'consent-gate', 'terms acceptance screen shown');
  if (info.empties) add(combo, route, 'unnamed-control', info.empties + ' buttons/links without name');
  const focusIssues = [];
  for (let i = 0; i < 14; i++) {
    await p.keyboard.press('Tab');
    const f = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none'); return { tag: e.tagName + '.' + String(e.className).slice(0, 30), ring, vis: r.width > 0 && r.height > 0, off: r.bottom < 0 || r.top > innerHeight + 2000, name: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20) }; });
    if (f && f.vis && !f.ring) focusIssues.push(f.tag + ' "' + f.name + '"');
  }
  if (focusIssues.length) add(combo, route, 'focus-not-visible', [...new Set(focusIssues)].slice(0, 4).join(' ; '));
  await p.evaluate(AXE);
  const res = await p.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  for (const v of res.violations) add(combo, route, 'axe:' + v.id, `${v.nodes.length}x ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`);
  for (const k of new Set(findings.filter((x) => x.combo === combo && x.route === route).map((x) => x.kind))) await snap(p, combo, route, k);
}

async function signIn(p, u) {
  await p.goto(`${BASE}/#login`);
  await p.fill('#auth-email', u.email); await p.fill('#auth-pass', PASS); await p.click('button[type=submit]');
  if (u.admin) { // two-step sign-in for the admin
    await p.locator('#login-code').waitFor();
    const m = [...(await mails())].reverse().find((x) => JSON.stringify(x).includes('קוד כניסה'));
    await p.fill('#login-code', JSON.stringify(m).match(/\b(\d{6})\b/)[1]); await p.click('button[type=submit]');
  }
  await p.locator('.today-btn').first().waitFor();
}

const browser = await chromium.launch();
await seed();
const vps = [['390', { width: 390, height: 844 }, true], ['1280', { width: 1280, height: 800 }, false]];
// E2E_QUICK=1: only 390 px light (he + en) for a fast re-check
for (const [vpName, vp, mobile] of vps.filter(() => true)) for (const scheme of ['light', 'dark']) for (const lang of ['he', 'en']) {
  if (process.env.E2E_QUICK && (vpName !== '390' || scheme !== 'light')) continue;
  // signed out
  {
    const combo = `${vpName}/${scheme}/${lang}/out`;
    const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, colorScheme: scheme, locale: lang === 'he' ? 'he-IL' : 'en-US', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript((l) => { try { localStorage.setItem('mishmaat-lang', l); } catch {} }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => add(combo, p.url().split('/').pop(), 'pageerror', e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Service Worker|Failed to load resource: the server responded with a status of 4/.test(m.text())) add(combo, p.url().split('/').pop(), 'console-error', m.text()); });
    for (const r of SIGNED_OUT) await check(p, combo, r, lang).catch((e) => add(combo, r, 'script-fail', e.message));
    await ctx.close();
  }
  for (const key of ['f', 'admin']) {
    const u = users[key];
    const combo = `${vpName}/${scheme}/${lang}/${u.gender}${u.admin ? '-admin' : ''}`;
    const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, colorScheme: scheme, locale: lang === 'he' ? 'he-IL' : 'en-US', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await ctx.addInitScript((l) => { try { localStorage.setItem('mishmaat-lang', l); } catch {} }, lang);
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => add(combo, p.url().split('#')[1] ?? '', 'pageerror', e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/Service Worker|Failed to load resource: the server responded with a status of 4/.test(m.text())) add(combo, p.url().split('#')[1] ?? '', 'console-error', m.text()); });
    try { await signIn(p, u); await dismiss(p); } catch (e) { add(combo, 'login', 'script-fail', e.message); await ctx.close(); continue; }
    for (const r of [...SIGNED_IN, ...(u.admin ? ADMIN_ONLY : [])]) await check(p, combo, r, lang).catch((e) => add(combo, r, 'script-fail', e.message));
    await ctx.close();
  }
  writeFileSync(OUT, JSON.stringify(findings, null, 1));
  console.log('done', vpName, scheme, lang, findings.length);
}
await browser.close();
writeFileSync(OUT, JSON.stringify(findings, null, 1));
