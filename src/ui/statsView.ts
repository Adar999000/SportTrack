import { t, tr } from '../i18n';
import { formatShort, monthLabel, quarterLabel, todayISO } from '../dates';
import {
  lunchStreak, monthlyStats, quarterTrends, warnings, weightPoints, weightSummary, workoutWeekStreak, countWorkouts,
  weighEveryOf,
} from '../stats';
import { allWeeks, getSettings } from '../store';
import type { Week } from '../types';
import { weightChart } from './chart';
import { fmtKg, fmtPct, h } from './dom';
import { icon } from './icons';
import { isAdmin } from '../session';
import { wrappedOpen } from '../wrapped';
import { maybeStartTour, setTourContext } from './tour';
import { progressPhotosPanel } from './progressPhotos';
import { measurementsPanel } from './measurementsView';
import { wrappedPanel } from './wrapped';

const signed = (n: number, d = 1) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d);

function tile(label: string, value: string, sub?: string) {
  return h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value), sub && h('div', { class: 'tile-sub' }, sub));
}

/** Stats sections for a list of weeks (the current user's by default). */
/** Sundays of weeks that include a vacation entry in the sport row. */
function vacationWeeks(weeks: Week[]): string[] {
  return weeks.filter((w) => w.days.some((d) => d.sport.status === 'V' && !d.sport.countsAsWorkout && /חופש|vacation|holiday/i.test(d.sport.label ?? ''))).map((w) => w.sundayDate);
}

/** A table cell with a small progress bar under the number. */
function barTd(text: string, pct: number | null, kind = ''): HTMLElement {
  const td = h('td', { class: 'bar-td' + (kind ? ' bar-' + kind : '') }, h('span', null, text));
  if (pct !== null) td.style.setProperty('--p', Math.round(pct) + '%');
  else td.classList.add('no-bar');
  return td;
}

function statsSections(weeks: Week[] = allWeeks(), frozen: { days?: string[]; weeks?: string[]; goal?: number } = {}): (Node | string)[] {
  const today = todayISO();
  if (!weeks.length) return [h('section', { class: 'card empty-state' },
    h('span', { class: 'empty-ico', 'aria-hidden': 'true' }, icon('stats', 34)),
    h('h2', { class: 'empty-title' }, t('כאן יופיעו הגרפים שלך')),
    h('p', { class: 'muted' }, t('אחרי כמה ימים של סימון תראו כאן משקל לאורך זמן, אחוז ארוחות בריאות, אימונים ורצפים.')),
    h('a', { class: 'btn btn-primary', href: '#week' }, t('לסמן את היום')))];
  const pts = weightPoints(weeks);
  const ws = weightSummary(pts);
  const warn = warnings(weeks, today, weighEveryOf(getSettings()));
  const lunch = lunchStreak(weeks, today, new Set(frozen.days ?? []));
  const wk = workoutWeekStreak(weeks, today, 3, new Set(frozen.weeks ?? []));
  const months = monthlyStats(weeks, today).reverse();
  const quarters = quarterTrends(pts).reverse();
  const showSmoke = getSettings().showSmoking;

  return [
    warn.length
      ? h('section', { class: 'card warnings', 'aria-label': t('התראות') }, h('ul', null, warn.map((w) => h('li', null, w))))
      : '',

    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('משקל')),
      ws
        ? h('div', { class: 'tiles' },
            tile(t('נוכחי'), fmtKg(ws.current.weight), formatShort(ws.current.date)),
            tile(t('שינוי כולל'), signed(ws.change), tr`מאז ${formatShort(ws.first.date)}`),
            tile(t('מינימום'), fmtKg(ws.min.weight), formatShort(ws.min.date)),
            tile(t('מקסימום'), fmtKg(ws.max.weight), formatShort(ws.max.date)),
          )
        : h('p', { class: 'muted' }, t('אין שקילות.')),
      weightChart(pts, { goal: frozen.goal, vacations: vacationWeeks(weeks) }),
    ),

    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('רצפים')),
      h('div', { class: 'tiles' },
        tile(t('ימים רצופים עם צהריים V'), String(lunch.current), tr`שיא: ${lunch.best}`),
        tile(t('שבועות רצופים עם 3+ אימונים'), String(wk.current), tr`שיא: ${wk.best}`),
        tile(t('סה"כ אימונים'), String(countWorkouts(weeks)), tr`${weeks.length} שבועות`),
      ),
    ),

    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('לפי חודש')),
      h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('טבלה') },
        h('table', { class: 'data-table' },
          h('thead', null, h('tr', null,
            [t('חודש'), t('משקל ממוצע'), t('אימונים לשבוע'), t('ימי ספורט'), t('בוקר V%'), t('צהריים V%'), t('ערב V%'), showSmoke && t('עישון כן%')]
              .filter(Boolean).map((c) => h('th', { scope: 'col' }, c as string)),
          )),
          h('tbody', null, months.map((mo) => h('tr', null,
            h('th', { scope: 'row' }, monthLabel(mo.key)),
            h('td', null, fmtKg(mo.avgWeight)),
            barTd(mo.workoutsPerWeek === null ? '—' : mo.workoutsPerWeek.toFixed(1), mo.workoutsPerWeek === null ? null : Math.min(100, (mo.workoutsPerWeek / 4) * 100), 'sport'),
            h('td', null, mo.sportDays),
            barTd(fmtPct(mo.breakfast.pct), mo.breakfast.pct),
            barTd(fmtPct(mo.lunch.pct), mo.lunch.pct),
            barTd(fmtPct(mo.dinner.pct), mo.dinner.pct),
            showSmoke && barTd(fmtPct(mo.smoking.pct), mo.smoking.pct, 'smoke'),
          ))),
        ),
      ),
      h('p', { class: 'hint' }, t('אחוז V מחושב רק מתוך תאים שסומנו V או X. אימונים לא כוללים חופשה ומנוחה.')),
    ),

    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('שלבים (מגמה לפי רבעון)')),
      quarters.length
        ? h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('טבלה') },
            h('table', { class: 'data-table' },
              h('thead', null, h('tr', null, [t('רבעון'), t('שקילות'), t('שינוי במגמה'), t('ק"ג לשבוע')].map((c) => h('th', { scope: 'col' }, c)))),
              h('tbody', null, quarters.map((q) => h('tr', null,
                h('th', { scope: 'row' }, quarterLabel(q.key)),
                h('td', null, q.n),
                h('td', { class: q.change < 0 ? 'good' : q.change > 0 ? 'bad' : '' }, (q.change < 0 ? '▼ ' : q.change > 0 ? '▲ ' : '') + signed(q.change)),
                h('td', { class: q.slopePerWeek < 0 ? 'good' : q.slopePerWeek > 0 ? 'bad' : '' }, signed(q.slopePerWeek, 2)),
              ))),
            ),
          )
        : h('p', { class: 'muted' }, t('צריך לפחות שתי שקילות ברבעון.')),
    ),
  ];
}

type ProgressTab = 'stats' | 'photos' | 'measure' | 'wrapped';
let progressTab: ProgressTab = 'stats';
/** Lets other screens open Progress on a given tab (the next render shows it). */
export function openProgressTab(tab: ProgressTab): void { progressTab = tab; }

/** Progress: statistics, private before/after photos, body measurements and (from December) the year in numbers. */
export function renderStats(root: HTMLElement): void {
  const wrappedOn = wrappedOpen(new Date(), isAdmin());
  if (progressTab === 'wrapped' && !wrappedOn) progressTab = 'stats';
  const defs: [ProgressTab, string, string][] = [['stats', 'stats', 'סטטיסטיקה'], ['photos', 'camera', 'תמונות'], ['measure', 'sliders', 'מדידות']];
  if (wrappedOn) defs.push(['wrapped', 'trophy', 'השנה שלי']);
  const body = h('div', { class: 'stack prog-body' });
  let revealed = false;
  const bar = h('div', { class: 'seg prog-tabs', role: 'group', 'aria-label': t('חלקי ההתקדמות') });
  const show = () => {
    bar.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === progressTab)));
    setTourContext(progressTab === 'stats' ? null : progressTab); // a short first-time tour per tab
    if (revealed) maybeStartTour();
    if (revealed) bar.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion') ? 'auto' : 'smooth' });
    const nodes = progressTab === 'photos' ? [progressPhotosPanel()] : progressTab === 'measure' ? [measurementsPanel()] : progressTab === 'wrapped' ? [wrappedPanel()] : statsSections();
    body.replaceChildren(...nodes.filter((n): n is Node | string => !!n));
  };
  for (const [id, ic, label] of defs) {
    const b = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { progressTab = id; revealed = true; show(); } }, icon(ic, 16), ' ', t(label));
    b.dataset.tab = id;
    bar.append(b);
  }
  root.replaceChildren(bar, body);
  show();
  // arriving on another tab (from the Me menu): bring it into view once the page is attached
  if (progressTab !== 'stats') queueMicrotask(() => bar.scrollIntoView({ block: 'start' }));
  revealed = false;
}
