/**
 * Strength training log (gym): exercises, sets of kg × reps, personal records.
 * Sessions are synced docs `st:<id>` like GPS workouts (`wo:`). Pure helpers here; the UI is in ui/strengthView.ts.
 */
import { docsWithPrefix, getDoc, putDoc } from './docs';
import { dayIndex, sundayOf } from './dates';
import { editWeek, getWeek } from './store';
import { t, tr } from './i18n';

export type Muscle = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'full';
export interface Exercise { id: string; name: string; muscle: Muscle; bodyweight?: boolean }
export interface SetRow { kg: number; reps: number; done: boolean }
export interface SessionExercise { id: string; sets: SetRow[] }
export interface StrengthSession { id: string; name: string; start: number; end?: number; exercises: SessionExercise[]; note?: string }

export const MUSCLES: Record<Muscle, string> = { chest: 'חזה', back: 'גב', legs: 'רגליים', shoulders: 'כתפיים', arms: 'ידיים', core: 'בטן', full: 'כל הגוף' };

export const EXERCISES: Exercise[] = [
  { id: 'bench', name: 'לחיצת חזה במוט', muscle: 'chest' },
  { id: 'dbbench', name: 'לחיצת חזה במשקולות', muscle: 'chest' },
  { id: 'incline', name: 'לחיצת חזה בשיפוע', muscle: 'chest' },
  { id: 'fly', name: 'פרפר', muscle: 'chest' },
  { id: 'pushup', name: 'שכיבות סמיכה', muscle: 'chest', bodyweight: true },
  { id: 'dips', name: 'מקבילים', muscle: 'chest', bodyweight: true },
  { id: 'deadlift', name: 'דדליפט', muscle: 'back' },
  { id: 'row', name: 'חתירה במוט', muscle: 'back' },
  { id: 'dbrow', name: 'חתירה במשקולת', muscle: 'back' },
  { id: 'pulldown', name: 'פולי עליון', muscle: 'back' },
  { id: 'pullup', name: 'מתח', muscle: 'back', bodyweight: true },
  { id: 'cablerow', name: 'חתירה בכבל', muscle: 'back' },
  { id: 'squat', name: 'סקוואט', muscle: 'legs' },
  { id: 'legpress', name: 'לחיצת רגליים', muscle: 'legs' },
  { id: 'lunge', name: 'מכרעים', muscle: 'legs' },
  { id: 'rdl', name: 'דדליפט רומני', muscle: 'legs' },
  { id: 'legext', name: 'פשיטת ברכיים', muscle: 'legs' },
  { id: 'legcurl', name: 'כפיפת ברכיים', muscle: 'legs' },
  { id: 'calf', name: 'הרמות עקבים', muscle: 'legs' },
  { id: 'hipthrust', name: 'היפ טראסט', muscle: 'legs' },
  { id: 'ohp', name: 'לחיצת כתפיים', muscle: 'shoulders' },
  { id: 'dbohp', name: 'לחיצת כתפיים במשקולות', muscle: 'shoulders' },
  { id: 'lateral', name: 'הרחקה לצדדים', muscle: 'shoulders' },
  { id: 'facepull', name: 'פייס פול', muscle: 'shoulders' },
  { id: 'curl', name: 'כפיפת מרפקים', muscle: 'arms' },
  { id: 'hammer', name: 'כפיפת פטישים', muscle: 'arms' },
  { id: 'triceps', name: 'פשיטת מרפקים בכבל', muscle: 'arms' },
  { id: 'skull', name: 'פרנץ\' פרס', muscle: 'arms' },
  { id: 'plank', name: 'פלאנק (שניות)', muscle: 'core', bodyweight: true },
  { id: 'crunch', name: 'כפיפות בטן', muscle: 'core', bodyweight: true },
  { id: 'legraise', name: 'הרמות רגליים', muscle: 'core', bodyweight: true },
  { id: 'kb', name: 'קטלבל סווינג', muscle: 'full' },
  { id: 'burpee', name: 'ברפי', muscle: 'full', bodyweight: true },
  { id: 'clean', name: 'קלין', muscle: 'full' },
];
export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);

export const listSessions = (): StrengthSession[] => docsWithPrefix<StrengthSession>('st:').map(([, s]) => s).filter((s) => s.end).sort((a, b) => b.start - a.start);
export const getSession = (id: string) => getDoc<StrengthSession>('st:' + id);
export const saveSession = (s: StrengthSession) => putDoc('st:' + s.id, s);
export const deleteSession = (id: string) => putDoc('st:' + id, null);

/** Estimated one-rep max (Epley). */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : Math.round(kg * (1 + reps / 30) * 10) / 10);
export const doneSets = (s: StrengthSession) => s.exercises.flatMap((e) => e.sets.filter((x) => x.done));
export const volume = (s: StrengthSession) => doneSets(s).reduce((v, x) => v + x.kg * x.reps, 0);

export interface Best { kg: number; reps: number; e1rm: number; at: number }
/** Best set per exercise across saved sessions (optionally before a time). */
export function bests(sessions: StrengthSession[], before = Infinity): Record<string, Best> {
  const out: Record<string, Best> = {};
  for (const s of sessions) {
    if (s.start >= before) continue;
    for (const ex of s.exercises) for (const set of ex.sets) {
      if (!set.done || set.reps <= 0) continue;
      const v = e1rm(set.kg, set.reps);
      const b = out[ex.id];
      if (!b || v > b.e1rm || (v === b.e1rm && set.kg > b.kg)) out[ex.id] = { kg: set.kg, reps: set.reps, e1rm: v, at: s.start };
    }
  }
  return out;
}
/** Exercises in `s` that beat every earlier session. */
export function prsIn(s: StrengthSession, all: StrengthSession[]): string[] {
  const prev = bests(all.filter((x) => x.id !== s.id), s.start);
  const now = bests([s]);
  return Object.keys(now).filter((id) => !prev[id] || now[id].e1rm > prev[id].e1rm);
}
/** The sets of the last time this exercise was done (to prefill "previous"). */
export function lastSets(exId: string, all: StrengthSession[], before = Infinity): SetRow[] {
  const s = all.filter((x) => x.start < before).find((x) => x.exercises.some((e) => e.id === exId && e.sets.some((r) => r.done)));
  return s?.exercises.find((e) => e.id === exId)?.sets.filter((r) => r.done) ?? [];
}
/** e1rm history for one exercise, oldest first. */
export function progressOf(exId: string, all: StrengthSession[]): { at: number; e1rm: number }[] {
  return all.map((s) => ({ at: s.start, b: bests([s])[exId] })).filter((x) => x.b).map((x) => ({ at: x.at, e1rm: x.b!.e1rm })).sort((a, b) => a.at - b.at);
}

/** Mark the day's sport cell V (counts as a workout and earns the usual coins). */
export function markSportFromSession(s: StrengthSession): boolean {
  const d = new Date(s.start);
  const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const sunday = sundayOf(iso), i = dayIndex(iso);
  if (getWeek(sunday).days[i].sport.status === 'V') return false;
  const label = tr`${s.name || t('אימון כוח')} · ${s.exercises.length} תרגילים`;
  editWeek(sunday, (wk) => { wk.days[i].sport = { status: 'V', label, countsAsWorkout: true }; });
  return getWeek(sunday).days[i].sport.status === 'V';
}

/** Detailed muscles for the body map. */
export type M = 'chest' | 'shoulders' | 'biceps' | 'triceps' | 'forearms' | 'abs' | 'obliques' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'lats' | 'traps' | 'lowerback';
export const M_NAMES: Record<M, string> = {
  chest: 'חזה', shoulders: 'כתפיים', biceps: 'יד קדמית', triceps: 'יד אחורית', forearms: 'אמות', abs: 'בטן', obliques: 'אלכסונים',
  quads: 'ארבע ראשי', hamstrings: 'המסטרינג', glutes: 'ישבן', calves: 'שוקיים', lats: 'גב רחב', traps: 'טרפזים', lowerback: 'גב תחתון',
};
/** [primary, secondary] muscles per exercise. */
export const MUSCLE_MAP: Record<string, [M[], M[]]> = {
  bench: [['chest'], ['triceps', 'shoulders']], dbbench: [['chest'], ['triceps', 'shoulders']], incline: [['chest', 'shoulders'], ['triceps']],
  fly: [['chest'], ['shoulders']], pushup: [['chest'], ['triceps', 'shoulders', 'abs']], dips: [['chest', 'triceps'], ['shoulders']],
  deadlift: [['hamstrings', 'glutes', 'lowerback'], ['traps', 'forearms', 'quads']], row: [['lats'], ['biceps', 'traps', 'lowerback']],
  dbrow: [['lats'], ['biceps', 'traps']], pulldown: [['lats'], ['biceps']], pullup: [['lats'], ['biceps', 'forearms']], cablerow: [['lats'], ['biceps', 'traps']],
  squat: [['quads', 'glutes'], ['hamstrings', 'lowerback', 'abs']], legpress: [['quads'], ['glutes']], lunge: [['quads', 'glutes'], ['hamstrings', 'calves']],
  rdl: [['hamstrings', 'glutes'], ['lowerback']], legext: [['quads'], []], legcurl: [['hamstrings'], []], calf: [['calves'], []], hipthrust: [['glutes'], ['hamstrings']],
  ohp: [['shoulders'], ['triceps', 'traps']], dbohp: [['shoulders'], ['triceps']], lateral: [['shoulders'], ['traps']], facepull: [['shoulders'], ['traps']],
  curl: [['biceps'], ['forearms']], hammer: [['biceps', 'forearms'], []], triceps: [['triceps'], []], skull: [['triceps'], []],
  plank: [['abs'], ['obliques', 'shoulders']], crunch: [['abs'], []], legraise: [['abs'], ['obliques']],
  kb: [['glutes', 'hamstrings'], ['lowerback', 'shoulders']], burpee: [['quads', 'chest'], ['shoulders', 'abs']], clean: [['glutes', 'quads', 'traps'], ['shoulders', 'hamstrings']],
};

// ---------------------------------------------------------------- ready-made templates

export interface TemplateExercise { id: string; sets: number; reps: number }
export interface Template { id: string; name: string; hint: string; ex: TemplateExercise[] }
const tx = (id: string, sets: number, reps: number): TemplateExercise => ({ id, sets, reps });
/** Six classic splits. Names and hints are Hebrew keys, translated where shown. */
export const TEMPLATES: Template[] = [
  { id: 'fullbody', name: 'גוף מלא למתחילים', hint: 'פעמיים-שלוש בשבוע, תרגילים בסיסיים ובטוחים',
    ex: [tx('legpress', 3, 12), tx('dbbench', 3, 10), tx('pulldown', 3, 10), tx('dbohp', 3, 10), tx('legcurl', 3, 12), tx('plank', 3, 30)] },
  { id: 'push', name: 'דחיפה', hint: 'חזה, כתפיים ויד אחורית',
    ex: [tx('bench', 4, 8), tx('incline', 3, 10), tx('ohp', 3, 8), tx('lateral', 3, 12), tx('triceps', 3, 12), tx('dips', 3, 10)] },
  { id: 'pull', name: 'משיכה', hint: 'גב, יד קדמית ואמות',
    ex: [tx('deadlift', 3, 5), tx('pullup', 3, 8), tx('row', 4, 8), tx('cablerow', 3, 10), tx('facepull', 3, 15), tx('curl', 3, 12), tx('hammer', 3, 12)] },
  { id: 'legs', name: 'רגליים', hint: 'ארבע ראשי, המסטרינג, ישבן ושוקיים',
    ex: [tx('squat', 4, 8), tx('rdl', 3, 10), tx('legpress', 3, 12), tx('lunge', 3, 10), tx('legcurl', 3, 12), tx('calf', 4, 15)] },
  { id: 'upper', name: 'פלג גוף עליון', hint: 'חזה, גב, כתפיים וידיים באימון אחד',
    ex: [tx('bench', 4, 8), tx('row', 4, 8), tx('ohp', 3, 10), tx('pulldown', 3, 10), tx('curl', 3, 12), tx('triceps', 3, 12)] },
  { id: 'lower', name: 'פלג גוף תחתון', hint: 'רגליים, ישבן ובטן',
    ex: [tx('squat', 4, 8), tx('rdl', 3, 10), tx('hipthrust', 3, 10), tx('legext', 3, 12), tx('legcurl', 3, 12), tx('calf', 3, 15), tx('legraise', 3, 12)] },
];
export const templateById = (id: string) => TEMPLATES.find((x) => x.id === id);

/** The main muscles a template works (primary muscles of its exercises, in order, no repeats). */
export function templateMuscles(tpl: Template): M[] {
  const out: M[] = [];
  tpl.ex.forEach((e) => (MUSCLE_MAP[e.id]?.[0] ?? []).forEach((m) => { if (!out.includes(m)) out.push(m); }));
  return out;
}

/**
 * A new session that opens with the template's exercises: the planned sets and reps,
 * and the weight from the last time each exercise was done (empty if never).
 */
export function sessionFromTemplate(tpl: Template, all: StrengthSession[], name: string, now = Date.now(), id = Math.random().toString(36).slice(2, 10)): StrengthSession {
  return {
    id, name, start: now,
    exercises: tpl.ex.map((e) => {
      const prev = lastSets(e.id, all);
      return { id: e.id, sets: Array.from({ length: e.sets }, (_, i) => ({ kg: prev[i]?.kg ?? prev[prev.length - 1]?.kg ?? 0, reps: e.reps, done: false })) };
    }),
  };
}

/** What a strength story shows: name, number of exercises, volume, PRs and the worked muscles. */
export interface GymStory { name: string; exercises: number; sets: number; volume: number; prs: number; primary: M[]; secondary: M[] }
export function gymStoryOf(s: StrengthSession, all: StrengthSession[]): GymStory {
  const p = new Set<M>(), sec = new Set<M>();
  s.exercises.forEach((e) => { const mm = MUSCLE_MAP[e.id]; if (mm) { mm[0].forEach((m) => p.add(m)); mm[1].forEach((m) => sec.add(m)); } });
  p.forEach((m) => sec.delete(m));
  return { name: s.name, exercises: s.exercises.length, sets: doneSets(s).length, volume: Math.round(volume(s)), prs: prsIn(s, all).length, primary: [...p], secondary: [...sec] };
}
