/**
 * "My year" (Wrapped): five or six cards from the user's real numbers, each with "share as story".
 * Opens in December; an admin can preview it any time. No data, no card.
 */
import { t, tr } from '../i18n';
import { allWeeks } from '../store';
import { todayISO } from '../dates';
import { listSessions } from '../strength';
import { getRewards } from '../rewards';
import { currentUser, isAdmin } from '../session';
import { hasBackend } from '../api';
import { buildWrapped, wrappedOpen, type WrappedCard } from '../wrapped';
import { h, s } from './dom';
import { icon } from './icons';
import { levelBadge } from './levelBadge';
import { HASH } from './router';

const KEY = 'wrapped-show-weight';
const readWeight = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const writeWeight = (on: boolean) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ } };
const openStoryComposer = (d: unknown) => void import('./storiesView').then((m) => (m.openStoryComposer as (d: unknown) => void)(d));

/** Decorative rings (the Konjo mark of progress), drawn behind the number. */
function rings(pct: number): SVGSVGElement {
  const c = (r: number, p: number, cls: string) => {
    const len = 2 * Math.PI * r;
    return [s('circle', { class: 'wr-track', cx: 60, cy: 60, r, fill: 'none' }), s('circle', { class: cls, cx: 60, cy: 60, r, fill: 'none', 'stroke-dasharray': `${(len * p).toFixed(1)} ${len.toFixed(1)}`, transform: 'rotate(-90 60 60)' })];
  };
  const svg = s('svg', { viewBox: '0 0 120 120', class: 'wr-rings', 'aria-hidden': 'true', focusable: 'false' }, ...c(52, Math.min(1, pct), 'wr-arc1'), ...c(40, Math.min(1, pct * 0.8), 'wr-arc2'), ...c(28, Math.min(1, pct * 0.6), 'wr-arc3'));
  return svg as SVGSVGElement;
}

function cardEl(c: WrappedCard, i: number, total: number, year: number): HTMLElement {
  const lvl = getRewards()?.level;
  return h('article', { class: `wr-card wr-${c.id}`, 'aria-label': `${c.label}: ${c.big}` },
    rings((i + 1) / total),
    h('div', { class: 'wr-top' }, h('span', { class: 'wr-ico', 'aria-hidden': 'true' }, c.id === 'coins' && lvl ? levelBadge(lvl.n, 'md') : icon(c.icon, 22)), h('span', { class: 'wr-year' }, `${year} · ${i + 1}/${total}`)),
    // numbers with a sign or digits only: force left-to-right so "−2.8" keeps its minus on the left
    h('p', { class: 'wr-big' }, /^[+\u2212\d.,]+$/.test(c.big) ? '\u200E' + c.big : c.big),
    h('p', { class: 'wr-label' }, c.label),
    c.sub ? h('p', { class: 'wr-sub' }, c.sub) : '',
    hasBackend() && currentUser()
      ? h('button', { class: 'btn wr-share', type: 'button', onclick: () => openStoryComposer({ tpl: 'achievement', bg: 'ink', title: c.story.title, emoji: c.story.emoji }) }, icon('story', 18), ' ', t('שתף כסטורי'))
      : '');
}

/** The panel, or null while Wrapped is not open yet (it opens in December). */
export function wrappedPanel(now = new Date()): HTMLElement | null {
  const admin = isAdmin();
  if (!wrappedOpen(now, admin)) return null;
  const preview = admin && now.getMonth() !== 11;
  const year = now.getFullYear();
  const root = h('div', { class: 'stack wrapped' });
  const draw = () => {
    const r = getRewards();
    const cards = buildWrapped({ year, weeks: allWeeks(), sessions: listSessions(), rewards: r ? { lifetime: r.lifetime, level: r.level } : null, showWeight: readWeight(), today: todayISO(now) });
    const toggle = h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'wr-weight', checked: readWeight(), onchange: (e: Event) => { writeWeight((e.target as HTMLInputElement).checked); draw(); } }), h('span', null, t('להציג את שינוי המשקל בסיכום')));
    root.replaceChildren(
      h('section', { class: 'card wr-head' },
        h('h2', { class: 'card-title' }, tr`השנה שלי: ${year}`),
        h('p', { class: 'muted' }, t('המספרים האמיתיים שלך מהשנה. רק מה שיש עליו נתונים מופיע.')),
        preview ? h('p', { class: 'wr-preview' }, icon('eye', 16), ' ', t('תצוגה מקדימה למנהל: הסיכום נפתח לכולם בדצמבר')) : '',
        toggle),
      ...(cards.length
        ? cards.map((c, i) => cardEl(c, i, cards.length, year))
        : [h('section', { class: 'card empty-state' }, h('span', { class: 'empty-ico', 'aria-hidden': 'true' }, icon('trophy', 34)),
          h('p', { class: 'muted' }, t('עוד אין מספיק נתונים לסיכום. ממשיכים לסמן, וכרטיסים יופיעו כאן.')),
          h('a', { class: 'btn btn-primary', href: HASH.week() }, icon('check', 18), ' ', t('לסמן את היום')))]));
  };
  draw();
  return root;
}
