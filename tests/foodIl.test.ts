import { describe, expect, it } from 'vitest';
import { IL_FOODS, ilToPer100, searchIl } from '../src/foodIl';

describe('built-in Israeli food list', () => {
  it('has at least 80 foods, each with sane per-100 g values and a portion', () => {
    expect(IL_FOODS.length).toBeGreaterThanOrEqual(80);
    for (const f of IL_FOODS) {
      expect(f.he.length).toBeGreaterThan(0);
      expect(f.en.length).toBeGreaterThan(0);
      expect(f.kcal).toBeGreaterThanOrEqual(0);
      expect(f.kcal).toBeLessThanOrEqual(900);
      expect(f.protein + f.carbs + f.fat).toBeLessThanOrEqual(100.5);
      expect(f.portion).toBeGreaterThan(0);
    }
  });

  it('has no duplicate Hebrew names', () => {
    const names = IL_FOODS.map((f) => f.he);
    expect(new Set(names).size).toBe(names.length);
  });

  it('finds foods by Hebrew and by English words', () => {
    expect(searchIl('חומוס').map((f) => f.he)).toContain('חומוס');
    expect(searchIl('hummus').map((f) => f.he)).toContain('חומוס');
    expect(searchIl('קוטג').map((f) => f.he)).toContain('קוטג׳ 5%');
    expect(searchIl('cottage 5').map((f) => f.he)).toContain('קוטג׳ 5%');
  });

  it('matches every word of the query', () => {
    const hits = searchIl('ביצה קשה');
    expect(hits.map((f) => f.he)).toEqual(['ביצה קשה']);
    expect(searchIl('zzzz-no-such-food')).toEqual([]);
  });

  it('turns a list entry into a per-100 food with its portion as the default grams', () => {
    const [first] = searchIl('פיתה');
    expect(ilToPer100(first)).toMatchObject({ name: 'פיתה', serving: 60 });
  });

  it('uses generic names only, no trademarked brand names', () => {
    const brands = ['ביסלי', 'במבה', 'קורנפלקס', 'אסם', 'תנובה', 'שטראוס', 'עלית', 'אוסם'];
    for (const f of IL_FOODS) for (const b of brands) expect(f.he.includes(b)).toBe(false);
  });
});
