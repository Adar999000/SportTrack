import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, unknown>();
vi.mock('../src/docs', () => ({
  getDoc: (id: string) => store.get(id) ?? null,
  putDoc: (id: string, data: unknown) => { if (data === null) store.delete(id); else store.set(id, data); },
  docsWithPrefix: (p: string) => [...store.entries()].filter(([k]) => k.startsWith(p)),
}));
import { changeFromFirst, cleanValues, deleteMeasurement, listMeasurements, saveMeasurement, series } from '../src/measurements';

beforeEach(() => store.clear());

describe('body measurements', () => {
  it('keeps only valid numbers in range, with one decimal and a decimal comma', () => {
    expect(cleanValues({ waist: '84,56', belly: '', chest: 'abc', hips: 400, arm: '35', fat: 1 })).toEqual({ waist: 84.6, arm: 35 });
    expect(cleanValues({ fat: '22.5' })).toEqual({ fat: 22.5 });
  });

  it('saves one doc per date, merges a second entry for the same date and refuses empty input', () => {
    expect(saveMeasurement('2026-12-01', { waist: 90 })).toBe(true);
    expect(saveMeasurement('2026-12-01', { hips: 100 })).toBe(true);
    expect(saveMeasurement('2026-12-01', { waist: '' })).toBe(false);
    expect(saveMeasurement('01/12/2026', { waist: 90 })).toBe(false);
    expect(listMeasurements()).toEqual([{ date: '2026-12-01', values: { waist: 90, hips: 100 } }]);
  });

  it('lists oldest first, builds a series per metric and deletes a date', () => {
    saveMeasurement('2026-12-15', { waist: 86, fat: 20 });
    saveMeasurement('2026-12-01', { waist: 90 });
    saveMeasurement('2027-01-01', { waist: 84 });
    const list = listMeasurements();
    expect(list.map((m) => m.date)).toEqual(['2026-12-01', '2026-12-15', '2027-01-01']);
    expect(series(list, 'waist').map((p) => p.value)).toEqual([90, 86, 84]);
    expect(series(list, 'fat')).toEqual([{ date: '2026-12-15', value: 20 }]);
    deleteMeasurement('2026-12-15');
    expect(series(listMeasurements(), 'waist').map((p) => p.value)).toEqual([90, 84]);
  });

  it('reports the change from the first measurement, and nothing for a single point', () => {
    const list = [{ date: '2026-12-01', values: { waist: 90 } }, { date: '2027-01-01', values: { waist: 84.6 } }];
    expect(changeFromFirst(series(list, 'waist'))).toMatchObject({ delta: -5.4, pct: -6, first: { value: 90 }, last: { value: 84.6 } });
    expect(changeFromFirst(series(list.slice(0, 1), 'waist'))).toBeNull();
  });
});
