/**
 * Pro prompts at the moments in team/specs/pro.md §4, with its caps and no dark patterns:
 * inline locks for real limits (M2, M3, M5), the Pro page for Pro-only characters (M6), and proactive
 * cards on Today / Progress (M1, M4, M8: at most one per 7 days, remembered when dismissed).
 */
import { isBeta } from '../plan';
import { t, tr } from '../i18n';
import { call } from '../api';
import { currentUser, setUser } from '../session';
import { allWeeks } from '../store';
import { formatShort, daysBetween, todayISO } from '../dates';
import {
  aiPerDay, canStartTrial, daysLeft, DEFAULTS, entitlements, isPro, loadPromptLog, mayShowProactive, noteDismissed, noteShown,
  planKind, proOn, savePromptLog, trackerLimit, type Entitlements, type Moment,
} from '../plan';
import { track } from '../analytics';
import { h, openSheet, toast } from './dom';
import { icon } from './icons';
import { HASH, navigate } from './router';
import { questClosed } from './questCard';

/** A small "Pro" label (or "מתנה" for the launch gift), readable without colour. */
export function proBadge(extra = '', gift = false): HTMLElement {
  return h('span', { class: 'pro-badge' + (extra ? ' ' + extra : ''), title: 'Pro' }, icon('crown', 12), h('span', null, gift ? t('Pro · מתנה') : 'Pro'));
}

/** Analytics for the moments, in the names the server accepts: pro:prompt:m1..m8 and pro:prompt-dismiss:m1..m8. */
export const promptShown = (m: Moment) => track('pro:prompt:' + m.toLowerCase());
export const promptDismissed = (m: Moment) => track('pro:prompt-dismiss:' + m.toLowerCase());

/** M2: the daily AI limit, with the three options (wait, coins, Pro). */
export function aiLimitText(): string {
  return tr`הגעת ל-${aiPerDay() ?? DEFAULTS.free.aiPerDay} הודעות היום. פרו נותן ${DEFAULTS.pro.aiPerDay}, או אפשר לקנות 10 במטבעות או לחכות למחר.`;
}

/** Inline lock line for a real limit (M3 trackers, M5 GPS export): one sentence, a link, and "no thanks". */
export function lockLine(moment: 'M3' | 'M5', onClose?: () => void): HTMLElement {
  promptShown(moment);
  const text = moment === 'M3' ? tr`במסלול החינמי יש ${trackerLimit()} מעקבים. פרו: ללא הגבלה` : t('ייצוא GPS הוא חלק מ-Pro');
  const el = h('div', { class: 'pro-lock', role: 'status' },
    h('p', null, icon('lock', 16), ' ', text),
    h('div', { class: 'pro-lock-actions' },
      h('a', { class: 'btn btn-primary', href: HASH.pro, onclick: () => onClose?.() }, icon('crown', 16), ' ', t('לשדרוג ל-Pro')),
      h('button', { class: 'btn', type: 'button', onclick: () => { promptDismissed(moment); el.remove(); onClose?.(); } }, t('לא תודה'))));
  return el;
}

/** A server refusal ("PRO: ...", see src/api.ts): explain once, offer the page. */
let lastNeedPro = 0;
export function initNeedPro(): void {
  addEventListener('need-pro', () => {
    if (!proOn() || Date.now() - lastNeedPro < 10_000) return;
    lastNeedPro = Date.now();
    const body = h('div', { class: 'stack upsell' },
      h('p', null, t('זה חלק מ-Pro.'), ' ', canStartTrial() ? t('אפשר לנסות 14 ימים בחינם, בלי כרטיס אשראי.') : ''),
      h('a', { class: 'btn btn-primary upsell-go', href: HASH.pro, onclick: () => close() }, icon('crown', 18), ' ', t('לשדרוג ל-Pro')),
      h('button', { class: 'btn', type: 'button', onclick: () => close() }, t('להמשיך בחינם')));
    const close = openSheet(t('משמעת פרו'), body);
  });
}

async function startTrialNow(): Promise<boolean> {
  try {
    const r = await call<{ plan: Entitlements }>('startTrial');
    const u = currentUser();
    if (u) await setUser({ ...u, plan: r.plan });
    track('pro:trial-start');
    toast(t('הניסיון התחיל: 14 יום של Pro'));
    return true;
  } catch (e: any) { toast(e.message); return false; }
}

// ---------------------------------------------------------------- proactive cards (M1, M4, M8, gift reminders)

/** Cards already put on screen in this app session: a re-render of Today must not lose them (showing is logged on creation, which would make `mayShowProactive` refuse the second render). */
const shownThisSession = new Set<string>();
const mayShow = (log: ReturnType<typeof loadPromptLog>, key: string) => shownThisSession.has(key) || mayShowProactive(log, key);

function proactiveCard(moment: Moment, key: string, title: string, body: (HTMLElement | string)[], primary: HTMLElement): HTMLElement {
  const u = currentUser()!;
  // logged and counted once per card per app session, not on every re-render of Today
  if (!shownThisSession.has(key)) { shownThisSession.add(key); savePromptLog(u.userId, noteShown(loadPromptLog(u.userId), key)); promptShown(moment); }
  const card = h('section', { class: 'card pro-card', 'aria-labelledby': 'pro-card-h' });
  const dismiss = () => { shownThisSession.delete(key); savePromptLog(u.userId, noteDismissed(loadPromptLog(u.userId))); promptDismissed(moment); card.remove(); };
  card.append(
    h('div', { class: 'row-between' },
      h('h2', { class: 'card-title', id: 'pro-card-h' }, icon('crown', 18), ' ', title),
      h('button', { class: 'icon-btn pro-card-x', type: 'button', 'aria-label': t('לא עכשיו'), title: t('לא עכשיו'), onclick: dismiss }, icon('close', 18))),
    ...body,
    h('div', { class: 'pro-lock-actions' }, primary, h('button', { class: 'btn', type: 'button', onclick: dismiss }, t('לא עכשיו'))));
  return card;
}

/** Which Today card (if any) fits now. Shown at most once per 7 days across all proactive cards. */
function todayProactive(): HTMLElement | '' {
  const u = currentUser();
  const e = entitlements();
  if (!u || !proOn(e) || isBeta(e)) return '';
  const log = loadPromptLog(u.userId);
  const kind = planKind(e);
  const left = daysLeft(e);
  const end = e.until ? formatShort(String(e.until).slice(0, 10)) : '';
  const may = (key: string) => mayShow(log, key);

  // M8: trial day 12 (2 days left) and day 14 (last day)
  if (kind === 'trial' && left !== null) {
    const choose = h('a', { class: 'btn btn-primary', href: HASH.pro }, t('לבחירת מנוי'));
    if (left <= 1 && may('M8:14')) return proactiveCard('M8', 'M8:14', t('היום האחרון של הניסיון'), [h('p', null, t('מחר חוזרים לחינם, בלי חיוב. מה שיצרת נשאר שלך.'))], choose);
    if (left === 2 && may('M8:12')) return proactiveCard('M8', 'M8:12', t('ניסיון Pro: נשארו {days} ימים', { days: 2 }), [h('p', null, t('הניסיון מסתיים ב-{date}', { date: end }), ' ', t('אחר כך חוזרים לחינם, בלי חיוב.'))], choose);
    return '';
  }
  // launch gift: one reminder a week before the end and one on the last day
  if (kind === 'gift' && left !== null) {
    const more = h('a', { class: 'btn btn-primary', href: HASH.pro }, t('מה יש ב-Pro'));
    if (left <= 1 && may('gift:1')) return proactiveCard('M8', 'gift:1', t('המתנה מסתיימת מחר, מה שיצרתם נשאר שלכם'), [], more);
    if (left <= 7 && left > 1 && may('gift:7')) return proactiveCard('M8', 'gift:7', tr`המתנה מסתיימת בעוד ${left} ימים, מה שיצרתם נשאר שלכם`, [], more);
    return '';
  }
  // M1: day 4+, after the first-week quest is over; once, and once more 14 days after a dismissal
  if (kind === 'free' && canStartTrial(e)) {
    const age = daysBetween(String(u.createdAt).slice(0, 10), todayISO());
    if (age < 4 || !questClosed()) return '';
    const again = log.byKey?.M1 && log.lastDismissed && Date.now() - log.lastDismissed >= 14 * 864e5;
    const key = !log.byKey?.M1 ? 'M1' : again ? 'M1:again' : '';
    if (!key || !may(key)) return '';
    const start = h('button', { class: 'btn btn-primary', type: 'button' }, t('להתחיל ניסיון')) as HTMLButtonElement;
    start.addEventListener('click', async () => { start.disabled = true; if (await startTrialNow()) start.closest('.pro-card')?.remove(); else start.disabled = false; });
    return proactiveCard('M1', key, t('מנסים פרו 14 יום בחינם. בלי כרטיס אשראי.'), [
      h('ul', { class: 'pro-bullets' },
        h('li', null, icon('check', 16), ' ', tr`${DEFAULTS.pro.aiPerDay} הודעות ביום לעוזר`),
        h('li', null, icon('check', 16), ' ', t('מעקבים בלי הגבלה')),
        h('li', null, icon('check', 16), ' ', t('סטטיסטיקה מתקדמת ודוח חודשי'))),
      h('p', { class: 'hint' }, t('בסוף הניסיון חוזרים לחינם אוטומטית, בלי חיוב.')),
      h('a', { class: 'link-btn', href: HASH.pro }, t('מה כלול ב-Pro'))], start);
  }
  return '';
}

/** Status line for a running trial or gift (not a prompt: no cap, no dismiss needed). */
function statusBanner(): HTMLElement | '' {
  const e = entitlements();
  const kind = planKind(e);
  const left = daysLeft(e);
  if (left === null) return '';
  return h('a', { class: 'pro-banner', href: HASH.pro },
    icon('crown', 18),
    h('span', null, kind === 'trial' ? t('ניסיון Pro: נשארו {days} ימים', { days: left }) : tr`Pro במתנה: נשארו ${left} ימים`),
    h('span', { class: 'pro-banner-go' }, t('פרטים')));
}

/** For Today, below the Today panel: a proactive card when one is due, else the trial/gift status line. */
export function proTodayCard(): HTMLElement | '' {
  if (!proOn()) return '';
  if (document.querySelector('.backdrop, .tour-overlay, [role="dialog"][aria-modal="true"]')) return statusBanner();
  return todayProactive() || statusBanner();
}

/** M4: on Progress, after 4+ weeks of data, a locked preview of the monthly report; once a month. */
export function monthlyReportTeaser(): HTMLElement | '' {
  const u = currentUser();
  if (!u || !proOn() || isPro() || allWeeks().length < 4) return '';
  const key = 'M4:' + todayISO().slice(0, 7);
  if (!mayShow(loadPromptLog(u.userId), key)) return '';
  const go = h('a', { class: 'btn btn-primary', href: HASH.report }, t('לפרטים'));
  return proactiveCard('M4', key, t('הדוח החודשי שלכם מוכן: מתנה בפרו'), [
    h('div', { class: 'pro-report-preview', 'aria-hidden': 'true' }, ...[0, 1, 2].map(() => h('span'))),
    h('p', { class: 'muted small' }, t('מגמות לאורך חודשים, השוואה לחודש הקודם, ומה הכי עבד לך.'))], go);
}

/** M6: a Pro-only character opens the Pro page (not a popup). */
export const openProPage = () => { promptShown('M6'); navigate(HASH.pro); };

/** Settings row: plan state and the way to the Pro page (M7). */
export function proSettingsRow(): HTMLElement | '' {
  const e = entitlements();
  if (!proOn(e)) return '';
  const kind = planKind(e);
  const left = daysLeft(e);
  const state = kind === 'pro' ? (e.cancelAt ? tr`בוטל, פעיל עד ${formatShort(String(e.cancelAt).slice(0, 10))}` : t('המנוי פעיל')) : kind === 'trial' ? t('ניסיון Pro: נשארו {days} ימים', { days: left ?? 0 })
    : kind === 'gift' ? tr`Pro במתנה: נשארו ${left ?? 0} ימים` : t('התוכנית החינמית');
  return h('section', { class: 'card pro-settings' },
    h('h2', { class: 'card-title' }, icon('crown', 18), ' ', t('משמעת פרו')),
    h('p', { class: 'muted' }, state),
    h('a', { class: 'btn', href: HASH.pro }, kind === 'pro' ? t('ניהול המנוי') : t('מה כלול ב-Pro')));
}
