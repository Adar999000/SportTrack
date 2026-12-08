import { describe, expect, it } from 'vitest';
import { bests, e1rm, prsIn, lastSets, volume, type StrengthSession } from '../src/strength';

const ses = (id: string, start: number, kg: number, reps: number): StrengthSession => ({ id, name: 'x', start, end: start + 1, exercises: [{ id: 'bench', sets: [{ kg, reps, done: true }, { kg: 999, reps: 1, done: false }] }] });

describe('strength log', () => {
  it('estimates 1RM (Epley) and volume of done sets only', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.3, 1);
    expect(volume(ses('a', 1, 60, 10))).toBe(600);
  });
  it('finds bests, PRs and the previous sets', () => {
    const a = ses('a', 1, 60, 10), b = ses('b', 2, 70, 8), c = ses('c', 3, 60, 5);
    const all = [c, b, a];
    expect(bests(all).bench.kg).toBe(70);
    expect(prsIn(b, all)).toEqual(['bench']);
    expect(prsIn(c, all)).toEqual([]);
    expect(lastSets('bench', all, 3)[0].kg).toBe(70);
  });
});

import { reactionFor } from '../src/chatReact';
describe('chat reactions', () => {
  it('reacts like a friend would, and stays quiet otherwise', () => {
    expect(reactionFor('לא עוזר לי')).toBe('😔');
    expect(reactionFor('לא אתונה ומשהו זול')).toBe('👍');
    expect(reactionFor('אני נוסע עם בת זוג')).toBe('❤️');
    expect(reactionFor('התאמנתי היום')).toBe('💪');
    expect(reactionFor('Thanks!')).toBe('🙏');
    expect(reactionFor('מה המגמה שלי בחודש האחרון?')).toBeNull();
  });
});
