/** #report: the monthly report (Pro; open to all while Pro is off). Spec: team/specs/pro.md §1, backend monthlyReport (T63). */
import { lang, t, tr } from '../i18n';
import { call, ProRequiredError } from '../api';
import { todayISO, DAY_NAMES } from '../dates';
import { direction, shiftMonth, signed, type MonthReport } from '../insights';
import { track } from '../analytics';
import { h } from './dom';
import { icon } from './icons';
import { HASH, navigate } from './router';
import { lockedPreview, statsMode } from './proFeatures';
import { shareOutside } from './shareCard';

const monthName = (m: string) => new Date(m + '-15T12:00:00').toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { month: 'long', year: 'numeric' });

/** "↑ 4 more than last month" in words, never colour alone. */
function change(n: number | null, unit = ''): HTMLElement | '' {
  const dir = direction(n);
  if (dir === null) return '';
  const s = signed(n)!;
  const text = dir === 'same' ? t('כמו בחודש הקודם') : tr`${s}${unit} לעומת החודש הקודם`;
  return h('span', { class: 'rp-change rp-' + dir }, h('span', { 'aria-hidden': 'true' }, dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : '= '), text);
}

function tile(label: string, value: string, extra: HTMLElement | '' = ''): HTMLElement {
  return h('div', { class: 'tile rp-tile' }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value), extra);
}

function mealsBars(r: MonthReport): HTMLElement {
  const rows: [string, { v: number; x: number; pct: number | null }][] = [[t('ארוחת בוקר'), r.meals.breakfast], [t('ארוחת צהריים'), r.meals.lunch], [t('ארוחת ערב'), r.meals.dinner]];
  return h('div', { class: 'stack rp-meals' },
    h('h3', { class: 'section-title' }, t('ארוחות לפי סוג')),
    ...rows.map(([name, m]) => h('div', { class: 'rp-meal' },
      h('div', { class: 'row-between small' }, h('span', null, name), h('b', null, m.pct === null ? '—' : m.pct + '%')),
      h('div', { class: 'bar', role: 'progressbar', 'aria-label': name, 'aria-valuenow': m.pct ?? 0, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: { width: (m.pct ?? 0) + '%' } })),
      h('span', { class: 'muted small' }, tr`${m.v} בריאות · ${m.x} לא`))));
}

function body(r: MonthReport): HTMLElement[] {
  const top = r.topDay === null ? '—' : t(DAY_NAMES[r.topDay]);
  const share = h('button', { class: 'btn', type: 'button' }, icon('story', 18), ' ', t('שיתוף כתמונה'));
  share.addEventListener('click', () => {
    track('report:share');
    void shareOutside({ icon: '★', tone: 'teal', title: tr`החודש שלי: ${monthName(r.month)}`,
      subtitle: tr`${r.fullDays} ימים מלאים · ${r.workouts} אימונים · רצף של ${r.bestStreak} ימים` });
  });
  return [
    h('div', { class: 'tiles rp-tiles' },
      tile(t('ימים מלאים'), `${r.fullDaysPct}%`, change(r.change.fullDaysPct, '%')),
      tile(t('ארוחות בריאות'), r.mealsPct === null ? '—' : `${r.mealsPct}%`, change(r.change.mealsPct, '%')),
      tile(t('אימונים'), String(r.workouts), change(r.change.workouts)),
      tile(t('דקות אימון מוקלטות'), String(r.recorded.minutes), change(r.change.minutes)),
      tile(t('ק"מ באימונים מוקלטים'), String(r.recorded.km)),
      tile(t('שינוי משקל'), r.weightChange === null ? '—' : tr`${signed(r.weightChange, 1)} ק"ג`),
      tile(t('הרצף הארוך ביותר'), tr`${r.bestStreak} ימים`),
      tile(t('היום הכי חזק'), top)),
    mealsBars(r),
    h('p', { class: 'muted small' }, tr`בהשוואה ל${monthName(r.previous.month)}: ${r.previous.fullDaysPct}% ימים מלאים, ${r.previous.workouts} אימונים.`),
    share,
  ];
}

export function renderReport(main: HTMLElement, month?: string): void {
  const thisMonth = todayISO().slice(0, 7);
  const m = month && month <= thisMonth ? month : thisMonth;
  const nav = h('div', { class: 'week-nav rp-nav' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('החודש הקודם'), onclick: () => navigate(HASH.reportMonth(shiftMonth(m, -1))) }, lang === 'he' ? '→' : '←'),
    h('h2', { class: 'rp-month' }, monthName(m)),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('החודש הבא'), disabled: m >= thisMonth, onclick: () => navigate(HASH.reportMonth(shiftMonth(m, 1))) }, lang === 'he' ? '←' : '→'));
  const box = h('section', { class: 'card stack rp-card', 'aria-live': 'polite', 'aria-busy': 'true' }, nav, h('p', { class: 'muted' }, t('טוען…')));
  main.replaceChildren(h('h1', { class: 'page-title' }, icon('stats', 26), ' ', t('הדוח החודשי')), box);
  if (statsMode() === 'locked') {
    box.replaceWith(lockedPreview(t('הדוח החודשי'), t('מגמות לאורך חודשים, השוואה לחודש הקודם, ומה הכי עבד לך.'), 'rp-lock'));
    return;
  }
  track('report:view');
  call<{ report: MonthReport }>('monthlyReport', { month: m })
    .then(({ report }) => { box.replaceChildren(nav, ...body(report)); box.setAttribute('aria-busy', 'false'); })
    .catch((e) => {
      box.setAttribute('aria-busy', 'false');
      if (e instanceof ProRequiredError) box.replaceWith(lockedPreview(t('הדוח החודשי'), t('מגמות לאורך חודשים, השוואה לחודש הקודם, ומה הכי עבד לך.'), 'rp-lock'));
      else box.replaceChildren(nav, h('p', { class: /לא מוכרת|Unknown action/.test(e.message) ? 'muted' : 'form-error' },
        /לא מוכרת|Unknown action/.test(e.message) ? t('הדוח החודשי יופיע אחרי עדכון קוד השרת.') : e.message));
    });
}
