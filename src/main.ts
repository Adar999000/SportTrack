import { advancedStatsCard, reportLinkCard } from './ui/proFeatures';
import { initNeedPro, monthlyReportTeaser } from './ui/upsell';
import { initSurveyQueue } from './survey';
import './styles.css';
document.querySelectorAll<HTMLLinkElement>('link[data-font-swap]').forEach((l) => { l.media = 'all'; });
import { registerSW } from 'virtual:pwa-register';
import { IS_DEMO } from './env';
import { clearDemo, isDemoActive, seedDemoIfEmpty } from './demo';
import { call, hasBackend } from './api';
import { sundayOf, todayISO } from './dates';
import { checkReminders } from './reminders';
import { currentUser, endSession, isAdmin, loadSession, onSession, refreshUser } from './session';
import { allWeeks, dirtyCount, flush, getSettings, loadStore, setDayCompleteHandler, setLockedHandler, setOwner, subscribe, weeksOwner } from './store';
import { getSyncState, onSync, resetPullCursor, scheduleSync, syncNow } from './sync';
import { renderAuth } from './ui/authView';
import { h, openSheet, toast } from './ui/dom';
import { icon, logo } from './ui/icons';
import { applyDocumentLang, isRTL, t, tr, setGender } from './i18n';
import { APP_VERSION } from './version';
import { updateSettings } from './store';
import { renderHistory } from './ui/historyView';
import { renderProfile, renderProfileForm } from './ui/profileView';
import { HASH, navigate, parseRoute, type Route } from './ui/router';
import { renderStats } from './ui/statsView';
import { renderWeek } from './ui/weekView';
import { avatar } from './ui/avatar';
import { renderTracker } from './ui/trackerView';
import { progressBento } from './ui/bento';
import { dirtyDocCount, loadDocs, setDocsOwner } from './docs';
import { initAnalytics, track } from './analytics';
import { markNudgesRead } from './nudges';
import { initPeeks } from './ui/peek';
import { renderLanding } from './ui/landingView';
import { initInstall } from './install';
import { applyA11y } from './a11y';
import { mountA11yWidget } from './ui/a11yWidget';
import { levelBadge } from './ui/levelBadge';
import { needsConsent, renderConsentGate } from './ui/consentGate';
import { mountFloatingChat } from './ui/floatingChat';
import { maybeStartTour } from './ui/tour';
import { BADGES, getRewards, levelLabel, loadCachedRewards, onRewards, owns, refreshRewards } from './rewards';
import { celebrate } from './ui/celebrate';
import { refreshMascots } from './ui/mascot';
import { renderGoals } from './ui/goalsView';
import { handleSpotifyRedirect } from './music';
import { initOutbox } from './outbox';
import { initErrorReporting } from './errorReport';
setLockedHandler((whole) => toast(whole ? t('השבוע נעול. אפשר לשחרר אותו מתחת לטבלה.') : t('היום נעול. לחיצה על היום בטבלה פותחת אותו לשחרור.')));
setDayCompleteHandler(() => {
  track('day:full');
  const today = todayISO();
  const w = allWeeks().find((x) => x.sundayDate === sundayOf(today));
  if (new Date().getDay() === 6 && w) {
    const full = w.days.filter((d) => (d.breakfast || d.text?.breakfast) && (d.lunch || d.text?.lunch) && (d.dinner || d.text?.dinner) && d.sport.status).length;
    const wo = w.days.filter((d) => d.sport.status === 'V' && d.sport.countsAsWorkout).length;
    celebrate('week', t('השבוע נסגר'), tr`${full} ימים מלאים · ${wo} אימונים`);
  } else celebrate('day', t('היום סגור'), t('כל המשימות של היום סומנו'));
});

interface Tab { names: Route['name'][]; hash: string; label: string; icon: string }

function tabs(): Tab[] {
  const today: Tab = { names: ['week', 'tracker', 'food'], hash: HASH.week(), label: t('היום'), icon: 'week' };
  const progress: Tab = { names: ['stats', 'history', 'workout', 'gym', 'report'], hash: HASH.stats, label: t('התקדמות'), icon: 'stats' };
  if (!hasBackend()) return [today, progress, { names: ['settings'], hash: HASH.settings, label: t('הגדרות'), icon: 'settings' }];
  return [today, progress, { names: ['profile', 'settings', 'chat', 'rewards', 'share', 'feed', 'admin', 'adminUser', 'plans', 'pro'], hash: HASH.profile, label: t('אני'), icon: 'profile' }];
}

const main = h('main', { id: 'main', class: 'content' });
/** Top-left mark: the user's profile picture once signed in (opens the Me screen), else the app logo. */
const brandMark = h('span', { class: 'brand-mark' });
let brandKey = '';
function drawBrand() {
  const u = currentUser();
  const frame = getRewards()?.frame ?? '';
  const key = u ? `${u.userId}|${u.photoId ?? ''}|${u.name}|${frame}` : 'logo';
  if (key === brandKey) return;
  brandKey = key;
  brandMark.replaceChildren(u && hasBackend() ? accountMenu(u, frame) : '');
}

/** Profile picture with an online dot; tapping opens a small account menu. */
function accountMenu(u: NonNullable<ReturnType<typeof currentUser>>, frame: string): HTMLElement {
  const btn = h('button', { class: 'brand-avatar', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': tr`תפריט החשבון של ${u.name}` },
    avatar(u.name, u.photoId, 36, frame), h('span', { class: 'online-dot', 'aria-hidden': 'true' }));
  const item = (label: string, href: string, ic: string) => h('a', { class: 'acct-item', role: 'menuitem', href, onclick: () => close() }, icon(ic, 18), h('span', null, label));
  const menu = h('div', { class: 'acct-menu', role: 'menu', hidden: true },
    h('div', { class: 'acct-head' }, h('strong', null, u.name), h('span', { class: 'muted small' }, u.email || '')),
    item(t('הפרופיל שלי'), HASH.profile, 'profile'),
    item(t('מטבעות ויהלומים'), HASH.rewards, 'coin'),
    item(t('אימוני כוח'), HASH.gym(), 'trophy'),
    item(t('קלוריות'), HASH.food(), 'camera'),
    item(t('הגדרות'), HASH.settings, 'settings'),
    isAdmin() ? item(t('לוח מנהל'), HASH.admin, 'admin') : '',
    h('button', { class: 'acct-item acct-out', role: 'menuitem', type: 'button', onclick: () => { close(); endSession(); } }, icon('close', 18), h('span', null, t('יציאה'))));
  const wrap = h('div', { class: 'acct' }, btn, menu);
  const onDoc = (e: Event) => { if (!wrap.contains(e.target as Node)) close(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); btn.focus(); } };
  function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', onDoc, true); document.removeEventListener('keydown', onKey); }
  btn.onclick = () => {
    if (!menu.hidden) return close();
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    document.addEventListener('click', onDoc, true); document.addEventListener('keydown', onKey);
    (menu.querySelector('.acct-item') as HTMLElement | null)?.focus();
  };
  return wrap;
}
/** A back link to the Me screen on pages opened from it. */
const crumb = h('div', { class: 'crumb', hidden: true });
const nav = h('nav', { class: 'tabbar', 'aria-label': t('ניווט ראשי') });
const syncBadge = h('span', { class: 'sync-badge', 'aria-live': 'polite' });
const coinChip = h('a', { class: 'coin-chip', href: HASH.rewards, hidden: true });
function drawCoinChip() {
  const r = getRewards();
  coinChip.hidden = !(hasBackend() && currentUser() && r);
  if (!r) return;
  const dia = r.diamonds?.balance ?? 0;
  coinChip.replaceChildren(h('span', { class: 'coin', 'aria-hidden': 'true' }), r.balance.toLocaleString('en-US'),
    h('span', { class: 'chip-sep', 'aria-hidden': 'true' }, '·'), h('span', { class: 'gem-ico', 'aria-hidden': 'true' }), String(dia),
    h('span', { class: 'muted' }, ' · ', levelBadge(r.level.n, 'sm'), ' ' + t('רמה') + ' ' + r.level.n));
  coinChip.setAttribute('aria-label', t('{c} מטבעות, {d} יהלומים, רמה {n}', { c: r.balance, d: dia, n: r.level.n }));
}

function isDark(): boolean {
  const th = getSettings().theme;
  return th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
}
const themeBtn = h('button', { 'data-track': 'theme:toggle',
  class: 'icon-btn theme-btn', type: 'button',
  onclick: () => updateSettings({ theme: isDark() ? 'light' : 'dark' }),
});
function drawThemeBtn() {
  const dark = isDark();
  themeBtn.replaceChildren(icon(dark ? 'sun' : 'moon', 20));
  themeBtn.setAttribute('aria-label', dark ? t('מעבר למצב בהיר') : t('מעבר למצב כהה'));
  themeBtn.title = themeBtn.getAttribute('aria-label')!;
}
let lastRoute = '';
let floating: { refresh: () => void } | null = null;

function applyTheme() {
  const { theme: th, accent } = getSettings();
  const root = document.documentElement;
  if (th === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', th);
  if (!accent || accent === 'green') root.removeAttribute('data-accent');
  else root.setAttribute('data-accent', accent);
  const bg = getSettings().bgTheme;
  if (bg) root.setAttribute('data-bg', bg); else root.removeAttribute('data-bg');
  const skin = getSettings().skin;
  if (skin && owns('skin:' + skin)) root.setAttribute('data-skin', skin); else root.removeAttribute('data-skin');
  const brand = getComputedStyle(root).getPropertyValue('--brand').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (!(m as HTMLMetaElement).media.includes('dark')) m.setAttribute('content', brand || '#2f6f5e');
  });
}

function drawSyncBadge() {
  if (!hasBackend() || !currentUser()) return void (syncBadge.textContent = '');
  const { state } = getSyncState();
  const pending = dirtyCount() + dirtyDocCount();
  syncBadge.textContent =
    state === 'syncing' ? t('מסתנכרן…')
      : state === 'offline' ? t('לא מחובר') + (pending ? ' · ' + tr`${pending} ממתינים` : '')
      : state === 'error' ? t('שגיאת סנכרון')
      : pending ? tr`${pending} ממתינים לסנכרון` : '';
  syncBadge.dataset.state = state;
}

function render() {
  setGender(currentUser()?.profile?.gender);
  drawBrand();
  queueMicrotask(() => { floating?.refresh(); maybeStartTour(); });
  applyTheme();
  refreshMascots();
  drawThemeBtn();
  drawSyncBadge();
  const route = parseRoute(location.hash);

  const key = location.hash;
  if (route.name === 'accessibility' || route.name === 'privacy' || route.name === 'terms' || route.name === 'copyright') {
    nav.hidden = !currentUser();
    document.body.classList.remove('is-landing');
    if (key !== lastRoute) { legal(route.name, main); window.scrollTo(0, 0); lastRoute = key; }
    return;
  }
  if (route.name === 'story') {
    nav.hidden = !currentUser();
    document.body.classList.remove('is-landing');
    if (key !== lastRoute) { import('./ui/storyPage').then((m) => m.renderStory(main, !!currentUser())); window.scrollTo(0, 0); lastRoute = key; }
    return;
  }
  if (route.name === 'about') {
    // the landing page, also for people who are signed in (a link to share or to show someone)
    nav.hidden = true;
    document.body.classList.add('is-landing');
    if (key !== lastRoute || !main.querySelector('.landing')) { renderLanding(main, (to) => (location.hash = currentUser() ? HASH.week() : to === 'login' ? HASH.login : HASH.signup)); window.scrollTo(0, 0); lastRoute = key; }
    return;
  }
  if (hasBackend() && !currentUser()) {
    nav.hidden = true;
    const landing = route.name !== 'join' && route.name !== 'login' && route.name !== 'signup';
    document.body.classList.toggle('is-landing', landing);
    if (route.name === 'join') { if (!main.querySelector('#reg-invite')) renderAuth(main, 'register', route.code); }
    else if (route.name === 'signup') { if (!main.querySelector('#reg-name')) renderAuth(main, 'register'); }
    else if (route.name === 'login') { if (!main.querySelector('#auth-email') || main.querySelector('#reg-name')) renderAuth(main, 'login'); }
    else if (!main.querySelector('.landing')) renderLanding(main, (to) => (location.hash = to === 'login' ? HASH.login : HASH.signup));
    if (key !== lastRoute) { window.scrollTo(0, 0); lastRoute = key; }
    return;
  }
  document.body.classList.remove('is-landing');
  if (route.name === 'join') { location.hash = HASH.share; return; }
  if (route.name === 'login' || route.name === 'signup') { location.hash = HASH.week(); return; }
  if (hasBackend() && needsConsent()) {
    nav.hidden = true;
    if (!main.querySelector('.consent-gate')) renderConsentGate(main);
    lastRoute = '';
    return;
  }
  if (hasBackend() && !currentUser()!.profile?.completed) {
    nav.hidden = true;
    if (!main.querySelector('form')) renderProfileForm(main, true);
    return;
  }
  // Keep in-progress forms (chat, profile edit) from being wiped by background updates.
  if (key === lastRoute && (route.name === 'chat' || (route.name === 'profile' && route.edit) || route.name === 'adminUser' || route.name === 'admin' || route.name === 'rewards' || route.name === 'share' || route.name === 'feed' || route.name === 'workout' || route.name === 'gym' || route.name === 'food' || route.name === 'music' || route.name === 'goals' || route.name === 'plans' || route.name === 'pro' || route.name === 'report')) return;

  nav.hidden = false;
  nav.replaceChildren(
    h('div', { class: 'nav-brand' }, logo(34), h('span', { lang: 'en', dir: 'ltr' }, 'Konjo')),
    ...tabs().map((tab) =>
      h('a', { href: tab.hash, class: 'tab', 'aria-current': tab.names.includes(route.name) ? 'page' : undefined },
        h('span', { class: 'tab-icon' }, icon(tab.icon)), h('span', null, t(tab.label))),
    ),
    h('div', { class: 'nav-version' }, `v${APP_VERSION} · `, h('span', { class: 'beta-tag' }, t('בטא'))),
  );
  nav.style.setProperty('--tabs', String(tabs().length));

  const fromMe = hasBackend() && ['settings', 'rewards', 'share', 'feed', 'chat', 'admin', 'music', 'goals', 'plans', 'pro'].includes(route.name) && !(route.name === 'chat' && route.scope !== 'me');
  crumb.hidden = !fromMe;
  if (fromMe) crumb.replaceChildren(h('a', { class: 'link-btn', href: HASH.profile }, (isRTL ? '→ ' : '← ') + t('אני')));
  switch (route.name) {
    case 'week': renderWeek(main, route.sunday ?? sundayOf(todayISO())); break;
    case 'history':
    case 'stats': {
      const a = h('div', { class: 'stack' }), b = h('div', { class: 'stack' });
      renderStats(a); renderHistory(b);
      const gym = h('div', { hidden: true }), runs = h('div', { hidden: true });
      main.replaceChildren(a, monthlyReportTeaser(), reportLinkCard(), progressBento(), advancedStatsCard(), gym, runs, b);
      // the gym and run cards come with their (lazy) screens
      void import('./ui/strengthView').then((m) => gym.replaceWith(m.strengthCard()));
      void import('./ui/workoutView').then((m) => runs.replaceWith(m.workoutsCard()));
      break;
    }
    case 'settings': renderSettings(main); break;
    case 'profile':
      if (!hasBackend()) renderSettings(main);
      else if (route.edit) renderProfileForm(main, false);
      else renderProfile(main);
      break;
    case 'admin': isAdmin() ? renderAdmin(main) : renderWeek(main, sundayOf(todayISO())); break;
    case 'adminUser': isAdmin() ? renderAdminUser(main, route.userId) : renderWeek(main, sundayOf(todayISO())); break;
    case 'chat':
      if (!hasBackend()) renderWeek(main, sundayOf(todayISO()));
      else { renderChat(main, route.scope, route.userId); if (route.scope === 'me') markNudgesRead(); }
      break;
    case 'rewards': hasBackend() ? renderRewards(main) : renderWeek(main, sundayOf(todayISO())); break;
    case 'share': hasBackend() ? renderShare(main) : renderWeek(main, sundayOf(todayISO())); break;
    case 'tracker': renderTracker(main, route.id, route.sunday); break;
    case 'workout': renderWorkout(main, route.id); break;
    case 'gym': renderStrength(main, route.id); break;
    case 'food': renderFood(main, route.date); break;
    case 'music': renderMusic(main); break;
    case 'goals': renderGoals(main); break;
    case 'plans': renderPlans(main); break;
    case 'pro': hasBackend() ? renderPro(main) : renderWeek(main, sundayOf(todayISO())); break;
    case 'report': hasBackend() ? renderReport(main, route.month) : renderWeek(main, sundayOf(todayISO())); break;
    case 'feed': hasBackend() ? renderFeed(main, route.tab ?? 'posts') : renderWeek(main, sundayOf(todayISO())); break;
    case 'duel':
      call('joinDuel', { code: route.code }).then(() => { toast(t('הצטרפת לאתגר! בהצלחה 💪')); track('duel:join-link'); }).catch((e) => toast(e.message)).finally(() => navigate(HASH.duels));
      break;
  }
  if (key !== lastRoute) {
    track('screen:' + route.name);
    window.scrollTo(0, 0);
    const ti = tabIndex(route.name);
    if (lastRoute) pageTransition(lastTab >= 0 && ti >= 0 && ti !== lastTab ? (ti > lastTab ? 1 : -1) : 0);
    lastTab = ti;
    lastRoute = key;
  }
}

let lastTab = -1;

/** Screens that most visits never open load on demand, so the app starts faster. */
/** Renders a lazily loaded screen, unless the user has moved on by the time it arrives. */
function lazy<M>(mod: Promise<M>, run: (x: M) => void): void {
  const at = location.hash;
  void mod.then((x) => { if (location.hash === at) run(x); });
}
const renderChat = (m: HTMLElement, scope: any, id?: string) => lazy(import('./ui/chatView'), (x) => x.renderChat(m, scope, id));
const renderWorkout = (m: HTMLElement, id?: string) => lazy(import('./ui/workoutView'), (x) => x.renderWorkout(m, id));
const renderStrength = (m: HTMLElement, id?: string) => lazy(import('./ui/strengthView'), (x) => x.renderStrength(m, id));
const renderFood = (m: HTMLElement, date?: string) => lazy(import('./ui/foodView'), (x) => x.renderFood(m, date));
const renderFeed = (m: HTMLElement, tab: any) => lazy(import('./ui/feedView'), (x) => x.renderFeed(m, tab));
const renderMusic = (m: HTMLElement) => lazy(import('./ui/musicView'), (x) => x.renderMusic(m));
const legal = (name: string, m: HTMLElement) => lazy(import('./ui/legalPages'), (x) =>
  (name === 'accessibility' ? x.renderAccessibility : name === 'terms' ? x.renderTerms : name === 'copyright' ? x.renderCopyright : x.renderPrivacy)(m));
const renderAdmin = (m: HTMLElement) => lazy(import('./ui/adminView'), (x) => x.renderAdmin(m));
const renderAdminUser = (m: HTMLElement, id: string) => lazy(import('./ui/adminView'), (x) => x.renderAdminUser(m, id));
const renderSettings = (m: HTMLElement) => lazy(import('./ui/settingsView'), (x) => x.renderSettings(m));
const renderRewards = (m: HTMLElement) => lazy(import('./ui/rewardsView'), (x) => x.renderRewards(m));
const renderShare = (m: HTMLElement) => lazy(import('./ui/shareView'), (x) => x.renderShare(m));
const renderPlans = (m: HTMLElement) => lazy(import('./ui/plansView'), (x) => x.renderPlans(m));
const renderPro = (m: HTMLElement) => lazy(import('./ui/proView'), (x) => x.renderPro(m));
const renderReport = (m: HTMLElement, month?: string) => lazy(import('./ui/reportView'), (x) => x.renderReport(m, month));

/** Level up or a new badge since the last time we looked: celebrate it once. */
function checkMilestones() {
  const r = getRewards();
  const u = currentUser();
  if (!r || !u) return;
  const key = 'milestones:' + u.userId;
  let prev: { level: number; badges: Record<string, number> } | null = null;
  try { prev = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* ignore */ }
  try { localStorage.setItem(key, JSON.stringify({ level: r.level.n, badges: r.badges })); } catch { /* ignore */ }
  if (!prev) return; // first look: just remember
  if (r.level.n > prev.level) { celebrate('level', tr`עלית לרמה ${r.level.n}`, levelLabel(r.level.name), { num: r.level.n }); return; }
  const id = Object.keys(r.badges).find((b) => (r.badges[b] ?? 0) > (prev!.badges[b] ?? 0));
  if (id && BADGES[id]) celebrate('badge', t('תג חדש'), t(BADGES[id].name), { icon: BADGES[id].icon });
}
const tabIndex = (name: Route['name']) => tabs().findIndex((tb) => tb.names.includes(name));
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion');

/** Slide between tabs (in the direction of the tab bar), fade for other page changes. */
function pageTransition(dir: number) {
  if (reducedMotion() || !main.animate) return;
  const x = swipeEnter ? -swipeEnter * innerWidth * 0.5 * -1 : dir * (isRTL ? -28 : 28);
  swipeEnter = 0;
  main.animate([{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: 'none' }], { duration: dir ? 260 : 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
  // cards rise in one after another
  main.classList.remove('stagger'); void main.offsetWidth; main.classList.add('stagger');
  setTimeout(() => main.classList.remove('stagger'), 900);
}

/** Phones: drag the page sideways (outside tables/scrollers) to move between tabs; it follows the finger. */
let swipeEnter = 0;
function initSwipeTabs() {
  let sx = 0, sy = 0, st = 0, ok = false, dragging = false, dx = 0;
  const SKIP = '.week-card, .table-wrap, .table-scroll, .shop-tabs, .tracker-bar, .chart-box, .wo-map, .seg, .chips, input, textarea, select, .sheet, .fab-panel, .tour-tip';
  const target = () => {
    const list = tabs();
    const cur = tabIndex(parseRoute(location.hash).name);
    if (cur < 0) return null;
    // the tab bar runs right-to-left in Hebrew: dragging toward the right reveals the next tab
    const next = cur + ((dx > 0) === isRTL ? 1 : -1);
    return next >= 0 && next < list.length ? list[next] : null;
  };
  main.addEventListener('touchstart', (e) => {
    const t0 = e.touches[0];
    ok = e.touches.length === 1 && !nav.hidden && !(e.target as HTMLElement).closest(SKIP);
    sx = t0.clientX; sy = t0.clientY; st = Date.now(); dragging = false; dx = 0;
  }, { passive: true });
  main.addEventListener('touchmove', (e) => {
    if (!ok) return;
    const t1 = e.touches[0];
    dx = t1.clientX - sx;
    const dy = t1.clientY - sy;
    if (!dragging) {
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx)) { ok = false; return; } // vertical scroll
      if (Math.abs(dx) < 12) return;
      dragging = true;
      main.style.transition = 'none';
    }
    if (reducedMotion()) return;
    const resist = target() ? 1 : 0.25; // no tab that way: a little rubber band
    main.style.transform = `translateX(${dx * resist}px)`;
    main.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / innerWidth * 0.6));
  }, { passive: true });
  main.addEventListener('touchend', () => {
    if (!ok || !dragging) return;
    const fast = Math.abs(dx) > 50 && Date.now() - st < 300;
    const go = (Math.abs(dx) > innerWidth * 0.28 || fast) ? target() : null;
    main.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1), opacity .2s';
    if (go && !reducedMotion()) {
      main.style.transform = `translateX(${Math.sign(dx) * innerWidth}px)`;
      main.style.opacity = '0';
      navigator.vibrate?.(8);
      setTimeout(() => {
        main.style.transition = 'none'; main.style.transform = ''; main.style.opacity = '';
        swipeEnter = -Math.sign(dx);
        navigate(go.hash);
      }, 190);
    } else {
      main.style.transform = ''; main.style.opacity = '';
      if (go) navigate(go.hash);
      setTimeout(() => { main.style.transition = ''; }, 220);
    }
  }, { passive: true });
}

/** After login: decide what happens to data already on this device. */
async function adoptLocalData(): Promise<void> {
  const user = currentUser();
  if (!user) return;
  const owner = weeksOwner();
  if (owner === user.userId) return;
  const local = allWeeks().length;
  if (owner || !local) {
    // another user's data, or nothing local: start clean from the server
    setOwner(user.userId, false);
    setDocsOwner(user.userId, false);
    await resetPullCursor(user.userId);
    return;
  }
  await new Promise<void>((resolve) => {
    const done = (keep: boolean) => {
      setOwner(user.userId, keep);
      setDocsOwner(user.userId, keep);
      close();
      resolve();
    };
    const body = h('div', { class: 'stack' },
      h('p', null, tr`במכשיר שמורים ${local} שבועות מלפני ההתחברות. להוסיף אותם לחשבון שלך?`),
      h('button', { class: 'btn btn-primary', onclick: () => done(true) }, tr`כן, העלה ${local} שבועות`),
      h('button', { class: 'btn', onclick: () => done(false) }, t('לא, התחל מהנתונים שבחשבון')),
    );
    const close = openSheet('נתונים במכשיר', body);
  });
  await resetPullCursor(user.userId);
}

async function onLogin() {
  await loadCachedRewards();
  await adoptLocalData();
  await syncNow();
  refreshRewards();
}

async function boot() {
  applyDocumentLang();
  applyA11y();
  initInstall();
  const app = document.getElementById('app')!;
  const demoBar = h('div', { class: 'demo-bar', hidden: true },
    h('span', null, t('אלה נתוני דוגמה. ייבוא קובץ Word בהגדרות יחליף אותם.')),
    h('button', { class: 'link-btn', type: 'button', onclick: () => clearDemo() }, t('נקה')),
  );
  app.replaceChildren(
    h('a', { class: 'skip-link', href: '#main', onclick: (e: Event) => { e.preventDefault(); main.setAttribute('tabindex', '-1'); main.focus(); } }, t('דלג לתוכן הראשי')),
    h('header', { class: 'topbar' },
      h('h1', null, logo(26), h('span', { lang: 'en', dir: 'ltr' }, 'Konjo')),
      h('div', { class: 'topbar-end' }, syncBadge, h('div', { class: 'me-chip' }, brandMark, coinChip), themeBtn),
    ),
    demoBar,
    crumb,
    main,
    nav,
  );
  initAnalytics();
  initSwipeTabs();
  initPeeks();
  initOutbox();
  initSurveyQueue();
  initNeedPro();
  initErrorReporting();
  addEventListener('need-verify', () => { if (parseRoute(location.hash).name !== 'profile') setTimeout(() => navigate(HASH.profile), 1200); });
  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 4), { passive: true });
  await loadStore();
  await loadDocs();
  await loadSession();
  floating = mountFloatingChat();
  mountA11yWidget();
  handleSpotifyRedirect().then((done) => { if (done) { toast(t('Spotify מחובר 🎵')); render(); } }).catch((e) => toast(e.message));
  if (IS_DEMO) {
    await seedDemoIfEmpty();
    const sync = () => (demoBar.hidden = !isDemoActive());
    sync();
    subscribe(sync);
  }
  render();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawThemeBtn);
  try {
    const seen = localStorage.getItem('mishmaat-version');
    if (seen && seen !== APP_VERSION) setTimeout(() => toast(t('עודכן לגרסה {v}. מה חדש: הגדרות ← גרסה', { v: APP_VERSION })), 800);
    localStorage.setItem('mishmaat-version', APP_VERSION);
  } catch { /* ignore */ }
  subscribe(() => {
    render();
    if (dirtyCount() || dirtyDocCount()) scheduleSync();
  });
  onSync(() => {
    drawSyncBadge();
    if (getSyncState().state === 'idle' && currentUser()) refreshRewards();
  });
  onRewards(() => { drawCoinChip(); drawBrand(); checkMilestones(); applyTheme(); });
  let wasLoggedIn = !!currentUser();
  onSession(() => {
    const now = !!currentUser();
    main.replaceChildren();
    lastRoute = '';
    if (now && !wasLoggedIn) onLogin();
    if (!now && wasLoggedIn) location.hash = '';
    wasLoggedIn = now;
    render();
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('online', () => syncNow());
  let day = todayISO();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
    else {
      if (todayISO() !== day) { day = todayISO(); render(); }
      checkReminders();
      syncNow();
    }
  });
  window.addEventListener('pagehide', () => flush());
  if (!IS_DEMO && 'serviceWorker' in navigator && import.meta.env.PROD) {
    // A new version took over: reload once so people see it now, unless they are typing.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const typing = document.activeElement?.matches('input, textarea, select, [contenteditable]');
      if (!hadController || typing) return;
      try { if (sessionStorage.getItem('sw-reloaded') === APP_VERSION) return; sessionStorage.setItem('sw-reloaded', APP_VERSION); } catch { /* */ }
      location.reload();
    });
    let reg: ServiceWorkerRegistration | undefined;
    registerSW({ immediate: true, onRegisteredSW: (_url, r) => { reg = r; } });
    // Keep the installed app (phone) on the same version as the website: check on every return to the app
    // and every 30 minutes; if the site is newer, update the service worker, and if that does not take over
    // within 20 s (some phones), clear the caches and reload once.
    const syncVersion = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(import.meta.env.BASE_URL + 'version.json?t=' + Date.now(), { cache: 'no-store' });
        if (!r.ok) return;
        const { version } = await r.json();
        if (!version || version === APP_VERSION) return;
        await reg?.update().catch(() => {});
        setTimeout(async () => {
          const typing = document.activeElement?.matches('input, textarea, select, [contenteditable]');
          if (typing) return;
          try { if (sessionStorage.getItem('v-forced') === version) return; sessionStorage.setItem('v-forced', version); } catch { /* */ }
          try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* */ }
          await reg?.unregister().catch(() => {});
          location.reload();
        }, 20000);
      } catch { /* offline */ }
    };
    document.addEventListener('visibilitychange', () => void syncVersion());
    setInterval(() => void syncVersion(), 30 * 60 * 1000);
    setTimeout(() => void syncVersion(), 4000);
  }
  checkReminders();
  if (currentUser()) {
    refreshUser();
    onLogin();
  }
}

boot();
