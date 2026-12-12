/**
 * Front + back anatomical body map with the working muscles highlighted (primary strong, secondary light).
 * Polygons: ui/bodyData.ts (from react-body-highlighter, MIT). Each figure has a text alternative naming the muscles.
 */
import { s } from './dom';
import { t } from '../i18n';
import { M_NAMES, MUSCLE_MAP, type M } from '../strength';
import { BACK_BODY, FRONT_BODY, type BodyPart, type BodyRegion } from './bodyData';

/** Our muscle names → the regions of the body data. */
export const REGIONS: Record<M, BodyRegion[]> = {
  chest: ['chest'], shoulders: ['frontDelts', 'backDelts'], biceps: ['biceps'], triceps: ['triceps'], forearms: ['forearm'],
  abs: ['abs'], obliques: ['obliques'], quads: ['quads'], hamstrings: ['hamstrings'], glutes: ['glutes'], calves: ['calves', 'soleus'],
  lats: ['upperBack'], traps: ['traps'], lowerback: ['lowerBack'],
};

/** primary / secondary / none for one region. */
export function regionLevel(r: BodyRegion, primary: M[], secondary: M[]): 'p' | 's' | '' {
  if (primary.some((m) => REGIONS[m].includes(r))) return 'p';
  if (secondary.some((m) => REGIONS[m].includes(r))) return 's';
  return '';
}

/** The figures for drawing elsewhere (the story image uses them on a canvas). */
export const BODY_SHAPES = { FRONT: FRONT_BODY, BACK: BACK_BODY };

function figure(parts: BodyPart[], primary: M[], secondary: M[], label: string) {
  const g = s('svg', { viewBox: '0 0 1000 2220', class: 'bm-fig', role: 'img', 'aria-label': label });
  for (const [region, polys] of parts) {
    const lvl = regionLevel(region, primary, secondary);
    for (const pts of polys) g.append(s('polygon', { points: pts, class: 'bm-m' + (lvl ? ' bm-' + lvl : '') }));
  }
  return g;
}

/** The map for one exercise, or null if it has no muscles listed. */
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
  const names = (list: M[]) => list.map((m) => t(M_NAMES[m])).join(', ');
  const alt = t('עיקרי: ') + names(p) + (sec.length ? '. ' + t('משני: ') + names(sec) : '');
  const el = document.createElement('div');
  el.className = 'bm';
  const figs = document.createElement('div');
  figs.className = 'bm-figs';
  figs.append(figure(FRONT_BODY, p, sec, t('מבט מלפנים') + '. ' + alt), figure(BACK_BODY, p, sec, t('מבט מאחור') + '. ' + alt));
  const legend = document.createElement('p');
  legend.className = 'bm-legend small';
  const key = (cls: string, text: string) => { const sp = document.createElement('span'); sp.className = 'bm-key'; const dot = document.createElement('i'); dot.className = cls; dot.setAttribute('aria-hidden', 'true'); sp.append(dot, text); return sp; };
  legend.append(key('bm-dot bm-dot-p', t('עיקרי: ') + names(p)));
  if (sec.length) legend.append(key('bm-dot bm-dot-s', t('משני: ') + names(sec)));
  el.append(figs, legend);
  return el;
}
