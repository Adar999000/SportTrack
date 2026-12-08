/** The Today calorie card, kept out of foodView so #food loads only when opened. */
import { h } from './dom';
import { icon } from './icons';
import { HASH } from './router';
import { isRTL, t, tr } from '../i18n';
import { todayISO } from '../dates';
import { getFoodDay, getNutri, latestWeight, target, totals } from '../food';

/** Today card: calories so far and a shortcut. */
export function foodTodayCard(): HTMLElement {
  const sum = totals(getFoodDay(todayISO()).items);
  const tg = target(getNutri(), latestWeight());
  return h('a', { class: 'card food-today', href: HASH.food() },
    icon('camera', 22),
    h('div', null, h('strong', null, t('קלוריות היום')), h('span', { class: 'muted small' }, tg ? tr`${sum.kcal} מתוך ${tg.kcal} קק"ל` : sum.kcal ? tr`${sum.kcal} קק"ל` : t('צילום צלחת, ברקוד או חיפוש'))),
    h('span', { class: 'food-today-go', 'aria-hidden': 'true' }, isRTL ? '‹' : '›'));
}
