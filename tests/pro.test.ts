import { describe, expect, it } from 'vitest';
import { aiPerDay, canAddTracker, canStartTrial, isPro, mayPrompt, notePrompt, prices, proOn, shekels, trackerLimit, trialDaysLeft, yearlySaving, type Entitlements } from '../src/plan';
import { toGpx, gpxFileName } from '../src/gpx';

const NOW = Date.parse('2026-12-01T10:00:00Z');
const free: Entitlements = { proEnabled: true, plan: 'free' };
const trial = (days: number): Entitlements => ({ proEnabled: true, plan: 'trial', trialEndsAt: new Date(NOW + days * 864e5).toISOString(), trialUsed: true });
const pro: Entitlements = { proEnabled: true, plan: 'pro', period: 'year' };

describe('entitlements', () => {
  it('everything is off and unlimited without Pro on the server', () => {
    for (const e of [null, { ...free, proEnabled: false }]) {
      expect(proOn(e)).toBe(false);
      expect(isPro(e, NOW)).toBe(false);
      expect(trackerLimit(e)).toBe(Infinity);
      expect(canAddTracker(50, e)).toBe(true);
      expect(aiPerDay(e)).toBeNull();
      expect(canStartTrial(e)).toBe(false);
    }
  });

  it('free plan: 2 trackers, 5 AI messages, trial available once', () => {
    expect(isPro(free, NOW)).toBe(false);
    expect(trackerLimit(free)).toBe(2);
    expect(canAddTracker(1, free)).toBe(true);
    expect(canAddTracker(2, free)).toBe(false);
    expect(aiPerDay(free)).toBe(5);
    expect(canStartTrial(free)).toBe(true);
    expect(canStartTrial({ ...free, trialUsed: true })).toBe(false);
  });

  it('server limits win over the defaults', () => {
    expect(trackerLimit({ ...free, limits: { trackers: 3 } })).toBe(3);
    expect(aiPerDay({ ...free, limits: { aiPerDay: 8 } })).toBe(8);
  });

  it('an active trial unlocks Pro and counts days left; an ended one does not', () => {
    expect(isPro(trial(5), NOW)).toBe(true);
    expect(trialDaysLeft(trial(5), NOW)).toBe(5);
    expect(trialDaysLeft(trial(0.2), NOW)).toBe(1);
    expect(isPro(trial(-1), NOW)).toBe(false);
    expect(trialDaysLeft(trial(-1), NOW)).toBe(0);
    expect(trialDaysLeft(free, NOW)).toBeNull();
    expect(trackerLimit(trial(3))).toBe(Infinity);
  });

  it('paid Pro: unlimited trackers, 60 AI messages', () => {
    expect(isPro(pro, NOW)).toBe(true);
    expect(trackerLimit(pro)).toBe(Infinity);
    expect(aiPerDay(pro)).toBe(60);
  });
});

describe('prices', () => {
  it('uses the published prices unless the server sends others', () => {
    expect(prices(free)).toEqual({ month: 19.9, year: 149, founding: 9.9 });
    expect(prices({ ...free, prices: { month: 25, founding: null } })).toEqual({ month: 25, year: 149, founding: null });
  });
  it('formats shekels and the yearly saving', () => {
    expect(shekels(19.9)).toBe('₪19.90');
    expect(shekels(149)).toBe('₪149');
    expect(yearlySaving({ month: 19.9, year: 149, founding: null })).toBe(38);
  });
});

describe('soft prompts: at most one a day', () => {
  it('allows one prompt per user per day', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    expect(mayPrompt('u1', NOW, store)).toBe(true);
    notePrompt('u1', NOW, store);
    expect(mayPrompt('u1', NOW + 3600e3, store)).toBe(false);
    expect(mayPrompt('u2', NOW, store)).toBe(true);
    expect(mayPrompt('u1', NOW + 864e5, store)).toBe(true);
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
