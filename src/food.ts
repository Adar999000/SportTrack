/**
 * Calorie tracking: foods per day (synced docs `food:<date>`), a daily target from the nutrition profile,
 * and lookups in Open Food Facts (barcode / search, free, no key). Photo and free-text estimates come from the server (AI).
 */
import { getDoc, putDoc } from './docs';
import { allWeeks } from './store';

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const SLOT_NAMES: Record<MealSlot, string> = { breakfast: 'בוקר', lunch: 'צהריים', dinner: 'ערב', snack: 'נשנושים' };

export interface FoodItem { id: string; name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; slot: MealSlot; source: 'photo' | 'text' | 'barcode' | 'search' | 'manual' }
export interface FoodDay { items: FoodItem[] }
export interface NutriProfile { sex: 'male' | 'female'; age: number; heightCm: number; activity: 1.2 | 1.375 | 1.55 | 1.725; goal: 'lose' | 'keep' | 'gain'; weightKg?: number }

export const getFoodDay = (date: string): FoodDay => getDoc<FoodDay>('food:' + date) ?? { items: [] };
export const saveFoodDay = (date: string, d: FoodDay) => putDoc('food:' + date, d.items.length ? d : null);
export const getNutri = () => getDoc<NutriProfile>('nutri:profile');
export const saveNutri = (p: NutriProfile) => putDoc('nutri:profile', p);
export const newId = () => Math.random().toString(36).slice(2, 10);

export interface Totals { kcal: number; protein: number; carbs: number; fat: number }
export const totals = (items: FoodItem[]): Totals => items.reduce((t, x) => ({ kcal: t.kcal + x.kcal, protein: t.protein + x.protein, carbs: t.carbs + x.carbs, fat: t.fat + x.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

/** The latest weight the user entered (weekly start weight), or null. */
export function latestWeight(): number | null {
  const w = allWeeks().filter((x) => typeof x.startWeight === 'number').sort((a, b) => b.sundayDate.localeCompare(a.sundayDate))[0];
  return w ? (w.startWeight as number) : null;
}

/** Daily target: Mifflin-St Jeor BMR × activity, ±400 kcal for the goal; macros 30% protein / 40% carbs / 30% fat. */
export function target(p: NutriProfile | null, weight: number | null): Totals | null {
  weight = weight ?? p?.weightKg ?? null;
  if (!p || !weight) return null;
  const bmr = 10 * weight + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const kcal = Math.round((bmr * p.activity + (p.goal === 'lose' ? -400 : p.goal === 'gain' ? 300 : 0)) / 10) * 10;
  const safe = Math.max(p.sex === 'male' ? 1500 : 1200, kcal);
  return { kcal: safe, protein: Math.round((safe * 0.3) / 4), carbs: Math.round((safe * 0.4) / 4), fat: Math.round((safe * 0.3) / 9) };
}

/** Scale an item to a new weight in grams. */
export function scale(x: FoodItem, grams: number): FoodItem {
  const f = x.grams > 0 ? grams / x.grams : 1;
  return { ...x, grams, kcal: Math.round(x.kcal * f), protein: Math.round(x.protein * f), carbs: Math.round(x.carbs * f), fat: Math.round(x.fat * f) };
}

export interface Per100 { name: string; kcal: number; protein: number; carbs: number; fat: number; serving?: number }
function fromOff(p: any): Per100 | null {
  const n = p?.nutriments ?? {};
  const kcal = Number(n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : NaN));
  const name = String(p?.product_name_he || p?.product_name || '').trim();
  if (!name || !Number.isFinite(kcal)) return null;
  const serving = parseFloat(String(p?.serving_size || '')) || undefined;
  return { name, kcal: Math.round(kcal), protein: Math.round(Number(n.proteins_100g) || 0), carbs: Math.round(Number(n.carbohydrates_100g) || 0), fat: Math.round(Number(n.fat_100g) || 0), serving };
}
const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'product_name,product_name_he,nutriments,serving_size';

export async function lookupBarcode(code: string): Promise<Per100 | null> {
  const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (!r.ok) return null;
  const j = await r.json();
  return j?.status === 1 ? fromOff(j.product) : null;
}
export async function searchFoods(q: string): Promise<Per100[]> {
  const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=15&fields=${FIELDS}`);
  if (!r.ok) return [];
  const j = await r.json();
  return (j?.products ?? []).map(fromOff).filter(Boolean) as Per100[];
}
export const fromPer100 = (p: Per100, grams: number, slot: MealSlot, source: FoodItem['source']): FoodItem => ({
  id: newId(), name: p.name, grams, slot, source,
  kcal: Math.round((p.kcal * grams) / 100), protein: Math.round((p.protein * grams) / 100), carbs: Math.round((p.carbs * grams) / 100), fat: Math.round((p.fat * grams) / 100),
});

/** Downscale a photo to ≤ 768 px JPEG (keeps the upload small and the AI cost low). */
export async function photoToDataUrl(file: File, max = 768): Promise<string> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

/** The meal slot that fits the current hour. */
export function slotNow(h = new Date().getHours()): MealSlot {
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 22 ? 'dinner' : 'snack';
}

// ---------------------------------------------------------------- quick add: recents and favourites (synced doc)

export interface QuickFood { name: string; grams: number; kcal: number; protein: number; carbs: number; fat: number; source: FoodItem['source'] }
export interface QuickDoc { recent: QuickFood[]; fav: QuickFood[] }
export const RECENT_MAX = 10;
export const FAV_MAX = 30;
const QUICK = 'nutri:quick';
const sameFood = (a: { name: string }, b: { name: string }) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
const quickOf = (x: FoodItem | QuickFood): QuickFood => ({ name: x.name, grams: x.grams, kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat, source: x.source });
export const getQuick = (): QuickDoc => { const d = getDoc<Partial<QuickDoc>>(QUICK); return { recent: d?.recent ?? [], fav: d?.fav ?? [] }; };
export const saveQuick = (d: QuickDoc) => putDoc(QUICK, d.recent.length || d.fav.length ? d : null);

/** Newest first, one entry per food name, at most RECENT_MAX. */
export function pushRecent(d: QuickDoc, items: (FoodItem | QuickFood)[]): QuickDoc {
  let recent = d.recent;
  for (const x of items) recent = [quickOf(x), ...recent.filter((r) => !sameFood(r, x))];
  return { ...d, recent: recent.slice(0, RECENT_MAX) };
}
export const isFav = (d: QuickDoc, name: string) => d.fav.some((f) => sameFood(f, { name }));
/** Star or unstar a food (by name); new favourites go first, at most FAV_MAX. */
export function toggleFav(d: QuickDoc, x: FoodItem | QuickFood): QuickDoc {
  return isFav(d, x.name) ? { ...d, fav: d.fav.filter((f) => !sameFood(f, x)) } : { ...d, fav: [quickOf(x), ...d.fav].slice(0, FAV_MAX) };
}
/** A quick food as a new item in a meal. */
export const fromQuick = (q: QuickFood, slot: MealSlot): FoodItem => ({ ...quickOf(q), id: newId(), slot });

// ---------------------------------------------------------------- water (glasses per day, synced docs)

export const WATER_GOAL_DEFAULT = 8;
export const WATER_MAX = 30;
export const clampGlasses = (n: number) => Math.max(0, Math.min(WATER_MAX, Math.round(Number(n) || 0)));
export const clampWaterGoal = (n: number) => (Number.isFinite(Number(n)) ? Math.max(1, Math.min(20, Math.round(Number(n)))) : WATER_GOAL_DEFAULT);
export const getWater = (date: string): number => clampGlasses(getDoc<{ glasses: number }>('water:' + date)?.glasses ?? 0);
export const setWater = (date: string, n: number) => { const g = clampGlasses(n); putDoc('water:' + date, g ? { glasses: g } : null); return g; };
export const waterGoal = (): number => clampWaterGoal(getDoc<{ goal: number }>('nutri:water')?.goal ?? WATER_GOAL_DEFAULT);
export const setWaterGoal = (n: number) => { const g = clampWaterGoal(n); putDoc('nutri:water', { goal: g }); return g; };
/** 0–100, for the progress bar. */
export const waterPct = (glasses: number, goal: number) => Math.min(100, Math.round((glasses / Math.max(1, goal)) * 100));
