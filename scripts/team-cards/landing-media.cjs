// Landing-page media in both languages, from the real app against the mock backend:
//   public/shots/*.webp, public/shots-en/*.webp     600x1022 "peek" screenshots
//   public/demo.mp4 + demo-poster.webp, public/demo-en.mp4 + demo-poster-en.webp   the demo loop
// The AI food estimate is answered locally (no OpenAI call), everything else is the real app.
// Usage: VITE_API_URL=http://localhost:8787 npx vite build && node scripts/team-cards/landing-media.cjs [he|en]
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const API = 'http://localhost:8787';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'landing-media-'));
const L = {
  he: { name: 'דנה', food: '2 ביצים, טוסט מלא וחצי אבוקדו', items: [['ביצים', 100, 140, 12, 1, 10], ['טוסט מלא', 60, 150, 6, 26, 2], ['חצי אבוקדו', 70, 115, 1, 6, 10]], story: 'ריצת בוקר, 8.1 ק"מ. מרגיש מעולה!' },
  en: { name: 'Dana', food: '2 eggs, wholegrain toast and half an avocado', items: [['Eggs', 100, 140, 12, 1, 10], ['Wholegrain toast', 60, 150, 6, 26, 2], ['Half an avocado', 70, 115, 1, 6, 10]], story: 'Morning run, 8.1 km. Feeling great!' },
};

const wait = (page, ms) => page.waitForTimeout(ms);
async function skipTours(page) {
  for (let i = 0; i < 6; i++) {
    const b = page.locator('.welcome .link-btn, .tour-tip .link-btn').first();
    if (!(await b.count())) break;
    await b.click({ timeout: 1500 }).catch(() => {});
    await wait(page, 300);
  }
}
async function go(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await wait(page, 1300);
  await skipTours(page);
}
async function newPage(browser, lang, viewport, dsf, video) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, isMobile: true, hasTouch: true, locale: lang === 'en' ? 'en-US' : 'he-IL', serviceWorkers: 'block',
    ...(video ? { recordVideo: { dir: tmp, size: { width: viewport.width, height: viewport.height } } } : {}) });
  await ctx.addInitScript((l) => { try { localStorage.setItem('mishmaat-lang', l); } catch (e) { /* */ } }, lang);
  const page = await ctx.newPage();
  // the AI estimate of a typed meal, answered here so the demo needs no OpenAI key
  await page.route(API + '/**', async (route) => {
    let body = {};
    try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) { /* */ }
    if (body.action !== 'foodAnalyze') return route.continue();
    await new Promise((r) => setTimeout(r, 700));
    const items = L[lang].items.map(([name, grams, kcal, protein, carbs, fat]) => ({ name, grams, kcal, protein, carbs, fat }));
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ items, note: '' }) });
  });
  return page;
}
async function signUp(page, lang) {
  await page.goto('http://localhost:4173/#signup');
  await page.fill('#reg-name', L[lang].name);
  await page.fill('#auth-email', `demo${Date.now()}${lang}@example.com`);
  await page.fill('#auth-pass', 'demo-pass-123');
  await page.check('#reg-terms');
  await page.click('form button[type=submit]');
  await page.waitForSelector('.goal-chip', { timeout: 10000 });
  const chips = page.locator('.goal-chip');
  for (const i of [0, 2]) await chips.nth(i).click().catch(() => {});
  await page.click('form button[type=submit]');
  await wait(page, 2500);
  await skipTours(page);
}
async function markToday(page, n, pause) {
  const marks = page.locator('.today .today-btn');
  for (let i = 0; i < Math.min(n, await marks.count()); i++) { await marks.nth(i).click().catch(() => {}); await wait(page, pause); }
}
const save = async (page, out) => {
  const png = path.join(tmp, path.basename(out) + '.png');
  await page.screenshot({ path: png });
  execFileSync('convert', [png, '-quality', '82', path.join(ROOT, out)]);
  console.log('wrote ' + out);
};

async function shots(browser, lang) {
  const dir = lang === 'en' ? 'public/shots-en' : 'public/shots';
  fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
  const page = await newPage(browser, lang, { width: 540, height: 920 }, 600 / 540);
  await signUp(page, lang);
  await markToday(page, 3, 250);
  await go(page, ''); await save(page, `${dir}/today.webp`);
  await go(page, '#stats'); await save(page, `${dir}/progress.webp`);
  await go(page, '#feed');
  await page.locator('.story-bar button, .stories-bar button, .sb-ring').first().click({ timeout: 3000 }).catch(() => {});
  await wait(page, 800);
  await page.locator('[role=radio]').nth(1).click({ timeout: 2000 }).catch(() => {});
  await page.fill('input[maxlength="140"]', L[lang].story).catch(() => {});
  await wait(page, 600); await save(page, `${dir}/story.webp`);
  await page.keyboard.press('Escape');
  await go(page, '#rewards'); await save(page, `${dir}/store.webp`);
  await page.context().close();
}

async function demo(browser, lang) {
  const page = await newPage(browser, lang, { width: 360, height: 640 }, 1, true);
  const t0 = Date.now();
  await signUp(page, lang);
  await go(page, '');
  const startAt = (Date.now() - t0) / 1000;
  await wait(page, 700);
  await markToday(page, 3, 650); // the rings fill up
  await wait(page, 1200);
  // calories: profile, then "2 eggs, toast…" typed and estimated
  await go(page, '#food');
  for (const [id, v] of [['np-age', '32'], ['np-h', '168'], ['np-w', '64']]) await page.fill('#' + id, v).catch(() => {});
  await wait(page, 400);
  await page.click('.food-profile button[type=submit]').catch(() => {});
  await wait(page, 900);
  await page.locator('.food-act').nth(3).click();
  await wait(page, 500);
  await page.locator('.sheet textarea, dialog textarea').first().type(L[lang].food, { delay: 35 });
  await wait(page, 300);
  await page.locator('.sheet .btn-primary, dialog .btn-primary').last().click();
  await wait(page, 1800);
  await page.locator('.sheet .btn-primary, dialog .btn-primary').last().click().catch(() => {});
  await wait(page, 600);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await wait(page, 1600);
  const posterAt = (Date.now() - t0) / 1000;
  // strength: start, pick an exercise, log a set
  await go(page, '#gym');
  await page.locator('.gym-home .btn-primary').click();
  await wait(page, 900);
  await page.locator('.gym-pick-item').first().click();
  await wait(page, 600);
  const nums = page.locator('.gym-num');
  await nums.nth(0).type('60', { delay: 80 }); await nums.nth(1).type('8', { delay: 80 });
  await page.locator('.gym-done').first().click();
  await wait(page, 900);
  await page.locator('.gym-muscles summary').first().click().catch(() => {});
  await wait(page, 1800);
  await go(page, '#stats');
  await wait(page, 1500);
  const endAt = (Date.now() - t0) / 1000 - 1;
  const video = page.video();
  await page.context().close();
  const webm = await video.path();
  const out = lang === 'en' ? 'demo-en' : 'demo';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(startAt), '-to', String(endAt), '-i', webm, '-vf', 'scale=360:-2,fps=24', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '30', '-preset', 'slow', '-movflags', '+faststart', '-an', path.join(ROOT, 'public', out + '.mp4')]);
  const png = path.join(tmp, out + '.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(posterAt - 0.3), '-i', webm, '-frames:v', '1', '-vf', 'scale=360:-2', png]);
  execFileSync('convert', [png, '-quality', '80', path.join(ROOT, 'public', out + '-poster.webp')]);
  console.log(`wrote public/${out}.mp4 (${(endAt - startAt).toFixed(1)}s) and ${out}-poster.webp`);
}

(async () => {
  const langs = process.argv[2] ? [process.argv[2]] : ['he', 'en'];
  const procs = [
    spawn('node', ['scripts/mock-server.mjs', '8787'], { cwd: ROOT, stdio: 'ignore' }),
    spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: ROOT, stdio: 'ignore' }),
  ];
  try {
    await new Promise((r) => setTimeout(r, 4000));
    const browser = await chromium.launch();
    for (const lang of langs) { await shots(browser, lang); await demo(browser, lang); }
    await browser.close();
  } finally {
    procs.forEach((p) => p.kill());
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
