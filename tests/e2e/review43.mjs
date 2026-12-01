// Targeted review checks for 6.43 (branding, landing in two languages, terms gate, weigh-in reminders, account menu,
// accessibility button, offline sync). Records PASS/FAIL notes to a JSON file instead of stopping at the first failure.
// Usage: E2E_BASE=… E2E_API=… SHOTS_DIR=team/qa/shots node tests/e2e/review43.mjs out.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const AXE = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../node_modules/axe-core/axe.min.js'), 'utf8');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const API = process.env.E2E_API ?? 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR ?? '';
const OUT = process.argv[2] ?? 'review43.json';
const PASS = 'password123', stamp = Date.now(), DAY = 864e5;
const api = async (action, body = {}, token) => (await fetch(API, { method: 'POST', body: JSON.stringify({ action, token, ...body }) })).json();
const helper = (p) => fetch(API + p).then((r) => r.json());
const results = [];
const note = (id, area, ok, detail = '', shot = '') => { results.push({ id, area, ok, detail: String(detail).slice(0, 500), shot }); console.log(ok ? 'PASS' : 'FAIL', id, detail ? '- ' + String(detail).slice(0, 140) : ''); };
const browser = await chromium.launch();
const mkctx = async (o = {}) => {
  const ctx = await browser.newContext({ ...(o.desktop ? { viewport: { width: 1280, height: 800 } } : devices['iPhone 13']), deviceScaleFactor: 1, locale: o.lang === 'en' ? 'en-US' : 'he-IL', colorScheme: o.dark ? 'dark' : 'light', serviceWorkers: 'block', reducedMotion: o.motion ? 'no-preference' : 'reduce' });
  await ctx.addInitScript((l) => { try { if (!localStorage.getItem('mishmaat-lang')) localStorage.setItem('mishmaat-lang', l); } catch {} }, o.lang ?? 'he');
  if (o.offsetDays) await ctx.clock.setFixedTime(new Date(Date.now() + o.offsetDays * DAY));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  return p;
};
const shot = async (p, name) => { if (!SHOTS) return ''; const f = name + '.png'; await p.screenshot({ path: resolve(SHOTS, f) }).catch(() => {}); return f; };
async function dismiss(p) {
  for (let pass = 0; pass < 2; pass++) {
    await p.waitForTimeout(900);
    for (let i = 0; i < 8; i++) { const b = p.locator('.welcome .link-btn, .tour-tip .link-btn').first(); if (!(await b.count())) break; await b.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(120); }
  }
}
async function signIn(p, email, pw = PASS) {
  await p.goto(`${BASE}/#login`);
  await p.fill('#auth-email', email); await p.fill('#auth-pass', pw); await p.click('button[type=submit]');
}
async function axe(p) {
  await p.evaluate(AXE);
  const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  return r.violations.map((v) => `${v.id}(${v.nodes.length})`);
}
const guard = async (id, area, fn) => { if (process.env.REV_ONLY && process.env.REV_ONLY !== id) return; try { await fn(); } catch (e) { writeFileSync('/tmp/lasterr.txt', e.message); note(id, area, false, 'script error: ' + e.message.split('\n').filter((l) => /intercepts|waiting for|locator/.test(l)).slice(0, 9).join(' | ')); } };

// accounts
const mk = async (key, extra = {}) => {
  const email = `${key}${stamp}@example.com`;
  const r = await api('register', { name: extra.name ?? 'לבנה', email, password: PASS, terms: extra.terms ?? true });
  if (!r.token) throw new Error(JSON.stringify(r));
  await api('updateProfile', { profile: { completed: true, gender: extra.gender ?? 'female' } }, r.token);
  return { email, token: r.token };
};
await mk('first', { name: 'מנהל', gender: 'male' }); // first account = admin
const u = await mk('rev');
const mkNoTerms = async (k) => { const email = `noterms${k}${stamp}@example.com`; const r = await api('register', { name: 'ללא', email, password: PASS }); await api('updateProfile', { profile: { completed: true } }, r.token); return { email, token: r.token, regErr: r.error }; };
const noTerms = await mkNoTerms('a');

// ---------------------------------------------------------------- T1 terms gate
await guard('T1', 'terms-gate', async () => {
  const me = (await api('me', {}, noTerms.token)).user;
  note('T1.0', 'terms-gate', !!me && me.termsVersion !== me.termsCurrent, `account without acceptance: termsVersion=${me?.termsVersion} current=${me?.termsCurrent} ${noTerms.regErr ?? ''}`);
  for (const [lang, desktop, dark] of [['he', false, false], ['en', false, false], ['he', true, true]]) {
    const nt = lang === 'he' && !desktop ? noTerms : await mkNoTerms(lang + desktop);
    const p = await mkctx({ lang, desktop, dark });
    await signIn(p, nt.email);
    await p.locator('.consent-gate').waitFor();
    const id = `T1.${lang}${desktop ? '.1280' : '.390'}${dark ? '.dark' : ''}`;
    await p.waitForTimeout(1500);
    const wel = await p.locator('.welcome-overlay').count();
    note(id + '.nooverlay', 'terms-gate', wel === 0, wel ? 'the welcome tour dialog opens on top of the terms screen' : 'no overlay on the terms screen', wel ? await shot(p, `termsgate-welcome-overlay-${lang}-${desktop ? '1280' : '390'}`) : '');
    await dismiss(p);
    const boxes = await p.locator('.consent-gate input[type=checkbox]').count();
    const body = await p.innerText('body');
    const heb = lang === 'en' ? (body.match(/[֐-׿]{2,}/g) ?? []).slice(0, 4) : [];
    const v = await axe(p);
    note(id + '.boxes', 'terms-gate', boxes === 4, `${boxes} checkboxes`, await shot(p, `termsgate-${lang}-${desktop ? '1280' : '390'}${dark ? '-dark' : ''}`));
    note(id + '.language', 'terms-gate', heb.length === 0, heb.join(' | '));
    note(id + '.axe', 'terms-gate', v.length === 0, v.join(', '));
    if (lang === 'he' && !desktop) {
      // content stays locked, partial ticking is refused with focus on the missing box, full ticking continues
      await p.goto(`${BASE}/#week`); await p.waitForTimeout(600);
      note('T1.locked', 'terms-gate', (await p.locator('.consent-gate').count()) === 1 && (await p.locator('.today-btn').count()) === 0, 'Today is not reachable before accepting');
      for (const i of [0, 1, 2]) await p.locator('.consent-gate .consent').nth(i).click({ position: { x: 150, y: 14 }, force: true });
      await p.locator('.consent-gate button[type=submit]').click();
      const errShown = await p.locator('.consent-gate .form-error:not([hidden])').count();
      const focusId = await p.evaluate(() => document.activeElement?.id);
      note('T1.partial', 'terms-gate', errShown === 1 && focusId === 'cg-age', `error shown=${errShown}, focus on ${focusId}`);
      const ageTap = await p.locator('#cg-age').check({ timeout: 2500 }).then(() => 'input tappable', () => 'the checkbox itself is covered by a floating button');
      note('T1.agebox', 'terms-gate', ageTap === 'input tappable', ageTap, await shot(p, 'termsgate-age-covered'));
      if (!(await p.locator('#cg-age').isChecked())) await p.locator('.consent-gate .consent').nth(3).click({ position: { x: 150, y: 14 }, force: true });
      await p.locator('.consent-gate button[type=submit]').click({ force: true });
      await p.locator('.today-btn').first().waitFor();
      const after = (await api('me', {}, noTerms.token)).user;
      note('T1.accept', 'terms-gate', after.termsVersion === after.termsCurrent, `server recorded ${after.termsVersion}`);
    }
    await p.context().close();
  }
});

// ---------------------------------------------------------------- landing in two languages
await guard('T2', 'landing', async () => {
  for (const [desktop, name] of [[false, '390'], [true, '1280']]) {
    const p = await mkctx({ desktop, motion: true });
    await p.goto(`${BASE}/`); await p.locator('h1:visible').first().waitFor(); await p.waitForTimeout(800);
    const sw = p.locator('.lang-btn:visible').first();
    note(`T2.switch.he.${name}`, 'landing', await (await sw.count()) > 0, 'switch: aria-label=' + (await sw.getAttribute('aria-label').catch(() => 'none')) + ' text=' + (await sw.innerText().catch(() => '')).replace(/\s+/g, ' ') + ' title=' + (await sw.getAttribute('title').catch(() => '')));
    const heSrc = await p.evaluate(() => ({ video: document.querySelector('video source')?.getAttribute('src'), poster: document.querySelector('video')?.getAttribute('poster'), imgs: [...document.querySelectorAll('img')].map((i) => i.getAttribute('src')).filter((s) => /shots/.test(s || '')) }));
    note(`T2.media.he.${name}`, 'landing', heSrc.video === 'demo.mp4' && heSrc.imgs.every((s) => !/shots-en/.test(s)), JSON.stringify(heSrc));
    const hebText = await p.innerText('body');
    const latinHe = [...new Set(hebText.match(/\b[A-Za-z][A-Za-z'’-]{3,}\b/g) ?? [])].filter((w) => !/^(konjo|spotify|strava|paddle|google|apple|premium|creative|music|whatsapp|instagram|email|gmail|support|example|https?|www|com|github|json|iphone|safari|android|chrome|word|edge|firefox|excel|windows|macos|ipad|samsung)$/i.test(w));
    note(`T2.noenglish.he.${name}`, 'landing', latinHe.length === 0, latinHe.slice(0, 8).join(' | '), await shot(p, `landing-he-${name}`));
    await sw.click(); await p.waitForLoadState('domcontentloaded'); await p.waitForTimeout(1500);
    await p.locator('h1:visible').first().waitFor();
    const enText = await p.innerText('body');
    const hebInEn = [...new Set((enText.match(/[֐-׿][֐-׿ \'"-]{1,40}/g) ?? []).map((s) => s.trim()))].filter((s) => !/^(עברית|עב)$/.test(s.replace(/["' ]/g, '')) && !/^עברית/.test(s) );
    note(`T2.nohebrew.en.${name}`, 'landing', hebInEn.length === 0, hebInEn.slice(0, 6).join(' | '), await shot(p, `landing-en-${name}`));
    const enSrc = await p.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir, video: document.querySelector('video source')?.getAttribute('src'), imgs: [...document.querySelectorAll('img')].map((i) => i.getAttribute('src')).filter((s) => /shots/.test(s || '')), label: (document.querySelector('.lang-btn')?.innerText ?? '').replace(/\s+/g, ' ') + ' / aria=' + document.querySelector('.lang-btn')?.getAttribute('aria-label') }));
    note(`T2.media.en.${name}`, 'landing', enSrc.video === 'demo-en.mp4' && enSrc.imgs.length > 0 && enSrc.imgs.every((s) => /shots-en/.test(s)) && enSrc.dir === 'ltr' && enSrc.lang === 'en', JSON.stringify(enSrc));
    note(`T2.switch.en.${name}`, 'landing', /עב|עברית/.test(enSrc.label ?? ''), 'label in English mode: ' + enSrc.label);
    // top bubbles must not cover the example phone
    const overlap = await p.evaluate(() => { const ph = document.querySelector('.phone')?.getBoundingClientRect(); if (!ph) return 'no phone'; const hits = []; for (const e of document.querySelectorAll('.hero-visual *, .hero *')) { if (e.closest('.phone')) continue; const cs = getComputedStyle(e); if (cs.position !== 'absolute' && cs.position !== 'fixed') continue; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue; const x = Math.min(r.right, ph.right) - Math.max(r.left, ph.left), y = Math.min(r.bottom, ph.bottom) - Math.max(r.top, ph.top); if (x > 6 && y > 6) hits.push(e.className.toString().slice(0, 30) + ` ${Math.round(x)}x${Math.round(y)}`); } return hits.slice(0, 5); });
    note(`T2.bubbles.${name}`, 'landing', Array.isArray(overlap) && overlap.length === 0, JSON.stringify(overlap), await shot(p, `landing-bubbles-${name}`));
    const v = await axe(p);
    note(`T2.axe.en.${name}`, 'landing', v.length === 0, v.join(', '));
    // quotes rotate
    const q1 = await p.evaluate(() => document.querySelector('.quote, .quotes, [class*=quote]')?.innerText ?? '');
    await p.waitForTimeout(8000);
    const q2 = await p.evaluate(() => document.querySelector('.quote, .quotes, [class*=quote]')?.innerText ?? '');
    note(`T2.quotes.${name}`, 'landing', !!q1 && q1 !== q2, `before="${q1.slice(0, 50)}" after="${q2.slice(0, 50)}"`);
    await p.context().close();
  }
});

// ---------------------------------------------------------------- legal pages, footer, branding
await guard('T3', 'branding', async () => {
  const p = await mkctx();
  for (const r of ['#terms', '#privacy', '#accessibility', '#copyright', '#about', '#story']) {
    await p.goto(`${BASE}/${r}`); await p.waitForTimeout(700);
    const t = await p.innerText('body');
    note(`T3.email.${r}`, 'legal', /konjo\.support@gmail\.com/.test(t), r + (t.includes('konjo.support@gmail.com') ? '' : ' has no support e-mail'));
  }
  await p.goto(`${BASE}/`); await p.waitForTimeout(800);
  note('T3.footer', 'branding', /konjo\.support@gmail\.com/.test(await p.innerText('footer, body')), 'landing footer e-mail');
  const man = await (await fetch(`${BASE}/manifest.webmanifest`)).json().catch(() => ({}));
  note('T3.manifest', 'branding', /Konjo/.test(man.name ?? '') && /Konjo/i.test(man.short_name ?? ''), `name="${man.name}" short_name="${man.short_name}" description="${man.description}"`);
  const title = await p.title();
  note('T3.title', 'branding', /Konjo/.test(title), title);
  const assets = {};
  for (const f of ['og.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.svg', 'demo-en.mp4', 'demo.mp4', 'shots-en/today.webp', 'shots/today.webp']) { const r = await fetch(`${BASE}/${f}`); assets[f] = r.status + ' ' + (r.headers.get('content-type') ?? ''); }
  note('T3.assets', 'branding', Object.values(assets).every((s) => s.startsWith('200')), JSON.stringify(assets));
  await p.context().close();
});

// ---------------------------------------------------------------- signed-in: account menu, a11y button, weigh-in settings, offline
await guard('T4', 'app', async () => {
  const p = await mkctx();
  await signIn(p, u.email); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
  // account menu
  await p.click('.brand-avatar'); await p.waitForTimeout(400);
  const items = await p.locator('.acct-item').allInnerTexts();
  note('T4.acctmenu.items', 'account-menu', items.length === 6, items.map((s) => s.trim()).join(' | '), await shot(p, 'account-menu'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  note('T4.acctmenu.esc', 'account-menu', (await p.locator('.acct-item:visible').count()) === 0, 'Esc closes the menu');
  note('T4.acctmenu.focus', 'account-menu', await p.evaluate(() => document.activeElement?.classList.contains('brand-avatar')), 'focus returns to the avatar after Esc');
  // accessibility button on every screen; ✕ hides it for this visit only
  const missing = [];
  for (const r of ['#week', '#stats', '#feed', '#prefs', '#rewards', '#food', '#gym', '#profile', '#chat']) { await p.goto(`${BASE}/${r}`); await p.waitForTimeout(500); if (!(await p.locator('.a11y-btn:visible').count())) missing.push(r); }
  note('T4.a11ybtn', 'accessibility', missing.length === 0, missing.length ? 'no accessibility button on: ' + missing.join(' ') : 'present on all', await shot(p, 'a11y-button'));
  await p.goto(`${BASE}/#week`); await p.locator('.a11y-hide').click(); await p.waitForTimeout(300);
  const hid = (await p.locator('.a11y-btn:visible').count()) === 0;
  await p.goto(`${BASE}/#stats`); await p.waitForTimeout(500);
  const hidStill = (await p.locator('.a11y-btn:visible').count()) === 0;
  const p2 = await p.context().newPage(); await p2.goto(`${BASE}/#week`); await p2.waitForTimeout(1200);
  const back = (await p2.locator('.a11y-btn:visible').count()) > 0; await p2.close();
  note('T4.a11yhide', 'accessibility', hid && hidStill && back, `hidden after ✕=${hid}, still hidden on next screen=${hidStill}, back in a new tab/visit=${back}`);
  // weigh-in reminder settings exist and persist
  await p.goto(`${BASE}/#prefs`); await p.waitForTimeout(600);
  const hasSel = (await p.locator('#weigh-day').count()) && (await p.locator('#weigh-every').count());
  note('T4.weighsettings', 'weigh-in', !!hasSel, 'weigh-day and weigh-every selects present');
  if (hasSel) {
    const dow = new Date().getDay();
    await p.selectOption('#weigh-day', String(dow)); await p.selectOption('#weigh-every', { index: 1 }).catch(() => {});
    await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(800);
    const saved = await p.evaluate(() => [document.querySelector('#weigh-day')?.value, document.querySelector('#weigh-every')?.value]);
    note('T4.weighpersist', 'weigh-in', saved[0] === String(dow), `weigh-day=${saved[0]} (set ${dow}), weigh-every=${saved[1]}`);
    await p.goto(`${BASE}/#week`); await p.locator('.today-btn').first().waitFor(); await p.waitForTimeout(1200);
    const banner = await p.evaluate(() => [...document.querySelectorAll('.banner, .card, section')].map((e) => e.innerText).find((t) => /שקילה|שקול|להישקל|weigh/i.test(t) && t.length < 300) ?? '');
    note('T4.weighbanner', 'weigh-in', !!banner, banner.replace(/\s+/g, ' ').slice(0, 160) || 'no weigh-in banner on Today on the chosen weigh-in day', await shot(p, 'weigh-banner'));
  }
  await p.context().close();
});

// offline: marks made offline reach the server after reconnecting
await guard('T5', 'offline', async () => {
  const off = await mk('off');
  const p = await mkctx();
  await signIn(p, off.email); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
  await p.context().setOffline(true);
  await p.locator('.today-btn:not(.today-sport)').first().click(); await p.locator('.today-btn:not(.today-sport)').nth(1).click();
  await p.waitForTimeout(800);
  const marks = await p.locator('.today-btn.mark-V').count();
  note('T5.local', 'offline', marks === 2, `${marks} meals marked while offline`, await shot(p, 'offline-marked'));
  const before = JSON.stringify((await api('getWeeks', {}, off.token)).weeks ?? []);
  await p.context().setOffline(false);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  let synced = false;
  for (let i = 0; i < 20 && !synced; i++) { await p.waitForTimeout(700); synced = /"breakfast":"V"/.test(JSON.stringify((await api('getWeeks', {}, off.token)).weeks ?? [])); }
  note('T5.sync', 'offline', synced && !/"breakfast":"V"/.test(before), synced ? 'marks reached the server after reconnecting' : 'marks never reached the server after reconnecting');
  await p.context().close();
});

// ---------------------------------------------------------------- chat reactions, level medals, sheets vs navigation
await guard('T6', 'chat-levels', async () => {
  const x = await mk('rx');
  for (const [lang, text, emoji] of [['he', 'התאמנתי היום בחדר כושר', '💪'], ['en', 'I did my workout at the gym today', '💪'], ['he', 'תודה רבה', '🙏']]) {
    const p = await mkctx({ lang });
    await signIn(p, x.email); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
    await p.goto(`${BASE}/#chat`); await p.reload(); await dismiss(p);
    await p.fill('#chat-input-me', text); await p.locator('.send-btn').click();
    await p.waitForTimeout(3500);
    const got = await p.locator('.bubble-react').first().innerText().catch(() => '');
    note(`T6.react.${lang}.${emoji}`, 'chat-reactions', got.includes(emoji), `"${text}" → reaction "${got}"`, await shot(p, `chat-react-${lang}`));
    await p.context().close();
  }
  const p = await mkctx();
  await signIn(p, x.email); await p.locator('.today-btn').first().waitFor(); await dismiss(p);
  await p.goto(`${BASE}/#rewards`); await p.reload(); await dismiss(p); await p.waitForTimeout(800);
  const badges = await p.evaluate(() => ({ badge: document.querySelectorAll('.lv-badge, .level-badge, [class*="levelbadge"], [class*="lv-medal"], .medal').length, svg: document.querySelectorAll('.card svg').length }));
  note('T6.levelicons.rewards', 'levels', badges.badge > 0, JSON.stringify(badges), await shot(p, 'levels-rewards'));
  // a sheet must not outlive its screen (browser Back / route change)
  await p.goto(`${BASE}/#food`); await p.reload(); await dismiss(p);
  await p.click('.food-act:has-text("כתיבה חופשית"), .food-act >> nth=3'); await p.waitForTimeout(400);
  const open1 = await p.locator('.backdrop').count();
  await p.evaluate(() => { location.hash = '#stats'; }); await p.waitForTimeout(700);
  const still = await p.locator('.backdrop').count();
  note('T6.sheet.nav', 'navigation', open1 === 1 && still === 0, `sheet open=${open1}, still open after route change=${still}`, await shot(p, 'sheet-after-route-change'));
  await p.context().close();
});

await browser.close();
writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log(`\n${results.filter((r) => r.ok).length} pass, ${results.filter((r) => !r.ok).length} fail`);
