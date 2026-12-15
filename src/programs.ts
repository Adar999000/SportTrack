/**
 * Multi-week strength programs (synced doc `gym:program`). Each program rotates a few templates, three
 * sessions a week for 8 weeks. Progression is automatic: when every planned set of an exercise was done
 * at the target reps, the next target adds 2.5 kg (weighted) or one rep (body weight).
 * A missed week never skips ahead: the week number follows the sessions done, not the calendar.
 */
import { getDoc, putDoc } from './docs';
import { exerciseById, lastSets, templateById, type StrengthSession, type Template } from './strength';

export interface Program {
  id: string; name: string; hint: string; where: 'gym' | 'home' | 'both'; weeks: number; perWeek: number; rotation: string[];
  /** Programs that can be done at the gym or at home: a rotation for each place (the user picks one at the start). */
  places?: { gym: string[]; home: string[] };
}
export const PROGRAMS: Program[] = [
  { id: 'home8', name: '8 שבועות מתחילים, בבית', hint: 'שלושה אימונים בשבוע: גוף מלא, עליון ורגליים. משקל גוף ומשקולות יד.', where: 'home', weeks: 8, perWeek: 3, rotation: ['homefull', 'homeupper', 'homelegs'] },
  { id: 'gym8', name: '8 שבועות כוח, בחדר כושר', hint: 'שלושה אימונים בשבוע: דחיפה, משיכה ורגליים, עם עלייה במשקל.', where: 'gym', weeks: 8, perWeek: 3, rotation: ['push', 'pull', 'legs'] },
  { id: 'women8', name: 'כוח לנשים, בבית ובחדר כושר', hint: 'שלושה אימונים בשבוע עם דגש על רגליים, ישבן וגב. בוחרים אם להתאמן בבית או בחדר כושר.', where: 'both', weeks: 8, perWeek: 3,
    rotation: ['lowergym', 'backgym', 'fullgym'], places: { gym: ['lowergym', 'backgym', 'fullgym'], home: ['lowerhome', 'backhome', 'homefull'] } },
];
export const programById = (id: string) => PROGRAMS.find((p) => p.id === id);

export interface Target { kg: number; reps: number }
export interface ProgramState { programId: string; startedAt: number; done: string[]; targets: Record<string, Target>; place?: 'gym' | 'home' }

const KEY = 'gym:program';
export const getProgram = (): ProgramState | null => getDoc<ProgramState>(KEY);
export const saveProgram = (s: ProgramState | null) => putDoc(KEY, s);
export const startProgram = (programId: string, now = Date.now(), place?: 'gym' | 'home'): ProgramState => ({ programId, startedAt: now, done: [], targets: {}, ...(place ? { place } : {}) });
/** The templates the program rotates for this user (by place when the program has two). */
export const rotationOf = (p: Program, st: ProgramState) => (p.places && st.place ? p.places[st.place] : p.rotation);

/** Weight step for weighted exercises. */
export const KG_STEP = 2.5;
/** Reps cap for body-weight exercises before a harder version is worth trying. */
export const REPS_CAP = 30;

export interface ProgramPos { week: number; session: number; total: number; finished: boolean; next: Template | null }
/** Where the user is: week (1-based), session within the week, and the next template. */
export function position(st: ProgramState, p: Program): ProgramPos {
  const n = st.done.length, total = p.weeks * p.perWeek;
  const finished = n >= total;
  return {
    week: Math.min(p.weeks, Math.floor(n / p.perWeek) + 1), session: (n % p.perWeek) + 1, total, finished,
    next: finished ? null : templateById(rotationOf(p, st)[n % rotationOf(p, st).length]) ?? null,
  };
}

/** The target of one exercise: saved target, else the last weight used with the template's reps. */
export function targetFor(st: ProgramState, exId: string, baseReps: number, all: StrengthSession[]): Target {
  const saved = st.targets[exId];
  if (saved) return saved;
  const prev = lastSets(exId, all);
  return { kg: prev[0]?.kg ?? 0, reps: baseReps };
}

/** The next session of the program, filled with the targets. */
export function nextSession(st: ProgramState, p: Program, all: StrengthSession[], name: string, now = Date.now(), id = Math.random().toString(36).slice(2, 10)): StrengthSession | null {
  const tpl = position(st, p).next;
  if (!tpl) return null;
  return {
    id, name, start: now, program: p.id, tpl: tpl.id,
    exercises: tpl.ex.map((e) => { const tg = targetFor(st, e.id, e.reps, all); return { id: e.id, sets: Array.from({ length: e.sets }, () => ({ kg: tg.kg, reps: tg.reps, done: false })) }; }),
  };
}

/**
 * The next target after a session: +2.5 kg (weighted) or +1 rep (body weight) when every planned set
 * reached the target reps, else unchanged. The weight starts from what was actually lifted when the
 * target had none yet (a first session) or when the user went heavier than planned.
 */
export function progressTarget(tg: Target, sets: { kg: number; reps: number; done: boolean }[], planned: number, bodyweight: boolean): Target {
  const done = sets.filter((x) => x.done);
  const used = done.length ? Math.min(...done.map((x) => x.kg)) : 0;
  const base = Math.max(tg.kg, used);
  const ok = done.filter((x) => x.reps >= tg.reps).length >= planned;
  if (!ok) return { kg: tg.kg > 0 ? tg.kg : used, reps: tg.reps };
  if (bodyweight || base <= 0) return { kg: base, reps: Math.min(REPS_CAP, tg.reps + 1) };
  return { kg: Math.round((base + KG_STEP) * 100) / 100, reps: tg.reps };
}

/**
 * Records a finished session in the program: counts it and moves each exercise's target.
 * The planned number of sets comes from the session's template.
 */
export function recordSession(st: ProgramState, p: Program, s: StrengthSession, all: StrengthSession[]): ProgramState {
  if (s.program !== p.id || st.done.includes(s.id)) return st;
  const tpl = s.tpl ? templateById(s.tpl) : null;
  const targets = { ...st.targets };
  for (const ex of s.exercises) {
    const plan = tpl?.ex.find((e) => e.id === ex.id);
    if (!plan) continue;
    const before = targetFor(st, ex.id, plan.reps, all.filter((x) => x.id !== s.id));
    targets[ex.id] = progressTarget(before, ex.sets, plan.sets, !!exerciseById(ex.id)?.bodyweight);
  }
  return { ...st, done: [...st.done, s.id], targets };
}
