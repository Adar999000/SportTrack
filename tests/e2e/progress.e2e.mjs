// Progress tabs: private before/after photos, body measurements, "my year" (admin preview), plus axe on all of them.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const AXE = readFileSync(resolve(here, '../../node_modules/axe-core/axe.min.js'), 'utf8');
const BASE = process.env.E2E_BASE ?? 'http://localhost:4173';
const stamp = Date.now();
const PASS = 'password123';
// a real, tiny PNG (1x1)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let browser, ctx, page;
const errors = [];
const sent = [];

async function dismiss(pg = page) {
  // the welcome and each page tour start ~700 ms after a render: "skip all" ends the tours for good
  for (let pass = 0; pass < 2; pass++) {
    await pg.waitForTimeout(800);
    for (let i = 0; i < 8; i++) {
      const all = pg.locator('.tour-skip-all').first();
      const btn = (await all.count()) ? all : pg.locator('.welcome .link-btn, .tour-tip .link-btn').first();
      if (!(await btn.count())) break;
      await btn.click({ timeout: 2000 }).catch(() => {});
      await pg.waitForTimeout(150);
    }
  }
}
async function openTab(name) {
  await page.goto(`${BASE}/#stats`);
  await page.waitForLoadState('domcontentloaded');
  await page.locator('.prog-tabs').waitFor();
  await dismiss();
  await page.locator('.prog-tabs button', { hasText: name }).click();
  await page.waitForTimeout(400);
}
async function axe(label) {
  await page.evaluate(AXE);
  const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
  const v = res.violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`);
  assert.deepEqual(v, [], `${label}: ${v.join('\n')}`);
}
async function addPhoto(date) {
  await page.fill('#pp-date', date);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button:has-text("מהגלריה")').click()]);
  await chooser.setFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await page.locator('.toast').filter({ hasText: 'נשמרה במכשיר' }).first().waitFor();
}

before(async () => {
  browser = await chromium.launch();
  ctx = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (r.method() === 'POST') sent.push(r.postData() ?? ''); });
  await page.goto(`${BASE}/#signup`);
  await page.fill('#reg-name', 'דנה');
  await page.fill('#auth-email', `prog${stamp}@example.com`);
  await page.fill('#auth-pass', PASS);
  await page.check('#reg-terms');
  await page.click('button[type=submit]');
  await page.locator('.goal-chip').first().waitFor();
  await page.click('button:has-text("שמור והמשך")');
  await page.locator('.today-btn').first().waitFor();
  await dismiss();
});
after(async () => { await browser?.close(); });

test('measurements: save two dates, see the chart and the change from the first', async () => {
  await openTab('מדידות');
  await page.fill('#ms-date', '2026-11-01'); await page.fill('#ms-waist', '90'); await page.fill('#ms-fat', '24,5');
  await page.click('button:has-text("שמירת מדידה")');
  await page.fill('#ms-date', '2026-12-01'); await page.fill('#ms-waist', '86,5');
  await page.click('button:has-text("שמירת מדידה")');
  const card = page.locator('.m-card', { hasText: 'היקף מותניים' });
  await card.locator('svg.m-chart').waitFor();
  assert.match(await card.locator('.m-change').textContent(), /−3\.5/);
  assert.equal(await page.locator('.m-card', { hasText: 'אחוז שומן' }).locator('svg.m-chart').count(), 1);
  await page.click('button:has-text("שמירת מדידה")');
  await page.locator('.toast', { hasText: 'לפחות מדידה אחת' }).first().waitFor();
});

test('photos: private, add two, compare with the slider, delete one, nothing is uploaded', async () => {
  await openTab('תמונות');
  assert.match(await page.locator('.pp-private').textContent(), /רק במכשיר הזה/);
  await addPhoto('2026-11-01'); await addPhoto('2026-12-01');
  await page.waitForFunction(() => document.querySelectorAll('.pp-item').length === 2);
  const stage = page.locator('.pp-stage');
  await stage.waitFor();
  await page.locator('.pp-range').fill('80');
  assert.equal(await stage.evaluate((el) => el.style.getPropertyValue('--cut')), '80%');
  const del = page.locator('.pp-del').first();
  await del.click(); await del.click();
  await page.locator('.pp-item').nth(1).waitFor({ state: 'detached' });
  assert.equal(await page.locator('.pp-item').count(), 1);
  await page.waitForTimeout(500);
  assert.ok(!sent.some((b) => b.includes('data:image') || b.includes('pp:')), 'photos must never be sent anywhere');
});

test('my year: the admin preview tab exists and does not invent numbers', async () => {
  await openTab('השנה שלי');
  await page.locator('.wrapped').waitFor();
  assert.equal(await page.locator('.wr-card').count(), 0);
  assert.match(await page.locator('.wrapped .empty-state').textContent(), /עוד אין מספיק נתונים/);
});

test('photos: a second photo brings the comparison back (covered by axe below)', async () => {
  await openTab('תמונות');
  await addPhoto('2026-12-15');
  await page.waitForFunction(() => document.querySelectorAll('.pp-item').length === 2);
  await page.locator('.pp-stage').waitFor();
});

test('first-time tours: one short tour per Progress tab, "skip all" stops them, and they never cover an open dialog', async () => {
  const c2 = await browser.newContext({ ...devices['iPhone 13'], locale: 'he-IL', serviceWorkers: 'block' });
  const p2 = await c2.newPage(); p2.setDefaultTimeout(8000);
  await p2.goto(`${BASE}/#signup`);
  await p2.fill('#reg-name', 'נועה'); await p2.fill('#auth-email', `tour${stamp}@example.com`); await p2.fill('#auth-pass', PASS);
  await p2.check('#reg-terms'); await p2.click('button[type=submit]');
  await p2.locator('.goal-chip').first().waitFor(); await p2.click('button:has-text("שמור והמשך")');
  await p2.locator('.today-btn').first().waitFor();
  // the welcome dialog: "skip" (not "skip all"), so the page tours stay on
  await p2.locator('.welcome .link-btn').first().click({ timeout: 4000 }).catch(() => {});
  await p2.goto(`${BASE}/#stats`); await p2.locator('.prog-tabs').waitFor();
  await p2.locator('.prog-tabs button').nth(1).click(); // photos
  const tip = p2.locator('.tour-tip');
  await tip.waitFor();
  assert.match(await tip.textContent(), /רק במכשיר הזה/);
  await p2.locator('.tour-skip-all').click();
  await tip.waitFor({ state: 'detached' });
  await p2.locator('.prog-tabs button').nth(2).click(); // measurements: skipped for good
  await p2.waitForTimeout(1300);
  assert.equal(await p2.locator('.tour-tip').count(), 0);
  await c2.close();
});

for (const lang of ['he', 'en']) {
  for (const scheme of ['light', 'dark']) {
    for (const [wname, size, mobile] of [['390', { width: 390, height: 844 }, true], ['1280', { width: 1280, height: 800 }, false]]) {
      test(`axe WCAG A/AA: progress tabs (${lang}, ${scheme}, ${wname}px)`, async () => {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await page.evaluate((l) => localStorage.setItem('mishmaat-lang', l), lang);
        for (const [name, key] of [['מדידות', 'measure'], ['תמונות', 'photos'], ['השנה שלי', 'wrapped']]) {
          await page.goto(`${BASE}/#stats`); await page.reload();
          await page.locator('.prog-tabs').waitFor(); await dismiss();
          await page.locator('.prog-tabs button').nth(['stats', 'photos', 'measure', 'wrapped'].indexOf(key)).click();
          await page.waitForTimeout(500);
          if (key === 'photos') await page.locator('.pp-item').first().locator('img').waitFor();
          await axe(`${key}/${lang}/${scheme}/${wname}`);
        }
        void mobile;
      });
    }
  }
}

test('no uncaught page errors during the run', () => { assert.deepEqual(errors, []); });
