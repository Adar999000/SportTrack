/**
 * Pro feature screens (T64): the weekly AI plan, 12-week trend charts and the way into the monthly report.
 * Server: weeklyPlan / advancedStats / monthlyReport (T63). With Pro off they are open to everyone, except the
 * weekly plan card, which stays hidden (it costs an assistant message). Free users see a locked preview.
 */
import { isRTL, t, tr } from '../i18n';
import { call, ProRequiredError } from '../api';
import { currentUser } from '../session';
import { DAY_NAMES, formatShort, todayISO } from '../dates';
import { isPro, proOn } from '../plan';
import { linePath, todayIndex, trendSummary, signed, type TrendWeek, type WeeklyPlanResponse } from '../insights';
import { track } from '../analytics';
import { h } from './dom';
import { icon } from './icons';
import { HASH } from './router';

export type FeatureMode = 'hidden' | 'locked' | 'open';
/** Report and trends: open when Pro is off or the user has Pro; locked for free users once Pro exists. */
export const statsMode = (): FeatureMode => (!proOn() ? 'open' : isPro() ? 'open' : 'locked');
/** Weekly plan: hidden when Pro is off (no assistant cost by default), locked for free users. */
export const planMode = (): FeatureMode => (!proOn() ? 'hidden' : isPro() ? 'open' : 'locked');

/** A locked preview: what the feature is, a striped sample, and the way to #pro. */
export function lockedPreview(title: string, text: string, cls = ''): HTMLElement {
  return h('section', { class: 'card stack pro-locked ' + cls, 'aria-labelledby': 'lk-' + cls },
    h('h2', { class: 'card-title', id: 'lk-' + cls }, icon('lock', 18), ' ', title),
    h('div', { class: 'pro-report-preview', 'aria-hidden': 'true' }, h('span'), h('span'), h('span')),
    h('p', { class: 'muted small' }, text),
    h('a', { class: 'btn pro-cta', href: HASH.pro, onclick: () => track('pro:prompt:locked') }, icon('crown', 16), ' ', t('לשדרוג ל-Pro')));
}

// ---------------------------------------------------------------- weekly plan

let planCache: { userId: string; data?: WeeklyPlanResponse; loading?: boolean; error?: string } | null = null;
const askedKey = (uid: string) => 'wp-asked:' + uid;
/** The user asked for a plan in the last 7 days: load it on its own (it's cached on the server). */
function askedRecently(uid: string): boolean {
  try { const d = localStorage.getItem(askedKey(uid)); return !!d && Date.now() - Date.parse(d) < 7 * 864e5; } catch { return false; }
}

async function loadPlan(regenerate: boolean, redraw: () => void) {
  const u = currentUser();
  if (!u) return;
  planCache = { userId: u.userId, data: planCache?.userId === u.userId ? planCache.data : undefined, loading: true };
  redraw();
  try {
    const data = await call<WeeklyPlanResponse>('weeklyPlan', regenerate ? { regenerate: true } : {});
    planCache = { userId: u.userId, data };
    try { localStorage.setItem(askedKey(u.userId), new Date().toISOString()); } catch { /* ignore */ }
    track(regenerate ? 'plan:ai:regenerate' : 'plan:ai:view');
  } catch (e: any) {
    planCache = { userId: u.userId, data: planCache?.data, error: e instanceof ProRequiredError ? t('התוכנית השבועית היא חלק מ-Pro.') : e.message };
  }
  redraw();
}

function dayRow(d: WeeklyPlanResponse['plan']['days'][number], i: number, big = false): HTMLElement {
  return h(big ? 'div' : 'li', { class: 'wp-day' + (big ? ' wp-today' : '') },
    h('strong', { class: 'wp-name' }, t(DAY_NAMES[i]), big ? '' : ' · ' + formatShort(d.date).slice(0, 5)),
    h('span', { class: 'wp-line' }, icon('history', 16), ' ', d.workout),
    d.meal ? h('span', { class: 'wp-line' }, icon('note', 16), ' ', d.meal) : '',
    d.tip ? h('span', { class: 'wp-tip muted small' }, d.tip) : '');
}

/** Weekly plan card for Today (`today`) or the Pro page (`pro`). */
export function weeklyPlanCard(where: 'today' | 'pro' = 'today'): HTMLElement | '' {
  const mode = planMode();
  if (mode === 'hidden') return '';
  if (mode === 'locked') return ''; // free users get weeklyPlanTeaser() instead
  const u = currentUser()!;
  const card = h('section', { class: 'card stack wp-card', 'aria-labelledby': 'wp-h-' + where, 'aria-busy': 'false' });
  const draw = () => {
    const c = planCache?.userId === u.userId ? planCache : null;
    card.setAttribute('aria-busy', String(!!c?.loading));
    const head = h('h2', { class: 'card-title', id: 'wp-h-' + where }, icon('crown', 18), ' ', t('התוכנית השבועית שלך'));
    if (!c?.data) {
      const go = h('button', { class: 'btn btn-primary', type: 'button', disabled: !!c?.loading, onclick: () => void loadPlan(false, draw) },
        c?.loading ? t('בונה תוכנית…') : t('לבנות תוכנית לשבוע'));
      card.replaceChildren(head,
        h('p', { class: 'muted small' }, t('העוזר בונה אימונים, רעיונות לארוחות והרגל אחד לשבוע, לפי הנתונים שלך. נספר כהודעה אחת לעוזר.')),
        c?.error ? h('p', { class: 'form-error', role: 'alert' }, c.error) : '', go);
      return;
    }
    const { plan, regenerationsLeft } = c.data;
    const ti = todayIndex(plan, todayISO());
    const big = ti >= 0 ? ti : 0;
    const again = h('button', { class: 'btn', type: 'button', disabled: !!c.loading || regenerationsLeft <= 0, onclick: () => void loadPlan(true, draw) },
      c.loading ? t('בונה תוכנית…') : t('תוכנית חדשה'));
    card.replaceChildren(head,
      plan.habit ? h('p', { class: 'wp-habit' }, h('strong', null, t('הרגל לשבוע: ')), plan.habit) : '',
      ti < 0 ? h('p', { class: 'muted small' }, tr`התוכנית לשבוע שמתחיל ביום ראשון ${formatShort(plan.week)}`) : h('p', { class: 'muted small' }, t('היום')),
      dayRow(plan.days[big], big, true),
      h('details', { class: 'wp-week' }, h('summary', null, t('כל השבוע')), h('ol', { class: 'wp-list' }, plan.days.map((d, i) => dayRow(d, i)))),
      c.error ? h('p', { class: 'form-error', role: 'alert' }, c.error) : '',
      h('div', { class: 'wp-actions' }, again,
        h('span', { class: 'muted small' }, regenerationsLeft > 1 ? tr`אפשר לבנות מחדש עוד ${regenerationsLeft} פעמים השבוע` : regenerationsLeft === 1 ? t('אפשר לבנות מחדש עוד פעם אחת השבוע') : t('השבוע אי אפשר לבנות שוב'))));
  };
  if (!planCache || planCache.userId !== u.userId) {
    if (askedRecently(u.userId) || where === 'pro') void loadPlan(false, draw);
  }
  draw();
  return card;
}

/** Free users with Pro on: what the weekly plan is, locked. */
export const weeklyPlanTeaser = () => (planMode() === 'locked'
  ? lockedPreview(t('תוכנית שבועית מהעוזר'), t('אימונים, ארוחות והרגל אחד לשבוע, לפי הנתונים שלך.'), 'wp-lock') : '');

// ---------------------------------------------------------------- 12-week trends

function chart(label: string, unit: string, values: (number | null)[], digits = 0): HTMLElement {
  const W = 300, H = 70;
  const { d, pts } = linePath(values, W, H, 8);
  const { last, change } = trendSummary(values);
  const lastText = last === null ? '—' : (digits ? last.toFixed(digits) : String(Math.round(last))) + unit;
  const ch = signed(change, digits);
  const summary = last === null ? tr`${label}: אין עדיין נתונים` : ch === null ? tr`${label}: ${lastText}` : tr`${label}: ${lastText}, שינוי של ${ch}${unit} ב-12 שבועות`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'trend-svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', summary);
  const base = document.createElementNS(NS, 'line');
  base.setAttribute('x1', '0'); base.setAttribute('x2', String(W)); base.setAttribute('y1', String(H - 1)); base.setAttribute('y2', String(H - 1)); base.setAttribute('class', 'trend-base');
  svg.append(base);
  if (d) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d); path.setAttribute('class', 'trend-line');
    svg.append(path);
    pts.forEach((p) => { if (!p) return; const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', String(p[0])); c.setAttribute('cy', String(p[1])); c.setAttribute('r', '2.6'); c.setAttribute('class', 'trend-dot'); svg.append(c); });
  }
  return h('figure', { class: 'trend' },
    h('figcaption', { class: 'trend-cap' }, h('span', null, label), h('b', null, lastText), ch !== null ? h('span', { class: 'muted small' }, tr`${ch}${unit} מתחילת התקופה`) : ''),
    svg);
}

let statsCache: { userId: string; at: number; weeks: TrendWeek[] } | null = null;

/** Progress tab: 12-week trend lines (Pro), or a locked preview. */
export function advancedStatsCard(): HTMLElement | '' {
  const u = currentUser();
  if (!u) return '';
  if (statsMode() === 'locked') return lockedPreview(t('מגמות של 12 שבועות'), t('ארוחות, אימונים, ימים מלאים ומשקל, שבוע אחרי שבוע.'), 'trend-lock');
  const card = h('section', { class: 'card stack trends-card', 'aria-labelledby': 'trends-h' },
    h('h2', { class: 'card-title', id: 'trends-h' }, t('מגמות של 12 שבועות')), h('p', { class: 'muted' }, t('טוען…')));
  const fill = (weeks: TrendWeek[]) => card.replaceChildren(card.firstChild!,
    h('div', { class: 'trends-grid' },
      chart(t('ארוחות בריאות'), '%', weeks.map((w) => w.mealsPct)),
      chart(t('אימונים בשבוע'), '', weeks.map((w) => w.workouts)),
      chart(t('ימים מלאים'), '', weeks.map((w) => w.fullDays)),
      chart(t('משקל'), t(' ק"ג'), weeks.map((w) => w.weight), 1),
      chart(t('דקות אימון מוקלטות'), '', weeks.map((w) => w.minutes))),
    h('a', { class: 'link-btn', href: HASH.report }, icon('stats', 16), ' ', t('לדוח החודשי')));
  if (statsCache?.userId === u.userId && Date.now() - statsCache.at < 10 * 60_000) { fill(statsCache.weeks); return card; }
  call<{ weeks: TrendWeek[] }>('advancedStats')
    .then((r) => { statsCache = { userId: u.userId, at: Date.now(), weeks: r.weeks ?? [] }; fill(statsCache.weeks); })
    .catch((e) => {
      if (e instanceof ProRequiredError) card.replaceWith(lockedPreview(t('מגמות של 12 שבועות'), t('ארוחות, אימונים, ימים מלאים ומשקל, שבוע אחרי שבוע.'), 'trend-lock'));
      else if (/לא מוכרת|Unknown action/.test(e.message)) card.remove();
      else card.replaceChildren(card.firstChild!, h('p', { class: 'form-error' }, e.message));
    });
  return card;
}

/** Progress tab: the way into the monthly report (Pro / Pro off); free users get the M4 teaser instead. */
export function reportLinkCard(): HTMLElement | '' {
  if (statsMode() !== 'open' || !currentUser()) return '';
  return h('a', { class: 'card report-link', href: HASH.report },
    icon('stats', 22), h('span', null, h('strong', null, t('הדוח החודשי')), h('span', { class: 'muted small' }, t('מה עבד החודש, ובהשוואה לחודש הקודם'))),
    h('span', { class: 'mi-chev', 'aria-hidden': 'true' }, isRTL ? '‹' : '›'));
}

