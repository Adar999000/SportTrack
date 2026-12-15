/** Calories: photo (AI), barcode, search, free text; a daily target with macros; meals by slot; marks the table. */
import { h, openSheet, toast } from './dom';
import { icon } from './icons';
import { HASH, navigate } from './router';
import { isRTL, t, tr } from '../i18n';
import { addDays, dayIndex, formatShort, sundayOf, todayISO } from '../dates';
import { call, hasBackend } from '../api';
import { track } from '../analytics';
import { editWeek, getWeek } from '../store';
import { currentUser } from '../session';
import {
  SLOTS, SLOT_NAMES, fromPer100, getFoodDay, getNutri, latestWeight, lookupBarcode, newId, photoToDataUrl, saveFoodDay, saveNutri,
  scale, searchFoods, slotNow, target, totals, type FoodItem, type MealSlot, type NutriProfile, type Per100,
  fromQuick, getQuick, getWater, isFav, pushRecent, saveQuick, toggleFav, type QuickFood,
  saveMeal, removeMeal, mealItems, mealKcal, proteinHint, MEALS_MAX, type SavedMeal,
} from '../food';
import { waterRow } from './foodToday';
import { ilToPer100, searchIl, type IlFood } from '../foodIl';
import { shareNudge } from './shareCard';

let slot: MealSlot = slotNow();

export function renderFood(root: HTMLElement, date = todayISO()): void {
  const day = getFoodDay(date);
  const tg = target(getNutri(), latestWeight());
  const sum = totals(day.items);
  const redraw = () => renderFood(root, date);
  const add = (items: FoodItem[], markTable: boolean) => {
    const d = getFoodDay(date);
    d.items.push(...items);
    saveFoodDay(date, d);
    saveQuick(pushRecent(getQuick(), items));
    if (markTable) markCell(date, items[0]?.slot);
    track('food:add:' + (items[0]?.source ?? ''));
    toast(tr`נוספו ${items.reduce((s, x) => s + x.kcal, 0)} קק"ל`);
    redraw();
  };

  const nav = h('div', { class: 'food-nav' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('יום קודם'), onclick: () => navigate(HASH.food(addDays(date, -1))) }, isRTL ? '›' : '‹'),
    h('strong', null, date === todayISO() ? t('היום') : formatShort(date)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('יום הבא'), disabled: date >= todayISO(), onclick: () => navigate(HASH.food(addDays(date, 1))) }, isRTL ? '‹' : '›'));

  const slotSel = h('div', { class: 'chips food-slots', role: 'radiogroup', 'aria-label': t('לאיזו ארוחה') },
    SLOTS.map((s) => h('button', { class: 'chip', type: 'button', role: 'radio', 'aria-checked': String(slot === s), onclick: () => { slot = s; redraw(); } }, t(SLOT_NAMES[s]))));

  const actions = h('div', { class: 'food-actions' },
    h('button', { class: 'food-act', type: 'button', onclick: () => photoFlow(add) }, icon('camera', 26), h('span', null, t('צילום צלחת'))),
    h('button', { class: 'food-act', type: 'button', onclick: () => barcodeFlow(add) }, icon('target', 26), h('span', null, t('סריקת ברקוד'))),
    h('button', { class: 'food-act', type: 'button', onclick: () => searchFlow(add) }, icon('globe', 26), h('span', null, t('חיפוש מוצר'))),
    h('button', { class: 'food-act', type: 'button', onclick: () => textFlow(add) }, icon('edit', 26), h('span', null, t('כתיבה חופשית'))));

  root.replaceChildren(
    h('section', { class: 'card stack food-top' }, nav, summaryBlock(sum, tg), !day.items.length ? h('p', { class: 'muted' }, t('עוד לא נוספו מאכלים להיום. מתחילים מארוחה אחת, והשאר בא אחריה.')) : '', tg ? '' : profileForm(redraw)),
    shareNudge(date === todayISO()),
    h('section', { class: 'card stack' }, h('h2', { class: 'card-title' }, t('הוספת אוכל')), slotSel, actions,
      h('p', { class: 'hint' }, t('ברקוד וחיפוש בחינם תמיד. צילום וכתיבה חופשית מחושבים ב-AI, והם הערכה: אפשר לתקן כמויות לפני שמירה.'))),
    quickCard((q) => add([fromQuick(q, slot)], true), (m) => add(mealItems(m, slot), true), redraw),
    h('section', { class: 'card stack' }, h('h2', { class: 'card-title' }, icon('drop', 18), ' ', t('מים')), waterRow(date, true),
      getWater(date) === 0 ? h('p', { class: 'muted small' }, t('כוס אחת אחרי הארוחה הראשונה היא התחלה טובה. מוסיפים כשנוח.')) : ''),
    ...SLOTS.map((s) => mealBlock(date, s, redraw)),
    tg ? h('details', { class: 'card' }, h('summary', { class: 'card-title' }, t('הפרופיל התזונתי')), profileForm(redraw)) : '',
  );
}

let quickTab: 'recent' | 'fav' | 'meals' = 'recent';
/** Recent and starred foods, and saved meals: one tap adds to the selected meal. */
function quickCard(addOne: (q: QuickFood) => void, addMeal: (m: SavedMeal) => void, redraw: () => void) {
  const q = getQuick();
  if (!q.recent.length && !q.fav.length && !q.meals?.length) return '';
  if (quickTab === 'fav' && !q.fav.length) quickTab = 'recent';
  if (quickTab === 'meals' && !q.meals?.length) quickTab = 'recent';
  const star = (x: QuickFood) => {
    const on = isFav(q, x.name);
    return h('button', { class: 'icon-btn food-star' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), 'aria-label': tr`מועדף: ${x.name}`,
      onclick: () => { saveQuick(toggleFav(getQuick(), x)); redraw(); } }, icon('star', 16));
  };
  const foods = (list: QuickFood[]) => h('ul', { class: 'food-quick-list' }, list.map((x) => h('li', { class: 'food-quick-item' },
    h('button', { class: 'food-quick-add', type: 'button', 'aria-label': tr`הוספת ${x.name}, ${x.kcal} קק"ל`, onclick: () => addOne(x) },
      h('span', { class: 'food-quick-plus', 'aria-hidden': 'true' }, '+'),
      h('span', { class: 'food-quick-name' }, x.name),
      h('span', { class: 'muted small' }, tr`${x.grams} ג׳ · ${x.kcal} קק"ל`)),
    star(x))));
  const meals = (list: SavedMeal[]) => h('ul', { class: 'food-quick-list' }, list.map((m) => h('li', { class: 'food-quick-item' },
    h('button', { class: 'food-quick-add', type: 'button', 'aria-label': tr`הוספת ${m.name}, ${mealKcal(m)} קק"ל`, onclick: () => addMeal(m) },
      h('span', { class: 'food-quick-plus', 'aria-hidden': 'true' }, '+'),
      h('span', { class: 'food-quick-name' }, m.name),
      h('span', { class: 'muted small' }, tr`${m.items.length} פריטים · ${mealKcal(m)} קק"ל`)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': tr`מחיקת ${m.name}`, onclick: () => { saveQuick(removeMeal(getQuick(), m.id)); redraw(); } }, icon('close', 14)))));
  const count = quickTab === 'fav' ? q.fav.length : quickTab === 'meals' ? (q.meals?.length ?? 0) : q.recent.length;
  const list = quickTab === 'fav' ? foods(q.fav) : quickTab === 'meals' ? meals(q.meals ?? []) : foods(q.recent);
  const hint = quickTab === 'meals' ? t('לחיצה מוסיפה את כל הפריטים לארוחה שנבחרה למעלה.') : quickTab === 'fav' ? t('לחיצה מוסיפה לארוחה שנבחרה למעלה.') : t('לחיצה מוסיפה לארוחה שנבחרה למעלה. הכוכב שומר במועדפים.');
  return h('section', { class: 'card stack food-quick' },
    h('div', { class: 'tracker-head' },
      h('h2', { class: 'card-title' }, t('הוספה מהירה')),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('הוספה מהירה') },
        h('button', { type: 'button', 'aria-pressed': String(quickTab === 'recent'), onclick: () => { quickTab = 'recent'; redraw(); } }, t('אחרונים')),
        h('button', { type: 'button', 'aria-pressed': String(quickTab === 'fav'), disabled: !q.fav.length, onclick: () => { quickTab = 'fav'; redraw(); } }, icon('star', 14), ' ', t('מועדפים')),
        h('button', { type: 'button', 'aria-pressed': String(quickTab === 'meals'), disabled: !q.meals?.length, onclick: () => { quickTab = 'meals'; redraw(); } }, t('ארוחות שמורות')))),
    count ? list : h('p', { class: 'muted small' }, t('אין ארוחות שמורות עדיין. אפשר לשמור ארוחה מכמה פריטים שכבר נוספו.')),
    h('p', { class: 'hint' }, hint));
}

/** Name a meal and save the given foods to the saved-meals list. */
function saveMealSheet(s: MealSlot, items: FoodItem[], redraw: () => void) {
  const name = h('input', { class: 'input', type: 'text', maxlength: 40, placeholder: t('למשל: ארוחת הבוקר הרגילה שלי'), 'aria-label': t('שם לארוחה'), required: true }) as HTMLInputElement;
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true }, t('נא לתת שם לארוחה'));
  const form = h('form', { class: 'stack' }, name, err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('לשמור כארוחה')));
  const close = openSheet(t('שמירת ארוחה'), h('div', { class: 'stack' },
    h('p', { class: 'muted small' }, tr`${items.length} פריטים · ${items.reduce((x, y) => x + y.kcal, 0)} קק"ל`), form));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!name.value.trim()) { err.hidden = false; name.focus(); return; }
    const d = getQuick();
    if ((d.meals?.length ?? 0) >= MEALS_MAX) { toast(t('אפשר לשמור עד {0} ארוחות. מוחקים אחת כדי לשמור חדשה.').replace('{0}', String(MEALS_MAX))); return; }
    saveQuick(saveMeal(d, name.value, items.map((x) => ({ ...x, slot: s }))));
    close(); toast(t('הארוחה נשמרה')); redraw();
  });
  setTimeout(() => name.focus(), 50);
}

function summaryBlock(sum: ReturnType<typeof totals>, tg: ReturnType<typeof target>) {
  const pct = tg ? Math.min(100, Math.round((sum.kcal / tg.kcal) * 100)) : 0;
  const left = tg ? tg.kcal - sum.kcal : 0;
  const ring = h('div', { class: 'food-ring', style: { '--p': String(pct) } as any, role: 'img', 'aria-label': tg ? tr`${sum.kcal} מתוך ${tg.kcal} קלוריות` : tr`${sum.kcal} קלוריות` },
    h('b', null, String(sum.kcal)), h('span', null, tg ? tr`מתוך ${tg.kcal}` : t('קק"ל')));
  const bar = (label: string, v: number, goal?: number) => h('div', { class: 'food-macro' },
    h('div', { class: 'food-macro-top' }, h('span', null, label), h('b', null, goal ? `${v}/${goal} ${t('ג׳')}` : `${v} ${t('ג׳')}`)),
    h('div', { class: 'bar' }, h('span', { style: { width: (goal ? Math.min(100, Math.round((v / goal) * 100)) : 0) + '%' } })));
  return h('div', { class: 'food-sum' }, ring,
    h('div', { class: 'stack food-macros' },
      tg ? h('p', { class: left >= 0 ? 'muted small' : 'small food-over' }, left >= 0 ? tr`נשארו ${left} קק"ל להיום` : tr`${-left} קק"ל מעל היעד`) : '',
      tg && proteinHint(sum, tg) ? h('p', { class: 'muted small food-hint' }, tr`חסרים לך כ-${proteinHint(sum, tg)} גרם חלבון היום`) : '',
      bar(t('חלבון'), sum.protein, tg?.protein), bar(t('פחמימות'), sum.carbs, tg?.carbs), bar(t('שומן'), sum.fat, tg?.fat)));
}

function mealBlock(date: string, s: MealSlot, redraw: () => void) {
  const items = getFoodDay(date).items.filter((x) => x.slot === s);
  if (!items.length) return '';
  const sum = totals(items);
  return h('section', { class: 'card food-meal' },
    h('div', { class: 'tracker-head' }, h('h3', { class: 'card-title' }, t(SLOT_NAMES[s])), h('b', null, tr`${sum.kcal} קק"ל`)),
    ...items.map((x) => h('div', { class: 'food-item' },
      h('div', null, h('strong', null, x.name), h('span', { class: 'muted small' }, tr`${x.grams} ג׳ · ח ${x.protein} · פ ${x.carbs} · ש ${x.fat}`)),
      h('b', null, String(x.kcal)),
      h('button', { class: 'icon-btn food-star' + (isFav(getQuick(), x.name) ? ' on' : ''), type: 'button', 'aria-pressed': String(isFav(getQuick(), x.name)), 'aria-label': tr`מועדף: ${x.name}`,
        onclick: () => { saveQuick(toggleFav(getQuick(), x)); redraw(); } }, icon('star', 14)),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': tr`מחיקת ${x.name}`, onclick: () => { const d = getFoodDay(date); d.items = d.items.filter((y) => y.id !== x.id); saveFoodDay(date, d); redraw(); } }, icon('close', 14)))),
    h('button', { class: 'btn food-save-meal', type: 'button', onclick: () => saveMealSheet(s, items, redraw) }, t('לשמור כארוחה')));
}

function profileForm(redraw: () => void) {
  const p = getNutri();
  const sel = (id: string, label: string, opts: [string, string][], val: string) =>
    h('label', { class: 'field' }, h('span', null, label), h('select', { id, class: 'input' }, opts.map(([v, l]) => h('option', { value: v, selected: v === val }, l))));
  const num = (id: string, label: string, val: number | undefined, min: number, max: number) =>
    h('label', { class: 'field' }, h('span', null, label), h('input', { id, class: 'input', type: 'number', inputmode: 'numeric', min: String(min), max: String(max), value: val ? String(val) : '' }));
  const form = h('form', { class: 'stack food-profile' },
    h('p', { class: 'muted small' }, t('כדי לחשב יעד יומי מתאים:')),
    h('div', { class: 'food-grid' },
      sel('np-sex', t('מין'), [['male', t('גבר')], ['female', t('אישה')]], p?.sex ?? ((currentUser()?.profile as any)?.gender === 'female' ? 'female' : 'male')),
      num('np-age', t('גיל'), p?.age, 14, 99),
      num('np-h', t('גובה (ס"מ)'), p?.heightCm, 120, 230),
      latestWeight() ? '' : num('np-w', t('משקל (ק"ג)'), p?.weightKg, 30, 250),
      sel('np-act', t('פעילות'), [['1.2', t('מעט')], ['1.375', t('1–3 אימונים בשבוע')], ['1.55', t('3–5 אימונים')], ['1.725', t('כמעט כל יום')]], String(p?.activity ?? 1.375)),
      sel('np-goal', t('מטרה'), [['lose', t('ירידה במשקל')], ['keep', t('שמירה')], ['gain', t('עלייה במסה')]], p?.goal ?? 'lose')),
    h('p', { class: 'hint' }, t('החלבון נקבע לפי המשקל והמטרה. השאר של היעד מתחלק בין שומן לפחמימות.')),
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('שמירה')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (id: string) => (form.querySelector('#' + id) as HTMLInputElement).value;
    const wEl = form.querySelector('#np-w') as HTMLInputElement | null;
    const np: NutriProfile = { sex: v('np-sex') as 'male', age: Number(v('np-age')), heightCm: Number(v('np-h')), activity: Number(v('np-act')) as 1.2, goal: v('np-goal') as 'lose', weightKg: wEl ? Number(wEl.value) || undefined : p?.weightKg };
    if (!(np.age >= 14 && np.age <= 99 && np.heightCm >= 120 && np.heightCm <= 230)) { toast(t('בדקו גיל וגובה')); return; }
    if (!latestWeight() && !(np.weightKg && np.weightKg >= 30 && np.weightKg <= 250)) { toast(t('בדקו את המשקל')); return; }
    saveNutri(np); toast(t('נשמר')); redraw();
  });
  return form;
}

/** Mark the table cell V for a main meal if it's still empty. */
function markCell(date: string, s?: MealSlot) {
  if (!s || s === 'snack') return;
  const sunday = sundayOf(date), i = dayIndex(date);
  const cell = (getWeek(sunday).days[i] as any)[s];
  if (cell) return;
  editWeek(sunday, (wk) => { (wk.days[i] as any)[s] = 'V'; });
}

/** Review estimated items: edit grams, untick, then add. */
function review(items: FoodItem[], note: string, add: (items: FoodItem[], mark: boolean) => void) {
  if (!items.length) { toast(note || t('לא זוהה אוכל. אפשר לנסות שוב או לכתוב.')); return; }
  const rows = items.map((x) => ({ x, on: true }));
  const list = h('div', { class: 'stack' });
  const total = h('p', { class: 'food-review-total' });
  const draw = () => {
    total.textContent = tr`סה"כ ${rows.filter((r) => r.on).reduce((s, r) => s + r.x.kcal, 0)} קק"ל`;
    list.replaceChildren(...rows.map((r) => {
      const g = h('input', { class: 'input gym-num', type: 'number', min: '0', value: String(r.x.grams), 'aria-label': tr`גרם, ${r.x.name}` }) as HTMLInputElement;
      g.onchange = () => { r.x = scale(r.x, Number(g.value) || 0); draw(); };
      const cb = h('input', { type: 'checkbox', checked: r.on, 'aria-label': r.x.name }) as HTMLInputElement;
      cb.onchange = () => { r.on = cb.checked; draw(); };
      return h('div', { class: 'food-review-row' }, cb, h('div', null, h('strong', null, r.x.name), h('span', { class: 'muted small' }, tr`${r.x.kcal} קק"ל · ח ${r.x.protein} · פ ${r.x.carbs} · ש ${r.x.fat}`)), g, h('span', { class: 'muted small' }, t('ג׳')));
    }));
  };
  draw();
  const mark = h('input', { type: 'checkbox', checked: slot !== 'snack', id: 'food-mark' }) as HTMLInputElement;
  const close = openSheet(t('בדיקה לפני שמירה'), h('div', { class: 'stack' },
    note ? h('p', { class: 'muted small' }, note) : '', list, total,
    slot !== 'snack' ? h('label', { class: 'check' }, mark, ' ', t('לסמן V בטבלה אם התא ריק')) : '',
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const ok = rows.filter((r) => r.on).map((r) => ({ ...r.x, slot })); if (ok.length) { close(); add(ok, mark.checked); } } }, t('הוספה'))));
}

const busy = (label: string) => openSheet(label, h('p', { class: 'muted', role: 'status' }, t('מחשב…')));

function photoFlow(add: (i: FoodItem[], m: boolean) => void) {
  if (!hasBackend()) return toast(t('צריך חיבור לשרת'));
  const input = h('input', { type: 'file', accept: 'image/*', capture: 'environment' }) as HTMLInputElement;
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    const close = busy(t('מנתח את הצלחת'));
    try {
      const image = await photoToDataUrl(f);
      const r = await call<{ items: Omit<FoodItem, 'id' | 'slot' | 'source'>[]; note: string }>('foodAnalyze', { image });
      close(); review(r.items.map((x) => ({ ...x, id: newId(), slot, source: 'photo' as const })), r.note, add);
    } catch (e: any) { close(); toast(e.message); }
  };
  input.click();
}

function textFlow(add: (i: FoodItem[], m: boolean) => void) {
  if (!hasBackend()) return toast(t('צריך חיבור לשרת'));
  const ta = h('textarea', { class: 'input', rows: 3, maxlength: 400, placeholder: t('למשל: 2 ביצים, פרוסת לחם מלא ואבוקדו'), 'aria-label': t('מה אכלת?') }) as HTMLTextAreaElement;
  const go = async () => {
    if (!ta.value.trim()) return;
    close();
    const c2 = busy(t('מחשב קלוריות'));
    try {
      const r = await call<{ items: Omit<FoodItem, 'id' | 'slot' | 'source'>[]; note: string }>('foodAnalyze', { text: ta.value });
      c2(); review(r.items.map((x) => ({ ...x, id: newId(), slot, source: 'text' as const })), r.note, add);
    } catch (e: any) { c2(); toast(e.message); }
  };
  const close = openSheet(t('מה אכלת?'), h('div', { class: 'stack' }, ta, h('button', { class: 'btn btn-primary', type: 'button', onclick: go }, t('חישוב'))));
  setTimeout(() => ta.focus(), 50);
}

function per100Sheet(p: Per100, source: FoodItem['source'], add: (i: FoodItem[], m: boolean) => void) {
  const g = h('input', { class: 'input', type: 'number', min: '1', value: String(p.serving || 100), 'aria-label': t('כמה גרם?') }) as HTMLInputElement;
  const info = h('p', { class: 'muted small' });
  const upd = () => { const x = fromPer100(p, Number(g.value) || 0, slot, source); info.textContent = tr`${x.kcal} קק"ל · ח ${x.protein} · פ ${x.carbs} · ש ${x.fat}`; };
  g.oninput = upd; upd();
  const mark = h('input', { type: 'checkbox', checked: slot !== 'snack' }) as HTMLInputElement;
  const close = openSheet(p.name, h('div', { class: 'stack' },
    source === 'manual' ? h('p', { class: 'hint' }, t('ערך כללי ומשוער, לא נתון מיצרן.')) : '',
    h('p', { class: 'muted small' }, tr`ל-100 ג׳: ${p.kcal} קק"ל · ח ${p.protein} · פ ${p.carbs} · ש ${p.fat}`),
    h('label', { class: 'field' }, h('span', null, t('כמה גרם?')), g), info,
    slot !== 'snack' ? h('label', { class: 'check' }, mark, ' ', t('לסמן V בטבלה אם התא ריק')) : '',
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { close(); add([fromPer100(p, Number(g.value) || 0, slot, source)], mark.checked); } }, t('הוספה'))));
}

function searchFlow(add: (i: FoodItem[], m: boolean) => void) {
  const q = h('input', { class: 'input', type: 'search', placeholder: t('שם מוצר, למשל קוטג׳'), 'aria-label': t('חיפוש מוצר') }) as HTMLInputElement;
  const local = h('div', { class: 'gym-pick' });
  const out = h('div', { class: 'gym-pick', 'aria-live': 'polite' });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pickLocal = (f: IlFood & { serving: number }) => { close(); per100Sheet(ilToPer100(f), 'manual', add); };
  q.oninput = () => {
    clearTimeout(timer);
    const term = q.value.trim();
    const hits = term.length >= 2 ? searchIl(term) : [];
    local.replaceChildren(...hits.map((f) => h('button', { class: 'gym-pick-item', type: 'button', onclick: () => pickLocal(f) },
      h('strong', null, f.he), h('span', { class: 'muted small' }, tr`${f.kcal} קק"ל ל-100 ג׳ · מנה ${f.portion} ג׳`))));
    if (term.length < 2) return out.replaceChildren();
    timer = setTimeout(async () => {
      out.replaceChildren(h('p', { class: 'muted' }, t('מחפש…')));
      try {
        const res = await searchFoods(term);
        out.replaceChildren(...(res.length ? res.map((p) => h('button', { class: 'gym-pick-item', type: 'button', onclick: () => { close(); per100Sheet(p, 'search', add); } },
          h('strong', null, p.name), h('span', { class: 'muted small' }, tr`${p.kcal} קק"ל ל-100 ג׳`))) : [h('p', { class: 'muted' }, hits.length ? t('זה כל מה שנמצא') : t('לא נמצא. אפשר לנסות כתיבה חופשית.'))]));
      } catch { out.replaceChildren(h('p', { class: 'form-error' }, t('אין חיבור למאגר המוצרים כרגע'))); }
    }, 400);
  };
  const close = openSheet(t('חיפוש מוצר'), h('div', { class: 'stack' }, q, local, out,
    h('p', { class: 'hint' }, t('ערכי המאגר הישראלי הם הערכה כללית. מאגר המוצרים הפתוח מציג ערכים של יצרנים.'))), { full: true });
  setTimeout(() => q.focus(), 50);
}

function barcodeFlow(add: (i: FoodItem[], m: boolean) => void) {
  const manual = h('input', { class: 'input', type: 'text', inputmode: 'numeric', placeholder: t('או הקלידו את המספר שמתחת לברקוד'), 'aria-label': t('מספר ברקוד') }) as HTMLInputElement;
  const video = h('video', { class: 'food-video', playsinline: true, muted: true, autoplay: true }) as HTMLVideoElement;
  const status = h('p', { class: 'muted small', role: 'status' });
  let stream: MediaStream | null = null, stop = false;
  const done = async (code: string) => {
    stop = true; stream?.getTracks().forEach((x) => x.stop());
    status.textContent = t('מחפש את המוצר…');
    try {
      const p = await lookupBarcode(code);
      close();
      if (p) per100Sheet(p, 'barcode', add); else toast(t('המוצר לא נמצא במאגר. אפשר לחפש לפי שם או לכתוב.'));
    } catch { status.textContent = t('אין חיבור למאגר המוצרים כרגע'); }
  };
  const close = openSheet(t('סריקת ברקוד'), h('div', { class: 'stack' }, video, status, manual,
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { const c = manual.value.replace(/\D/g, ''); if (c.length >= 8) done(c); else toast(t('מספר ברקוד לא תקין')); } }, t('חיפוש'))));
  const BD = (window as any).BarcodeDetector;
  if (!BD || !navigator.mediaDevices?.getUserMedia) { video.hidden = true; status.textContent = t('הסריקה במצלמה לא נתמכת בדפדפן הזה. אפשר להקליד את המספר.'); return; }
  const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then((s) => {
    stream = s; video.srcObject = s; status.textContent = t('כוונו את המצלמה לברקוד');
    const loop = async () => {
      if (stop || !video.isConnected) { stream?.getTracks().forEach((x) => x.stop()); return; }
      try { const codes = await det.detect(video); if (codes[0]?.rawValue) return done(codes[0].rawValue); } catch { /* keep trying */ }
      setTimeout(loop, 300);
    };
    loop();
  }).catch(() => { video.hidden = true; status.textContent = t('אין גישה למצלמה. אפשר להקליד את המספר.'); });
}
