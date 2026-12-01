/** #pro (M7): the plan matrix, prices, the free trial, checkout and the current plan (T42, spec pro.md §1, §5). */
import { isBeta } from '../plan';
import { weeklyPlanCard } from './proFeatures';
import { t, tr } from '../i18n';
import { call } from '../api';
import { currentUser, setUser } from '../session';
import { canStartTrial, daysLeft, DEFAULTS, entitlements, isPro, planKind, prices, proOn, shekels, yearlySaving, type Entitlements, type Period } from '../plan';
import { isUnknownAction } from '../survey';
import { formatShort } from '../dates';
import { track } from '../analytics';
import { confirmButton, h, toast } from './dom';
import { icon } from './icons';
import { HASH } from './router';
import { proBadge, promptShown } from './upsell';

/** Monthly is the default: the yearly plan is never pre-selected (spec §5). */
let choice: Period = 'monthly';

const yes = () => h('span', { class: 'pro-yes' }, icon('check', 18), h('span', { class: 'sr-only' }, t('כלול')));
const no = () => h('span', { class: 'pro-no' }, icon('close', 16), h('span', { class: 'sr-only' }, t('לא כלול')));

function matrix(): HTMLElement {
  const free = DEFAULTS.free;
  const rows: [string, HTMLElement | string, HTMLElement | string][] = [
    [t('טבלת המעקב, מסך היום ומשימות השבוע הראשון'), yes(), yes()],
    [t('קהילה, סטוריז, ליגות ואתגרים'), yes(), yes()],
    [t('סטטיסטיקה בסיסית: גרף משקל, ארוחות, אימונים ורצפים'), yes(), yes()],
    [t('הודעות לעוזר ביום'), String(free.aiPerDay), tr`${DEFAULTS.pro.aiPerDay} + תוכנית שבועית`],
    [t('מעקבים משלך'), String(free.trackers), t('בלי הגבלה')],
    [t('סטטיסטיקה מתקדמת ודוח חודשי'), no(), yes()],
    [t('היסטוריית אימוני GPS וייצוא (GPX)'), t('5 אחרונים, בלי ייצוא'), t('הכל, עם ייצוא')],
    [t('דמויות והילות'), t('החינמיות'), t('כולן, כל עוד Pro פעיל')],
    [t('תג Pro בפרופיל ובפוסטים'), no(), yes()],
    [t('תמיכה'), t('רגילה'), t('בעדיפות')],
  ];
  return h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('השוואת תוכניות') },
    h('table', { class: 'data-table pro-table' },
      h('caption', { class: 'sr-only' }, t('השוואת תוכניות')),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('מה מקבלים')), h('th', { scope: 'col' }, t('חינם')), h('th', { scope: 'col' }, 'Pro'))),
      h('tbody', null, rows.map(([f, a, b]) => h('tr', null, h('th', { scope: 'row' }, f), h('td', null, a), h('td', null, b))))));
}

/** Plan options as a radiogroup (arrow keys move). Founding appears only while places are left. */
function planPicker(onChange: () => void): HTMLElement {
  const p = prices();
  const save = yearlySaving(p);
  const opts: [Period, string, string][] = [
    ['monthly', t('חודשי'), tr`${shekels(p.monthly)} לחודש`],
    ['yearly', t('שנתי'), tr`${shekels(p.yearly)} לשנה · כ-${shekels(Math.round((p.yearly / 12) * 100) / 100)} לחודש · חיסכון ${shekels(save.ils)} (${save.pct}%)`],
  ];
  if (p.founding !== null && (p.foundingLeft ?? 1) > 0) {
    opts.push(['founding', t('מחיר מייסדים'), tr`${shekels(p.founding)} לחודש, נעול כל עוד המנוי פעיל` + (p.foundingLeft !== null ? ' · ' + tr`נשארו ${p.foundingLeft} מתוך 100` : '')]);
  }
  if (!opts.some(([id]) => id === choice)) choice = 'monthly';
  const ids = opts.map(([id]) => id);
  const group = h('div', { class: 'pro-periods', role: 'radiogroup', 'aria-label': t('בחירת מסלול') });
  for (const [id, label, sub] of opts) {
    const b = h('button', { class: 'pro-period' + (id === 'founding' ? ' is-founding' : ''), type: 'button', role: 'radio', 'aria-checked': String(choice === id), tabindex: choice === id ? 0 : -1 },
      h('strong', null, id === 'founding' ? [icon('star', 14), ' ', label] : label), h('span', { class: 'small' }, sub));
    b.addEventListener('click', () => { choice = id; onChange(); });
    b.addEventListener('keydown', (e) => {
      const d = ['ArrowDown', 'ArrowLeft'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowRight'].includes(e.key) ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      choice = ids[(ids.indexOf(choice) + d + ids.length) % ids.length];
      onChange();
    });
    group.append(b);
  }
  return group;
}

/** What will be charged, shown before the pay button (spec §5). */
function chargeLine(): HTMLElement {
  const p = prices();
  const text = choice === 'yearly' ? tr`תשלום של ${shekels(p.yearly)} לשנה, מתחדש כל שנה עד ביטול.`
    : choice === 'founding' && p.founding !== null ? tr`תשלום של ${shekels(p.founding)} לחודש, מתחדש כל חודש עד ביטול.`
    : tr`תשלום של ${shekels(p.monthly)} לחודש, מתחדש כל חודש עד ביטול.`;
  return h('p', { class: 'pro-charge' }, text, ' ', h('span', { class: 'muted small' }, t('המחירים כוללים מע״מ.')));
}

async function startTrial(redraw: () => void, btn: HTMLButtonElement) {
  btn.disabled = true;
  try {
    const r = await call<{ plan: Entitlements }>('startTrial');
    const u = currentUser();
    if (u) await setUser({ ...u, plan: r.plan });
    track('pro:trial-start');
    toast(t('הניסיון התחיל: 14 יום של Pro'));
    redraw();
  } catch (e: any) { toast(isUnknownAction(e) ? t('Pro עוד לא זמין. נסו שוב בקרוב.') : e.message); btn.disabled = false; }
}

async function checkout(btn: HTMLButtonElement) {
  btn.disabled = true;
  try {
    const { url } = await call<{ url: string }>('checkoutUrl', { plan: choice });
    if (!/^https:\/\//.test(url)) throw new Error(t('קישור התשלום לא תקין'));
    track('pro:checkout-start');
    location.assign(url);
  } catch (e: any) { toast(isUnknownAction(e) ? t('Pro עוד לא זמין. נסו שוב בקרוב.') : e.message); btn.disabled = false; }
}

function cancelButton(redraw: () => void): HTMLElement {
  const b = confirmButton(t('ביטול מנוי'), t('הקש/י שוב לביטול המנוי'), async () => {
    b.disabled = true;
    try {
      const r = await call<{ plan: Entitlements }>('cancelSubscription');
      const u = currentUser();
      if (u) await setUser({ ...u, plan: r.plan });
      track('pro:cancel');
      toast(r.plan.cancelAt ? tr`המנוי בוטל. Pro פעיל עד ${formatShort(String(r.plan.cancelAt).slice(0, 10))}` : t('המנוי בוטל'));
      redraw();
    } catch (err: any) { toast(isUnknownAction(err) ? t('Pro עוד לא זמין. נסו שוב בקרוב.') : err.message); b.disabled = false; }
  }, 'btn btn-danger pro-cancel');
  return h('div', { class: 'stack' }, b, h('p', { class: 'hint' }, t('Pro נשאר פעיל עד סוף התקופה ששולמה. בלי חיוב נוסף.')));
}

/** The current plan: trial / gift days, paid status, and how to cancel. */
function stateCard(redraw: () => void): HTMLElement | '' {
  const e = entitlements();
  const kind = planKind(e);
  if (!proOn(e) || kind === 'free') return '';
  const left = daysLeft(e);
  const end = e.until ? formatShort(String(e.until).slice(0, 10)) : '';
  const lines: (HTMLElement | string)[] = [];
  if (kind === 'trial') lines.push(h('p', null, t('ניסיון Pro: נשארו {days} ימים', { days: left ?? 0 }), '. ', t('הניסיון מסתיים ב-{date}', { date: end }), '. ', t('אחר כך חוזרים לחינם, בלי חיוב.')));
  else if (kind === 'gift') lines.push(h('p', null, tr`Pro במתנה עד ${end}.`, ' ', t('אחרי זה כל מה שיצרתם נשאר שלכם.')));
  else {
    if (e.status === 'past_due') lines.push(h('p', { class: 'form-error' }, t('התשלום לא עבר'), '. ', t('אפשר לעדכן את אמצעי התשלום בכל עת.')));
    if (e.cancelAt) {
      lines.push(h('p', { class: 'pro-canceled' }, tr`בוטל, פעיל עד ${formatShort(String(e.cancelAt).slice(0, 10))}`, '. ', t('אחר כך חוזרים לחינם, ומה שיצרתם נשאר שלכם.')));
    } else {
      lines.push(h('p', null, e.until ? tr`המנוי פעיל עד ${end}, ומתחדש אוטומטית.` : t('המנוי פעיל')));
      // cancel in the same place as subscribe: two taps, no loops (spec pro.md §5)
      if (e.source === 'paddle') lines.push(cancelButton(redraw));
    }
    if (e.manageUrl && /^https:\/\//.test(e.manageUrl)) lines.push(h('a', { class: 'btn', href: e.manageUrl, target: '_blank', rel: 'noopener' }, t('ניהול המנוי והחשבוניות')));
  }
  return h('section', { class: 'card stack pro-state', 'aria-labelledby': 'pro-state-h' },
    h('h2', { class: 'card-title', id: 'pro-state-h' }, proBadge('', kind === 'gift'), ' ',
      kind === 'trial' ? t('ניסיון Pro') : kind === 'gift' ? t('Pro במתנה') : t('המנוי שלך פעיל')),
    ...lines);
}

function faq(): HTMLElement {
  const p = prices();
  const qa: [string, string][] = [
    [t('כמה זה עולה?'), tr`${shekels(p.monthly)} לחודש או ${shekels(p.yearly)} לשנה, כולל מע״מ, אחרי ניסיון חינם של 14 יום בלי כרטיס אשראי.`],
    [t('מה חינם?'), t('כל הליבה חינמית, ולשימוש הבסיסי לא צריך מנוי.')],
    [t('מי גובה את התשלום?'), t('Paddle. היא מטפלת בתשלום ובחשבוניות, ואנחנו לא רואים את פרטי הכרטיס.')],
    [t('מטבעות ו-Pro קשורים?'), t('לא. מטבעות לא קונים Pro, ו-Pro לא נותן מטבעות. מה שקניתם במטבעות נשאר שלכם.')],
  ];
  return h('section', { class: 'card stack pro-faq' }, h('h2', { class: 'card-title' }, t('שאלות')),
    ...qa.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a))));
}

export function renderPro(main: HTMLElement): void {
  const draw = () => {
    if (currentUser() && isBeta()) {
      main.replaceChildren(h('h1', { class: 'page-title' }, t('משמעת פרו')),
        h('section', { class: 'card stack' },
          h('p', null, h('strong', null, t('בקרוב.')), ' ', t('בזמן הבטא האפליקציה חינמית לגמרי, ותכונות פרו ייפתחו בהמשך.')),
          h('ul', { class: 'stack' }, [t('תוכנית שבועית אישית מהעוזר'), t('דוח חודשי מלא וגרפים של 12 שבועות'), t('ייצוא אימוני מפה ומעקבים ללא הגבלה'), t('יותר הודעות לעוזר ויותר ניתוחי צילום')].map((x) => h('li', null, x))),
          h('p', { class: 'muted small' }, t('מטבעות ויהלומים עובדים כרגיל בחנות.')),
          h('a', { class: 'btn', href: HASH.week() }, t('חזרה להיום'))));
      return;
    }
    if (!currentUser() || !proOn()) {
      main.replaceChildren(h('h1', { class: 'page-title' }, t('משמעת פרו')),
        h('section', { class: 'card stack' }, h('p', null, t('Pro עוד לא זמין. כל מה שיש היום באפליקציה נשאר בחינם.')), h('a', { class: 'btn', href: HASH.week() }, t('חזרה להיום'))));
      return;
    }
    const kind = planKind();
    const trial = canStartTrial();
    const pay = h('button', { class: 'btn ' + (trial ? '' : 'btn-primary') + ' pro-cta', type: 'button' }, icon('lock', 16), ' ', t('תשלום מאובטח דרך Paddle')) as HTMLButtonElement;
    pay.addEventListener('click', () => void checkout(pay));
    const trialBtn = h('button', { class: 'btn btn-primary pro-cta', type: 'button' }, icon('crown', 18), ' ', t('נסו 14 ימים בחינם')) as HTMLButtonElement;
    trialBtn.addEventListener('click', () => void startTrial(draw, trialBtn));
    const buy = h('section', { class: 'card stack pro-buy', 'aria-labelledby': 'pro-buy-h' },
      h('h2', { class: 'card-title', id: 'pro-buy-h' }, kind === 'trial' || kind === 'gift' ? t('להמשיך עם Pro') : t('בחירת מסלול')),
      trial ? [trialBtn, h('p', { class: 'hint' }, t('בלי כרטיס אשראי. בסוף הניסיון חוזרים לחינם אוטומטית, בלי חיוב.'))] : '',
      planPicker(() => { draw(); main.querySelector<HTMLElement>('.pro-period[aria-checked="true"]')?.focus(); }),
      chargeLine(),
      pay,
      h('a', { class: 'link-btn', href: HASH.week() }, t('להמשיך בחינם')));
    main.replaceChildren(
      h('h1', { class: 'page-title' }, icon('crown', 26), ' ', t('משמעת פרו')),
      h('p', { class: 'muted' }, t('הליבה נשארת חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים.')),
      stateCard(draw),
      isPro() ? weeklyPlanCard('pro') : '',
      h('section', { class: 'card stack' }, h('h2', { class: 'card-title' }, t('מה כלול ב-Pro')), matrix()),
      kind === 'pro' && isPro() ? '' : buy,
      faq(),
    );
  };
  track('pro:view');
  if (proOn() && !isPro()) promptShown('M7'); // the Pro page is moment 7 for trial attribution
  draw();
}
