/** A front + back body figure with the working muscles highlighted (primary strong, secondary light). */
import { s } from './dom';
import { t } from '../i18n';
import { M_NAMES, MUSCLE_MAP, type M } from '../strength';

type Shape = [string, Record<string, string>];
// 100×200 figure; each muscle is a few simple shapes, mirrored left/right
const sym = (tag: string, a: Record<string, string>, cxKey = 'cx'): Shape[] => {
  const x = Number(a[cxKey] ?? a.x);
  if (tag === 'rect') return [[tag, a], [tag, { ...a, x: String(100 - x - Number(a.width)) }]];
  return [[tag, a], [tag, { ...a, [cxKey]: String(100 - x) }]];
};
const FRONT: Partial<Record<M, Shape[]>> = {
  traps: [['path', { d: 'M40 33 L50 30 L60 33 L56 38 L44 38 Z' }]],
  shoulders: sym('ellipse', { cx: '31', cy: '43', rx: '7', ry: '6' }),
  chest: sym('rect', { x: '37', y: '40', width: '12', height: '14', rx: '5' }),
  biceps: sym('ellipse', { cx: '26', cy: '58', rx: '4.5', ry: '9' }),
  forearms: sym('ellipse', { cx: '22', cy: '79', rx: '4', ry: '10' }),
  abs: [['rect', { x: '42', y: '56', width: '16', height: '30', rx: '4' }]],
  obliques: sym('rect', { x: '35', y: '58', width: '6', height: '24', rx: '3' }),
  quads: sym('ellipse', { cx: '42', cy: '118', rx: '7', ry: '20' }),
  calves: sym('ellipse', { cx: '41', cy: '163', rx: '5', ry: '14' }),
};
const BACK: Partial<Record<M, Shape[]>> = {
  traps: [['path', { d: 'M38 34 L50 29 L62 34 L58 50 L50 54 L42 50 Z' }]],
  shoulders: sym('ellipse', { cx: '31', cy: '43', rx: '7', ry: '6' }),
  lats: sym('path', { d: 'M37 50 L48 56 L48 76 L39 70 Z', x: '37' }, 'x').map(([tag, a], i) => [tag, i ? { d: 'M63 50 L52 56 L52 76 L61 70 Z' } : { d: a.d }] as Shape),
  triceps: sym('ellipse', { cx: '26', cy: '58', rx: '4.5', ry: '9' }),
  forearms: sym('ellipse', { cx: '22', cy: '79', rx: '4', ry: '10' }),
  lowerback: [['rect', { x: '43', y: '72', width: '14', height: '14', rx: '4' }]],
  glutes: sym('ellipse', { cx: '43', cy: '96', rx: '8', ry: '8' }),
  hamstrings: sym('ellipse', { cx: '42', cy: '122', rx: '6.5', ry: '17' }),
  calves: sym('ellipse', { cx: '41', cy: '163', rx: '5', ry: '14' }),
};
const SIL = 'M50 8 a9 10 0 1 1 0.1 0 Z M36 30 h28 l12 12 l-4 50 l-6 0 l-2 -40 l-4 0 l2 46 l-4 0 l-1 72 l-8 0 l-3 -66 l-3 66 l-8 0 l-1 -72 l-4 0 l2 -46 l-4 0 l-2 40 l-6 0 l-4 -50 Z';

/** The raw figure shapes, for drawing the map on a canvas (the strength story image). */
export const BODY_SHAPES = { FRONT, BACK, SIL };

function figure(map: Partial<Record<M, Shape[]>>, primary: M[], secondary: M[], label: string) {
  const g = s('svg', { viewBox: '0 0 100 200', class: 'bm-fig', role: 'img', 'aria-label': label },
    s('path', { d: SIL, class: 'bm-sil' }));
  (Object.keys(map) as M[]).forEach((m) => {
    const cls = primary.includes(m) ? 'bm-m bm-p' : secondary.includes(m) ? 'bm-m bm-s' : 'bm-m';
    map[m]!.forEach(([tag, a]) => g.append(s(tag, { ...a, class: cls })));
  });
  return g;
}

export function bodyMap(exId: string): HTMLElement | null {
  const mm = MUSCLE_MAP[exId];
  return mm ? bodyMapOf(mm[0], mm[1]) : null;
}

/** The union of muscles worked by several exercises (a session summary). */
export function bodyMapForAll(ids: string[]): HTMLElement | null {
  const p = new Set<M>(), sec = new Set<M>();
  ids.forEach((id) => { const mm = MUSCLE_MAP[id]; if (mm) { mm[0].forEach((m) => p.add(m)); mm[1].forEach((m) => sec.add(m)); } });
  p.forEach((m) => sec.delete(m));
  return p.size ? bodyMapOf([...p], [...sec]) : null;
}

function bodyMapOf(p: M[], sec: M[]): HTMLElement {
  const el = document.createElement('div');
  el.className = 'bm';
  const figs = document.createElement('div');
  figs.className = 'bm-figs';
  figs.append(figure(FRONT, p, sec, t('מבט מלפנים')), figure(BACK, p, sec, t('מבט מאחור')));
  const legend = document.createElement('p');
  legend.className = 'bm-legend small';
  legend.innerHTML = '';
  const b = document.createElement('b'); b.textContent = t('עיקרי: ') + p.map((m) => t(M_NAMES[m])).join(', ');
  legend.append(b);
  if (sec.length) { const sp = document.createElement('span'); sp.className = 'muted'; sp.textContent = ' · ' + t('משני: ') + sec.map((m) => t(M_NAMES[m])).join(', '); legend.append(sp); }
  el.append(figs, legend);
  return el;
}
