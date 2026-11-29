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
const FACES: Record<string, Mood[]> = {
  lion: ALL,
  smiley: ALL,
  cat: ['happy', 'think', 'love', 'surprised', 'celebrate', 'wink', 'sad'],
  monkey: ['think', 'surprised', 'wink'],
};
export const hasFaces = (kind: string) => !!FACES[kind];

const EMOTE: Partial<Record<Mood, string>> = {
  love: '<i>♥</i><i>♥</i><i>♥</i>', think: '<b>?</b>', surprised: '<b>!</b>', sleepy: '<b>z</b><b>Z</b>',
  celebrate: '<i></i><i></i><i></i><i></i><i></i><i></i>', happy: '<s>✦</s><s>✦</s>', star: '<s>✦</s><s>✦</s><s>✦</s>', sad: '<u></u>', wink: '<s>✦</s>',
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
  if (mood === 'idle') return;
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
