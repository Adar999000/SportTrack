/**
 * A built-in list of common Israeli and general foods, for search and quick add without AI or internet.
 * Values are general estimates per 100 g (not manufacturer data, not copied from any database), with a typical portion in grams.
 * Generic names only: no brands.
 */
import type { Per100 } from './food';

export interface IlFood { he: string; en: string; kcal: number; protein: number; carbs: number; fat: number; portion: number }

export const IL_FOODS: IlFood[] = [
  { he: 'חומוס', en: 'hummus', kcal: 166, protein: 8, carbs: 14, fat: 10, portion: 150 },
  { he: 'טחינה', en: 'tahini sesame paste', kcal: 595, protein: 17, carbs: 21, fat: 54, portion: 30 },
  { he: 'פיתה', en: 'pita bread', kcal: 275, protein: 9, carbs: 56, fat: 1, portion: 60 },
  { he: 'לחם אחיד', en: 'sliced white bread', kcal: 265, protein: 9, carbs: 49, fat: 3, portion: 35 },
  { he: 'לחם מלא', en: 'whole wheat bread', kcal: 247, protein: 13, carbs: 41, fat: 4, portion: 35 },
  { he: 'שקשוקה', en: 'shakshuka eggs in tomato sauce', kcal: 110, protein: 7, carbs: 5, fat: 7, portion: 250 },
  { he: 'פלאפל', en: 'falafel', kcal: 333, protein: 13, carbs: 32, fat: 18, portion: 100 },
  { he: 'סלט ישראלי', en: 'israeli salad tomato cucumber', kcal: 36, protein: 1, carbs: 6, fat: 1, portion: 150 },
  { he: 'קוטג׳ 5%', en: 'cottage cheese 5%', kcal: 96, protein: 11, carbs: 3, fat: 5, portion: 125 },
  { he: 'בורקס גבינה', en: 'cheese burekas pastry', kcal: 300, protein: 9, carbs: 30, fat: 16, portion: 100 },
  { he: 'בורקס תפוחי אדמה', en: 'potato burekas pastry', kcal: 290, protein: 7, carbs: 35, fat: 14, portion: 100 },
  { he: 'חטיף תירס', en: 'corn puff snack', kcal: 510, protein: 7, carbs: 55, fat: 30, portion: 30 },
  { he: 'חטיף בוטנים מנופח', en: 'puffed peanut snack', kcal: 530, protein: 15, carbs: 57, fat: 28, portion: 30 },
  { he: 'שניצל עוף', en: 'breaded chicken schnitzel', kcal: 240, protein: 22, carbs: 14, fat: 11, portion: 150 },
  { he: 'אורז לבן מבושל', en: 'white rice cooked', kcal: 130, protein: 3, carbs: 28, fat: 0, portion: 150 },
  { he: 'אורז מלא מבושל', en: 'brown rice cooked', kcal: 123, protein: 3, carbs: 26, fat: 1, portion: 150 },
  { he: 'פתיתים מבושלים', en: 'israeli couscous pearl pasta cooked', kcal: 112, protein: 4, carbs: 23, fat: 0.5, portion: 150 },
  { he: 'קוסקוס מבושל', en: 'couscous cooked', kcal: 112, protein: 4, carbs: 23, fat: 0, portion: 150 },
  { he: 'בורגול מבושל', en: 'bulgur cooked', kcal: 83, protein: 3, carbs: 19, fat: 0, portion: 150 },
  { he: 'קינואה מבושלת', en: 'quinoa cooked', kcal: 120, protein: 4, carbs: 21, fat: 2, portion: 150 },
  { he: 'פסטה מבושלת', en: 'pasta cooked', kcal: 158, protein: 6, carbs: 31, fat: 1, portion: 150 },
  { he: 'נודלס מבושלים', en: 'egg noodles cooked', kcal: 138, protein: 4.5, carbs: 25, fat: 2, portion: 150 },
  { he: 'מג׳דרה', en: 'mujadara lentils and rice', kcal: 120, protein: 4.5, carbs: 20, fat: 3, portion: 200 },
  { he: 'עדשים מבושלות', en: 'lentils cooked', kcal: 116, protein: 9, carbs: 20, fat: 0.4, portion: 150 },
  { he: 'שעועית לבנה מבושלת', en: 'white beans cooked', kcal: 139, protein: 9, carbs: 25, fat: 0.4, portion: 150 },
  { he: 'קובה מבושלת', en: 'kubbeh cooked semolina dumpling', kcal: 180, protein: 10, carbs: 18, fat: 8, portion: 120 },
  { he: 'חלה', en: 'challah bread', kcal: 310, protein: 8, carbs: 53, fat: 8, portion: 60 },
  { he: 'בייגל', en: 'bagel', kcal: 250, protein: 10, carbs: 48, fat: 2, portion: 90 },
  { he: 'לחמנייה', en: 'bread roll', kcal: 280, protein: 9, carbs: 52, fat: 4, portion: 60 },
  { he: 'סביח', en: 'sabich pita eggplant egg', kcal: 180, protein: 7, carbs: 22, fat: 7, portion: 250 },
  { he: 'שווארמה עוף בפיתה', en: 'chicken shawarma pita', kcal: 190, protein: 14, carbs: 20, fat: 6, portion: 250 },
  { he: 'קבב בקר', en: 'beef kebab', kcal: 240, protein: 18, carbs: 4, fat: 17, portion: 100 },
  { he: 'שיפודי עוף', en: 'grilled chicken skewers', kcal: 165, protein: 31, carbs: 0, fat: 4, portion: 150 },
  { he: 'פרגית עוף', en: 'chicken thigh', kcal: 190, protein: 20, carbs: 0, fat: 12, portion: 150 },
  { he: 'המבורגר בקר', en: 'beef burger patty', kcal: 250, protein: 17, carbs: 20, fat: 12, portion: 150 },
  { he: 'פיצה מרגריטה', en: 'margherita pizza slice', kcal: 266, protein: 11, carbs: 33, fat: 10, portion: 150 },
  { he: 'מרק עוף', en: 'chicken soup', kcal: 35, protein: 2.5, carbs: 4, fat: 1, portion: 250 },
  { he: 'מרק ירקות', en: 'vegetable soup', kcal: 30, protein: 1.5, carbs: 5, fat: 0.6, portion: 250 },
  { he: 'דג מושט בגריל', en: 'grilled sea bream', kcal: 128, protein: 26, carbs: 0, fat: 2.7, portion: 150 },
  { he: 'סלמון', en: 'salmon cooked', kcal: 206, protein: 22, carbs: 0, fat: 12, portion: 150 },
  { he: 'טונה במים', en: 'tuna in water', kcal: 116, protein: 26, carbs: 0, fat: 1, portion: 80 },
  { he: 'ביצה קשה', en: 'hard boiled egg', kcal: 155, protein: 13, carbs: 1, fat: 11, portion: 50 },
  { he: 'ביצה מקושקשת', en: 'scrambled eggs', kcal: 150, protein: 10, carbs: 2, fat: 11, portion: 120 },
  { he: 'חביתה', en: 'omelette', kcal: 154, protein: 11, carbs: 1, fat: 12, portion: 120 },
  { he: 'ביצה מטוגנת', en: 'fried egg', kcal: 196, protein: 14, carbs: 0.8, fat: 15, portion: 50 },
  { he: 'לבנה', en: 'labneh strained yogurt', kcal: 160, protein: 8, carbs: 4, fat: 13, portion: 30 },
  { he: 'יוגורט 0%', en: 'plain yogurt 0% fat', kcal: 57, protein: 10, carbs: 4, fat: 0.2, portion: 150 },
  { he: 'חלב 3%', en: 'milk 3%', kcal: 60, protein: 3.2, carbs: 4.8, fat: 3.2, portion: 200 },
  { he: 'חלב סויה', en: 'soy milk', kcal: 33, protein: 3, carbs: 1.5, fat: 1.8, portion: 200 },
  { he: 'גבינה צהובה', en: 'yellow cheese', kcal: 375, protein: 25, carbs: 1, fat: 30, portion: 30 },
  { he: 'גבינה בולגרית', en: 'feta cheese', kcal: 264, protein: 14, carbs: 4, fat: 21, portion: 30 },
  { he: 'גבינת שמנת', en: 'cream cheese', kcal: 342, protein: 6, carbs: 4, fat: 34, portion: 30 },
  { he: 'חמאה', en: 'butter', kcal: 717, protein: 0.9, carbs: 0.1, fat: 81, portion: 10 },
  { he: 'שמן זית', en: 'olive oil', kcal: 884, protein: 0, carbs: 0, fat: 100, portion: 10 },
  { he: 'זיתים', en: 'olives', kcal: 115, protein: 0.8, carbs: 6, fat: 11, portion: 30 },
  { he: 'חביתת ירקות', en: 'vegetable omelette', kcal: 120, protein: 9, carbs: 4, fat: 8, portion: 120 },
  { he: 'מלפפון', en: 'cucumber', kcal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, portion: 100 },
  { he: 'עגבנייה', en: 'tomato', kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, portion: 120 },
  { he: 'פלפל אדום', en: 'red bell pepper', kcal: 31, protein: 1, carbs: 6, fat: 0.3, portion: 100 },
  { he: 'חציל מבושל', en: 'eggplant cooked', kcal: 35, protein: 0.8, carbs: 9, fat: 0.2, portion: 150 },
  { he: 'כרוב לבן', en: 'white cabbage', kcal: 25, protein: 1.3, carbs: 6, fat: 0.1, portion: 100 },
  { he: 'גזר', en: 'carrot', kcal: 41, protein: 0.9, carbs: 10, fat: 0.2, portion: 100 },
  { he: 'מלפפון חמוץ', en: 'dill pickle', kcal: 11, protein: 0.3, carbs: 2.3, fat: 0.2, portion: 100 },
  { he: 'אבוקדו', en: 'avocado', kcal: 160, protein: 2, carbs: 9, fat: 15, portion: 100 },
  { he: 'תפוח אדמה אפוי', en: 'baked potato', kcal: 93, protein: 2.5, carbs: 21, fat: 0.1, portion: 200 },
  { he: 'בטטה אפויה', en: 'baked sweet potato', kcal: 90, protein: 2, carbs: 21, fat: 0.2, portion: 150 },
  { he: 'צ׳יפס', en: 'french fries', kcal: 312, protein: 3.4, carbs: 41, fat: 15, portion: 150 },
  { he: 'שיבולת שועל מבושלת', en: 'oatmeal porridge cooked', kcal: 71, protein: 2.5, carbs: 12, fat: 1.5, portion: 200 },
  { he: 'שיבולת שועל יבשה', en: 'rolled oats dry', kcal: 389, protein: 17, carbs: 66, fat: 7, portion: 40 },
  { he: 'פתיתי תירס', en: 'corn flakes cereal', kcal: 357, protein: 7, carbs: 84, fat: 0.4, portion: 30 },
  { he: 'גרנולה', en: 'granola', kcal: 471, protein: 10, carbs: 64, fat: 20, portion: 40 },
  { he: 'שקדים', en: 'almonds', kcal: 579, protein: 21, carbs: 22, fat: 50, portion: 30 },
  { he: 'אגוזי מלך', en: 'walnuts', kcal: 654, protein: 15, carbs: 14, fat: 65, portion: 30 },
  { he: 'קשיו', en: 'cashews', kcal: 553, protein: 18, carbs: 30, fat: 44, portion: 30 },
  { he: 'בוטנים', en: 'peanuts', kcal: 567, protein: 26, carbs: 16, fat: 49, portion: 30 },
  { he: 'חמאת בוטנים', en: 'peanut butter', kcal: 588, protein: 25, carbs: 20, fat: 50, portion: 15 },
  { he: 'ריבה', en: 'jam', kcal: 250, protein: 0.4, carbs: 62, fat: 0.1, portion: 20 },
  { he: 'דבש', en: 'honey', kcal: 304, protein: 0.3, carbs: 82, fat: 0, portion: 15 },
  { he: 'חלבה', en: 'halva sesame', kcal: 500, protein: 12, carbs: 53, fat: 28, portion: 40 },
  { he: 'שוקולד מריר', en: 'dark chocolate', kcal: 546, protein: 5, carbs: 60, fat: 31, portion: 20 },
  { he: 'עוגיה', en: 'cookie', kcal: 480, protein: 6, carbs: 65, fat: 22, portion: 30 },
  { he: 'קרואסון', en: 'croissant', kcal: 406, protein: 8, carbs: 45, fat: 21, portion: 60 },
  { he: 'פנקייק', en: 'pancake', kcal: 227, protein: 6, carbs: 28, fat: 10, portion: 100 },
  { he: 'מלבי', en: 'milk pudding', kcal: 130, protein: 3, carbs: 27, fat: 1, portion: 150 },
  { he: 'תמרים', en: 'dates', kcal: 282, protein: 2.5, carbs: 75, fat: 0.4, portion: 40 },
  { he: 'צימוקים', en: 'raisins', kcal: 299, protein: 3, carbs: 79, fat: 0.5, portion: 30 },
  { he: 'תפוח', en: 'apple', kcal: 52, protein: 0.3, carbs: 14, fat: 0.2, portion: 150 },
  { he: 'בננה', en: 'banana', kcal: 89, protein: 1.1, carbs: 23, fat: 0.3, portion: 120 },
  { he: 'תפוז', en: 'orange', kcal: 47, protein: 0.9, carbs: 12, fat: 0.1, portion: 130 },
  { he: 'תות שדה', en: 'strawberry', kcal: 32, protein: 0.7, carbs: 8, fat: 0.3, portion: 150 },
  { he: 'ענבים', en: 'grapes', kcal: 69, protein: 0.7, carbs: 18, fat: 0.2, portion: 100 },
  { he: 'אבטיח', en: 'watermelon', kcal: 30, protein: 0.6, carbs: 7.6, fat: 0.2, portion: 200 },
  { he: 'מלון', en: 'melon', kcal: 34, protein: 0.8, carbs: 8, fat: 0.2, portion: 150 },
  { he: 'מנגו', en: 'mango', kcal: 60, protein: 0.8, carbs: 15, fat: 0.4, portion: 150 },
  { he: 'פטל', en: 'raspberry', kcal: 52, protein: 1.2, carbs: 12, fat: 0.7, portion: 100 },
  { he: 'גבינת קוטג׳ עם ירקות', en: 'cottage cheese with vegetables', kcal: 100, protein: 11, carbs: 4, fat: 4, portion: 150 },
  { he: 'שניצל הודו', en: 'turkey schnitzel', kcal: 200, protein: 20, carbs: 12, fat: 8, portion: 150 },
  { he: 'נקניקייה עוף', en: 'chicken sausage', kcal: 240, protein: 14, carbs: 3, fat: 19, portion: 60 },
  { he: 'רוטב עגבניות', en: 'tomato sauce', kcal: 40, protein: 1.6, carbs: 7, fat: 0.6, portion: 100 },
  { he: 'ירקות מוקפצים', en: 'stir fried vegetables', kcal: 60, protein: 2, carbs: 8, fat: 2.5, portion: 150 },
  { he: 'סלט ירוק', en: 'green leafy salad', kcal: 20, protein: 1.5, carbs: 3, fat: 0.3, portion: 100 },
  { he: 'פלאפל בפיתה', en: 'falafel in pita sandwich', kcal: 250, protein: 10, carbs: 38, fat: 8, portion: 250 },
];

const norm = (s: string) => s.toLowerCase().replace(/[׳'"״`]/g, '').replace(/[֑-ׇ]/g, '').replace(/\s+/g, ' ').trim();

/** Search by Hebrew or English words; every word of the query must match somewhere in the name or its keywords. */
export function searchIl(q: string, limit = 15): (IlFood & { serving: number })[] {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  return IL_FOODS
    .filter((f) => { const hay = norm(f.he + ' ' + f.en); return words.every((w) => hay.includes(w)); })
    .slice(0, limit)
    .map((f) => ({ ...f, serving: f.portion }));
}

/** The built-in entry as a per-100 g food for the add sheet. */
export const ilToPer100 = (f: IlFood & { serving?: number }): Per100 => ({ name: f.he, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat, serving: f.serving ?? f.portion });
