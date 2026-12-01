import { describe, expect, it } from 'vitest';
import {
  aiPerDay, canAddTracker, canStartTrial, daysLeft, isPro, mayShowProactive, noteDismissed, noteShown, planKind, prices, proOn,
  shekels, trackerLimit, trialDaysLeft, yearlySaving, type Entitlements,
} from '../src/plan';
import { toGpx, gpxFileName } from '../src/gpx';

const NOW = Date.parse('2026-12-01T10:00:00Z');
const D = 864e5;
const iso = (days: number) => new Date(NOW + days * D).toISOString();
// shapes as apps-script/server.js entitlements() returns them
const off: Entitlements = { enabled: false, tier: 'pro', pro: true, until: null, source: null, trialAvailable: false, limits: { chatDaily: 20, trackers: null } };
const free: Entitlements = { enabled: true, tier: 'free', pro: false, until: null, source: null, trialAvailable: true, limits: { chatDaily: 5, trackers: 2 },
  prices: { monthly: 19.9, yearly: 149, founding: 9.9, foundingLeft: 87, currency: 'ILS' } };
const trial = (d: number): Entitlements => ({ ...free, tier: 'pro', pro: true, until: iso(d), source: 'trial', trialAvailable: false, limits: { chatDaily: 60, trackers: null } });
const gift = (d: number): Entitlements => ({ ...trial(d), source: 'launch' });
const paid: Entitlements = { ...trial(20), source: 'paddle', status: 'active' };

describe('entitlements from the server', () => {
  it('with PRO_ENABLED off everything is hidden and unlimited', () => {
    for (const e of [null, off]) {
      expect(proOn(e)).toBe(false);
      expect(isPro(e, NOW)).toBe(false);
      expect(planKind(e, NOW)).toBe('free');
      expect(trackerLimit(e)).toBe(Infinity);
      expect(canAddTracker(50, e)).toBe(true);
      expect(aiPerDay(e)).toBeNull();
      expect(canStartTrial(e)).toBe(false);
    }
  });

  it('free: 2 trackers, 5 AI messages, a trial when the server allows it', () => {
    expect(planKind(free, NOW)).toBe('free');
    expect(trackerLimit(free)).toBe(2);
    expect(canAddTracker(1, free)).toBe(true);
    expect(canAddTracker(2, free)).toBe(false);
    expect(aiPerDay(free)).toBe(5);
    expect(canStartTrial(free)).toBe(true);
    expect(canStartTrial({ ...free, trialAvailable: false })).toBe(false);
  });

  it('trial, launch gift and paid Pro', () => {
    expect(planKind(trial(5), NOW)).toBe('trial');
    expect(trialDaysLeft(trial(5), NOW)).toBe(5);
    expect(daysLeft(trial(0.2), NOW)).toBe(1);
    expect(planKind(gift(9), NOW)).toBe('gift');
    expect(daysLeft(gift(9), NOW)).toBe(9);
    expect(trialDaysLeft(gift(9), NOW)).toBeNull();
    expect(planKind({ ...gift(9), source: 'gift' }, NOW)).toBe('gift');
    expect(planKind(paid, NOW)).toBe('pro');
    expect(daysLeft(paid, NOW)).toBeNull();
    expect(trackerLimit(paid)).toBe(Infinity);
    expect(aiPerDay(paid)).toBe(60);
  });

  it('a Pro end date in the past means free again, even before the next server refresh', () => {
    expect(isPro(trial(-0.1), NOW)).toBe(false);
    expect(planKind(trial(-1), NOW)).toBe('free');
  });

  it('admins are Pro with no end date', () => {
    expect(planKind({ ...free, pro: true, tier: 'pro', until: null, source: null }, NOW)).toBe('pro');
  });
});

describe('prices', () => {
  it('reads the server prices; founding disappears when the places are gone', () => {
    expect(prices(free)).toEqual({ monthly: 19.9, yearly: 149, founding: 9.9, foundingLeft: 87 });
    expect(prices({ ...free, prices: { monthly: 19.9, yearly: 149, founding: null, foundingLeft: 0 } }).founding).toBeNull();
  });
  it('formats shekels and the yearly saving (₪89.80, 38%)', () => {
    expect(shekels(19.9)).toBe('₪19.90');
    expect(shekels(149)).toBe('₪149');
    expect(yearlySaving({ monthly: 19.9, yearly: 149 })).toEqual({ pct: 38, ils: 89.8 });
  });
});

describe('proactive cards: one per 7 days, remembered when dismissed', () => {
  it('caps shown cards and dismissals at 7 days and never repeats a key', () => {
    let log = {};
    expect(mayShowProactive(log, 'M1', NOW)).toBe(true);
    log = noteShown(log, 'M1', NOW);
    expect(mayShowProactive(log, 'M1', NOW + 30 * D)).toBe(false); // same key never again
    expect(mayShowProactive(log, 'M4:2026-12', NOW + 3 * D)).toBe(false); // within 7 days of a card
    expect(mayShowProactive(log, 'M4:2026-12', NOW + 8 * D)).toBe(true);
    log = noteDismissed(log, NOW + 8 * D);
    expect(mayShowProactive(log, 'M8:12', NOW + 12 * D)).toBe(false); // within 7 days of a dismissal
    expect(mayShowProactive(log, 'M8:12', NOW + 16 * D)).toBe(true);
    expect(mayShowProactive(log, 'M8:12', NOW + 16 * D, { recentSupport: true })).toBe(false);
  });
});

describe('GPX export', () => {
  it('writes a valid track with times and escaped names', () => {
    const start = Date.parse('2026-12-01T06:00:00Z');
    const x = toGpx({ name: 'ריצה <בוקר> & ים', type: 'run', start, points: [[32.1, 34.8, 0], [32.1005, 34.8004, 30], [NaN, 1, 40]] });
    expect(x).toContain('<gpx version="1.1"');
    expect(x).toContain('&lt;בוקר&gt; &amp; ים');
    expect(x.match(/<trkpt /g)).toHaveLength(2);
    expect(x).toContain('<trkpt lat="32.100500" lon="34.800400"><time>2026-12-01T06:00:30.000Z</time></trkpt>');
    expect(gpxFileName(start)).toBe('mishmaat-2026-12-01-06-00.gpx');
  });
});
