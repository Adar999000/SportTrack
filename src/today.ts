/**
 * Today's greeting and "next up" line, by the hour (T55). From 21:00 the day is wrapping up: no breakfast
 * prompt; if the morning and noon are empty, the suggestion is to close the day with what happened.
 */
import { t, tr } from './i18n';
import type { Day } from './types';

export function greetingFor(hr: number): string {
  return hr < 5 ? t('לילה טוב') : hr < 12 ? t('בוקר טוב') : hr < 17 ? t('צהריים טובים') : hr < 21 ? t('ערב טוב') : t('לילה טוב');
}

export function nextTaskFor(d: Day, hr: number): string {
  const missing = (['breakfast', 'lunch', 'dinner'] as const).filter((k) => !d[k] && !d.text?.[k]);
  const label = { breakfast: t('ארוחת בוקר'), lunch: t('ארוחת צהריים'), dinner: t('ארוחת ערב') };
  const left = missing.length + (d.sport.status ? 0 : 1);
  if (hr >= 21) {
    if (missing.includes('breakfast') && missing.includes('lunch')) return t('לסגור את היום: מסמנים מה היה');
    if (missing.includes('dinner')) return tr`הבא בתור: ${label.dinner}`;
    if (!d.sport.status) return t('הבא בתור: ספורט');
    if (left) return t('לסגור את היום: מסמנים מה היה');
  }
  const due = missing.filter((k) => k === 'breakfast' || (k === 'lunch' && hr >= 12) || (k === 'dinner' && hr >= 18));
  if (due.length) return tr`הבא בתור: ${label[due[0]]}`;
  if (!d.sport.status && hr >= 16) return t('הבא בתור: ספורט');
  return left === 1 ? t('עוד משימה אחת ליום מלא') : tr`עוד ${left} משימות ליום מלא`;
}
