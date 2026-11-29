import { describe, expect, it } from 'vitest';
import { questDaysLeft } from '../src/quest';

const at = (s: string) => new Date(s);

describe('quest days left', () => {
  it('counts calendar days to the server expiresAt', () => {
    // expires at the very start of Dec 15 (local): Dec 14 is the last day
    const exp = new Date(2026, 11, 15, 0, 0, 0).toISOString();
    expect(questDaysLeft('', exp, new Date(2026, 11, 1, 9))).toBe(13);
    expect(questDaysLeft('', exp, new Date(2026, 11, 13, 23))).toBe(1);
    expect(questDaysLeft('', exp, new Date(2026, 11, 14, 8))).toBe(0);
    expect(questDaysLeft('', exp, new Date(2026, 11, 15, 8))).toBeLessThan(0);
  });

  it('falls back to sign-up + 14 days without expiresAt', () => {
    const created = new Date(2026, 11, 1, 10).toISOString();
    expect(questDaysLeft(created, undefined, new Date(2026, 11, 1, 12))).toBe(14);
    expect(questDaysLeft(created, undefined, new Date(2026, 11, 15, 9))).toBe(0);
    expect(questDaysLeft(created, undefined, new Date(2026, 11, 15, 11))).toBeLessThan(0);
  });

  it('expiresAt wins over the sign-up date', () => {
    expect(questDaysLeft(at('2020-01-01T00:00:00Z').toISOString(), new Date(2026, 11, 20, 12).toISOString(), new Date(2026, 11, 18, 9))).toBe(2);
  });
});
