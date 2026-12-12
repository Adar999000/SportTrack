import { getSettings } from '../store';
import { call, hasBackend } from '../api';
import { currentUser, isAdmin } from '../session';
import type * as ChatPanel from './chatPanel';
import { contactForm } from './contact';
import { h } from './dom';
import { showNewKudos } from './kudosSheet';
import { showNudges } from './partnerCard';
import { aiMark, icon } from './icons';
import { mascot } from './mascot';
import { setMood, startMascotLife } from './mascotMood';
import { t, tr } from '../i18n';
import { checkNudges, markNudgesRead, nudgeUnread, onNudgeUnread } from '../nudges';

/** Floating assistant button on every signed-in screen: AI chat + messages to the admin. */
let openPanel: (tab?: 'ai' | 'support') => void = () => {};
/** Open the assistant / contact-the-admin panel from anywhere (e.g. the Me screen). */
export const openAssistant = (tab?: 'ai' | 'support') => openPanel(tab);

export function mountFloatingChat(): { refresh: () => void } {
  const badge = h('span', { class: 'fab-badge', hidden: true });
  const fab = h('button', { class: 'fab', type: 'button', 'data-track': 'fab:open', 'aria-label': t('עוזר AI ופנייה למנהל'), title: t('עוזר AI') }, mascot(50, 'fab-mascot'), h('span', { class: 'fab-ring', 'aria-hidden': 'true' }), badge);
  const panel = h('div', { class: 'fab-panel', role: 'dialog', 'aria-label': t('עוזר AI'), hidden: true });
  document.body.append(fab, panel);

  let tab: 'ai' | 'support' = 'ai';
  let unread = 0;
  let lastCheck = 0;
  let aiEl: HTMLElement | null = null;
  let aiOwner = '';
  let lastN = 0;
  const drawBadge = () => { const n = unread + nudgeUnread(); if (n > lastN) { fab.classList.remove('fab-bump'); void fab.offsetWidth; fab.classList.add('fab-bump'); setTimeout(() => fab.classList.remove('fab-bump'), 1000); } lastN = n; badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n); badge.setAttribute('aria-label', tr`${n} הודעות שלא נקראו`); };
  const setUnread = (n: number) => { unread = n; drawBadge(); };
  onNudgeUnread(() => { drawBadge(); refresh(); });

  let cp: typeof ChatPanel | null = null;
  function draw() {
    const guest = !currentUser();
    if (tab === 'ai' && !guest && !panel.hidden) markNudgesRead();
    const tabs = h('div', { class: 'seg fab-tabs', role: 'group', 'aria-label': t('עוזר AI') },
      h('button', { type: 'button', 'aria-pressed': String(tab === 'ai'), onclick: () => { tab = 'ai'; draw(); } }, aiMark(14), ' ', guest ? t('שאלות') : t('עוזר AI'), !guest && nudgeUnread() ? h('span', { class: 'fab-badge inline' }, String(nudgeUnread())) : ''),
      h('button', { type: 'button', 'aria-pressed': String(tab === 'support'), onclick: () => { tab = 'support'; draw(); } },
        icon('info', 14), ' ', t('פנייה למנהל'), unread ? h('span', { class: 'fab-badge inline' }, String(unread)) : ''),
    );
    // Keep the conversation alive between open/close (so "undo" still works); reload support each time.
    // the chat panels load on first open, not with the app
    if (!cp) { void import('./chatPanel').then((m) => { cp = m; if (!panel.hidden) draw(); }); panel.replaceChildren(h('p', { class: 'muted', role: 'status' }, t('טוען…'))); return; }
    const { chatPanel, supportPanel } = cp;
    const user = currentUser()?.userId ?? '';
    if (!aiEl || aiOwner !== user) { aiEl = chatPanel(guest ? 'guest' : 'me'); aiOwner = user; }
    panel.replaceChildren(
      h('div', { class: 'fab-head' }, tabs, h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('סגור'), onclick: close }, icon('close', 18))),
      tab === 'ai' ? aiEl
        : guest ? h('div', { class: 'support-panel stack guest-contact' }, h('p', { class: 'muted' }, t('שאלה, תקלה או בקשה? כתבו למנהל האפליקציה ונחזור אליכם במייל.')), contactForm('תמיכה'))
        : supportPanel(setUnread),
    );
    // on phones the keyboard would cover half the screen right away, so wait for a tap
    if (!isPhone()) (panel.querySelector('textarea') as HTMLElement | null)?.focus();
  }
  const isPhone = () => matchMedia('(max-width: 640px)').matches;
  /** On phones the panel fills exactly the visible area, also above the on-screen keyboard. */
  const fit = () => {
    const vv = window.visualViewport;
    if (!vv || !isPhone()) { panel.style.removeProperty('--vv-h'); panel.style.removeProperty('--vv-bottom'); return; }
    // a sheet from the bottom that stays above the on-screen keyboard
    const kb = Math.max(0, window.innerHeight - (vv.offsetTop + vv.height));
    panel.style.setProperty('--vv-bottom', kb + 'px');
    panel.style.setProperty('--vv-h', Math.min(vv.height - 16, window.innerHeight * 0.78) + 'px');
    const log = panel.querySelector('.chat-log') as HTMLElement | null;
    if (log) log.scrollTop = log.scrollHeight;
  };
  function open() {
    panel.hidden = false; fab.setAttribute('aria-expanded', 'true'); draw();
    document.body.classList.add('fab-open');
    fit();
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
  }
  function close() {
    panel.hidden = true; fab.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('fab-open');
    window.visualViewport?.removeEventListener('resize', fit);
    window.visualViewport?.removeEventListener('scroll', fit);
    if (!fab.hidden) fab.focus();
  }
  // the button can be dragged anywhere on the screen; the place is remembered
  const POS_KEY = 'mishmaat-fab-pos';
  let dragged = false;
  const place = (x: number, y: number) => {
    const size = fab.offsetWidth || 58, m = 8;
    const cx = Math.min(innerWidth - size - m, Math.max(m, x)), cy = Math.min(innerHeight - size - 70, Math.max(60, y));
    // clear the logical side first: in RTL `inset-inline-end` IS `left`, so resetting it after setting left wiped the position
    fab.style.insetInlineEnd = 'auto'; fab.style.insetInlineStart = 'auto'; fab.style.right = 'auto'; fab.style.bottom = 'auto';
    fab.style.left = cx + 'px'; fab.style.top = cy + 'px';
    return [cx, cy];
  };
  const restore = () => {
    try { const p = JSON.parse(localStorage.getItem(POS_KEY) || 'null'); if (p) place(p.x * innerWidth, p.y * innerHeight); } catch { /* ignore */ }
  };
  restore();
  addEventListener('resize', restore);
  fab.addEventListener('pointerdown', (e) => {
    const sx = e.clientX, sy = e.clientY, r = fab.getBoundingClientRect();
    const ox = sx - r.left, oy = sy - r.top;
    dragged = false;
    const move = (ev: PointerEvent) => {
      if (!dragged && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      if (!dragged) { dragged = true; fab.classList.add('dragging'); try { fab.setPointerCapture(e.pointerId); } catch { /* ignore */ } }
      place(ev.clientX - ox, ev.clientY - oy);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up);
      if (!dragged) return;
      fab.classList.remove('dragging');
      // stays exactly where it was dropped (kept inside the screen)
      const rr = fab.getBoundingClientRect();
      const [cx, cy] = place(rr.left, rr.top);
      try { localStorage.setItem(POS_KEY, JSON.stringify({ x: cx / innerWidth, y: cy / innerHeight })); } catch { /* ignore */ }
      navigator.vibrate?.(6);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  });
  fab.addEventListener('pointerenter', () => setMood(fab.querySelector('.mascot'), 'happy', 1500));
  startMascotLife();
  fab.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopImmediatePropagation(); dragged = false; return; } panel.hidden ? open() : close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) close(); });
  // phones: tapping the dimmed page behind the sheet closes it
  document.addEventListener('click', (e) => { if (!panel.hidden && isPhone() && e.target === document.body) close(); });

  // While the page scrolls the character tucks into the nearest edge so it never covers what you read.
  let tuckTimer = 0;
  addEventListener('scroll', () => {
    if (!panel.hidden || fab.classList.contains('dragging')) return;
    const r = fab.getBoundingClientRect();
    fab.dataset.side = r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right';
    fab.classList.add('tucked');
    clearTimeout(tuckTimer);
    tuckTimer = window.setTimeout(settle, 1100);
  }, { passive: true });
  /** When the page stops, come back out, unless that would cover a button, a link or text: then stay tucked at the edge. */
  function settle() {
    if (fab.hidden || !panel.hidden) return;
    fab.classList.remove('tucked');
    try { if (localStorage.getItem(POS_KEY)) return; } catch { /* ignore */ } // the person chose this spot: don't move it
    const r = fab.getBoundingClientRect();
    if (!r.width) return;
    const prev = fab.style.pointerEvents;
    fab.style.pointerEvents = 'none';
    const hits = [[r.left + r.width * 0.3, r.top + r.height / 2], [r.left + r.width / 2, r.top + r.height / 2], [r.left + r.width * 0.7, r.top + r.height / 2]]
      .map(([x, y]) => document.elementFromPoint(x, y));
    fab.style.pointerEvents = prev;
    const covers = hits.some((el) => el && !el.closest('.fab, .fab-panel, nav, .tabbar') && el.closest('button, a, input, textarea, select, img, label, h1, h2, h3, p, li, .today-btn, .post-text, .playlist, .smart-chip, td, th'));
    if (covers) {
      fab.dataset.side = r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right';
      fab.classList.add('tucked');
    }
  }
  addEventListener('hashchange', () => setTimeout(settle, 600));
  setTimeout(settle, 1500);
  openPanel = (tab0?: 'ai' | 'support') => { if (tab0) tab = tab0; open(); };
  const refresh = () => {
    const signedIn = !!currentUser();
    const show = hasBackend() && !/^#chat/.test(location.hash) && (!signedIn || !!currentUser()?.profile?.completed);
    if ((signedIn ? currentUser()!.userId : '') !== aiOwner) aiEl = null; // signed in/out: start a fresh conversation
    // On unless the user turned it off in settings (an unread admin reply always shows it).
    fab.hidden = !show || (signedIn && getSettings().showFab === false && !unread && !nudgeUnread());
    if (show && signedIn) checkNudges();
    if (!show) panel.hidden = true;
    if (show && signedIn && !isAdmin() && Date.now() - lastCheck > 60_000) {
      lastCheck = Date.now();
      call<{ unread: number }>('unreadCount').then((r) => setUnread(r.unread)).catch(() => {});
    }
    if (signedIn && currentUser()?.profile?.completed) { void showNewKudos(); void showNudges(); }
  };
  return { refresh };
}
