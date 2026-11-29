import { describe, expect, it } from 'vitest';
import { lastMarkDate, retentionNote, type RetentionCtx } from '../src/retention';
import { week } from './helpers';

// 2026-12-06 is a Sunday
const W1 = '2026-12-06', W2 = '2026-12-13';
const base = (o: Partial<RetentionCtx> = {}): RetentionCtx => ({ today: W1, hour: 20, created: W1, name: 'דנה', weeks: [], sent: {}, ...o });
const marked = (sunday: string, days: number[], full = false) => {
  const str = Array.from({ length: 7 }, (_, i) => (days.includes(i) ? 'V' : '.')).join('');
  return week(sunday, { l: str, ...(full ? { b: str, d: str, sport: Array.from({ length: 7 }, (_, i) => (days.includes(i) ? 'ריצה' : null)) } : {}) });
};

describe('last mark', () => {
  it('finds the latest marked day across weeks', () => {
    expect(lastMarkDate([])).toBeNull();
    expect(lastMarkDate([marked(W1, [1, 3]), marked(W2, [0])])).toBe(W2);
  });
});

describe('retention notes', () => {
  it('1.1 evening of the sign-up day, once, only with nothing for dinner/sport', () => {
    expect(retentionNote(base())?.key).toBe('d1');
    expect(retentionNote(base({ sent: { d1: W1 } }))).toBeNull();
    expect(retentionNote(base({ hour: 15 }))).toBeNull();
  });

  it('1.2 morning of day 2 when nothing was marked yesterday or today', () => {
    expect(retentionNote(base({ today: '2026-12-07', hour: 8 }))?.key).toBe('d2');
    expect(retentionNote(base({ today: '2026-12-07', hour: 8, weeks: [marked(W1, [0])] }))).toBeNull();
  });

  it('1.3 after two empty days, at most every 3 days', () => {
    const weeks = [marked(W1, [0])]; // last mark Sunday 6th
    expect(retentionNote(base({ today: '2026-12-09', hour: 12, weeks, sent: { d2: W1 } }))?.key).toBe('d3');
    expect(retentionNote(base({ today: '2026-12-10', hour: 12, weeks, sent: { d2: W1, d3: '2026-12-09' } }))).toBeNull();
    expect(retentionNote(base({ today: '2026-12-08', hour: 12, weeks, sent: { d2: W1 } }))).toBeNull(); // only one empty day
  });

  it('1.7 welcome back after 5–14 days, once per gap', () => {
    const weeks = [marked(W1, [0])];
    const r = retentionNote(base({ today: '2026-12-12', hour: 12, weeks, sent: { d2: W1 } }));
    expect(r?.key).toBe('back:' + W1);
    expect(r?.text).toContain('ברוך/ה השב/ה');
    expect(retentionNote(base({ today: '2026-12-12', hour: 12, weeks, sent: { d2: W1, ['back:' + W1]: '2026-12-11' } }))).toBeNull();
    expect(retentionNote(base({ today: '2026-12-25', hour: 12, weeks, sent: { d2: W1 } }))).toBeNull(); // past 14 days
  });

  it('1.4 day 7 summary on any weekday, with first-week numbers', () => {
    const weeks = [marked(W1, [0, 1], true), marked(W2, [0])];
    const r = retentionNote(base({ today: W2, hour: 12, weeks, sent: { d2: W1 } }));
    expect(r?.key).toBe('d7');
    expect(r?.text).toContain('2 אימונים ו-2 ימים מלאים');
    expect(retentionNote(base({ today: W2, hour: 12, weeks, sent: { d2: W1, d7: W2 } }))).toBeNull();
  });

  it('nothing at night or once today is marked', () => {
    const weeks = [marked(W1, [0])];
    expect(retentionNote(base({ today: '2026-12-12', hour: 2, weeks, sent: { d2: W1 } }))).toBeNull();
    expect(retentionNote(base({ today: W1, hour: 12, weeks, sent: { d1: W1 } }))).toBeNull();
  });

  it('1.6 a new friend sign-up is an event, shown once, first name only', () => {
    const items = [{ date: W1, kind: 'referral', label: 'חבר הצטרף: יוסי כהן' }, { date: W1, kind: 'quest', label: 'x' }];
    const r = retentionNote(base({ hour: 12, items }));
    expect(r).toMatchObject({ event: true });
    expect(r?.text).toContain('יוסי');
    expect(r?.text).not.toContain('כהן');
    expect(retentionNote(base({ hour: 12, items, sent: { [r!.key]: W1 } }))).toBeNull();
  });

  it('1.5 a recent freeze that keeps the streak is an event', () => {
    const r = retentionNote(base({ today: '2026-12-09', hour: 12, frozenDays: ['2026-12-08'], streakWithFreeze: 4, weeks: [marked(W1, [3])] }));
    expect(r).toMatchObject({ key: 'freeze:2026-12-08', event: true });
    expect(r?.text).toContain('4');
    expect(retentionNote(base({ today: '2026-12-09', hour: 12, frozenDays: ['2026-12-08'], streakWithFreeze: 0, weeks: [marked(W1, [3])] }))).toBeNull();
  });
});
