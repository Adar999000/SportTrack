import { describe, expect, it } from 'vitest';
import { fromPer100, scale, slotNow, target, totals } from '../src/food';

describe('calories', () => {
  it('daily target (Mifflin-St Jeor) with a safe floor and macros', () => {
    const t = target({ sex: 'male', age: 30, heightCm: 180, activity: 1.55, goal: 'keep' }, 80)!;
    expect(t.kcal).toBe(2760); // (800 + 1125 - 150 + 5) × 1.55 = 2759 → 2760
    expect(t.protein).toBe(Math.round(80 * 1.6)); // protein by weight: 1.6 g/kg when keeping
    expect(target({ sex: 'female', age: 60, heightCm: 150, activity: 1.2, goal: 'lose' }, 45)!.kcal).toBe(1200);
    expect(target(null, 80)).toBeNull();
  });
  it('scales items and builds from per-100g values', () => {
    const x = fromPer100({ name: 'קוטג׳', kcal: 95, protein: 11, carbs: 2, fat: 5 }, 250, 'lunch', 'search');
    expect(x).toMatchObject({ kcal: 238, protein: 28, grams: 250 });
    expect(scale(x, 125).kcal).toBe(119);
    expect(totals([x, x]).kcal).toBe(476);
    expect(slotNow(8)).toBe('breakfast'); expect(slotNow(13)).toBe('lunch'); expect(slotNow(20)).toBe('dinner');
  });
});
