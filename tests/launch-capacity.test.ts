/** T67: launch-capacity fixes — budget-driven chat cap, analytics never waits for the lock, launch mode for mail. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import { chatGlobalLimitFor, inLaunchGrace, siteConfigPatch } from '../backend/supabase/functions/_shared/logic';

const T0 = Date.parse('2026-12-09T10:00:00Z');

function world({ now }: { now?: () => number } = {}) {
  const be = createBackend({ now: now ?? (() => T0) });
  be.properties.set('OPENAI_API_KEY', 'test-key');
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: k, terms: true });
  const admin = reg('admin');
  return { be, reg, admin };
}
const chat = (be: any, t: string) => be.post({ action: 'chat', token: t, messages: [{ role: 'user', content: 'היי' }] });
const usedAll = (be: any, n: number) => be.cache.set('chat-all-' + new Date(T0).toISOString().slice(0, 10), String(n));

describe('(a) the shared daily chat cap follows the AI budget', () => {
  it('defaults to what the budget pays for, never below 1000; the property still overrides', () => {
    const w = world();
    const u = w.reg('u');
    usedAll(w.be, 999);
    expect(chat(w.be, u.token).reply).toBeTruthy(); // the old default (150) would have stopped this
    usedAll(w.be, 1000);
    w.be.properties.set('PRO_ENABLED', '1'); // with subscriptions on, free users meet the cap
    expect(chat(w.be, u.token).error).toMatch(/מגבלה היומית הכללית/);
    // a bigger budget raises the cap: $100 / (2000×0.4 + 300×1.6)/1e6 per message / 30 days ≈ 2604
    w.be.properties.set('MONTHLY_AI_BUDGET', '100');
    usedAll(w.be, 2600);
    expect(chat(w.be, u.token).reply).toBeTruthy();
    usedAll(w.be, 2604);
    expect(chat(w.be, u.token).error).toMatch(/מגבלה היומית הכללית/);
    w.be.properties.set('CHAT_GLOBAL_DAILY_LIMIT', '50000');
    expect(chat(w.be, u.token).reply).toBeTruthy();
  });

  it('Pro users, and everyone while subscriptions are off, are not stopped by the shared cap; the monthly budget still is', () => {
    const w = world();
    const u = w.reg('u');
    usedAll(w.be, 5000);
    expect(chat(w.be, u.token).reply).toBeTruthy(); // subscriptions off: legacy, everyone counts as Pro
    w.be.properties.set('PRO_ENABLED', '1');
    expect(chat(w.be, u.token).error).toMatch(/מגבלה היומית הכללית/);
    w.be.post({ action: 'startTrial', token: u.token });
    expect(chat(w.be, u.token).reply).toBeTruthy();
    w.be.properties.set('AI_SPEND_' + new Date(T0).toISOString().slice(0, 7), '999');
    expect(chat(w.be, u.token).error).toMatch(/תקציב החודשי/);
  });
});

describe('(b) analytics skips instead of waiting for the lock', () => {
  it('track and landing return at once when the lock is busy; user writes still wait', () => {
    const w = world();
    const u = w.reg('u');
    w.be.setLockBusy(true);
    expect(w.be.post({ action: 'track', token: u.token, events: { 'screen:week': 1 } })).toEqual({ ok: true, skipped: true });
    expect(w.be.post({ action: 'landing', event: 'landing:view' })).toEqual({ ok: true, skipped: true });
    expect(w.be.sheets.Analytics?.data.length ?? 1).toBe(1);
    // a real write is not skipped: it waits (and here fails loudly, so the client keeps it in its outbox)
    expect(w.be.post({ action: 'putWeeks', token: u.token, weeks: [{ sundayDate: '2026-12-06', updatedAt: 1, data: { days: [] }, summary: {} }] }).error).toMatch(/Lock timeout/);
    w.be.setLockBusy(false);
    expect(w.be.post({ action: 'track', token: u.token, events: { 'screen:week': 1 } })).toEqual({ ok: true });
  });
});

describe('(c) launch mode', () => {
  it('new sign-ups can post without verifying for 48 h and get no verify mail; older accounts and codes are unchanged', () => {
    let t = T0;
    const w = world({ now: () => t });
    w.be.properties.set('VERIFY_POSTING', '1');
    w.be.properties.set('VERIFY_SINCE', '2026-01-01T00:00:00Z'); // nobody is grandfathered
    const old = w.reg('old');
    t += 72 * 36e5;
    expect(w.be.post({ action: 'setSiteConfig', token: w.admin.token, launchMode: true }).launch).toMatchObject({ on: true, graceHours: 48 });
    const fresh = w.reg('fresh');
    const mails = w.be.mails.length;
    expect(w.be.post({ action: 'createPost', token: fresh.token, text: 'שלום' }).post).toBeTruthy();
    expect(w.be.post({ action: 'sendVerifyCode', token: fresh.token })).toEqual({ ok: true, launchMode: true });
    expect(w.be.mails.length).toBe(mails);
    expect(w.be.post({ action: 'createPost', token: old.token, text: 'שלום' }).error).toMatch(/לאמת/); // signed up before: usual rule
    expect(w.be.post({ action: 'requestReset', email: 'fresh@example.com' })).toEqual({ ok: true });
    expect(w.be.mails.length).toBe(mails + 1); // reset codes still go out
    t += 49 * 36e5; // after 48 h the usual rule returns
    expect(w.be.post({ action: 'createPost', token: fresh.token, text: 'שוב' }).error).toMatch(/לאמת/);
    expect(w.be.post({ action: 'adminSettings', token: w.admin.token }).launch.on).toBe(true);
    w.be.post({ action: 'setSiteConfig', token: w.admin.token, launchMode: false });
    expect(w.be.post({ action: 'adminSettings', token: w.admin.token }).launch.on).toBe(false);
  });
});

describe('T67 parity: the Supabase port uses the same rules', () => {
  it('shared cap', () => {
    expect(chatGlobalLimitFor(0, 5, 'gpt-4.1-mini')).toBe(1000);
    expect(chatGlobalLimitFor(0, 100, 'gpt-4.1-mini')).toBe(2604);
    expect(chatGlobalLimitFor(50000, 5, 'gpt-4.1-mini')).toBe(50000);
    expect(chatGlobalLimitFor(0, 100, 'gpt-4o')).toBe(1000); // a pricier model: the floor
  });
  it('launch grace and the admin switch', () => {
    const created = new Date(T0).toISOString();
    expect(inLaunchGrace(true, created, T0 + 47 * 36e5)).toBe(true);
    expect(inLaunchGrace(true, created, T0 + 49 * 36e5)).toBe(false);
    expect(inLaunchGrace(false, created, T0 + 36e5)).toBe(false);
    expect(siteConfigPatch({}, { launchMode: true }).launchMode).toBe(true);
    expect(siteConfigPatch({}, {}).launchMode).toBeUndefined();
  });
});
