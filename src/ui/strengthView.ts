/** Gym log: start a session, add exercises and sets (kg × reps), rest timer, PRs, history and progress. */
import { h, s as svg, toast, confirmButton } from './dom';
import { icon } from './icons';
import { bodyMap, bodyMapForAll } from './bodyMap';
import { HASH, navigate } from './router';
import { celebrate } from './celebrate';
import { t, tr } from '../i18n';
import { formatShort } from '../dates';
import { call, hasBackend } from '../api';
import { track } from '../analytics';
import { assistantEvent } from '../nudges';
import {
  bests, deleteSession, doneSets, e1rm, exerciseById, getSession, lastSets, listSessions,
  markSportFromSession, M_NAMES, progressOf, prsIn, saveSession, sessionFromTemplate, TEMPLATES, templateMuscles, volume,
  WHERE_NAMES, type StrengthSession, type Template,
} from '../strength';
import { eqBadge, exThumb, openExercisePicker, openExerciseSheet, warmExercisePhotos } from './exerciseUi';
import { programCard } from './programCard';
import { openIntervalTimer, openPlateCalc } from './gymTools';
import { getProgram, programById, recordSession, saveProgram } from '../programs';
import { currentUser } from '../session';
import { shareGymStory } from './gymStory';
import { emptyState } from './emptyState';

const ACTIVE = 'mishmaat-gym-active';
const REST = 'mishmaat-gym-rest';
const loadActive = (): StrengthSession | null => { try { return JSON.parse(localStorage.getItem(ACTIVE) || 'null'); } catch { return null; } };
const storeActive = (x: StrengthSession | null) => { try { if (x) localStorage.setItem(ACTIVE, JSON.stringify(x)); else localStorage.removeItem(ACTIVE); } catch { /* ignore */ } };
const restSecs = () => { try { return Number(localStorage.getItem(REST)) || 90; } catch { return 90; } };
const exName = (id: string) => t(exerciseById(id)?.name ?? id);
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
/** The session just finished, to greet it on its summary with the story button. */
let justDone = '';
const fmtVol = (kg: number) => (kg >= 1000 ? (kg / 1000).toFixed(1) + 'K' : String(Math.round(kg)));

export function renderStrength(root: HTMLElement, id?: string): void {
  if (id) return renderDetail(root, id);
  const active = loadActive();
  if (active) return renderLogger(root, active);
  renderHome(root);
}

function newSession(from?: StrengthSession): StrengthSession {
  return {
    id: Math.random().toString(36).slice(2, 10), name: from?.name || t('אימון כוח'), start: Date.now(),
    exercises: from ? from.exercises.map((e) => ({ id: e.id, sets: e.sets.filter((x) => x.done).map((x) => ({ kg: x.kg, reps: x.reps, done: false })) })) : [],
  };
}

function renderHome(root: HTMLElement) {
  const all = listSessions();
  const start = (from?: StrengthSession) => { storeActive(newSession(from)); track('gym:start'); renderStrength(root); };
  const best = bests(all);
  const weekAgo = Date.now() - 7 * 864e5;
  const thisWeek = all.filter((x) => x.start > weekAgo);
  const tplRef = h('div', { id: 'gym-templates' });
  root.replaceChildren(
    !all.length ? h('section', { class: 'card gym-home' },
      h('h2', { class: 'card-title' }, icon('trophy', 20), ' ', t('אימוני כוח')),
      emptyState('barbell', t('עוד אין אימוני כוח'), t('בוחרים תבנית מוכנה או מתחילים אימון ריק, ורושמים משקל וחזרות לכל סט. משם רואים שיאים והתקדמות.'),
        h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: () => start() }, icon('play', 18), ' ', t('התחלת אימון ראשון')),
        h('button', { class: 'btn', type: 'button', onclick: () => { tplRef.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); (tplRef.nextElementSibling?.querySelector('.gym-tpl') as HTMLElement | null)?.focus(); } }, icon('note', 18), ' ', t('לבחור תבנית')))) :
    h('section', { class: 'card stack gym-home' },
      h('h2', { class: 'card-title' }, icon('trophy', 20), ' ', t('אימוני כוח')),
      h('div', { class: 'gym-stats' },
        h('div', null, h('b', null, String(thisWeek.length)), h('span', null, t('אימונים השבוע'))),
        h('div', null, h('b', null, fmtVol(thisWeek.reduce((v, x) => v + volume(x), 0))), h('span', null, t('ק"ג נפח השבוע'))),
        h('div', null, h('b', null, String(Object.keys(best).length)), h('span', null, t('תרגילים עם שיא')))),
      h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: () => start() }, icon('play', 18), ' ', t('התחלת אימון')),
      all[0] ? h('button', { class: 'btn', type: 'button', onclick: () => start(all[0]) }, icon('refresh', 18), ' ', tr`לחזור על "${all[0].name}"`) : '',
    ),
    programCard(all, (ses) => { storeActive(ses); track('gym:program:start-session'); renderStrength(root); }, () => renderHome(root)),
    tplRef,
    templatesCard((tpl) => { storeActive({ ...sessionFromTemplate(tpl, all, t(tpl.name)), tpl: tpl.id }); track('gym:template:' + tpl.id); renderStrength(root); }, () => renderHome(root)),
    h('section', { class: 'card stack' },
      h('h2', { class: 'card-title' }, t('כלים')),
      h('div', { class: 'gym-tools' },
        h('button', { class: 'gym-tool', type: 'button', onclick: () => openIntervalTimer() }, icon('timer', 22), h('span', null, h('strong', null, t('טיימר אינטרוולים')), h('span', { class: 'muted small' }, t('HIIT, טבטה ו-EMOM')))),
        h('button', { class: 'gym-tool', type: 'button', onclick: () => openPlateCalc(best) }, icon('calc', 22), h('span', null, h('strong', null, t('מחשבון משקלים')), h('span', { class: 'muted small' }, t('פלטות למוט ואחוזים מהשיא')))))),
    all.length ? h('section', { class: 'card stack' },
      h('h2', { class: 'card-title' }, t('היסטוריה')),
      h('div', { class: 'wo-list' }, all.slice(0, 20).map((x) => h('a', { class: 'wo-item', href: HASH.gym(x.id) },
        h('div', { class: 'wo-item-main' },
          h('strong', null, x.name),
          h('span', { class: 'muted small' }, `${formatShort(new Date(x.start).toISOString().slice(0, 10))} · ${x.exercises.length} ${t('תרגילים')} · ${doneSets(x).length} ${t('סטים')} · ${fmtVol(volume(x))} ${t('ק"ג')}`)))))) : '',
    Object.keys(best).length ? progressCard(all, best) : '',
  );
  warmExercisePhotos();
}

let tplWhere: 'gym' | 'home' = 'gym';
/** Ready-made workouts for the gym and for home: one tap opens the logger with their exercises. */
function templatesCard(pick: (tpl: Template) => void, redraw: () => void) {
  return h('section', { class: 'card stack' },
    h('div', { class: 'tracker-head gym-tpl-head' },
      h('h2', { class: 'card-title' }, icon('note', 18), ' ', t('תבניות מוכנות')),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('מיקום') }, (['gym', 'home'] as const).map((w) =>
        h('button', { type: 'button', 'aria-pressed': String(tplWhere === w), onclick: () => { tplWhere = w; redraw(); } }, icon(w === 'gym' ? 'barbell' : 'bodyweight', 14), ' ', t(WHERE_NAMES[w]))))),
    h('p', { class: 'muted small' }, t('בוחרים תבנית והאימון נפתח עם התרגילים, הסטים והחזרות. המשקל נלקח מהפעם הקודמת.')),
    h('div', { class: 'gym-tpls' }, TEMPLATES.filter((x) => x.where === tplWhere).map((tpl) => h('button', { class: 'gym-tpl', type: 'button', onclick: () => pick(tpl) },
      h('strong', null, t(tpl.name)),
      h('span', { class: 'muted small' }, t(tpl.hint)),
      h('span', { class: 'gym-tpl-meta small' }, tr`${tpl.ex.length} תרגילים`, ' · ', templateMuscles(tpl).slice(0, 3).map((m) => t(M_NAMES[m])).join(', '))))));
}

function progressCard(all: StrengthSession[], best: ReturnType<typeof bests>) {
  const ids = Object.keys(best);
  const sel = h('select', { class: 'input', 'aria-label': t('תרגיל') }, ids.map((id) => h('option', { value: id }, exName(id))));
  const out = h('div');
  const draw = () => {
    const id = (sel as HTMLSelectElement).value;
    const pts = progressOf(id, all);
    const b = best[id];
    const W = 300, H = 90, max = Math.max(...pts.map((p) => p.e1rm)), min = Math.min(...pts.map((p) => p.e1rm));
    const x = (i: number) => (pts.length < 2 ? W / 2 : (i / (pts.length - 1)) * (W - 10) + 5);
    const y = (v: number) => (max === min ? H / 2 : H - 8 - ((v - min) / (max - min)) * (H - 16));
    const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gym-chart', role: 'img', 'aria-label': tr`שיא משוער ${b.e1rm} ק"ג` },
      svg('polyline', { points: pts.map((p, i) => `${x(i)},${y(p.e1rm)}`).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linejoin': 'round' }),
      ...pts.map((p, i) => svg('circle', { cx: String(x(i)), cy: String(y(p.e1rm)), r: '3', fill: 'currentColor' })));
    out.replaceChildren(
      h('p', null, h('strong', null, tr`שיא: ${b.kg} ק"ג × ${b.reps}`), ' · ', h('span', { class: 'muted' }, tr`1RM משוער ${b.e1rm} ק"ג`)),
      chart);
  };
  sel.addEventListener('change', draw);
  draw();
  return h('section', { class: 'card stack' }, h('h2', { class: 'card-title' }, icon('stats', 18), ' ', t('התקדמות בתרגיל')), sel, out);
}

function renderLogger(root: HTMLElement, s: StrengthSession) {
  const all = listSessions();
  const save = () => storeActive(s);
  const clock = h('span', { class: 'gym-clock', 'aria-live': 'off' });
  const rest = h('div', { class: 'gym-rest', hidden: true, role: 'status' });
  let restTimer: ReturnType<typeof setInterval> | undefined;
  const startRest = () => {
    clearInterval(restTimer);
    const until = Date.now() + restSecs() * 1000;
    rest.hidden = false;
    const tick = () => {
      const left = Math.max(0, Math.round((until - Date.now()) / 1000));
      rest.replaceChildren(icon('watch', 16), ' ', tr`מנוחה ${mmss(left)}`, h('button', { class: 'link-btn', type: 'button', onclick: () => { clearInterval(restTimer); rest.hidden = true; } }, t('דלג')));
      if (!left) { clearInterval(restTimer); navigator.vibrate?.([120, 60, 120]); rest.hidden = true; toast(t('המנוחה נגמרה, לסט הבא')); }
    };
    tick(); restTimer = setInterval(tick, 1000);
  };
  const tickClock = () => { clock.textContent = mmss((Date.now() - s.start) / 1000); };
  tickClock();
  const clockTimer = setInterval(() => { if (!root.contains(clock)) clearInterval(clockTimer); else tickClock(); }, 1000);

  const list = h('div', { class: 'stack' });
  const drawList = () => {
    list.replaceChildren(...s.exercises.map((ex, ei) => {
      const prev = lastSets(ex.id, all);
      const rows = ex.sets.map((set, si) => {
        const kg = h('input', { class: 'input gym-num', type: 'number', inputmode: 'decimal', min: '0', step: '0.5', value: set.kg ? String(set.kg) : '', placeholder: prev[si] ? String(prev[si].kg) : (exerciseById(ex.id)?.bodyweight ? '0' : t('ק"ג')), 'aria-label': tr`משקל, סט ${si + 1}` }) as HTMLInputElement;
        const reps = h('input', { class: 'input gym-num', type: 'number', inputmode: 'numeric', min: '0', value: set.reps ? String(set.reps) : '', placeholder: prev[si] ? String(prev[si].reps) : t('חזרות'), 'aria-label': tr`חזרות, סט ${si + 1}` }) as HTMLInputElement;
        kg.oninput = () => { set.kg = Number(kg.value) || 0; save(); };
        reps.oninput = () => { set.reps = Number(reps.value) || 0; save(); };
        const done = h('button', { class: 'gym-done' + (set.done ? ' on' : ''), type: 'button', 'aria-pressed': String(set.done), 'aria-label': tr`סט ${si + 1} בוצע` }, icon('check', 18));
        done.onclick = () => {
          if (!set.done) {
            if (!set.kg && prev[si]) set.kg = prev[si].kg;
            if (!set.reps && prev[si]) set.reps = prev[si].reps;
            if (!set.reps) { toast(t('כמה חזרות?')); reps.focus(); return; }
          }
          set.done = !set.done; save(); drawList();
          if (set.done) { navigator.vibrate?.(15); startRest(); }
        };
        return h('div', { class: 'gym-row' + (set.done ? ' done' : '') },
          h('span', { class: 'gym-setno' }, String(si + 1)),
          h('span', { class: 'gym-prev muted small' }, prev[si] ? `${prev[si].kg}×${prev[si].reps}` : '—'),
          kg, reps, done);
      });
      return h('section', { class: 'card gym-ex' },
        h('div', { class: 'gym-ex-head' },
          exerciseById(ex.id)?.img ? h('button', { class: 'ex-thumb-btn', type: 'button', 'aria-label': tr`צילומים והסבר: ${exName(ex.id)}`, onclick: () => openExerciseSheet(ex.id) }, exThumb(exerciseById(ex.id), 'ex-thumb ex-thumb-sm')) : '',
          h('div', { class: 'gym-ex-title' }, h('h3', { class: 'card-title' }, exName(ex.id)), eqBadge(exerciseById(ex.id))),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': tr`הסרת ${exName(ex.id)}`, onclick: () => { s.exercises.splice(ei, 1); save(); drawList(); } }, icon('close', 16))),
        h('details', { class: 'gym-muscles' }, h('summary', { class: 'link-btn' }, t('שרירים פעילים')), bodyMap(ex.id) ?? ''),
        h('div', { class: 'gym-row gym-head muted small', 'aria-hidden': 'true' }, h('span', null, t('סט')), h('span', null, t('קודם')), h('span', null, t('ק"ג')), h('span', null, t('חזרות')), h('span', null, '')),
        ...rows,
        h('button', { class: 'link-btn', type: 'button', onclick: () => { const last = ex.sets[ex.sets.length - 1]; ex.sets.push({ kg: last?.kg ?? 0, reps: last?.reps ?? 0, done: false }); save(); drawList(); } }, '+ ', t('הוספת סט')));
    }));
  };
  const addExercise = () => openExercisePicker((e) => { s.exercises.push({ id: e.id, sets: [{ kg: 0, reps: 0, done: false }] }); save(); drawList(); });
  const finish = () => {
    if (!doneSets(s).length) { toast(t('סמנו לפחות סט אחד כבוצע')); return; }
    clearInterval(restTimer);
    s.exercises = s.exercises.filter((e) => e.sets.some((x) => x.done)).map((e) => ({ id: e.id, sets: e.sets.filter((x) => x.done) }));
    s.end = Date.now();
    saveSession(s);
    storeActive(null);
    const pst = getProgram(), prog = s.program ? programById(s.program) : undefined;
    if (pst && prog && pst.programId === prog.id) saveProgram(recordSession(pst, prog, s, listSessions()));
    const marked = markSportFromSession(s);
    const prs = prsIn(s, listSessions());
    track('gym:save');
    celebrate('badge', prs.length === 1 ? t('שיא אישי חדש!') : prs.length ? tr`${prs.length} שיאים אישיים חדשים!` : t('אימון נשמר'), `${fmtVol(volume(s))} ${t('ק"ג')} · ${doneSets(s).length} ${t('סטים')}${marked ? ' · ' + t('סומן בטבלה') : ''}`, { icon: '🏆' });
    const top = prs[0] ? exName(prs[0]) : '';
    const more = prs.length > 1 ? tr` ועוד ${prs.length - 1}` : '';
    assistantEvent('gym', prs.length
      ? tr`כל הכבוד! שברת שיא ב${top}${more}. בפעם הבאה נסה/י להוסיף 2.5 ק"ג או חזרה אחת, ולא יותר מזה.`
      : tr`אימון טוב! ${fmtVol(volume(s))} ק"ג נפח ב-${doneSets(s).length} סטים. מחר שווה לתת לשרירים שעבדו היום מנוחה, או לעבוד על קבוצה אחרת.`);
    justDone = s.id;
    navigate(HASH.gym(s.id));
  };
  const nameIn = h('input', { class: 'input gym-name', value: s.name, 'aria-label': t('שם האימון') }) as HTMLInputElement;
  nameIn.oninput = () => { s.name = nameIn.value.trim() || t('אימון כוח'); save(); };
  const restSel = h('select', { class: 'input gym-rest-sel', 'aria-label': t('זמן מנוחה') }, [60, 90, 120, 180].map((n) => h('option', { value: String(n), selected: n === restSecs() }, tr`מנוחה ${mmss(n)}`))) as HTMLSelectElement;
  restSel.onchange = () => { try { localStorage.setItem(REST, restSel.value); } catch { /* ignore */ } };
  drawList();
  root.replaceChildren(
    h('section', { class: 'card stack gym-logger' },
      h('div', { class: 'tracker-head' }, nameIn, clock),
      h('div', { class: 'gym-bar' }, restSel,
        confirmButton(t('ביטול'), t('למחוק את האימון?'), () => { storeActive(null); renderStrength(root); }, 'btn'),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: finish }, icon('check', 18), ' ', t('סיום'))),
      rest),
    list,
    h('button', { class: 'btn btn-lg gym-add', type: 'button', onclick: addExercise }, '+ ', t('הוספת תרגיל')),
  );
  if (!s.exercises.length) addExercise();
}

function renderDetail(root: HTMLElement, id: string) {
  const s = getSession(id);
  if (!s) { root.replaceChildren(h('section', { class: 'card' }, h('p', null, t('האימון לא נמצא')))); return; }
  const all = listSessions();
  const prs = prsIn(s, all);
  const mins = s.end ? Math.round((s.end - s.start) / 60000) : 0;
  const share = async () => {
    const lines = s.exercises.map((e) => { const top = e.sets.reduce((a, b) => (e1rm(b.kg, b.reps) > e1rm(a.kg, a.reps) ? b : a)); return `${exName(e.id)}: ${e.sets.length}×  ${top.kg}×${top.reps}${prs.includes(e.id) ? ' · ' + t('שיא!') : ''}`; });
    const text = [tr`${s.name} · ${mins} דק' · ${fmtVol(volume(s))} ק"ג`, ...lines].join('\n');
    try { await call('createPost', { kind: 'text', text, visibility: 'friends' }); toast(t('שותף בקהילה')); track('gym:share'); } catch (e: any) { toast(e.message); }
  };
  const canStory = hasBackend() && !!currentUser();
  const storyBtn = (cls: string) => h('button', { class: cls, type: 'button', onclick: () => void shareGymStory(s) }, icon('story', 18), ' ', t('שתף כסטורי'));
  const fresh = justDone === s.id;
  justDone = '';
  root.replaceChildren(
    fresh ? h('section', { class: 'card stack gym-done-card', role: 'status' },
      h('h2', { class: 'card-title' }, icon('trophy', 20), ' ', prs.length > 1 ? tr`אימון נשמר, עם ${prs.length} שיאים` : prs.length ? t('אימון נשמר, עם שיא אישי חדש') : t('אימון נשמר')),
      h('p', { class: 'muted small' }, tr`${s.exercises.length} תרגילים · ${fmtVol(volume(s))} ק"ג נפח`),
      canStory ? storyBtn('btn btn-primary btn-lg') : '') : '',
    h('section', { class: 'card stack' },
      h('a', { class: 'link-btn', href: HASH.gym() }, t('לכל אימוני הכוח')),
      h('h2', { class: 'card-title' }, s.name),
      h('p', { class: 'muted' }, `${formatShort(new Date(s.start).toISOString().slice(0, 10))} · ${mins} ${t('דקות')}`),
      bodyMapForAll(s.exercises.map((e) => e.id)) ?? '',
      h('div', { class: 'gym-stats' },
        h('div', null, h('b', null, fmtVol(volume(s))), h('span', null, t('ק"ג נפח'))),
        h('div', null, h('b', null, String(doneSets(s).length)), h('span', null, t('סטים'))),
        h('div', null, h('b', null, String(prs.length)), h('span', null, t('שיאים')))),
      ...s.exercises.map((e) => h('div', { class: 'gym-sum gym-sum-ph' },
        exerciseById(e.id)?.img ? h('button', { class: 'ex-thumb-btn', type: 'button', 'aria-label': tr`צילומים והסבר: ${exName(e.id)}`, onclick: () => openExerciseSheet(e.id) }, exThumb(exerciseById(e.id), 'ex-thumb ex-thumb-sm')) : h('span'),
        h('div', null,
          h('strong', null, exName(e.id), prs.includes(e.id) ? h('span', { class: 'gym-pr' }, icon('trophy', 14), ' ', t('שיא')) : ''),
          h('span', { class: 'muted small' }, e.sets.map((x) => `${x.kg}×${x.reps}`).join(' · '))))),
      h('div', { class: 'gym-bar' },
        canStory ? storyBtn(fresh ? 'btn' : 'btn btn-primary') : '',
        hasBackend() ? h('button', { class: 'btn', type: 'button', onclick: share }, icon('share', 18), ' ', t('שיתוף בקהילה')) : '',
        h('button', { class: 'btn', type: 'button', onclick: () => { storeActive(newSession(s)); navigate(HASH.gym()); } }, icon('refresh', 18), ' ', t('לחזור על האימון')),
        confirmButton(t('מחיקה'), t('למחוק לצמיתות?'), () => { deleteSession(s.id); navigate(HASH.gym()); }, 'btn'))),
  );
}

/** Entry card for the Progress tab. */
export function strengthCard(): HTMLElement {
  const all = listSessions();
  return h('section', { class: 'card' },
    h('div', { class: 'tracker-head' },
      h('h2', { class: 'card-title' }, t('אימוני כוח')),
      h('a', { class: 'btn btn-primary', href: HASH.gym() }, icon('play', 18), ' ', loadActive() ? t('להמשיך אימון') : t('אימון כוח'))),
    h('p', { class: 'muted small' }, all.length ? tr`${all.length} אימונים · שיאים והתקדמות בכל תרגיל` : t('רישום תרגילים, סטים, משקל וחזרות, עם טיימר מנוחה ושיאים אישיים.')));
}
