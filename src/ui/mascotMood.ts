/**
 * The assistant's character comes alive: facial expressions and body language.
 * - Characters with an expression set (lion, smiley, cat, monkey) really change their face.
 * - The drawn robot changes eyes and mouth.
 * - Every character moves (hop, tilt, spin, droop…) and shows a small emote (hearts, ?, !, Zz).
 * Everything is decorative (aria-hidden) and stays still under reduced motion (faces still change).
 */
export type Mood = 'idle' | 'happy' | 'think' | 'love' | 'surprised' | 'sleepy' | 'celebrate' | 'wink' | 'sad' | 'cool' | 'star';

const ALL: Mood[] = ['happy', 'think', 'love', 'surprised', 'sleepy', 'celebrate', 'wink', 'sad', 'cool', 'star'];
/** Which expressions each character has as real 3D faces (public/mascots/faces/<kind>-<mood>.webp). */
const FACES: Record<string, Mood[]> = Object.fromEntries(
  ['lion', 'smiley', 'cat', 'monkey', 'bear', 'dog', 'fox', 'hamster', 'koala', 'panda', 'polarbear', 'rabbit', 'tiger', 'wolf', 'penguin'].map((k) => [k, ALL]),
);
export const hasFaces = (kind: string) => !!FACES[kind];

const EMOTE: Partial<Record<Mood, string>> = {
  love: '<i>♥</i><i>♥</i><i>♥</i>', think: '<b>?</b>', surprised: '<b>!</b>', sleepy: '<b>z</b><b>Z</b>',
  celebrate: '<i></i><i></i><i></i><i></i><i></i><i></i>', happy: '<s>✦</s><s>✦</s>', star: '<s>✦</s><s>✦</s><s>✦</s>', sad: '<u></u>', wink: '<s>✦</s>',
};

/** Tiny face drawings for the expression bubble (24×24). */
const F = (eyes: string, mouth: string, extra = '') => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#ffd34d" stroke="#e0a800" stroke-width="1"/>${eyes}${mouth}${extra}</svg>`;
const DOTS = '<circle cx="8.5" cy="10" r="1.6" fill="#3a2a32"/><circle cx="15.5" cy="10" r="1.6" fill="#3a2a32"/>';
const ARCS = '<path d="M6.5 10.5q2-2.5 4 0M13.5 10.5q2-2.5 4 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
const SMILE = '<path d="M7.5 14.5q4.5 4 9 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
const OPEN = '<path d="M7 13.5h10q-1 5-5 5t-5-5z" fill="#7a1f35"/>';
const BUBBLE: Partial<Record<Mood, string>> = {
  happy: F(ARCS, OPEN), celebrate: F(ARCS, OPEN, '<path d="M9 1.5 12 -3 15 1.5z" fill="#7c5cd6"/>'), wink: F('<circle cx="8.5" cy="10" r="1.6" fill="#3a2a32"/><path d="M13.5 10.5q2-2.5 4 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>', SMILE),
  love: F('<path d="M8.5 12.5l-2.6-2.4a1.5 1.5 0 0 1 2.6-1.6 1.5 1.5 0 0 1 2.6 1.6z M15.5 12.5l-2.6-2.4a1.5 1.5 0 0 1 2.6-1.6 1.5 1.5 0 0 1 2.6 1.6z" fill="#f2305c"/>', SMILE),
  surprised: F('<circle cx="8.5" cy="10" r="2.2" fill="#fff" stroke="#3a2a32"/><circle cx="15.5" cy="10" r="2.2" fill="#fff" stroke="#3a2a32"/>', '<ellipse cx="12" cy="16.5" rx="2" ry="2.4" fill="#7a1f35"/>'),
  think: F('<circle cx="9.5" cy="9" r="1.5" fill="#3a2a32"/><circle cx="16.5" cy="9" r="1.5" fill="#3a2a32"/>', '<path d="M9 16q3 -1.5 6 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>'),
  sleepy: F('<path d="M6.5 10q2 2 4 0M13.5 10q2 2 4 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>', '<circle cx="12" cy="16" r="1.4" fill="#7a1f35"/>'),
  sad: F(DOTS, '<path d="M8 17q4 -3.5 8 0" stroke="#3a2a32" stroke-width="1.6" fill="none" stroke-linecap="round"/>', '<path d="M17 12q1 2 0 3a1 1 0 0 1-1-1.5z" fill="#5cc0ff"/>'),
  cool: F('<rect x="5" y="8" width="6" height="4" rx="1.5" fill="#1d1d26"/><rect x="13" y="8" width="6" height="4" rx="1.5" fill="#1d1d26"/><path d="M11 9.5h2" stroke="#1d1d26" stroke-width="1.2"/>', SMILE),
  star: F('<path d="M8.5 7.5l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z M15.5 7.5l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="#e8a500"/>', OPEN),
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('a11y-motion');
const url = (kind: string, mood: Mood) => import.meta.env.BASE_URL + (mood === 'idle' ? `mascots/${kind}.webp` : `mascots/faces/${kind}-${mood}.webp`);

const preloaded = new Set<string>();
/** Warm the browser cache so a face swap never flashes. */
export function preloadFaces(kind: string): void {
  if (preloaded.has(kind) || !FACES[kind]) return;
  preloaded.add(kind);
  for (const m of FACES[kind]) { const i = new Image(); i.src = url(kind, m); }
}

const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/**
 * Show a mood on one character (or every live one inside `root`).
 * `ms` = how long before going back to idle; 0 keeps it until the next call.
 */
export function setMood(target: Element | null | undefined, mood: Mood, ms = 2400): void {
  if (!target) return;
  const list = target.classList.contains('mascot') ? [target as HTMLElement] : Array.from(target.querySelectorAll<HTMLElement>('.mascot'));
  for (const el of list) apply(el, mood, ms);
}

function apply(el: HTMLElement, mood: Mood, ms: number) {
  clearTimeout(timers.get(el));
  const kind = el.dataset.kind ?? '';
  for (const c of Array.from(el.classList)) if (c.startsWith('mood-')) el.classList.remove(c);
  el.querySelector('.m-emote')?.remove();
  // face
  const art = el.querySelector<HTMLImageElement>('.m-art');
  if (art && FACES[kind]) {
    const face: Mood = mood === 'idle' || FACES[kind].includes(mood) ? mood : 'idle';
    const src = url(kind, face);
    if (!art.src.endsWith(src)) art.src = src;
  }
  el.querySelector('.m-facebub')?.remove();
  if (mood === 'idle') return;
  // characters drawn from the side or full-body: a small expression bubble next to the head
  if (!FACES[kind] && kind !== 'robot' && BUBBLE[mood]) {
    const b = document.createElement('span');
    b.className = 'm-facebub';
    b.setAttribute('aria-hidden', 'true');
    b.innerHTML = BUBBLE[mood]!;
    el.append(b);
  }
  // body + emote
  void el.offsetWidth;
  el.classList.add('mood-' + mood);
  if (EMOTE[mood] && !reduced()) {
    const e = document.createElement('span');
    e.className = 'm-emote';
    e.setAttribute('aria-hidden', 'true');
    e.innerHTML = EMOTE[mood]!;
    el.append(e);
  }
  if (ms > 0) timers.set(el, setTimeout(() => apply(el, 'idle', 0), ms));
}

/** A random small reaction for idle moments. */
export function randomIdleMood(): Mood {
  const h = new Date().getHours();
  if ((h >= 23 || h < 6) && Math.random() < 0.5) return 'sleepy';
  const pool: Mood[] = ['wink', 'happy', 'love', 'cool', 'think', 'star', 'surprised'];
  return pool[Math.floor(Math.random() * pool.length)];
}

let lifeTimer: ReturnType<typeof setTimeout> | undefined;
/**
 * Keep the floating character alive: every 9–18 s it does something small (wink, hop, look around).
 * Pauses while the tab is hidden. Safe to call more than once.
 */
export function startMascotLife(): void {
  clearTimeout(lifeTimer);
  const tick = () => {
    lifeTimer = setTimeout(tick, 9000 + Math.random() * 9000);
    if (document.visibilityState !== 'visible' || reduced()) return;
    const fab = document.querySelector<HTMLElement>('.fab:not([hidden]):not(.peeking) .mascot');
    const hero = document.querySelector<HTMLElement>('.fab-panel:not([hidden]) .chat-hero .mascot');
    const el = hero ?? fab;
    if (el) { preloadFaces(el.dataset.kind ?? ''); setMood(el, randomIdleMood(), 2200); }
  };
  lifeTimer = setTimeout(tick, 6000);
}

/** Pick a mood that fits a line the character says. */
export function moodFor(text: string): Mood {
  if (/שיא|מרשים|ניצחון|כל הכבוד|🏆|ירדת|ברצף|רצף/.test(text)) return 'celebrate';
  if (/גשם|חסרים|עוד לא|לא סומן|פספס/.test(text)) return 'think';
  if (/ריצה|יוצאים|אימון|זמן מצוין/.test(text)) return 'cool';
  if (/נתראה|חבר|ביחד/.test(text)) return 'love';
  return Math.random() < 0.5 ? 'happy' : 'star';
}
