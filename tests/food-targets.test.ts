import { describe, expect, it } from 'vitest';
import {
  MEALS_MAX, PROTEIN_PER_KG, FAT_SHARE, mealItems, mealKcal, proteinHint, removeMeal, saveMeal, target, totals,
  type FoodItem, type NutriProfile, type QuickDoc,
} from '../src/food';

const man: NutriProfile = { sex: 'male', age: 35, heightCm: 180, activity: 1.55, goal: 'keep' };
const food = (name: string, kcal = 100, protein = 10): FoodItem => ({ id: name, name, grams: 100, kcal, protein, carbs: 5, fat: 2, slot: 'lunch', source: 'search' });

describe('daily macro targets', () => {
  it('protein follows body weight and goal', () => {
    const w = 80;
    expect(target({ ...man, goal: 'lose' }, w)!.protein).toBe(Math.round(w * PROTEIN_PER_KG.lose));
    expect(target({ ...man, goal: 'keep' }, w)!.protein).toBe(Math.round(w * PROTEIN_PER_KG.keep));
    expect(target({ ...man, goal: 'gain' }, w)!.protein).toBe(Math.round(w * PROTEIN_PER_KG.gain));
  });

  it('keeps protein per kg inside the 1.6–2.2 g range', () => {
    for (const g of Object.values(PROTEIN_PER_KG)) {
      expect(g).toBeGreaterThanOrEqual(1.6);
      expect(g).toBeLessThanOrEqual(2.2);
    }
  });

  it('fat is a share of the calories and carbs are the remainder', () => {
    const t = target(man, 80)!;
    expect(t.fat).toBe(Math.round((t.kcal * FAT_SHARE) / 9));
    expect(t.carbs).toBe(Math.round((t.kcal - t.protein * 4 - t.fat * 9) / 4));
    // the macros add back up to the calorie target (within rounding)
    expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - t.kcal)).toBeLessThanOrEqual(4);
  });

  it('carbs never go negative, even when protein alone is above the calories', () => {
    const t = target({ ...man, sex: 'female', heightCm: 120, age: 14, activity: 1.2, goal: 'gain' }, 200)!;
    expect(t.carbs).toBeGreaterThanOrEqual(0);
  });

  it('uses the weight from the profile when no weight is passed', () => {
    expect(target({ ...man, weightKg: 70 }, null)).toEqual(target({ ...man, weightKg: 70 }, 70));
  });

  it('returns null without a profile or a weight', () => {
    expect(target(null, 80)).toBeNull();
    expect(target(man, null)).toBeNull();
  });
});

describe('protein hint', () => {
  const tg = { kcal: 2000, protein: 140, carbs: 200, fat: 60 };
  it('stays quiet before 18:00', () => {
    expect(proteinHint(totals([]), tg, 17)).toBeNull();
  });
  it('shows a rounded gap after 18:00 when at least 30 g are missing', () => {
    const sum = totals([food('a', 300, 60)]); // 80 g missing
    expect(proteinHint(sum, tg, 19)).toBe(80);
    const near = totals([food('b', 300, 115)]); // 25 g missing: below the threshold
    expect(proteinHint(near, tg, 19)).toBeNull();
  });
  it('is off without a target', () => {
    expect(proteinHint(totals([]), null, 20)).toBeNull();
  });
});

describe('saved meals', () => {
  const base: QuickDoc = { recent: [], fav: [] };

  it('saves a named meal with its foods, newest first', () => {
    const d1 = saveMeal(base, 'ארוחת הבוקר הרגילה שלי', [food('ביצים'), food('לחם')], 'm1');
    const d2 = saveMeal(d1, 'ארוחת ערב', [food('סלט')], 'm2');
    expect(d2.meals!.map((m) => m.id)).toEqual(['m2', 'm1']);
    expect(d2.meals![1].items.map((x) => x.name)).toEqual(['ביצים', 'לחם']);
  });

  it('ignores empty names and empty meals', () => {
    expect(saveMeal(base, '   ', [food('a')])).toBe(base);
    expect(saveMeal(base, 'ריק', [])).toBe(base);
  });

  it('caps the list at MEALS_MAX', () => {
    let d: QuickDoc = base;
    for (let i = 0; i < MEALS_MAX + 3; i++) d = saveMeal(d, 'm' + i, [food('x')], 'id' + i);
    expect(d.meals!.length).toBe(MEALS_MAX);
    expect(d.meals![0].id).toBe('id' + (MEALS_MAX + 2));
  });

  it('removes one meal and keeps the rest', () => {
    const d = saveMeal(saveMeal(base, 'a', [food('x')], 'a'), 'b', [food('y')], 'b');
    const r = removeMeal(d, 'a');
    expect(r.meals!.map((m) => m.id)).toEqual(['b']);
  });

  it('adds every food of a meal to one slot as new items', () => {
    const d = saveMeal(base, 'ארוחה', [food('a', 100), food('b', 250)], 'm');
    const items = mealItems(d.meals![0], 'dinner');
    expect(items.map((x) => x.name)).toEqual(['a', 'b']);
    expect(items.every((x) => x.slot === 'dinner')).toBe(true);
    expect(items[0].id).not.toBe(items[1].id);
    expect(mealKcal(d.meals![0])).toBe(350);
  });

  it('does not touch the recents and favourites already in the doc', () => {
    const d: QuickDoc = { recent: [{ name: 'r', grams: 1, kcal: 1, protein: 0, carbs: 0, fat: 0, source: 'search' }], fav: [], };
    const s = saveMeal(d, 'ארוחה', [food('a')], 'm');
    expect(s.recent).toEqual(d.recent);
    expect(s.fav).toEqual(d.fav);
  });
});
