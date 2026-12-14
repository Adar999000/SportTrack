/**
 * Onboarding: a welcome for new users, then a short guided tour the first time
 * each page is opened. Seen state is kept per user on this device.
 */
import { currentUser, isAdmin } from '../session';
import { hasBackend } from '../api';
import { parseRoute } from './router';
import { h } from './dom';
import { icon } from './icons';
import { t } from '../i18n';

interface Step { sel: string; text: string }

const TOURS: Record<string, Step[]> = {
  week: [
    { sel: '.today', text: 'כאן מסמנים את היום. כל הקשה מחליפה: V בוצע, X לא בוצע, "-" לא רלוונטי, וחזרה לריק.' },
    { sel: '.week-table', text: 'הטבלה של כל השבוע. אפשר לסמן כל יום. הקשה כפולה על תא כותבת בו טקסט, כמו "חופשה".' },
    { sel: '#start-weight', text: 'שקילה: ביום ובקצב שבחרתם בהגדרות. מזה נבנה גרף המשקל.' },
  ],
  history: [
    { sel: '.history-list', text: 'כל השבועות שלך עם משקל, אימונים ואחוז ארוחות. הקשה פותחת את השבוע לעריכה.' },
    { sel: '.inline-form', text: 'כאן פותחים כל שבוע לפי תאריך, גם שבוע שחסר.' },
  ],
  rewards: [
    { sel: '.level-card', text: 'הרמה, המטבעות והיהלומים. הרמה עולה רק מפעילות אמיתית (ארוחות, ימים מלאים, אימונים, שקילות), ובכל עליית רמה מקבלים יהלומים.' },
    { sel: '.shop', text: 'החנות: פריטים במטבעות, ופריטי פרימיום ביהלומים.' },
  ],
  share: [
    { sel: '#invite-link', text: 'הקישור האישי שלך. מי שנרשם דרכו מקבל 50 מטבעות, וגם אתה.' },
    { sel: '.share-grid', text: 'שליחה מהירה בוואטסאפ, טלגרם, מייל ועוד.' },
  ],
  profile: [
    { sel: '.profile-head', text: 'הפרטים והתמונה שלך. "עריכה" כדי לשנות.' },
    { sel: '.details', text: 'נתונים אישיים: BMI, כמה נשאר ליעד, שבועות במעקב ואימונים.' },
    { sel: '.chart', text: 'גרף המשקל: שבוע בלי שקילה מופיע כרווח, והקו המקווקו הוא המגמה בכל רבעון.' },
  ],
  admin: [
    { sel: '.tiles', text: 'תמונת מצב של כל המשתמשים.' },
    { sel: '.inbox-card', text: 'פניות ממשתמשים. תשובה שלך מגיעה אליהם לאפליקציה ולמייל.' },
    { sel: '.user-row', text: 'משתמשים. מוצגים רק נתונים סטטיסטיים, בלי הערות, תמונות שבועיות ופרטים אישיים.' },
  ],
  plans: [
    { sel: '.plan-active, .plan-option', text: 'כל תוכנית בנויה משבועות, עם מספר קבוע של אימונים בשבוע. בוחרים אחת.' },
    { sel: '.plan-days', text: 'בוחרים באילו ימים בשבוע מתאמנים, כמספר האימונים של התוכנית.' },
    { sel: '.plan-option .plan-btn, .plan-active .plan-btn', text: 'מתחילים, והאימון של היום מופיע בדף היום.' },
  ],
  gym: [
    { sel: '.gym-home .btn-primary', text: 'מתחילים אימון כוח ורושמים סטים: משקל וחזרות. השיאים נשמרים לבד.' },
    { sel: '.gym-tool', text: 'כלים: טיימר אינטרוולים (HIIT, טבטה ו-EMOM) ומחשבון פלטות למוט.' },
  ],
  photos: [
    { sel: '.pp-private', text: 'התמונות נשמרות רק במכשיר הזה. הן לא נשלחות לשום מקום.' },
    { sel: '.pp-add', text: 'מצלמים או בוחרים מהגלריה, עם תאריך.' },
    { sel: '.pp-compare, .pp-list', text: 'עם שתי תמונות או יותר משווים בין שני תאריכים עם מחוון.' },
  ],
  measure: [
    { sel: '.ms-form', text: 'כותבים רק מה שמודדים: היקפים, ואחוז שומן אם יודעים.' },
    { sel: '.m-card', text: 'לכל מדידה יש גרף, והשינוי מהמדידה הראשונה.' },
  ],
  wrapped: [
    { sel: '.wr-head', text: 'הסיכום של השנה מהמספרים האמיתיים שלך. רק מה שיש עליו נתונים מופיע.' },
    { sel: '.wr-card', text: 'כל כרטיס אפשר לשתף כסטורי.' },
  ],
  kudos: [
    { sel: '.friends-card', text: 'החברים שלך באפליקציה. "פרגן" שולח להם מטבעות ומילה טובה.' },
  ],
  partner: [
    { sel: '.partner-card', text: 'שותף אחריות: חבר שרואה אם סימנת היום, ואפשר לשלוח לו תזכורת עדינה.' },
  ],
  settings: [
    { sel: '.swatches', text: 'צבע האפליקציה. הצבעים עם המנעול נפתחים במטבעות.' },
    { sel: '#lang-select', text: 'עברית או אנגלית.' },
    { sel: '.btn-grid', text: 'ייבוא מקובץ Word, גיבוי וייצוא של כל הנתונים.' },
  ],
};

const seenKey = (k: string) => `tour:${currentUser()?.userId ?? 'local'}:${k}`;
/** "Skip all" sets the `all` flag: no tour starts after it (Settings can reset the tours). */
const seen = (k: string) => { try { return localStorage.getItem(seenKey(k)) === '1' || localStorage.getItem(seenKey('all')) === '1'; } catch { return true; } };
const markSeen = (k: string) => { try { localStorage.setItem(seenKey(k), '1'); } catch { /* ignore */ } };

export function resetTours(): void {
  try {
    const prefix = `tour:${currentUser()?.userId ?? 'local'}:`;
    Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

/** Which tours a page can show, in order (each is shown once). The Progress page uses the active tab as its tour. */
const PAGE_TOURS: Record<string, string[]> = { week: ['week', 'partner'], share: ['share', 'kudos'] };
let context: string | null = null;
/** Progress sets this to its active tab ('photos', 'measure', 'wrapped') or null for the statistics tab. */
export function setTourContext(c: string | null): void { context = c; }
const visible = (sel: string) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; };

let running = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Called after every render: shows the welcome, then the current page's tour once. */
export function maybeStartTour(): void {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (running || !hasBackend() || !currentUser()?.profile?.completed) return;
    // never over the terms screen, an open dialog or sheet, or another tour
    if (document.body.classList.contains('is-landing') || document.querySelector('.backdrop, .consent-gate, .tour-layer, [aria-modal="true"]')) return;
    if (!seen('welcome')) return welcome();
    const route = parseRoute(location.hash).name;
    const keys = route === 'stats' ? [context ?? 'profile'] : PAGE_TOURS[route] ?? [route];
    for (const key of keys) {
      if (key === 'admin' && !isAdmin()) continue;
      const steps = (TOURS[key] ?? []).filter((s) => visible(s.sel));
      if (steps.length && !seen(key)) return run(key, steps);
    }
  }, 700);
}

function welcome(): void {
  running = true;
  // Two slides: the daily habit and the weekly weigh-in. The assistant is not part of the first steps.
  const slides = [
    { art: h('div', { class: 'howto-cells', 'aria-hidden': 'true' }, h('span', { class: 'v' }, 'V'), h('span', { class: 'x' }, 'X'), h('span', null, '–')), title: '1. מסמנים את היום', text: 'במסך "היום" מקישים על כל משימה: V עשיתי, X לא הפעם. בסוף היום הוא נסגר והמטבעות נכנסים.' },
    { art: icon('stats', 56), title: '2. שוקלים פעם בשבוע', text: 'ביום ראשון רושמים משקל. בלשונית "התקדמות" רואים גרף, אימונים ומה באמת עובד.' },
  ];
  let i = 0;
  const box = h('div', { class: 'welcome', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('ברוכים הבאים') });
  const overlay = h('div', { class: 'tour-overlay welcome-overlay' }, box);
  const finish = () => { markSeen('welcome'); overlay.remove(); running = false; maybeStartTour(); };
  // one "skip" ends everything: the welcome and the first Today tour
  const skipAll = () => { markSeen('week'); finish(); };
  const draw = () => {
    const s = slides[i];
    box.replaceChildren(
      h('div', { class: 'welcome-art' }, s.art),
      h('h2', null, t(s.title)),
      h('p', null, t(s.text)),
      h('div', { class: 'tour-dots' }, slides.map((_, j) => h('span', { class: j === i ? 'on' : '' }))),
      h('div', { class: 'tour-actions' },
        h('button', { class: 'link-btn', type: 'button', onclick: skipAll }, t('דלג')),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => (i < slides.length - 1 ? (i++, draw()) : finish()) },
          i < slides.length - 1 ? t('הבא') : t('בואו נתחיל')),
      ),
    );
    (box.querySelector('.btn-primary') as HTMLElement).focus();
  };
  document.body.append(overlay);
  draw();
}

function run(key: string, steps: Step[]): void {
  running = true;
  let i = 0;
  const ring = h('div', { class: 'tour-ring' });
  const tip = h('div', { class: 'tour-tip', role: 'dialog', 'aria-live': 'polite' });
  const layer = h('div', { class: 'tour-layer' }, ring, tip);
  const end = () => {
    markSeen(key);
    layer.remove();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', onKey);
    running = false;
    maybeStartTour(); // another tour on the same page (e.g. the accountability partner after Today)
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') end(); };
  function place() {
    if (!steps[i] || !layer.isConnected) return;
    const el = document.querySelector(steps[i].sel) as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 6;
    Object.assign(ring.style, { top: `${r.top - pad}px`, left: `${r.left - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const below = r.bottom + 12 + tip.offsetHeight < innerHeight;
    const top = below ? r.bottom + 12 : Math.max(12, r.top - tip.offsetHeight - 12);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - tip.offsetWidth / 2), innerWidth - tip.offsetWidth - 12);
    Object.assign(tip.style, { top: `${top}px`, left: `${left}px` });
  }
  function show() {
    const el = document.querySelector(steps[i].sel) as HTMLElement | null;
    if (!el) return next();
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    tip.replaceChildren(
      h('p', null, t(steps[i].text)),
      h('div', { class: 'tour-actions' },
        h('span', { class: 'muted small' }, `${i + 1} / ${steps.length}`),
        h('button', { class: 'link-btn', type: 'button', onclick: end }, t('דלג')),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: next }, i < steps.length - 1 ? t('הבא') : t('הבנתי')),
      ),
      h('button', { class: 'link-btn small tour-skip-all', type: 'button', onclick: () => { try { localStorage.setItem(seenKey('all'), '1'); } catch { /* ignore */ } end(); } }, t('דלג על הכל')),
    );
    setTimeout(place, 350);
    place();
    (tip.querySelector('.btn-primary') as HTMLElement).focus({ preventScroll: true });
  }
  function next() { if (++i >= steps.length) end(); else show(); }
  document.body.append(layer);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  document.addEventListener('keydown', onKey);
  show();
}
