/** #pro: plans, prices, the free trial, checkout and the current subscription (T42). */
import { t, tr } from '../i18n';
import { call, type User } from '../api';
import { currentUser, setUser } from '../session';
import { canStartTrial, DEFAULTS, entitlements, isPro, prices, proOn, shekels, trialDaysLeft, yearlySaving, type Period } from '../plan';
import { isUnknownAction } from '../survey';
import { formatShort } from '../dates';
import { track } from '../analytics';
import { h, toast } from './dom';
import { icon } from './icons';
import { HASH } from './router';
import { proBadge } from './upsell';

let period: Period = 'year';

const yes = () => h('span', { class: 'pro-yes' }, icon('check', 18), h('span', { class: 'sr-only' }, t('כלול')));
const no = () => h('span', { class: 'pro-no' }, icon('close', 16), h('span', { class: 'sr-only' }, t('לא כלול')));

function compare(): HTMLElement {
  const free = DEFAULTS.free, e = entitlements();
  const ai = e?.limits?.aiPerDay;
  const rows: [string, HTMLElement | string, HTMLElement | string][] = [
    [t('סימון יומי, טבלה, תוכניות אימון וקהילה'), yes(), yes()],
    [t('הודעות לעוזר ביום'), String(!isPro() && ai ? ai : free.aiPerDay), String(DEFAULTS.pro.aiPerDay)],
    [t('מעקבים משלך'), String(free.trackers), t('בלי הגבלה')],
    [t('תוכנית שבועית אישית מהעוזר'), no(), yes()],
    [t('סטטיסטיקה מתקדמת ודוח חודשי'), no(), yes()],
    [t('ייצוא GPS של אימונים (GPX)'), no(), yes()],
    [t('כל הדמויות וההילות'), no(), yes()],
    [t('תג Pro בפרופיל ובקהילה'), no(), yes()],
  ];
  return h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('השוואת תוכניות') },
    h('table', { class: 'data-table pro-table' },
      h('caption', { class: 'sr-only' }, t('השוואת תוכניות')),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('מה מקבלים')), h('th', { scope: 'col' }, t('חינם')), h('th', { scope: 'col' }, 'Pro'))),
      h('tbody', null, rows.map(([f, a, b]) => h('tr', null, h('th', { scope: 'row' }, f), h('td', null, a), h('td', null, b))))));
}

/** Monthly / yearly switch as a two-option radiogroup. */
function periodPicker(onChange: () => void): HTMLElement {
  const p = prices();
  const opt = (id: Period, label: string, sub: string) => {
    const b = h('button', { class: 'pro-period', type: 'button', role: 'radio', 'aria-checked': String(period === id), tabindex: period === id ? 0 : -1 },
      h('strong', null, label), h('span', { class: 'small' }, sub));
    b.addEventListener('click', () => { period = id; onChange(); });
    b.addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); period = period === 'year' ? 'month' : 'year'; onChange(); } });
    return b;
  };
  return h('div', { class: 'pro-periods', role: 'radiogroup', 'aria-label': t('תקופת חיוב') },
    opt('month', t('חודשי'), tr`${shekels(p.month)} לחודש`),
    opt('year', t('שנתי'), tr`${shekels(p.year)} לשנה · חיסכון ${yearlySaving(p)}%`));
}

function priceLine(): HTMLElement {
  const p = prices();
  const free = entitlements()?.plan !== 'pro';
  if (period === 'year') {
    return h('p', { class: 'pro-price' }, h('b', null, shekels(p.year)), ' ', t('לשנה'), h('span', { class: 'muted small' }, ' · ', tr`כ-${shekels(Math.round((p.year / 12) * 100) / 100)} לחודש`));
  }
  if (p.founding && free) {
    return h('div', { class: 'stack pro-founding' },
      h('span', { class: 'pro-founding-tag' }, icon('star', 14), ' ', t('מחיר מייסדים')),
      h('p', { class: 'pro-price' }, h('b', null, shekels(p.founding)), ' ', t('לחודש'), ' ',
        h('s', { class: 'muted small', 'aria-label': tr`במקום ${shekels(p.month)}` }, shekels(p.month))),
      h('p', { class: 'hint' }, t('למצטרפים הראשונים, כל עוד המנוי פעיל.')));
  }
  return h('p', { class: 'pro-price' }, h('b', null, shekels(p.month)), ' ', t('לחודש'));
}

async function startTrial(redraw: () => void) {
  try {
    const r = await call<{ user: User }>('startTrial');
    await setUser(r.user);
    track('pro:trial');
    toast(t('הניסיון התחיל: 14 יום של Pro'));
    redraw();
  } catch (e: any) { toast(isUnknownAction(e) ? t('Pro עוד לא זמין. נסו שוב בקרוב.') : e.message); }
}

async function checkout(btn: HTMLButtonElement) {
  btn.disabled = true;
  try {
    const { url } = await call<{ url: string }>('checkoutUrl', { period });
    if (!/^https:\/\//.test(url)) throw new Error(t('קישור התשלום לא תקין'));
    track('pro:checkout:' + period);
    location.assign(url);
  } catch (e: any) { toast(isUnknownAction(e) ? t('Pro עוד לא זמין. נסו שוב בקרוב.') : e.message); btn.disabled = false; }
}

/** Current plan: trial days left, renewal date, manage link. */
function stateCard(): HTMLElement | '' {
  const e = entitlements();
  if (!proOn(e) || e.plan === 'free') return '';
  const left = trialDaysLeft(e);
  return h('section', { class: 'card stack pro-state', 'aria-labelledby': 'pro-state-h' },
    h('h2', { class: 'card-title', id: 'pro-state-h' }, proBadge(), ' ', e.plan === 'trial' ? t('ניסיון Pro') : t('המנוי שלך פעיל')),
    e.plan === 'trial'
      ? h('p', null, left === 0 ? t('הניסיון מסתיים היום.') : left === 1 ? t('נשאר יום אחד בניסיון.') : tr`נשארו ${left ?? DEFAULTS.trialDays} ימים בניסיון.`, ' ', t('אחר כך חוזרים לחינם, בלי חיוב.'))
      : h('p', null, e.period === 'year' ? t('מנוי שנתי') : t('מנוי חודשי'), e.founding ? ' · ' + t('מחיר מייסדים') : '',
          e.renewsAt ? ' · ' + tr`מתחדש ב-${formatShort(String(e.renewsAt).slice(0, 10))}` : ''),
    e.plan === 'pro' && e.manageUrl && /^https:\/\//.test(e.manageUrl)
      ? h('a', { class: 'btn', href: e.manageUrl, target: '_blank', rel: 'noopener' }, t('ניהול המנוי והחשבוניות'))
      : '');
}

export function renderPro(main: HTMLElement): void {
  const draw = () => {
    if (!currentUser() || !proOn()) {
      main.replaceChildren(h('h1', { class: 'page-title' }, 'Pro'),
        h('section', { class: 'card' }, h('p', null, t('Pro עוד לא זמין. כל מה שיש היום באפליקציה נשאר בחינם.')), h('a', { class: 'btn', href: HASH.week() }, t('חזרה להיום'))));
      return;
    }
    const e = entitlements()!;
    const pay = h('button', { class: 'btn ' + (canStartTrial() ? '' : 'btn-primary') + ' pro-cta', type: 'button' },
      e.plan === 'trial' ? t('להמשיך עם Pro אחרי הניסיון') : t('לתשלום מאובטח')) as HTMLButtonElement;
    pay.addEventListener('click', () => void checkout(pay));
    const buy = h('section', { class: 'card stack pro-buy', 'aria-labelledby': 'pro-buy-h' },
      h('h2', { class: 'card-title', id: 'pro-buy-h' }, t('בחירת מנוי')),
      periodPicker(() => { draw(); main.querySelector<HTMLElement>('.pro-period[aria-checked="true"]')?.focus(); }),
      priceLine(),
      canStartTrial()
        ? h('button', { class: 'btn btn-primary pro-cta', type: 'button', onclick: () => void startTrial(draw) }, icon('crown', 18), ' ', t('להתחיל ניסיון חינם ל-14 יום'))
        : '',
      canStartTrial() ? h('p', { class: 'hint' }, t('בלי כרטיס אשראי. בסוף הניסיון חוזרים לחינם אם לא בוחרים מנוי.')) : '',
      pay,
      h('p', { class: 'hint' }, t('אפשר לבטל בכל רגע מניהול המנוי. אין חיוב נסתר.')));
    main.replaceChildren(
      h('h1', { class: 'page-title' }, icon('crown', 26), ' ', t('משמעת אישית Pro')),
      h('p', { class: 'muted' }, t('כל מה שבחינם נשאר בחינם. Pro מוסיף עוזר שעובד יותר בשבילך, סטטיסטיקה עמוקה וכמה דברים כיפיים.')),
      stateCard(),
      h('section', { class: 'card stack' }, h('h2', { class: 'card-title' }, t('מה יש ב-Pro')), compare()),
      e.plan === 'pro' && isPro() ? '' : buy,
    );
  };
  track('pro:view');
  draw();
}
