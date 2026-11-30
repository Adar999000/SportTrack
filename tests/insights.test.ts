import { describe, expect, it } from 'vitest';
import { direction, linePath, shiftMonth, signed, todayIndex, trendSummary, type WeeklyPlan } from '../src/insights';

describe('weekly plan', () => {
  const plan: WeeklyPlan = { week: '2026-12-06', habit: 'x', days: Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${String(6 + i).padStart(2, '0')}`, workout: 'w', meal: 'm', tip: 't' })) };
  it('finds today in the plan week, or -1 for a plan for next week', () => {
    expect(todayIndex(plan, '2026-12-08')).toBe(2);
    expect(todayIndex(plan, '2026-12-01')).toBe(-1);
  });
});

describe('changes', () => {
  it('formats signed numbers with a real minus sign', () => {
    expect(signed(3)).toBe('+3');
    expect(signed(-2)).toBe('−2');
    expect(signed(0)).toBe('0');
    expect(signed(-1.26, 1)).toBe('−1.3');
    expect(signed(null)).toBeNull();
  });
  it('gives a direction for words and icons', () => {
    expect(direction(2)).toBe('up');
    expect(direction(-1)).toBe('down');
    expect(direction(0)).toBe('same');
    expect(direction(null)).toBeNull();
  });
});

describe('line chart path', () => {
  it('maps values into the box and leaves gaps for missing weeks', () => {
    const r = linePath([0, 50, null, 100], 100, 50, 0);
    expect(r.min).toBe(0);
    expect(r.max).toBe(100);
    expect(r.d).toBe('M0 50 L33.3 25 M100 0');
    expect(r.pts[2]).toBeNull();
  });
  it('a flat series sits in the middle; no data gives an empty path', () => {
    expect(linePath([5, 5], 100, 40, 0).d).toBe('M0 20 L100 20');
    expect(linePath([0, 0], 100, 40, 4).d).toBe('M4 36 L96 36');
    expect(linePath([null, null], 100, 40).d).toBe('');
  });
  it('summarizes the trend', () => {
    expect(trendSummary([null, 80, 79.5, null, 78.2])).toEqual({ last: 78.2, change: -1.8 });
    expect(trendSummary([null])).toEqual({ last: null, change: null });
  });
});

describe('months', () => {
  it('moves across year boundaries', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });
});
