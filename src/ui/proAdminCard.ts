/** Admin "Pro" card (T46): KPIs from `adminPro(days)` (spec team/specs/pro.md §6). Hidden while Pro is off. */
import { t, tr } from '../i18n';
import { call } from '../api';
import { proOn, shekels } from '../plan';
import { h } from './dom';
import { icon } from './icons';

interface MomentRow { shown: number; users: number; dismissed: number; dismissRate: number | null; trials: number }
export interface ProKpis {
  days: number; from: string; to: string; activeUsers: number;
  proViewers: number; proViewRate: number | null; sawPromptOrPage: number;
  trialStarts: number; trialStartRate: number | null; checkoutStarts: number; checkoutUsers: number;
  trialsEnded: number; trialsConverted: number; trialToPaid: number | null;
  paidNow: number; paidRate: number | null; mrr: number; currency: string;
  foundingUsed: number; foundingSeats: number;
  churn30d: { payingAtStart: number; lost: number; rate: number | null };
  cancels: number;
  prompts: { shown: number; dismissed: number; dismissRate: number | null; byMoment: Record<string, MomentRow>; trialsWithoutPrompt: number };
}

function momentName(m: string): string {
  switch (m) {
    case 'm1': return t('כרטיס ניסיון ביום 4');
    case 'm2': return t('מגבלת הודעות לעוזר');
    case 'm3': return t('מעקב שלישי');
    case 'm4': return t('דוח חודשי');
    case 'm5': return t('ייצוא GPS');
    case 'm6': return t('דמות או סטייל של Pro');
    case 'm7': return t('מסך Pro');
    case 'm8': return t('תזכורות ניסיון ומתנה');
    default: return m;
  }
}

/** "34%" or "מעט מדי" (the server leaves a rate null under 5 in the denominator). */
const rate = (r: number | null) => (r === null ? t('מעט מדי') : r + '%');

function tile(label: string, value: string, sub = ''): HTMLElement {
  return h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value), sub ? h('div', { class: 'muted small' }, sub) : '');
}

function render(k: ProKpis): HTMLElement[] {
  const rows = Object.keys(k.prompts.byMoment).sort().map((m) => {
    const x = k.prompts.byMoment[m];
    return h('tr', null, h('th', { scope: 'row' }, h('span', { class: 'pa-m' }, m.toUpperCase()), ' ', momentName(m)),
      h('td', null, String(x.shown)), h('td', null, String(x.dismissed)), h('td', null, rate(x.dismissRate)), h('td', null, String(x.trials)));
  });
  return [
    h('div', { class: 'tiles pa-tiles' },
      tile(t('התחלות ניסיון'), String(k.trialStarts), tr`${rate(k.trialStartRate)} ממי שראה הצעה או את מסך Pro`),
      tile(t('ניסיון שהפך לתשלום'), rate(k.trialToPaid), tr`${k.trialsConverted} מתוך ${k.trialsEnded} ניסיונות שהסתיימו`),
      tile(t('משלמים עכשיו'), String(k.paidNow), tr`${rate(k.paidRate)} מהפעילים`),
      tile(t('הכנסה חודשית (MRR)'), shekels(k.mrr)),
      tile(t('נטישה ב-30 יום'), rate(k.churn30d.rate), tr`${k.churn30d.lost} מתוך ${k.churn30d.payingAtStart} משלמים`),
      tile(t('מקומות מייסדים'), `${k.foundingUsed}/${k.foundingSeats}`),
      tile(t('צפו במסך Pro'), String(k.proViewers), tr`${rate(k.proViewRate)} מהפעילים`),
      tile(t('התחילו תשלום'), String(k.checkoutUsers), tr`${k.cancels} ביטולים בתקופה`)),
    h('h3', { class: 'section-title' }, t('לפי רגע')),
    h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('הצעות Pro לפי רגע') },
      h('table', { class: 'data-table pa-table' },
        h('caption', { class: 'sr-only' }, t('הצעות Pro לפי רגע')),
        h('thead', null, h('tr', null, [t('רגע'), t('הוצג'), t('נסגר'), t('אחוז סגירה'), t('ניסיונות שיוחסו')].map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', null, rows))),
    h('p', { class: 'hint' }, tr`ניסיונות בלי הצעה לפני: ${k.prompts.trialsWithoutPrompt}. ניסיון משויך להצעה האחרונה שהמשתמש ראה עד יום ההתחלה. אחוזים מוצגים מ-5 ומעלה. מנהלים וחשבונות בדיקה לא נספרים.`),
  ];
}

export function proAdminCard(): HTMLElement | '' {
  if (!proOn()) return '';
  let days = 30;
  const body = h('div', { class: 'stack', 'aria-live': 'polite' });
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('תקופה') });
  const drawSeg = () => seg.replaceChildren(...[7, 30, 90].map((n) =>
    h('button', { type: 'button', 'aria-pressed': String(n === days), onclick: () => { days = n; drawSeg(); load(); } }, tr`${n} ימים`)));
  const card = h('section', { class: 'card pro-admin', 'aria-labelledby': 'pa-h' },
    h('h2', { class: 'card-title', id: 'pa-h' }, icon('crown', 18), ' Pro'), seg, body);
  const load = () => {
    body.setAttribute('aria-busy', 'true');
    body.replaceChildren(h('p', { class: 'muted' }, t('טוען…')));
    call<ProKpis>('adminPro', { days })
      .then((k) => body.replaceChildren(...render(k)))
      .catch((e) => { if (/לא מוכרת|Unknown action/.test(e.message)) card.remove(); else body.replaceChildren(h('p', { class: 'form-error' }, e.message)); })
      .finally(() => body.removeAttribute('aria-busy'));
  };
  drawSeg();
  load();
  return card;
}
