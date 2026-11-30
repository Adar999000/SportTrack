import { describe, expect, it } from 'vitest';
import { greetingFor, nextTaskFor } from '../src/today';
import { emptyDay } from '../src/model';
import type { Day } from '../src/types';

const day = (p: Partial<Day> = {}): Day => ({ ...emptyDay(), ...p });
const ran: Day['sport'] = { status: 'V', label: 'ריצה', countsAsWorkout: true };

describe('greeting by the hour', () => {
  it('morning, noon, evening, night', () => {
    expect(greetingFor(7)).toBe('בוקר טוב');
    expect(greetingFor(13)).toBe('צהריים טובים');
    expect(greetingFor(19)).toBe('ערב טוב');
    expect(greetingFor(22)).toBe('לילה טוב');
    expect(greetingFor(2)).toBe('לילה טוב');
  });
});

describe('next up by the hour', () => {
  it('07:00 empty day: breakfast', () => expect(nextTaskFor(day(), 7)).toBe('הבא בתור: ארוחת בוקר'));
  it('13:00 breakfast done: lunch', () => expect(nextTaskFor(day({ breakfast: 'V' }), 13)).toBe('הבא בתור: ארוחת צהריים'));
  it('13:00 empty day: still breakfast first', () => expect(nextTaskFor(day(), 13)).toBe('הבא בתור: ארוחת בוקר'));
  it('19:00 meals 1-2 done: dinner', () => expect(nextTaskFor(day({ breakfast: 'V', lunch: 'X' }), 19)).toBe('הבא בתור: ארוחת ערב'));
  it('22:00 empty day: close the day, never breakfast', () => {
    expect(nextTaskFor(day(), 22)).toBe('לסגור את היום: מסמנים מה היה');
    expect(nextTaskFor(day({ dinner: 'V' }), 22)).toBe('לסגור את היום: מסמנים מה היה');
  });
  it('22:00 partly filled: the latest missing thing first', () => {
    expect(nextTaskFor(day({ breakfast: 'V', lunch: 'V' }), 22)).toBe('הבא בתור: ארוחת ערב');
    expect(nextTaskFor(day({ breakfast: 'V', lunch: 'V', dinner: 'V' }), 22)).toBe('הבא בתור: ספורט');
    expect(nextTaskFor(day({ lunch: 'V', dinner: 'V', sport: ran }), 22)).toBe('לסגור את היום: מסמנים מה היה');
  });
  it('a text cell counts as filled', () => {
    expect(nextTaskFor(day({ text: { breakfast: 'חופשה' } }), 7)).not.toContain('בוקר');
  });
});
