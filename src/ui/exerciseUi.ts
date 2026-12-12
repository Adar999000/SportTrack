/** Exercise photo, equipment tag, info sheet and the filtered picker, shared by the gym screens. */
import { h, openSheet } from './dom';
import { icon } from './icons';
import { bodyMap } from './bodyMap';
import { t, tr } from '../i18n';
import {
  EQ_NAMES, MUSCLES, MUSCLE_MAP, M_NAMES, WHERE_NAMES, exerciseById, exerciseImages, fitsWhere, pickable,
  type Equipment, type Exercise, type Muscle,
} from '../strength';

/** A lazy photo of the exercise (start position), or nothing if it has none. */
export function exThumb(e: Exercise | undefined, cls = 'ex-thumb'): HTMLElement | '' {
  const imgs = e && exerciseImages(e);
  if (!imgs) return '';
  return h('img', { class: cls, src: imgs[0], alt: '', loading: 'lazy', decoding: 'async', width: 480, height: 320 });
}

/** "Dumbbells" with its icon. */
export function eqBadge(e: Exercise | undefined): HTMLElement | '' {
  if (!e) return '';
  return h('span', { class: 'eq-badge' }, icon(e.eq, 14), ' ', t(EQ_NAMES[e.eq]));
}

/** Both photos, the equipment, the place and the muscles worked. */
export function openExerciseSheet(id: string): void {
  const e = exerciseById(id);
  if (!e) return;
  const imgs = exerciseImages(e);
  const name = t(e.name);
  openSheet(name, h('div', { class: 'stack ex-sheet' },
    imgs ? h('div', { class: 'ex-photos' },
      h('figure', null, h('img', { src: imgs[0], alt: tr`${name}, תנוחת התחלה`, loading: 'lazy', width: 480, height: 320 }), h('figcaption', { class: 'muted small' }, t('התחלה'))),
      h('figure', null, h('img', { src: imgs[1], alt: tr`${name}, תנוחת סיום`, loading: 'lazy', width: 480, height: 320 }), h('figcaption', { class: 'muted small' }, t('סיום')))) : '',
    h('div', { class: 'row ex-tags' }, eqBadge(e), h('span', { class: 'eq-badge' }, e.where === 'both' ? t('בבית ובחדר כושר') : t(WHERE_NAMES[e.where]))),
    bodyMap(e.id) ?? '',
    h('p', { class: 'muted small' }, t('צילומים: free-exercise-db, נחלת הכלל.'))));
}

type WhereFilter = 'all' | 'gym' | 'home';
let pickWhere: WhereFilter = 'all';

/** Full-screen picker: search, place, equipment and muscle filters, with photos. */
export function openExercisePicker(onPick: (e: Exercise) => void): void {
  const q = h('input', { class: 'input', type: 'search', placeholder: t('חיפוש תרגיל'), 'aria-label': t('חיפוש תרגיל') }) as HTMLInputElement;
  let muscle: Muscle | '' = '';
  let eq: Equipment | '' = '';
  const whereBar = h('div', { class: 'seg ex-where', role: 'group', 'aria-label': t('מיקום') });
  const eqChips = h('div', { class: 'chips', role: 'group', 'aria-label': t('ציוד') });
  const muscleChips = h('div', { class: 'chips', role: 'group', 'aria-label': t('שריר') });
  const count = h('p', { class: 'muted small', 'aria-live': 'polite' });
  const results = h('ul', { class: 'ex-pick' });
  const draw = () => {
    whereBar.replaceChildren(...([['all', 'הכל'], ['gym', 'חדר כושר'], ['home', 'בבית']] as [WhereFilter, string][]).map(([k, l]) =>
      h('button', { type: 'button', 'aria-pressed': String(pickWhere === k), onclick: () => { pickWhere = k; if (eq && !pickable().some((e) => e.eq === eq && fitsWhere(e, k))) eq = ''; draw(); } }, t(l))));
    const inPlace = pickable().filter((e) => fitsWhere(e, pickWhere));
    const eqs = (Object.keys(EQ_NAMES) as Equipment[]).filter((k) => inPlace.some((e) => e.eq === k));
    eqChips.replaceChildren(
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!eq), onclick: () => { eq = ''; draw(); } }, t('כל הציוד')),
      ...eqs.map((k) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(eq === k), onclick: () => { eq = k; draw(); } }, icon(k, 14), ' ', t(EQ_NAMES[k]))));
    muscleChips.replaceChildren(...(['', ...Object.keys(MUSCLES)] as (Muscle | '')[]).map((m) =>
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(muscle === m), onclick: () => { muscle = m; draw(); } }, m ? t(MUSCLES[m]) : t('כל השרירים'))));
    const term = q.value.trim().toLowerCase();
    const list = inPlace.filter((e) => (!eq || e.eq === eq) && (!muscle || e.muscle === muscle) && (!term || t(e.name).toLowerCase().includes(term)));
    count.textContent = tr`${list.length} תרגילים`;
    results.replaceChildren(...list.map((e) => h('li', null,
      h('button', { class: 'ex-pick-item', type: 'button', onclick: () => { close(); onPick(e); } },
        exThumb(e),
        h('span', { class: 'ex-pick-text' },
          h('strong', null, t(e.name)),
          h('span', { class: 'muted small' }, (MUSCLE_MAP[e.id]?.[0] ?? []).map((m) => t(M_NAMES[m])).join(', ') || t(MUSCLES[e.muscle])),
          eqBadge(e))))));
  };
  q.oninput = draw;
  draw();
  const close = openSheet(t('הוספת תרגיל'), h('div', { class: 'stack' }, q, whereBar, eqChips, muscleChips, count, results), { full: true });
  setTimeout(() => q.focus(), 50);
}

/** Warms the photo cache in the background so the library also works offline (once per visit). */
let warmed = false;
export function warmExercisePhotos(): void {
  if (warmed || !('serviceWorker' in navigator) || !navigator.serviceWorker.controller || (navigator as any).connection?.saveData) return;
  warmed = true;
  const files = pickable().flatMap((e) => exerciseImages(e) ?? []);
  const go = async () => { for (const f of files) { try { await fetch(f); } catch { return; } } };
  const idle = (window as any).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
  idle(() => void go());
}
