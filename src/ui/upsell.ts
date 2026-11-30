/** Soft Pro prompts at natural moments: at most one a day, always dismissible, no countdowns or tricks. */
import { t, tr } from '../i18n';
import { currentUser } from '../session';
import { aiPerDay, canStartTrial, DEFAULTS, entitlements, isPro, mayPrompt, notePrompt, proOn, trackerLimit, trialDaysLeft, type UpsellReason } from '../plan';
import { track } from '../analytics';
import { h, openSheet, toast } from './dom';
import { icon } from './icons';
import { HASH, navigate } from './router';

function copy(r: UpsellReason): { title: string; body: string } {
  switch (r) {
    case 'ai': return { title: t('ההודעות לעוזר להיום נגמרו'), body: tr`ב-Pro יש ${DEFAULTS.pro.aiPerDay} הודעות ביום לעוזר, ותוכנית שבועית אישית שהוא בונה בשבילך. מחר יש שוב ${aiPerDay() ?? DEFAULTS.free.aiPerDay} הודעות בחינם.` };
    case 'trackers': return { title: tr`בחינם אפשר עד ${trackerLimit()} מעקבים`, body: t('ב-Pro אפשר כמה מעקבים שרוצים: שינה, מים, חדר כושר ועוד.') };
    case 'gpx': return { title: t('ייצוא GPS הוא חלק מ-Pro'), body: t('קובץ GPX לכל אימון, לפתוח בשעון, ב-Strava או ב-Komoot.') };
    case 'report': return { title: t('הדוח החודשי המלא ב-Pro'), body: t('מגמות לאורך חודשים, השוואה לחודש הקודם, ומה הכי עבד לך.') };
    case 'mascot': return { title: t('כל הדמויות וההילות ב-Pro'), body: t('ב-Pro כל הדמויות פתוחות, בלי לקנות במטבעות.') };
  }
}

/**
 * Show the prompt for this moment. `hard` = the action is blocked (e.g. a 3rd tracker): if today's prompt was
 * already used, say why in a short toast instead. Returns whether the sheet opened.
 */
export function upsell(reason: UpsellReason, opts: { hard?: boolean; tap?: boolean } = {}): boolean {
  const u = currentUser();
  if (!u || !proOn() || isPro()) return false;
  const c = copy(reason);
  if (!mayPrompt(u.userId)) {
    if (opts.tap) navigate(HASH.pro); // the user asked for it: go to the details instead of a prompt
    else if (opts.hard) toast(c.title);
    return false;
  }
  notePrompt(u.userId);
  track('upsell:' + reason);
  const trial = canStartTrial();
  const body = h('div', { class: 'stack upsell' },
    h('p', null, c.body),
    h('a', { class: 'btn btn-primary upsell-go', href: HASH.pro, onclick: () => { close(); track('upsell:go:' + reason); } },
      icon('crown', 18), ' ', trial ? t('ניסיון חינם ל-14 יום') : t('לפרטים על Pro')),
    trial ? h('p', { class: 'hint' }, t('בלי כרטיס אשראי. אחרי 14 יום חוזרים לחינם אם לא בוחרים מנוי.')) : '',
    h('button', { class: 'btn', type: 'button', onclick: () => close() }, t('לא עכשיו')));
  const close = openSheet(c.title, body);
  return true;
}

/** A small "Pro" label, readable without colour. */
export function proBadge(extra = ''): HTMLElement {
  return h('span', { class: 'pro-badge' + (extra ? ' ' + extra : ''), title: 'Pro' }, icon('crown', 12), h('span', null, 'Pro'));
}

/** Trial banner for Today: days left and a link to the plans. */
export function trialBanner(): HTMLElement | '' {
  const left = trialDaysLeft();
  if (left === null) return '';
  return h('a', { class: 'pro-banner', href: HASH.pro },
    icon('crown', 18),
    h('span', null, h('strong', null, t('ניסיון Pro')), ' · ', left === 0 ? t('מסתיים היום') : left === 1 ? t('נשאר יום אחד') : tr`נשארו ${left} ימים`),
    h('span', { class: 'pro-banner-go' }, t('פרטים')));
}

/** Settings row: plan state and a link to #pro. */
export function proSettingsRow(): HTMLElement | '' {
  const e = entitlements();
  if (!proOn(e)) return '';
  const left = trialDaysLeft(e);
  const state = e.plan === 'pro' ? t('המנוי פעיל') : e.plan === 'trial' ? (left === 1 ? t('ניסיון: נשאר יום אחד') : tr`ניסיון: נשארו ${left ?? 0} ימים`) : t('התוכנית החינמית');
  return h('section', { class: 'card pro-settings' },
    h('h2', { class: 'card-title' }, icon('crown', 18), ' Pro'),
    h('p', { class: 'muted' }, state),
    h('a', { class: 'btn', href: HASH.pro }, e.plan === 'pro' ? t('ניהול המנוי') : t('מה יש ב-Pro')));
}
