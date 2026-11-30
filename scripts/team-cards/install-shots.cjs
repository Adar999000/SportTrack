// Reproducible app screenshots from the real app against the mock backend:
//   public/install/{today,progress,workout,store,chat}.webp  1080x1920  (manifest `screenshots`)
//   public/shots/{today,progress,story,store}.webp           600x1022   (landing page "peek")
// Usage: VITE_API_URL=http://localhost:8787 npx vite build && node scripts/team-cards/install-shots.cjs
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'install-shots-'));

async function session(browser, viewport, dsf) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dsf, isMobile: true, hasTouch: true, locale: 'he-IL', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4173/#signup');
  await page.fill('#reg-name', 'דנה');
  await page.fill('#auth-email', `demo${Date.now()}@example.com`);
  await page.fill('#auth-pass', 'demo-pass-123');
  await page.check('#reg-terms');
  await page.click('form button[type=submit]');
  await page.waitForSelector('.goal-chip', { timeout: 10000 });
  for (const g of ['לשפר כושר', 'לאכול מסודר']) await page.getByRole('button', { name: g }).first().click().catch(() => {});
  await page.click('form button[type=submit]');
  await page.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { // skip the intro tours
    await page.getByRole('button', { name: 'דלג' }).click({ timeout: 2500 }).catch(() => {});
    await page.waitForTimeout(500);
  }
  // mark a few meals so "Today" shows the rings filling up
  const marks = page.locator('.today .today-btn');
  for (let i = 0; i < Math.min(3, await marks.count()); i++) { await marks.nth(i).click().catch(() => {}); await page.waitForTimeout(200); }
  return page;
}
async function go(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'דלג' }).click({ timeout: 500 }).catch(() => {});
}
async function chat(page) {
  await go(page, '#chat');
  await page.fill('.chat-input', 'תסמן לי ארוחת צהריים');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
}
async function story(page) {
  await go(page, '#feed');
  await page.locator('.story-bar button, .stories-bar button, .sb-ring').first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.getByRole('radio', { name: /טקסט/ }).click({ timeout: 2000 }).catch(() => {});
  await page.fill('input[maxlength="140"]', 'ריצת בוקר, 8.1 ק"מ. מרגיש מעולה!').catch(() => {});
  await page.waitForTimeout(600);
}
const save = async (page, file, out, size) => {
  const png = path.join(tmp, path.basename(out) + '.png');
  await page.screenshot({ path: png });
  execFileSync('convert', [png, ...(size ? ['-resize', size] : []), '-quality', '82', path.join(ROOT, out)]);
  console.log('wrote ' + out);
};

(async () => {
  const procs = [
    spawn('node', ['scripts/mock-server.mjs', '8787'], { cwd: ROOT, stdio: 'ignore' }),
    spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: ROOT, stdio: 'ignore' }),
  ];
  try {
    await new Promise((r) => setTimeout(r, 4000));
    const browser = await chromium.launch();
    // manifest screenshots: 540x960 @2x = 1080x1920
    let page = await session(browser, { width: 540, height: 960 }, 2);
    await go(page, ''); await save(page, 'today', 'public/install/today.webp');
    await go(page, '#stats'); await save(page, 'progress', 'public/install/progress.webp');
    await go(page, '#workout'); await save(page, 'workout', 'public/install/workout.webp');
    await go(page, '#rewards'); await save(page, 'store', 'public/install/store.webp');
    await chat(page); await save(page, 'chat', 'public/install/chat.webp');
    await page.context().close();
    // landing "peek" shots: 540x920 @(600/540) = 600x1022
    page = await session(browser, { width: 540, height: 920 }, 600 / 540);
    await go(page, ''); await save(page, 'today', 'public/shots/today.webp');
    await go(page, '#stats'); await save(page, 'progress', 'public/shots/progress.webp');
    await story(page); await save(page, 'story', 'public/shots/story.webp');
    await page.keyboard.press('Escape');
    await go(page, '#rewards'); await save(page, 'store', 'public/shots/store.webp');
    await browser.close();
  } finally {
    procs.forEach((p) => p.kill());
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})();
