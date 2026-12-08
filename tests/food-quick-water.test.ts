import { describe, expect, it } from 'vitest';
import {
  FAV_MAX, RECENT_MAX, WATER_GOAL_DEFAULT, clampGlasses, clampWaterGoal, fromQuick, getQuick, getWater, isFav, pushRecent,
  saveQuick, setWater, setWaterGoal, toggleFav, waterGoal, waterPct, type FoodItem, type QuickDoc,
} from '../src/food';

const item = (name: string, kcal = 100): FoodItem => ({ id: name, name, grams: 100, kcal, protein: 1, carbs: 2, fat: 3, slot: 'lunch', source: 'search' });
const empty: QuickDoc = { recent: [], fav: [] };

describe('food quick add', () => {
  it('keeps recents newest first, one per name, capped', () => {
    let d = pushRecent(empty, [item('Apple'), item('Rice')]);
    expect(d.recent.map((x) => x.name)).toEqual(['Rice', 'Apple']);
    d = pushRecent(d, [item('apple ', 120)]);
    expect(d.recent.map((x) => x.name)).toEqual(['apple ', 'Rice']);
    expect(d.recent[0].kcal).toBe(120);
    for (let i = 0; i < 20; i++) d = pushRecent(d, [item('f' + i)]);
    expect(d.recent.length).toBe(RECENT_MAX);
    expect(d.recent[0]).not.toHaveProperty('id');
  });
  it('stars and unstars by name, capped', () => {
    let d = toggleFav(empty, item('Yogurt'));
    expect(isFav(d, 'yogurt')).toBe(true);
    d = toggleFav(d, item('YOGURT'));
    expect(isFav(d, 'Yogurt')).toBe(false);
    for (let i = 0; i < FAV_MAX + 5; i++) d = toggleFav(d, item('x' + i));
    expect(d.fav.length).toBe(FAV_MAX);
  });
  it('adds a quick food to a meal as a fresh item, and saves the doc', () => {
    const x = fromQuick(pushRecent(empty, [item('Egg', 70)]).recent[0], 'breakfast');
    expect(x).toMatchObject({ name: 'Egg', kcal: 70, slot: 'breakfast' });
    expect(x.id).toMatch(/^[a-z0-9]+$/);
    saveQuick(toggleFav(empty, item('Tea')));
    expect(getQuick().fav.map((f) => f.name)).toEqual(['Tea']);
  });
});

describe('water', () => {
  it('clamps glasses and the goal', () => {
    expect(clampGlasses(-2)).toBe(0);
    expect(clampGlasses(4.6)).toBe(5);
    expect(clampGlasses(99)).toBe(30);
    expect(clampWaterGoal(0)).toBe(1);
    expect(clampWaterGoal(NaN)).toBe(WATER_GOAL_DEFAULT);
    expect(clampWaterGoal(50)).toBe(20);
    expect(waterPct(4, 8)).toBe(50);
    expect(waterPct(12, 8)).toBe(100);
  });
  it('stores glasses per day and a goal of 8 that can change', () => {
    expect(waterGoal()).toBe(8);
    expect(getWater('2026-12-08')).toBe(0);
    setWater('2026-12-08', 3);
    expect(getWater('2026-12-08')).toBe(3);
    expect(getWater('2026-12-07')).toBe(0);
    setWater('2026-12-08', 0);
    expect(getWater('2026-12-08')).toBe(0);
    expect(setWaterGoal(10)).toBe(10);
    expect(waterGoal()).toBe(10);
  });
});
