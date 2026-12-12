import { describe, expect, it } from 'vitest';
import { week } from './helpers';
import { buildWrapped, wrappedOpen, type WrappedInput } from '../src/wrapped';
import type { StrengthSession } from '../src/strength';

const set = (kg: number, reps: number) => ({ kg, reps, done: true });
const ses = (id: string, start: number, ex: string, sets: ReturnType<typeof set>[]): StrengthSession => ({ id, name: 'x', start, end: start + 1, exercises: [{ id: ex, sets }] });
const base = (o: Partial<WrappedInput> = {}): WrappedInput => ({ year: 2026, weeks: [], sessions: [], rewards: null, showWeight: false, today: '2026-12-20', ...o });
// 2026-12-06 is a Sunday
const busy = week('2026-12-06', { b: 'VVVVVV.', l: 'VVVVVV.', d: 'VVVVVV.', sport: ['ריצה', null, 'ריצה', null, 'ריצה', null, null], weight: 80 });

describe('wrapped', () => {
  it('opens in December, or any time for an admin preview', () => {
    expect(wrappedOpen(new Date(2026, 11, 3))).toBe(true);
    expect(wrappedOpen(new Date(2026, 5, 3))).toBe(false);
    expect(wrappedOpen(new Date(2026, 5, 3), true)).toBe(true);
  });

  it('shows no cards (nothing invented) when there is no data', () => {
    expect(buildWrapped(base())).toEqual([]);
    expect(buildWrapped(base({ weeks: [week('2026-12-06')] }))).toEqual([]);
  });

  it('counts workouts and full days of the year only', () => {
    const old = week('2025-12-07', { b: 'VVVVVVV', l: 'VVVVVVV', d: 'VVVVVVV', sport: ['ריצה', 'ריצה', null, null, null, null, null] });
    const cards = buildWrapped(base({ weeks: [old, busy] }));
    const c = cards.find((x) => x.id === 'workouts')!;
    expect(c.big).toBe('3');
    expect(c.sub).toContain('3'); // 3 full days: the days with all three meals and a workout
  });

  it('finds the longest lunch streak within the year', () => {
    const cards = buildWrapped(base({ weeks: [busy] }));
    expect(cards.find((x) => x.id === 'streak')!.big).toBe('6');
  });

  it('shows weight only when the user chose to, and only with two weigh-ins', () => {
    const a = week('2026-11-29', { weight: 84, l: 'V......' }), b = week('2026-12-13', { weight: 81.5, l: 'V......' });
    expect(buildWrapped(base({ weeks: [a, b] })).some((c) => c.id === 'weight')).toBe(false);
    const w = buildWrapped(base({ weeks: [a, b], showWeight: true })).find((c) => c.id === 'weight')!;
    expect(w.big).toBe('−2.5');
    expect(buildWrapped(base({ weeks: [b], showWeight: true })).some((c) => c.id === 'weight')).toBe(false);
  });

  it('picks the most common exercise and its personal record', () => {
    const t = (d: string) => new Date(d + 'T10:00:00').getTime();
    const sessions = [ses('1', t('2026-03-01'), 'bench', [set(60, 10), set(60, 8)]), ses('2', t('2026-04-01'), 'bench', [set(70, 5)]), ses('3', t('2026-05-01'), 'squat', [set(100, 5)]), ses('4', t('2025-05-01'), 'squat', [set(200, 5), set(200, 5), set(200, 5), set(200, 5)])];
    const c = buildWrapped(base({ sessions })).find((x) => x.id === 'strength')!;
    expect(c.sub).toContain('70');
    expect(c.story.title).toContain('70');
  });

  it('adds coins and level only when there are coins', () => {
    expect(buildWrapped(base({ rewards: { lifetime: 0, level: { n: 1, name: 'x' } } })).length).toBe(0);
    const c = buildWrapped(base({ rewards: { lifetime: 1234, level: { n: 4, name: 'x' } } }))[0];
    expect(c.id).toBe('coins');
    expect(c.big).toBe('1,234');
  });
});
