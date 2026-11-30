/** Admin "מוכנות להשקה" card (T68): live green / red checks, each red one with where to fix it. */
import { t, tr } from '../i18n';
import { call } from '../api';
import { readinessChecks, readinessSummary, type Check, type ReadinessInput } from '../readiness';
import { h } from './dom';
import { icon } from './icons';

const STATE_WORD: Record<Check['state'], () => string> = {
  ok: () => t('תקין'), bad: () => t('חסר'), warn: () => t('לבדוק'), unknown: () => t('לא ידוע'),
};
const STATE_ICON: Record<Check['state'], string> = { ok: 'check', bad: 'close', warn: 'info', unknown: 'info' };

function row(c: Check): HTMLElement {
  return h('li', { class: 'rd-item rd-' + c.state },
    h('span', { class: 'rd-icon', 'aria-hidden': 'true' }, icon(STATE_ICON[c.state], 18)),
    h('div', { class: 'rd-text' },
      h('div', { class: 'rd-head' }, h('strong', null, c.label), h('span', { class: 'rd-state' }, STATE_WORD[c.state]())),
      c.detail ? h('span', { class: 'muted small' }, c.detail) : '',
      c.fix ? h('span', { class: 'rd-fix small' }, c.fix) : ''));
}

export function readinessCard(): HTMLElement {
  const body = h('div', { class: 'stack', 'aria-live': 'polite' }, h('p', { class: 'muted' }, t('טוען…')));
  const refresh = h('button', { class: 'btn rd-refresh', type: 'button' }, t('רענון'));
  const card = h('section', { class: 'card stack readiness-card', 'aria-labelledby': 'rd-h' },
    h('div', { class: 'row-between' }, h('h2', { class: 'card-title', id: 'rd-h' }, t('מוכנות להשקה')), refresh), body);
  const load = async () => {
    body.setAttribute('aria-busy', 'true');
    refresh.disabled = true;
    try {
      const [s, strava] = await Promise.all([
        call<Omit<ReadinessInput, 'now' | 'strava'>>('adminSettings'),
        call<{ configured?: boolean }>('stravaStatus').catch(() => null),
      ]);
      const checks = readinessChecks({ ...s, strava, now: Date.now() });
      const sum = readinessSummary(checks);
      body.replaceChildren(
        h('p', { class: 'rd-summary' }, tr`${sum.ok} מתוך ${sum.total} תקינים`, sum.bad ? ' · ' + tr`${sum.bad} דורשים טיפול` : ''),
        h('ul', { class: 'rd-list' }, checks.map(row)),
        h('p', { class: 'hint' }, t('הבדיקה מקבלת רק "מוגדר / לא מוגדר" מהשרת. מפתחות ומזהים לא מוצגים כאן. Script properties נמצאים ב-Apps Script ← הגדרות הפרויקט.')));
    } catch (e: any) { body.replaceChildren(h('p', { class: 'form-error' }, e.message)); }
    body.removeAttribute('aria-busy');
    refresh.disabled = false;
  };
  refresh.addEventListener('click', () => void load());
  void load();
  return card;
}
