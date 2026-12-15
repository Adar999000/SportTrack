// Gym screens on a fresh mock backend: empty state, exercise picker filters and photos, an 8-week program
// session with progression, the interval timer, the plate calculator, and the run plan → GPS coach link.
import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';

let browser, ctx, page;
async function dismiss() {
  for (let pass = 0; pass < 2; pass++) {
    await page.waitForTimeout(800);
    for (let i = 0; i < 8; i++) {
      const btn = page.locator('.welcome .link-btn, .tour-tip .link-btn').first();
      if (!(await btn.count())) break;
      await btn.click({ timeout: 2000 }).catch(() => {});
      await page.waitForTimeout(150);
    }
  }
}
async function step(n, name, fn) {
  try { await fn(); } catch (e) { e.message = `GYM STEP ${n} BROKE (${name}): ${e.message}`; throw e; }
}
const go = async (hash) => { await page.goto(`${BASE}/${hash}`); await dismiss(); };

before(async () => {
  browser = await chromium.launch();
  ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`${BASE}/#signup`);
  await page.fill('#reg-name', 'מתאמנת');
  await page.fill('#auth-email', `gym${Date.now()}@example.com`);
  await page.fill('#auth-pass', 'password123');
  await page.check('#reg-terms');
  await page.click('button[type=submit]');
  await page.waitForTimeout(2000);
  const skip = page.locator('button', { hasText: /^דלג$/ }).first();
  if (await skip.count()) await skip.click();
  await page.waitForTimeout(1200);
});
afterEach(async (t) => {
  if (!t.passed && process.env.E2E_SHOTS) await page?.screenshot({ path: `${process.env.E2E_SHOTS}/gym-${t.name.replace(/\W+/g, '_').slice(0, 40)}.png` }).catch(() => {});
});
after(async () => { await browser?.close(); });

test('1. empty gym screen explains and offers a clear start; GPS card too', async () => {
  await step(1, 'gym empty state', async () => {
    await go('#gym');
    const empty = page.locator('.gym-home .empty-state');
    await empty.waitFor();
    assert.match(await empty.textContent(), /עוד אין אימוני כוח/);
    assert.equal(await empty.locator('.btn-primary').count(), 1);
  });
  await step(2, 'GPS empty state on Progress', async () => {
    await go('#stats');
    const empty = page.locator('.empty-state').filter({ hasText: 'GPS' });
    await empty.waitFor();
    assert.equal(await empty.locator('a.btn-primary[href="#workout"]').count(), 1);
  });
});

test('2. picker: place and equipment filters narrow the list; photos load', async () => {
  await step(3, 'open the picker from an empty workout', async () => {
    await go('#gym');
    await page.locator('.gym-home .empty-state .btn-primary').click();
    await page.locator('.ex-pick-item').first().waitFor();
  });
  await step(4, 'filters', async () => {
    const all = await page.locator('.ex-pick-item').count();
    await page.locator('.ex-where button', { hasText: 'בבית' }).click();
    const home = await page.locator('.ex-pick-item').count();
    await page.locator('[aria-label="ציוד"] .chip', { hasText: 'גומייה' }).click();
    const band = await page.locator('.ex-pick-item').count();
    assert.ok(all > home && home > band && band >= 5, `all ${all}, home ${home}, band ${band}`);
    const badges = await page.locator('.ex-pick-item .eq-badge').allTextContents();
    assert.ok(badges.every((b) => b.includes('גומייה')), badges.join('|'));
  });
  await step(5, 'a photo actually loads', async () => {
    const img = page.locator('.ex-pick-item img').first();
    await img.scrollIntoViewIfNeeded();
    await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await img.elementHandle());
    await page.keyboard.press('Escape');
    // leave the empty workout
    await page.locator('.gym-logger .btn', { hasText: 'ביטול' }).click();
    await page.locator('.gym-logger .btn', { hasText: 'למחוק' }).click();
  });
});

test('3. 8-week program: start, do a session, the program moves on', async () => {
  await step(6, 'start the gym program', async () => {
    await go('#gym');
    const opt = page.locator('.prog-option', { hasText: '8 שבועות כוח' });
    await opt.locator('.btn-primary').click();
    await page.locator('.prog-week').waitFor();
    assert.match(await page.locator('.prog-week').textContent(), /שבוע 1 מתוך 8/);
    assert.ok((await page.locator('.prog-next li').count()) >= 5);
  });
  await step(7, 'the next workout opens with the template exercises', async () => {
    await page.locator('.prog-card .btn-primary', { hasText: 'התחלת האימון הבא' }).click();
    await page.locator('.gym-ex').first().waitFor();
    assert.ok((await page.locator('.gym-ex').count()) >= 5);
    assert.ok((await page.locator('.gym-ex .eq-badge').count()) >= 5);
  });
  await step(8, 'finish one exercise and save', async () => {
    const first = page.locator('.gym-ex').first();
    await first.locator('input.gym-num').first().fill('40');
    const n = await first.locator('.gym-done').count();
    for (let i = 0; i < n; i++) await first.locator('.gym-done').nth(i).click();
    await page.locator('.gym-logger .btn-primary', { hasText: 'סיום' }).click();
    await page.locator('.gym-done-card').waitFor();
  });
  await step(9, 'the program shows session 2', async () => {
    await go('#gym');
    assert.match(await page.locator('.prog-card').textContent(), /1 מתוך 24 אימונים/);
  });
});

test('4. interval timer: Tabata runs, announces phases, and stops', async () => {
  await step(10, 'open and set up', async () => {
    await page.locator('.gym-tool', { hasText: 'טיימר' }).click();
    await page.locator('.it-modes button', { hasText: 'טבטה' }).click();
    await page.fill('#it-prep', '0');
    await page.locator('#it-prep').dispatchEvent('change');
    assert.match(await page.locator('.it-body').textContent(), /3:50/); // 8 × 20 + 7 × 10 seconds
  });
  await step(11, 'run: work phase, big numbers, live region', async () => {
    await page.locator('.it-body .btn-primary', { hasText: 'התחלה' }).click();
    await page.locator('.it-run[data-kind="work"]').waitFor();
    assert.equal(await page.locator('.it-phase').textContent(), 'עבודה');
    assert.match(await page.locator('.it-big').textContent(), /^0:(1\d|20)$/);
    assert.match(await page.locator('.it-run [aria-live]').textContent(), /סבב 1 מתוך 8/);
  });
  await step(12, 'pause and stop', async () => {
    await page.locator('.it-ctrl .btn', { hasText: 'השהיה' }).click();
    const a = await page.locator('.it-big').textContent();
    await page.waitForTimeout(1300);
    assert.equal(await page.locator('.it-big').textContent(), a);
    await page.locator('.it-ctrl .btn-primary', { hasText: 'עצירה' }).click();
    await page.locator('.it-modes').waitFor();
    await page.keyboard.press('Escape');
  });
});

test('5. plate calculator: plates per side, closest weight, % table', async () => {
  await step(13, 'plates', async () => {
    await page.locator('.gym-tool', { hasText: 'מחשבון' }).click();
    await page.fill('#pc-kg', '100');
    assert.deepEqual(await page.locator('.pc-plate').allTextContents(), ['25', '15']);
    await page.fill('#pc-kg', '101');
    assert.match(await page.locator('.pc-out').textContent(), /הכי קרוב: 100/);
    await page.fill('#pc-kg', '10');
    assert.match(await page.locator('.pc-out').textContent(), /פחות ממשקל המוט/);
  });
  await step(14, 'percent table', async () => {
    await page.fill('#pc-1rm', '100');
    assert.equal(await page.locator('.pc-table tbody tr').count(), 10);
    assert.match(await page.locator('.pc-table tbody tr').nth(7).textContent(), /85%\s*85/);
    await page.keyboard.press('Escape');
  });
});

test('6. run plan: "start workout 1 of week 1" opens the GPS coach', async () => {
  await step(15, 'start the run plan with every day as a training day', async () => {
    await go('#plans');
    const opt = page.locator('.plan-option', { hasText: 'מ-0 ל-5' });
    const days = opt.locator('.plan-day');
    // three training days including today, whatever today is (the picker keeps exactly three)
    const today = new Date().getDay();
    const want = [today, (today + 2) % 7, (today + 4) % 7];
    for (let i = 0; i < 7; i++) if (!want.includes(i) && (await days.nth(i).getAttribute('aria-pressed')) === 'true') await days.nth(i).click();
    for (const d of want) if ((await days.nth(d).getAttribute('aria-pressed')) !== 'true') await days.nth(d).click();
    assert.equal(await opt.locator('.plan-day[aria-pressed="true"]').count(), 3);
    await opt.locator('.plan-btn').click();
    await page.waitForTimeout(500);
  });
  await step(16, 'Today card names the session; it opens the coach', async () => {
    await go('#week');
    const link = page.locator('.plan-card a.plan-btn', { hasText: 'התחל את אימון 1 של שבוע 1' });
    await link.waitFor();
    await link.click();
    await page.locator('.rc').waitFor();
    assert.match(await page.locator('.rc-title').textContent(), /שבוע 1, אימון 1/);
    assert.match(await page.locator('.rc-now').textContent(), /הליכה מהירה של 5 דקות/);
  });
});
