/** The Today calorie + water card, and the water controls shared with #food; kept out of foodView so #food loads only when opened. */
import { h, toast } from './dom';
import { icon } from './icons';
import { HASH } from './router';
import { isRTL, t, tr } from '../i18n';
import { todayISO } from '../dates';
import { track } from '../analytics';
import { getFoodDay, getNutri, getWater, latestWeight, setWater, setWaterGoal, target, totals, waterGoal, waterPct } from '../food';

/** Glasses of water today: a bar, the count and + / − buttons (and the goal on #food). */
export function waterRow(date: string, full = false): HTMLElement {
  const box = h('div', { class: 'water' + (full ? ' water-full' : '') });
  const draw = () => {
    const n = getWater(date), goal = waterGoal();
    const set = (v: number) => {
      const before = getWater(date);
      const now = setWater(date, v);
      if (now > before) { track('water:add'); if (before < goal && now >= goal) toast(t('יעד המים הושג, כל הכבוד!')); }
      draw();
    };
    const status = h('span', { class: 'water-count', 'aria-live': 'polite' }, tr`${n} מתוך ${goal} כוסות`);
    box.replaceChildren(
      h('div', { class: 'water-top' },
        full ? status : h('span', { class: 'water-label' }, icon('drop', 18), ' ', h('strong', null, t('מים')), ' ', status),
        h('div', { class: 'water-btns' },
          full ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('הורדת כוס מים'), disabled: !n, onclick: () => set(n - 1) }, '−') : '',
          h('button', { class: 'btn water-add', type: 'button', 'aria-label': t('הוספת כוס מים'), onclick: () => set(n + 1) }, '+ ', t('כוס')))),
      h('div', { class: 'bar water-bar', role: 'progressbar', 'aria-label': t('מים'), 'aria-valuemin': '0', 'aria-valuemax': String(goal), 'aria-valuenow': String(Math.min(n, goal)) },
        h('span', { style: { width: waterPct(n, goal) + '%' } })),
      full ? h('div', { class: 'water-glasses', 'aria-hidden': 'true' }, Array.from({ length: Math.max(goal, n) }, (_, i) => h('span', { class: i < n ? 'on' : '' }, icon('drop', 16)))) : '',
      full ? goalField(draw) : '',
    );
  };
  draw();
  return box;
}

function goalField(redraw: () => void): HTMLElement {
  const sel = h('select', { id: 'water-goal', class: 'input water-goal' }, Array.from({ length: 16 }, (_, i) => i + 4).map((v) => h('option', { value: String(v), selected: v === waterGoal() }, String(v)))) as HTMLSelectElement;
  sel.onchange = () => { setWaterGoal(Number(sel.value)); track('water:goal'); redraw(); };
  return h('div', { class: 'water-goal-row' }, h('label', { for: 'water-goal', class: 'muted small' }, t('יעד יומי (כוסות)')), sel);
}

/** Today card: calories so far with a shortcut, and today's water. */
export function foodTodayCard(): HTMLElement {
  const sum = totals(getFoodDay(todayISO()).items);
  const tg = target(getNutri(), latestWeight());
  return h('section', { class: 'card food-today-card' },
    h('a', { class: 'food-today', href: HASH.food() },
      icon('camera', 22),
      h('div', null, h('strong', null, t('קלוריות היום')), h('span', { class: 'muted small' }, tg ? tr`${sum.kcal} מתוך ${tg.kcal} קק"ל` : sum.kcal ? tr`${sum.kcal} קק"ל` : t('צילום צלחת, ברקוד או חיפוש'))),
      h('span', { class: 'food-today-go', 'aria-hidden': 'true' }, isRTL ? '‹' : '›')),
    waterRow(todayISO()));
}
