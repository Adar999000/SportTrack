import { cycleMark } from '../model';
import type { Mark } from '../types';
import { countUp, h } from './dom';
import { aiBadge, icon, logo } from './icons';
import { lang, setLang, t, tr } from '../i18n';
import { APP_VERSION, CHANGELOG } from '../version';
import { installButton } from './installButton';
import { levelBadge } from './levelBadge';
import { SUPPORT_EMAIL } from '../brand';
import { getSettings, updateSettings } from '../store';
import { trackLanding } from '../analytics';
import { call, hasBackend } from '../api';

function isDark(): boolean {
  const th = getSettings().theme;
  return th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
}

/** Top menu: section links (scroll, not routes), theme, language, sign in / sign up; a ☰ menu on phones. */
function landingHeader(go: (to: 'login' | 'signup') => void): HTMLElement {
  const links: [string, string][] = [['features', 'תכונות'], ['peek', 'הצצה'], ['how', 'איך זה עובד'], ['coins', 'מטבעות ואתגרים'], ['trust', 'אבטחה ופרטיות'], ['news', 'מה חדש'], ['faq', 'שאלות נפוצות']];
  const jump = (id: string) => {
    menu.hidden = true; burger.setAttribute('aria-expanded', 'false');
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    (el?.querySelector('h2') as HTMLElement | null)?.setAttribute('tabindex', '-1');
    (el?.querySelector('h2') as HTMLElement | null)?.focus({ preventScroll: true });
  };
  const themeBtn = h('button', { class: 'icon-btn btn-on-band theme-toggle', type: 'button' });
  const drawTheme = () => {
    const dark = isDark();
    themeBtn.replaceChildren(icon(dark ? 'sun' : 'moon', 20));
    themeBtn.setAttribute('aria-label', dark ? t('מעבר למצב בהיר') : t('מעבר למצב כהה'));
    themeBtn.title = themeBtn.getAttribute('aria-label')!;
  };
  themeBtn.addEventListener('click', () => { updateSettings({ theme: isDark() ? 'light' : 'dark' }); drawTheme(); });
  drawTheme();
  const linkButtons = () => [h('a', { class: 'nav-link', href: '#story' }, t('הסיפור שלנו')), ...links.map(([id, label]) => h('button', { class: 'nav-link', type: 'button', onclick: () => jump(id) }, t(label)))];
  const menu = h('div', { class: 'landing-menu', id: 'landing-menu', hidden: true },
    ...linkButtons(),
    h('a', { class: 'nav-link', href: '#accessibility' }, t('נגישות')),
    h('button', { class: 'nav-link', type: 'button', onclick: () => setLang(lang === 'he' ? 'en' : 'he') }, lang === 'he' ? 'English' : 'עברית'),
    h('div', { class: 'menu-cta' },
      h('button', { class: 'btn', type: 'button', onclick: () => go('login') }, t('כניסה')),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => go('signup') }, t('הרשמה'))),
  );
  const burger = h('button', { class: 'icon-btn btn-on-band burger', type: 'button', 'aria-label': t('תפריט'), 'aria-expanded': 'false', 'aria-controls': 'landing-menu' }, icon('menu', 22));
  burger.addEventListener('click', () => { menu.hidden = !menu.hidden; burger.setAttribute('aria-expanded', String(!menu.hidden)); });
  return h('header', { class: 'landing-head' },
    h('a', { class: 'landing-brand', href: '#' }, logo(34), h('span', { lang: 'en', dir: 'ltr' }, 'Konjo')),
    h('nav', { class: 'landing-nav', 'aria-label': t('ניווט ראשי') }, ...linkButtons()),
    h('div', { class: 'landing-actions' },
      h('a', { class: 'icon-btn btn-on-band a11y-link', href: '#accessibility', 'aria-label': t('הצהרת נגישות'), title: t('הצהרת נגישות') }, icon('access', 20)),
      h('button', { class: 'lang-btn', type: 'button', lang: lang === 'he' ? 'en' : 'he', 'aria-label': lang === 'he' ? 'EN · English' : 'עב · עברית', title: lang === 'he' ? 'English' : 'עברית', onclick: () => setLang(lang === 'he' ? 'en' : 'he') }, icon('globe', 18), h('span', null, lang === 'he' ? 'EN' : 'עב')),
      themeBtn,
      h('button', { class: 'btn btn-on-band desk-only', type: 'button', onclick: () => go('login') }, t('כניסה')),
      h('button', { class: 'btn btn-white desk-only', type: 'button', onclick: () => go('signup') }, t('הרשמה')),
      burger,
    ),
    menu,
  );
}

/** A 12-second muted loop of the real app. Pausable (WCAG 2.2.2); still image when motion is reduced; plays only while visible. */
function demoVideo(): HTMLElement {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion');
  const v = h('video', { class: 'demo-video', muted: true, loop: true, playsinline: true, preload: 'none', poster: lang === 'en' ? 'demo-en-poster.webp' : 'demo-poster.webp', width: 360, height: 612,
    'aria-label': t('סרטון קצר: סימון היום, ספירת קלוריות, אימון כוח וההתקדמות') }, h('source', { src: lang === 'en' ? 'demo-en.mp4' : 'demo.mp4', type: 'video/mp4' })) as HTMLVideoElement;
  v.muted = true; v.setAttribute('muted', '');
  const btn = h('button', { class: 'demo-toggle', type: 'button' });
  const draw = () => { btn.replaceChildren(icon(v.paused ? 'play' : 'pause', 16), ' ', v.paused ? t('הפעלה') : t('השהיה')); btn.setAttribute('aria-pressed', String(!v.paused)); };
  let userPaused = reduce;
  btn.addEventListener('click', () => { if (v.paused) { userPaused = false; v.play().catch(() => {}); } else { userPaused = true; v.pause(); } });
  v.addEventListener('play', draw); v.addEventListener('pause', draw);
  draw();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !userPaused) v.play().catch(() => {}); else if (!e.isIntersecting) v.pause(); }, { threshold: 0.4 }).observe(v);
  }
  return h('div', { class: 'demo-wrap' }, h('div', { class: 'demo-phone' }, v), btn);
}

/** A small, working copy of the app's Today screen: tap a task to cycle V / X / – and the rings follow. */
function todayMock(live: HTMLElement): HTMLElement {
  const tasks: { label: string; mark: Mark | null }[] = [
    { label: t('בוקר'), mark: 'V' }, { label: t('צהריים'), mark: 'V' }, { label: t('ערב'), mark: null }, { label: t('ספורט'), mark: null },
  ];
  const NS = 'http://www.w3.org/2000/svg';
  const rings = document.createElementNS(NS, 'svg');
  rings.setAttribute('viewBox', '0 0 100 100'); rings.setAttribute('class', 'rings mock-rings'); rings.setAttribute('aria-hidden', 'true');
  const grid = h('div', { class: 'mock-grid' });
  const note = h('p', { class: 'mock-next' });
  const draw = () => {
    const meals = tasks.slice(0, 3).filter((x) => x.mark === 'V').length;
    const sport = tasks[3].mark === 'V' ? 1 : 0;
    const full = tasks.every((x) => x.mark);
    rings.innerHTML = ([[42, meals / 3, 'r-meals'], [31, sport, 'r-sport'], [20, (4 + (full ? 1 : 0)) / 7, 'r-week']] as [number, number, string][]).map(([r, p, cls]) => {
      const c = 2 * Math.PI * r;
      return `<circle cx="50" cy="50" r="${r}" class="ring-track ${cls}"/><circle cx="50" cy="50" r="${r}" class="ring-val ${cls}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, p))}" transform="rotate(-90 50 50)"/>`;
    }).join('');
    const next = tasks.find((x) => !x.mark);
    note.textContent = full ? t('היום סגור! +5 מטבעות') : tr`הבא בתור: ${next!.label}`;
    grid.replaceChildren(...tasks.map((x) => {
      const b = h('button', { class: `today-btn ${cls(x.mark)}`, type: 'button', 'aria-label': `${x.label} ${x.mark ?? t('לא סומן')}` },
        h('span', { class: 'today-title' }, x.label), ' ', x.mark ? h('span', { class: 'today-val' }, x.mark) : h('span', { class: 'today-empty' }, t('לא סומן')));
      b.addEventListener('click', () => { x.mark = cycleMark(x.mark); draw(); live.textContent = `${x.label}: ${x.mark ?? t('ריק')}`; (grid.children[tasks.indexOf(x)] as HTMLElement)?.focus(); });
      return b;
    }));
  };
  const cls = (m: Mark | null) => (m === 'V' ? 'mark-V' : m === 'X' ? 'mark-X' : m === '-' ? 'mark-dash' : 'mark-empty');
  draw();
  return h('div', { class: 'mock-today', role: 'group', 'aria-label': t('דוגמה למסך "היום". אפשר להקיש על משימה.') },
    h('div', { class: 'mock-head' }, h('div', null, h('p', { class: 'greet' }, t('בוקר טוב')), h('strong', null, t('היום')), note), rings),
    grid);
}

/** What the server reports about Pro (public `siteConfig`). The pricing section shows only when `proEnabled` is true. */
interface ProInfo { proEnabled?: boolean; prices?: { monthly: number; yearly: number; founding: number | null; foundingLeft?: number; currency?: string } }
/** Used only when the server says Pro is on but sends no prices (older server). Keep in step with PLAN_PRICES_ILS in apps-script/server.js. */
const FALLBACK_PRICES: NonNullable<ProInfo['prices']> = { monthly: 19.9, yearly: 149, founding: null, foundingLeft: 0, currency: 'ILS' };
const shekel = (n: number) => '₪' + (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Pricing: free vs Pro cards with a monthly/yearly toggle and a founding-member ribbon. Prices come from the server. */
function pricingSection(go: (to: 'login' | 'signup') => void, p: NonNullable<ProInfo['prices']>): HTMLElement {
  let yearly = false;
  const price = h('span', { class: 'price-num' });
  const unit = h('span', { class: 'price-unit' });
  const sub = h('p', { class: 'price-sub', 'aria-live': 'polite' });
  const note = h('p', { class: 'price-note', 'aria-live': 'polite' });
  const monthlyNow = p.founding ?? p.monthly; // founding members pay the lower monthly price
  const draw = () => {
    price.textContent = shekel(yearly ? p.yearly : monthlyNow);
    unit.textContent = ' / ' + (yearly ? t('לשנה') : t('לחודש'));
    sub.textContent = yearly ? tr`שווה ל-${shekel(Math.round((p.yearly / 12) * 100) / 100)} לחודש, חוסכים ${Math.round((1 - p.yearly / (p.monthly * 12)) * 100)}%` : t('אפשר לעבור לתשלום שנתי ולחסוך');
    note.textContent = yearly ? tr`אחרי 14 ימים: ${shekel(p.yearly)} לשנה. אפשר לבטל בכל עת.` : tr`אחרי 14 ימים: ${shekel(monthlyNow)} לחודש. אפשר לבטל בכל עת.`;
    tog.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.v === 'y') === yearly)));
  };
  const opt = (v: 'm' | 'y', label: string) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === 'm'), onclick: () => { yearly = v === 'y'; draw(); } }, label);
  const tog = h('div', { class: 'seg price-toggle', role: 'group', 'aria-label': t('מחזור תשלום') }, opt('m', t('חודשי')), opt('y', t('שנתי')));
  const perks = (items: string[]) => h('ul', { class: 'price-perks' }, items.map((x) => h('li', null, icon('check', 16), ' ', x)));
  const free = h('article', { class: 'price-card' },
    h('h3', null, t('חינם')),
    h('p', { class: 'price-big' }, h('span', { class: 'price-num' }, shekel(0)), h('span', { class: 'price-unit' }, ' / ' + t('לתמיד'))),
    h('p', { class: 'price-sub' }, t('הליבה נשארת חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים.')),
    perks([t('טבלה שבועית וסטטיסטיקה'), t('אימונים עם GPS וסטוריז'), t('קהילה, אתגרים ומטבעות'), t('עובד גם בלי אינטרנט')]),
    h('button', { class: 'btn btn-lg', type: 'button', onclick: () => go('signup') }, t('להמשיך בחינם')));
  const pro = h('article', { class: 'price-card pro-card' },
    p.founding ? h('p', { class: 'pro-ribbon' }, icon('star', 14), ' ', tr`חברי מייסדים: ${shekel(p.founding)} לחודש, נעול לכל החיים. נשארו ${p.foundingLeft ?? 0} מקומות`) : '',
    h('h3', null, h('span', { class: 'pro-badge' }, icon('crown', 14), ' Pro'), ' ', t('מה כלול ב-Pro')),
    h('p', { class: 'price-big' }, price, unit), sub,
    perks([t('כל מה שיש בחינם'), t('עוזר AI: 60 הודעות ביום ותוכנית שבועית'), t('מעקבים מותאמים ללא הגבלה'), t('סטטיסטיקה מתקדמת ודוח חודשי'), t('היסטוריית GPS מלאה וייצוא'), t('כל הדמויות והאפקטים בזמן המנוי')]),
    h('button', { class: 'btn btn-lg pro-btn', type: 'button', onclick: () => go('signup') }, icon('crown', 18), ' ', t('נסו 14 ימים בחינם')),
    note,
    h('p', { class: 'price-note' }, t('תשלום מאובטח דרך Paddle')));
  draw();
  return h('section', { class: 'pricing', id: 'pricing' },
    h('h2', null, t('מתחילים בחינם, מתקדמים כשרוצים')),
    tog, h('div', { class: 'price-grid' }, free, pro));
}

const QUOTES = [
  'אתה לא טובע מהנפילה לנהר, אלא מזה שאתה נשאר שקוע בו!',
  'לא צריך שבוע מושלם. צריך יום אחד, ועוד אחד.',
  'כל V קטן הוא הוכחה שאתה ממשיך.',
  'הכוח להמשיך נבנה דווקא בימים שלא בא לך.',
  'צעד קטן כל יום מנצח מוטיבציה גדולה פעם בחודש.',
  'נפלת? זה חלק מהדרך. עכשיו קמים.',
];
/** A quote that changes every 7 seconds (still under reduced motion; pauses on hover/focus). */
export function quotes(): HTMLElement {
  const bq = h('blockquote', { class: 'quote-text' }, t(QUOTES[0]));
  const sec = h('section', { class: 'quote', 'aria-label': t('משפטים להשראה') }, bq);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion');
  if (reduce) return sec;
  let i = 0, paused = false;
  sec.addEventListener('mouseenter', () => (paused = true)); sec.addEventListener('mouseleave', () => (paused = false));
  const timer = setInterval(() => {
    if (!sec.isConnected) return clearInterval(timer);
    if (paused || document.hidden) return;
    bq.classList.add('fading');
    setTimeout(() => { i = (i + 1) % QUOTES.length; bq.textContent = t(QUOTES[i]); bq.classList.remove('fading'); }, 450);
  }, 7000);
  return sec;
}

/** "What's new": the latest releases from the in-app changelog, in the page language. */
function whatsNew(): HTMLElement {
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(lang === 'en' ? 'en-GB' : 'he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
  const item = (r: (typeof CHANGELOG)[number]) => h('li', { class: 'news-item' },
    h('p', { class: 'news-meta' }, h('span', { class: 'news-ver', dir: 'ltr' }, 'v' + r.version), ' · ', fmt(r.date)),
    h('ul', null, r.items.map((x) => h('li', null, t(x)))));
  const recent = CHANGELOG.slice(0, 6), older = CHANGELOG.slice(6, 30);
  return h('section', { class: 'news', id: 'news', 'aria-labelledby': 'news-title' },
    h('h2', { id: 'news-title' }, t('מה חדש')),
    h('p', { class: 'news-lead' }, t('האפליקציה מתעדכנת כל הזמן. אלה העדכונים האחרונים:')),
    h('ol', { class: 'news-list' }, recent.map(item)),
    older.length ? h('details', { class: 'more-features' }, h('summary', null, t('עדכונים קודמים')), h('ol', { class: 'news-list' }, older.map(item))) : '');
}

/** Landing page for visitors who aren't signed in. */
export function renderLanding(root: HTMLElement, goTo: (to: 'login' | 'signup') => void): void {
  trackLanding('landing:view');
  const go = (to: 'login' | 'signup') => { if (to === 'signup') trackLanding('landing:cta'); goTo(to); };
  const demoLive = h('span', { class: 'sr-only', 'aria-live': 'polite' });
  const signup = (label = t('להרשמה בחינם'), extra = '') => h('button', { class: `btn btn-primary btn-lg ${extra}`, type: 'button', onclick: () => go('signup') }, label);
  const feature = (ic: string, title: string, text: string, ai = false) =>
    h('div', { class: 'feature' }, h('span', { class: 'feature-icon' }, icon(ic, 24)), h('h3', null, title, ai ? [' ', aiBadge()] : ''), h('p', null, text));
  // 'pro' items show only when Pro is on, 'free' only while it's off (toggled from siteConfig below)
  const faq = (q: string, a: string, only?: 'pro' | 'free') => h('details', { class: 'faq-item', 'data-only': only, hidden: only === 'pro' }, h('summary', null, q), h('p', null, a));

  const sticky = h('div', { class: 'sticky-cta', hidden: true }, signup(t('להרשמה בחינם'), 'sticky-btn'));
  const page = h('div', { class: 'landing' },
    h('div', { class: 'hero-band' },
      h('div', { class: 'hb-aurora', 'aria-hidden': 'true' }, h('i', { class: 'hb-a' }), h('i', { class: 'hb-b' }), h('i', { class: 'hb-c' })),
      landingHeader(go),
      h('section', { class: 'hero' },
        h('div', { class: 'hero-copy' },
          h('p', { class: 'eyebrow' }, t('Konjo (根性): הכוח להמשיך, גם כשקשה')),
          h('h1', null, t('ההרגלים שלך.'), h('br'), h('span', { class: 'hero-accent' }, t('החברים שדוחפים.'))),
          h('p', { class: 'lead' }, t('30 שניות ביום: מסמנים ארוחות ואימון בהקשה, סופרים קלוריות בצילום, רושמים אימוני כוח, ומאמן AI שמכיר אותך דוחף קדימה. ואם רוצים, מתחרים עם חברים.')),
          h('div', { class: 'hero-cta' },
            signup(),
            h('button', { class: 'btn btn-lg btn-on-band', type: 'button', onclick: () => go('login') }, t('יש לי חשבון')),
          ),
          h('ul', { class: 'hero-points' },
            h('li', { 'data-only': 'free' }, '✓ ', t('חינם')), h('li', { 'data-only': 'pro', hidden: true }, '✓ ', t('חינם להתחלה')), h('li', null, '✓ ', t('עובד גם בלי אינטרנט')), h('li', null, '✓ ', t('עברית ואנגלית')), h('li', null, '✓ ', t('נגיש'))),
        ),
        h('div', { class: 'hero-visual' },
          h('p', { class: 'mock-label' }, t('דוגמה: כך נראה מסך היום')),
          h('div', { class: 'phone' },
            h('div', { class: 'phone-top' }, h('span', { class: 'phone-brand' }, logo(20), 'Konjo'), h('span', { class: 'coin-pill' }, h('span', { class: 'coin' }), h('span', { class: 'coin-num' }, '520'), ' · ', t('רמה'), ' 3')),
            todayMock(demoLive), demoLive,
            h('div', { class: 'mock-story' }, h('span', { class: 'mock-story-ring' }, '🏃'), h('span', null, t('סטורי לדוגמה: 8.1 ק"מ')), h('span', { class: 'mock-five' }, '🙌')),
          ),
          h('span', { class: 'float-chip chip-a', 'aria-hidden': 'true' }, icon('flame', 14), ' ', t('רצף 5 ימים')),
          h('span', { class: 'float-chip chip-b', 'aria-hidden': 'true' }, icon('trophy', 14), ' ', t('ליגת זהב · מקום 2')),
        ),
      ),
    ),

    h('section', { class: 'origin' },
      h('p', null, t('Konjo נולדה מסיפור אישי: אחרי משבר גדול המייסד התחיל להתאמן, צמח, וירד יותר מ-30 קילו, עם טבלה שבועית פשוטה שמילא ביד. עכשיו אותו עיקרון זמין לכולם.')),
      h('p', { class: 'origin-more' }, h('a', { class: 'btn btn-lg', href: '#story' }, t('לסיפור המלא'))),
    ),

    h('section', { class: 'steps', id: 'how' },
      h('h2', null, t('איך מתחילים')),
      h('ol', { class: 'step-list' },
        h('li', null, h('h3', null, t('נרשמים ובוחרים מטרות')), h('p', null, t('אימייל וסיסמה, בוחרים מה חשוב לכם (ירידה במשקל, כושר, שינה ועוד) ומתקינים על הטלפון. משימות השבוע הראשון שוות 100 מטבעות.'))),
        h('li', null, h('h3', null, t('מסמנים את היום')), h('p', null, t('במסך "היום" מקישים על כל משימה: V עשיתי, X לא הפעם. שוקלים ביום ובקצב שבחרתם, ואימון אפשר להקליט עם GPS.'))),
        h('li', null, h('h3', null, t('מתקדמים עם חברים')), h('p', null, t('גרפים וסיכום שבועי מראים מה עובד. מזמינים חברים, פותחים אתגר או יעד קבוצתי, ומשתפים סטורי.'))),
      ),
    ),

    h('section', { class: 'features', id: 'features' },
      h('h2', null, t('הכול במקום אחד')),
      h('div', { class: 'feature-grid' },
        feature('week', t('טבלה שבועית בהקשה'), t('ראשון עד שבת, ארוחת בוקר, צהריים וערב, ספורט ומשקל. בוחרים את יום השקילה וכל כמה שבועות לשקול. הקשה כפולה כותבת טקסט חופשי, כמו "חופשה". X זה גם סימון: תיעוד כנה נספר, גם כשלא הלך.')),
        feature('camera', t('ספירת קלוריות בצילום'), t('מצלמים את הצלחת, סורקים ברקוד של מוצר, מחפשים או כותבים "2 ביצים וטוסט". יעד יומי לפי הגוף והמטרה, עם חלבון, פחמימות ושומן.'), true),
        feature('trophy', t('יומן אימוני כוח'), t('תרגילים, סטים, משקל וחזרות, טיימר מנוחה, שיאים אישיים וגרף התקדמות. לכל תרגיל רואים אילו שרירים עובדים.')),
        feature('stats', t('סטטיסטיקה אמיתית'), t('גרף משקל לאורך זמן, אחוזי הצלחה לכל ארוחה, אימונים בשבוע, רצפים ומגמה לכל רבעון. עובדות, בלי הטפות.')),
        feature('feed', t('סטוריז וקהילה'), t('סטורי ל-24 שעות עם נתוני האימון או תמונה מהגלריה, פיד עם חברים, מפגשי ריצה משותפים, ותגובות באימוג׳י, כמו "היי פייב", במקום לייק.')),
        feature('history', t('עובד גם בלי אינטרנט'), t('מתקינים כאפליקציה על הטלפון, מסמנים גם בלי קליטה, והכול מסתנכרן כשחוזרת הרשת.')),
      ),
      h('details', { class: 'more-features' }, h('summary', null, t('עוד תכונות')),
        h('div', { class: 'feature-grid' },
          feature('chat', t('מאמן AI שיוזם'), t('לא רק עונה: מברך על אימון, מזהה שיא, מזכיר בעדינות מה חסר היום ומציע את הצעד הבא. גם מסמן בשבילך, "תסמן לי אימון ריצה אתמול".'), true),
          feature('coin', t('מטבעות, יהלומים ורמות'), t('מטבעות על תיעוד ואימונים, רמה שעולה רק מפעילות אמיתית, ויהלומים בכל עליית רמה לפריטי פרימיום. לא קונים הישגים.')),
          feature('week', t('אימונים עם GPS ושעונים'), t('מקליטים ריצה, הליכה או רכיבה: מרחק, זמן, קצב ומסלול על המפה. או מחברים Strava ומייבאים מ-Garmin, Apple Watch, Polar ועוד.')),
          feature('profile', t('אתגרים, ליגות וחברים'), t('אתגר "מי מנצח" או "יעד קבוצתי", ליגה שבועית עם עלייה וירידה, וצ\'אט לכל אתגר. מזמינים בקוד אישי ושניכם מקבלים מטבעות.')),
          feature('music', t('מוזיקה לאימון'), t('מחברים Spotify ורואים את הפלייליסטים, מחפשים שירים ושולטים בניגון, או מדביקים קישור מ-Apple Music. הנגן מופיע גם במסך האימון.')),
          feature('walk', t('אימונים בבית'), t('תוכנית כוח בלי ציוד: 3 פעמים בשבוע, שלושה אימונים שנעשים קשים יותר בהדרגה. האימון של היום מופיע במסך היום.')),
          feature('flame', t('חדר כושר'), t('תבניות מוכנות לאימון כוח, עם סטים, חזרות, טיימר מנוחה ושיאים אישיים.')),
          feature('heart', t('פירגון בין חברים'), t('נותנים לחבר 10, 20 או 50 מטבעות מהמכסה החודשית שלכם, בלי לגעת ביתרה.')),
          feature('access', t('נגיש ובעברית'), t('עברית ואנגלית, לשון זכר או נקבה, הגדלת טקסט, ניגודיות גבוהה ועצירת אנימציות. בנוי לפי תקן הנגישות.')),
        ),
      ),
    ),

    h('section', { class: 'levels-band', id: 'coins' },
      h('div', null,
        h('h2', null, t('כל יום שווה משהו')),
        h('p', null, t('מטבעות על כל תיעוד ואימון: יום מלא (כל 4 המשימות מסומנות, גם X) 5, אימון 10, 3 ארוחות בריאות 15 (ועוד תג יום מושלם על 3 ארוחות V ביום). הרמה עולה רק מפעילות אמיתית, אי אפשר לקנות אותה, ובכל עליית רמה מקבלים יהלומים לפריטי פרימיום. בחנות: סקינים, דמויות לעוזר, מסגרות, אפקטים וצבעים.')),
      ),
      h('ol', { class: 'level-ladder', 'aria-label': t('רמות') },
        ...([[1, 'מתחיל'], [3, 'ממושמע'], [5, 'אלוף השכונה'], [10, 'יהלום'], [11, 'אגדה'], [15, 'משמעת אישית']] as const).map(([n, name]) => h('li', null, levelBadge(n), h('b', { 'data-count': String(n) }, String(n)), t(name)))),
    ),

    h('section', { class: 'shots', id: 'peek', 'aria-labelledby': 'shots-title' },
      h('h2', { id: 'shots-title' }, t('הצצה לאפליקציה')),
      demoVideo(),
      h('div', { class: 'shots-row', tabindex: '0', role: 'region', 'aria-label': t('צילומי מסך, אפשר לגלול לצדדים') },
        ...([['today', 'היום: מסמנים בהקשה, וטבעות מראות כמה נשאר'], ['progress', 'התקדמות: משקל, אימונים וימים מלאים'], ['story', 'סטורי של אימון: מסלול ונתונים, בלי מיקום'], ['store', 'רמות, מטבעות וחנות']] as const).map(([n, cap]) =>
          h('figure', { class: 'shot' }, h('img', { src: `${lang === 'en' ? 'shots-en' : 'shots'}/${n}.webp`, alt: t(cap), loading: 'lazy', width: 300, height: 512 }), h('figcaption', null, t(cap))))),
    ),

    h('section', { class: 'install-guide', id: 'install', 'aria-labelledby': 'install-title' },
      h('h2', { id: 'install-title' }, t('מתקינים בלי חנות אפליקציות')),
      h('div', { class: 'install-cols' },
        h('div', { class: 'install-col' }, h('h3', null, 'iPhone'), h('ol', null,
          h('li', null, t('פותחים את האתר ב-Safari')),
          h('li', null, t('לוחצים על כפתור השיתוף (ריבוע עם חץ למעלה)')),
          h('li', null, t('גוללים ובוחרים "הוסף למסך הבית"')),
          h('li', null, t('לוחצים "הוסף", והאייקון מופיע כמו אפליקציה')))),
        h('div', { class: 'install-col' }, h('h3', null, 'Android'), h('ol', null,
          h('li', null, t('פותחים את האתר ב-Chrome')),
          h('li', null, t('לוחצים על "התקנה" שמופיע למטה, או בתפריט ⋮ על "התקנת אפליקציה"')),
          h('li', null, t('האפליקציה נפתחת ממסך הבית, גם בלי אינטרנט')))),
      ),
    ),

    h('section', { class: 'trust', id: 'trust' },
      h('h2', null, t('בטוח, פרטי ונגיש')),
      h('div', { class: 'trust-grid' },
        h('div', { class: 'trust-item' }, h('span', { class: 'trust-icon' }, icon('admin', 26)), h('h3', null, t('אבטחה בכמה שכבות')),
          h('p', null, t('סיסמאות מוצפנות, חסימה אחרי ניסיונות כושלים, אימות דו-שלבי במייל וניתוק כל המכשירים בלחיצה.'))),
        h('div', { class: 'trust-item' }, h('span', { class: 'trust-icon' }, icon('profile', 26)), h('h3', null, t('הנתונים שלכם נשארים שלכם')),
          h('p', null, t('המנהל רואה רק סיכומים סטטיסטיים, לא הערות ולא תמונות שבועיות. בכל פוסט בוחרים מי רואה, סטורי נעלם אחרי 24 שעות, ואפשר לייצא הכול בכל רגע.'))),
        h('div', { class: 'trust-item' }, h('span', { class: 'trust-icon' }, icon('feed', 26)), h('h3', null, t('קהילה בטוחה')),
          h('p', null, t('אימות מייל לכל חשבון חדש, דיווח על תוכן, חסימת משתמשים ותנאי שימוש ברורים. המסלול שלכם לא נחשף בסטוריז.'))),
        h('div', { class: 'trust-item' }, h('span', { class: 'trust-icon' }, icon('info', 26)), h('h3', null, t('נגיש לכולם')),
          h('p', null, t('תפריט נגישות, ניווט במקלדת ותמיכה בקוראי מסך, לפי התקן הישראלי ת"י 5568.'))),
      ),
    ),

    whatsNew(),

    quotes(),

    h('section', { class: 'faq', id: 'faq' },
      h('h2', null, t('שאלות נפוצות')),
      faq(t('כמה זה עולה?'), t('הליבה חינמית: סימון, טבלה, סטטיסטיקה, קהילה ואתגרים. Pro הוא מסלול בתשלום שבוחרים בו, ויש ניסיון חינם של 14 ימים בלי כרטיס אשראי. המחיר מופיע במסך המנוי.'), 'pro'),
      faq(t('מה חינם?'), t('כל הליבה חינמית, ולשימוש הבסיסי לא צריך מנוי.'), 'pro'),
      faq(t('איך מבטלים מנוי?'), t('בכל עת, מתוך הגדרות ← מנוי. הביטול נכנס לתוקף בסוף תקופת החיוב, ובתוך 14 ימים מהעסקה אפשר לבטל לפי החוק.'), 'pro'),
      faq(t('מי גובה את התשלום?'), t('Paddle. היא מטפלת בתשלום ובחשבוניות, ואנחנו לא רואים את פרטי הכרטיס.'), 'pro'),
      faq(t('צריך חברים כדי להתחיל?'), t('לא. הסימון, הטבלה והסטטיסטיקה עובדים לבד. אתגרים וקהילה הם בחירה, לא חובה.')),
      faq(t('מה אם פספסתי יום?'), t('כל יום בשבוע נפרד. פשוט ממשיכים מהיום הבא, בלי לבנות מחדש.')),
      faq(t('הנתונים שלי פרטיים?'), t('הנתונים נשמרים בגיליון Google פרטי של מנהל האפליקציה. באפליקציה המנהל רואה רק סיכומים סטטיסטיים, לא הערות, תמונות שבועיות או פרטים אישיים. אפשר לייצא את כל הנתונים בכל רגע.')),
      faq(t('צריך להוריד מחנות אפליקציות?'), t('לא. פותחים את האתר ובוחרים "התקנת האפליקציה". היא מופיעה במסך הבית כמו כל אפליקציה ועובדת גם בלי אינטרנט.')),
      faq(t('יש לי טבלה ישנה בקובץ Word. אפשר להעביר?'), t('כן. בהגדרות יש ייבוא מקובץ Word: השבועות, המשקל והסימונים נטענים עם תצוגה מקדימה לפני השמירה.')),
      faq(t('מי רואה את התמונות והסטוריז שלי?'), t('אתם בוחרים בכל פוסט: כל הקהילה או רק חברים. סטורי נעלם אחרי 24 שעות, ואפשר לחסום כל משתמש. התמונות נשמרות בתיקייה פרטית.')),
      faq(t('האם האפליקציה חושפת איפה אני רץ?'), t('לא. המסלול נשמר רק אצלכם. בסטורי של אימון מוצגת רק צורת המסלול, בלי מפה ובלי מיקום.')),
      faq(t('צריך Spotify Premium?'), t('לא. בלי Premium מקבלים נגן מוטמע של הפלייליסט. עם Premium אפשר גם לשלוט בניגון מתוך האפליקציה.')),
      faq(t('יש לי שעון חכם. זה עובד?'), t('כן, דרך Strava: מחברים פעם אחת, והאימונים מהשעון נכנסים עם המרחק, הזמן והמסלול.')),
      faq(t('איך עובדת ספירת הקלוריות?'), t('מצלמים את הצלחת, סורקים ברקוד של מוצר, מחפשים לפי שם או כותבים מה אכלתם. צילום וכתיבה הם הערכה של AI (3 ביום בבטא), ואפשר לתקן כמויות. ברקוד וחיפוש בחינם תמיד.')),
      faq(t('מה העוזר יודע ומה לא?'), t('העוזר מכיר את הנתונים שלך ואת האפליקציה, ונותן רעיונות לאימונים, ארוחות, שינה ומוטיבציה. הוא גם פונה ראשון: מברך על אימון ושיא ומזכיר מה חסר. הוא לא רופא ולא נותן ייעוץ רפואי.')),
    ),

    h('section', { class: 'final-cta' },
      h('h2', null, t('מתחילים את השבוע הראשון')),
      h('div', { class: 'hero-cta' }, signup(), h('button', { class: 'btn btn-lg', type: 'button', onclick: () => go('login') }, t('כניסה'))),
      installButton('btn btn-lg btn-ghost'),
    ),

    h('footer', { class: 'landing-foot' },
      h('div', null, lang === 'he' ? `Konjo · משמעת אישית · v${APP_VERSION}` : `Konjo · v${APP_VERSION}`),
      h('nav', { class: 'foot-links', 'aria-label': t('מידע משפטי') },
        h('a', { href: '#story' }, t('הסיפור שלנו')), ' · ', h('a', { href: '#accessibility' }, t('הצהרת נגישות')), ' · ', h('a', { href: '#privacy' }, t('מדיניות פרטיות')), ' · ', h('a', { href: '#terms' }, t('תנאי שימוש')), ' · ', h('a', { href: '#copyright' }, t('זכויות יוצרים'))),
      h('div', { class: 'foot-mail' }, t('צור קשר: '), h('a', { href: 'mailto:' + SUPPORT_EMAIL, dir: 'ltr' }, SUPPORT_EMAIL)),
      h('div', { class: 'credit' }, t('פותח על ידי'), ' ', h('strong', null, 'AZ Creative')),
    ),
    sticky,
  );
  root.replaceChildren(page);
  const reveal = landingMotion(page);
  // Pricing renders only when the server reports Pro as enabled (public siteConfig); otherwise it stays hidden.
  if (hasBackend()) {
    call<{ config: ProInfo }>('siteConfig').then(({ config }) => {
      if (config?.proEnabled !== true || !page.isConnected) return;
      // FAQ items and hero points tagged 'pro' / 'free' (T56)
      page.querySelectorAll<HTMLElement>('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== 'pro'; });
      const sec = pricingSection(go, config.prices ?? FALLBACK_PRICES);
      page.querySelector('.quote')?.before(sec);
      reveal?.(sec);
    }).catch(() => { /* offline or no Pro: no pricing section */ });
  }
  // Mobile: a sign-up bar appears once the hero buttons scroll away.
  const heroCta = page.querySelector('.hero-cta');
  if (heroCta && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => (sticky.hidden = e.isIntersecting || !document.body.contains(page))).observe(heroCta);
  }
}

/**
 * Landing motion: scroll-reveal with stagger, count-up numbers, hero aurora and gentle phone parallax.
 * Everything is skipped under prefers-reduced-motion / .a11y-motion (no class is added, so the page is static).
 * Only opacity and transforms animate (no layout shift), and the hero is never hidden.
 */
function landingMotion(page: HTMLElement): ((section: HTMLElement) => void) | undefined {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion');
  if (reduce || !('IntersectionObserver' in window)) return undefined;
  page.classList.add('landing-motion');

  // Scroll-reveal: groups of siblings get a stagger index.
  const groups: [string, string][] = [
    ['.origin', ':scope'], ['.steps', 'h2, .step-list li'], ['.features', 'h2, :scope > .feature-grid > .feature, .more-features'], ['.levels-band', ':scope > div, .level-ladder li'],
    ['.shots', 'h2, .demo-wrap, .shots-row'], ['.install-guide', 'h2, .install-col'], ['.trust', 'h2, .trust-item'], ['.quote', ':scope'], ['.faq', 'h2, .faq-item'], ['.final-cta', ':scope > *'],
  ];
  const targets: HTMLElement[] = [];
  for (const [sec, sel] of groups) {
    const root = page.querySelector<HTMLElement>(sec);
    if (!root) continue;
    const list = sel === ':scope' ? [root] : [...root.querySelectorAll<HTMLElement>(sel)];
    list.forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--rv-i', String(Math.min(i, 6))); targets.push(el); });
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      io.unobserve(el);
      el.classList.add('rv-in');
      // After the entrance, drop the classes so hover transforms work normally.
      el.addEventListener('animationend', () => el.classList.remove('rv', 'rv-in'), { once: true });
      if (el.matches('.level-ladder li')) { const b = el.querySelector<HTMLElement>('b[data-count]'); if (b) countUp(b, Number(b.dataset.count), 900); }
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  targets.forEach((el) => io.observe(el));
  // A section added later (the pricing block, once the server says Pro is on) joins the same reveal.
  const reveal = (section: HTMLElement) => {
    [...section.querySelectorAll<HTMLElement>('h2, .price-toggle, .price-card')].forEach((el, i) => { el.classList.add('rv'); el.style.setProperty('--rv-i', String(Math.min(i, 6))); io.observe(el); });
  };

  // Hero: count the coin pill up once, pause the aurora when the hero is off screen, parallax the phone.
  const coin = page.querySelector<HTMLElement>('.coin-num');
  if (coin) countUp(coin, Number(coin.textContent) || 0, 1100);
  const band = page.querySelector<HTMLElement>('.hero-band');
  const visual = page.querySelector<HTMLElement>('.hero-visual');
  let heroVisible = true;
  if (band) new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; band.classList.toggle('hb-paused', !e.isIntersecting); }).observe(band);
  if (visual) {
    let ticking = false;
    const update = () => { ticking = false; if (!heroVisible || !visual.isConnected) return; visual.style.setProperty('--py', Math.min(40, Math.max(0, window.scrollY * 0.08)).toFixed(1) + 'px'); };
    const onScroll = () => {
      if (!visual.isConnected) { removeEventListener('scroll', onScroll); return; }
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };
    addEventListener('scroll', onScroll, { passive: true });
  }
  return reveal;
}
