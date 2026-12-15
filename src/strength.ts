/**
 * Strength training log (gym): exercises, sets of kg × reps, personal records.
 * Sessions are synced docs `st:<id>` like GPS workouts (`wo:`). Pure helpers here; the UI is in ui/strengthView.ts.
 */
import { docsWithPrefix, getDoc, putDoc } from './docs';
import { dayIndex, sundayOf } from './dates';
import { editWeek, getWeek } from './store';
import { t, tr } from './i18n';

export type Muscle = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core' | 'full';
/** Where an exercise can be done. */
export type Where = 'gym' | 'home' | 'both';
/** The equipment an exercise needs (one main item). */
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'band' | 'bodyweight' | 'chair' | 'bench' | 'kettlebell';
export interface Exercise {
  id: string; name: string; muscle: Muscle; bodyweight?: boolean;
  where: Where; eq: Equipment;
  /** Photo folder in free-exercise-db (public domain); files are public/exercises/<img>-0.webp and -1.webp. */
  img: string;
  /** Kept for old sessions only: not offered in the picker (no photo in the dataset). */
  hidden?: boolean;
}
export interface SetRow { kg: number; reps: number; done: boolean }
export interface SessionExercise { id: string; sets: SetRow[] }
export interface StrengthSession { id: string; name: string; start: number; end?: number; exercises: SessionExercise[]; note?: string; program?: string; tpl?: string }

export const MUSCLES: Record<Muscle, string> = { chest: 'חזה', back: 'גב', legs: 'רגליים', shoulders: 'כתפיים', arms: 'ידיים', core: 'בטן', full: 'כל הגוף' };

export const EXERCISES: Exercise[] = [
  // gym
  { id: 'bench', name: 'לחיצת חזה במוט', muscle: 'chest', where: 'gym', eq: 'barbell', img: 'Barbell_Bench_Press_-_Medium_Grip' },
  { id: 'dbbench', name: 'לחיצת חזה במשקולות', muscle: 'chest', where: 'gym', eq: 'dumbbell', img: 'Dumbbell_Bench_Press' },
  { id: 'incline', name: 'לחיצת חזה בשיפוע', muscle: 'chest', where: 'gym', eq: 'barbell', img: 'Barbell_Incline_Bench_Press_-_Medium_Grip' },
  { id: 'fly', name: 'פרפר', muscle: 'chest', where: 'gym', eq: 'dumbbell', img: 'Dumbbell_Flyes' },
  { id: 'pushup', name: 'שכיבות סמיכה', muscle: 'chest', bodyweight: true, where: 'both', eq: 'bodyweight', img: 'Pushups' },
  { id: 'dips', name: 'מקבילים', muscle: 'chest', bodyweight: true, where: 'gym', eq: 'bodyweight', img: 'Dips_-_Chest_Version' },
  { id: 'deadlift', name: 'דדליפט', muscle: 'back', where: 'gym', eq: 'barbell', img: 'Barbell_Deadlift' },
  { id: 'row', name: 'חתירה במוט', muscle: 'back', where: 'gym', eq: 'barbell', img: 'Bent_Over_Barbell_Row' },
  { id: 'dbrow', name: 'חתירה במשקולת', muscle: 'back', where: 'both', eq: 'dumbbell', img: 'One-Arm_Dumbbell_Row' },
  { id: 'pulldown', name: 'פולי עליון', muscle: 'back', where: 'gym', eq: 'cable', img: 'Wide-Grip_Lat_Pulldown' },
  { id: 'pullup', name: 'מתח', muscle: 'back', bodyweight: true, where: 'gym', eq: 'bodyweight', img: 'Pullups' },
  { id: 'cablerow', name: 'חתירה בכבל', muscle: 'back', where: 'gym', eq: 'cable', img: 'Seated_Cable_Rows' },
  { id: 'squat', name: 'סקוואט', muscle: 'legs', where: 'gym', eq: 'barbell', img: 'Barbell_Squat' },
  { id: 'legpress', name: 'לחיצת רגליים', muscle: 'legs', where: 'gym', eq: 'machine', img: 'Leg_Press' },
  { id: 'lunge', name: 'מכרעים', muscle: 'legs', where: 'both', eq: 'dumbbell', img: 'Dumbbell_Lunges' },
  { id: 'rdl', name: 'דדליפט רומני', muscle: 'legs', where: 'gym', eq: 'barbell', img: 'Romanian_Deadlift' },
  { id: 'legext', name: 'פשיטת ברכיים', muscle: 'legs', where: 'gym', eq: 'machine', img: 'Leg_Extensions' },
  { id: 'legcurl', name: 'כפיפת ברכיים', muscle: 'legs', where: 'gym', eq: 'machine', img: 'Lying_Leg_Curls' },
  { id: 'calf', name: 'הרמות עקבים', muscle: 'legs', where: 'gym', eq: 'machine', img: 'Standing_Calf_Raises' },
  { id: 'hipthrust', name: 'היפ טראסט', muscle: 'legs', where: 'gym', eq: 'barbell', img: 'Barbell_Hip_Thrust' },
  { id: 'ohp', name: 'לחיצת כתפיים', muscle: 'shoulders', where: 'gym', eq: 'barbell', img: 'Standing_Military_Press' },
  { id: 'dbohp', name: 'לחיצת כתפיים במשקולות', muscle: 'shoulders', where: 'both', eq: 'dumbbell', img: 'Dumbbell_Shoulder_Press' },
  { id: 'lateral', name: 'הרחקה לצדדים', muscle: 'shoulders', where: 'both', eq: 'dumbbell', img: 'Side_Lateral_Raise' },
  { id: 'facepull', name: 'פייס פול', muscle: 'shoulders', where: 'gym', eq: 'cable', img: 'Face_Pull' },
  { id: 'curl', name: 'כפיפת מרפקים', muscle: 'arms', where: 'gym', eq: 'barbell', img: 'Barbell_Curl' },
  { id: 'hammer', name: 'כפיפת פטישים', muscle: 'arms', where: 'both', eq: 'dumbbell', img: 'Hammer_Curls' },
  { id: 'triceps', name: 'פשיטת מרפקים בכבל', muscle: 'arms', where: 'gym', eq: 'cable', img: 'Triceps_Pushdown' },
  { id: 'skull', name: 'פרנץ\' פרס', muscle: 'arms', where: 'gym', eq: 'barbell', img: 'EZ-Bar_Skullcrusher' },
  { id: 'plank', name: 'פלאנק (שניות)', muscle: 'core', bodyweight: true, where: 'both', eq: 'bodyweight', img: 'Plank' },
  { id: 'crunch', name: 'כפיפות בטן', muscle: 'core', bodyweight: true, where: 'both', eq: 'bodyweight', img: 'Crunches' },
  { id: 'legraise', name: 'הרמות רגליים', muscle: 'core', bodyweight: true, where: 'both', eq: 'bench', img: 'Flat_Bench_Lying_Leg_Raise' },
  { id: 'kb', name: 'קטלבל סווינג', muscle: 'full', where: 'both', eq: 'kettlebell', img: 'One-Arm_Kettlebell_Swings' },
  { id: 'burpee', name: 'ברפי', muscle: 'full', bodyweight: true, where: 'both', eq: 'bodyweight', img: '', hidden: true },
  { id: 'clean', name: 'קלין', muscle: 'full', where: 'gym', eq: 'barbell', img: 'Power_Clean' },
  // home: body weight, dumbbells, bands, a chair
  { id: 'bwsquat', name: 'סקוואט משקל גוף', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Bodyweight_Squat' },
  { id: 'bwlunge', name: 'לאנג\'ים בהליכה', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Bodyweight_Walking_Lunge' },
  { id: 'splitsquat', name: 'ספליט סקוואט', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Split_Squats' },
  { id: 'jumpsquat', name: 'סקוואט קפיצה', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Freehand_Jump_Squat' },
  { id: 'stepup', name: 'עלייה על מדרגה עם הרמת ברך', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bench', img: 'Step-up_with_Knee_Raise' },
  { id: 'bridge', name: 'גשר ישבן', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Butt_Lift_Bridge' },
  { id: 'slbridge', name: 'גשר ישבן ברגל אחת', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Single_Leg_Glute_Bridge' },
  { id: 'dbsquat', name: 'סקוואט עם משקולות יד', muscle: 'legs', where: 'home', eq: 'dumbbell', img: 'Dumbbell_Squat' },
  { id: 'dbrdl', name: 'דדליפט רגליים ישרות עם משקולות יד', muscle: 'legs', where: 'home', eq: 'dumbbell', img: 'Stiff-Legged_Dumbbell_Deadlift' },
  { id: 'bandsquat', name: 'סקוואט עם גומייה', muscle: 'legs', where: 'home', eq: 'band', img: 'Squats_-_With_Bands' },
  { id: 'inclinepush', name: 'שכיבות סמיכה בשיפוע', muscle: 'chest', bodyweight: true, where: 'home', eq: 'bench', img: 'Incline_Push-Up' },
  { id: 'declinepush', name: 'שכיבות סמיכה רגליים למעלה', muscle: 'chest', bodyweight: true, where: 'home', eq: 'bench', img: 'Decline_Push-Up' },
  { id: 'widepush', name: 'שכיבות סמיכה רחבות וצרות', muscle: 'chest', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Pushups_Close_and_Wide_Hand_Positions' },
  { id: 'floorpress', name: 'לחיצת רצפה עם משקולות יד', muscle: 'chest', where: 'home', eq: 'dumbbell', img: 'Dumbbell_Floor_Press' },
  { id: 'chairdips', name: 'דיפס על כיסא', muscle: 'arms', bodyweight: true, where: 'home', eq: 'chair', img: 'Bench_Dips' },
  { id: 'dbrow2', name: 'חתירה בשתי משקולות יד', muscle: 'back', where: 'home', eq: 'dumbbell', img: 'Bent_Over_Two-Dumbbell_Row' },
  { id: 'superman', name: 'סופרמן', muscle: 'back', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Superman' },
  { id: 'bandflye', name: 'פרפר אחורי עם גומייה', muscle: 'back', where: 'home', eq: 'band', img: 'Back_Flyes_-_With_Bands' },
  { id: 'bandpull', name: 'פתיחת גומייה', muscle: 'shoulders', where: 'home', eq: 'band', img: 'Band_Pull_Apart' },
  { id: 'bandpress', name: 'לחיצת כתפיים עם גומייה', muscle: 'shoulders', where: 'home', eq: 'band', img: 'Shoulder_Press_-_With_Bands' },
  { id: 'bandlateral', name: 'הרחקה לצדדים עם גומייה', muscle: 'shoulders', where: 'home', eq: 'band', img: 'Lateral_Raise_-_With_Bands' },
  { id: 'arnold', name: 'לחיצת ארנולד', muscle: 'shoulders', where: 'home', eq: 'dumbbell', img: 'Arnold_Dumbbell_Press' },
  { id: 'reversefly', name: 'פרפר אחורי עם משקולות יד', muscle: 'shoulders', where: 'home', eq: 'dumbbell', img: 'Reverse_Flyes' },
  { id: 'dbcurl', name: 'כפיפת מרפקים עם משקולות יד', muscle: 'arms', where: 'home', eq: 'dumbbell', img: 'Dumbbell_Bicep_Curl' },
  { id: 'kickback', name: 'קיקבק ליד אחורית', muscle: 'arms', where: 'home', eq: 'dumbbell', img: 'Tricep_Dumbbell_Kickback' },
  { id: 'bandskull', name: 'פשיטת מרפקים עם גומייה', muscle: 'arms', where: 'home', eq: 'band', img: 'Band_Skull_Crusher' },
  { id: 'sideplank', name: 'פלאנק צידי (שניות)', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Side_Bridge' },
  { id: 'mountain', name: 'טיפוס הרים', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Mountain_Climbers' },
  { id: 'russian', name: 'טוויסט רוסי', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Russian_Twist' },
  { id: 'deadbug', name: 'דד באג', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Dead_Bug' },
  { id: 'flutter', name: 'בעיטות פרפר', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Flutter_Kicks' },
  { id: 'airbike', name: 'אופניים באוויר', muscle: 'core', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Air_Bike' },
  // stretching (held in seconds)
  { id: 'catcow', name: 'חתול-פרה (שניות)', muscle: 'back', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Cat_Stretch' },
  { id: 'childpose', name: 'תנוחת הילד (שניות)', muscle: 'back', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Childs_Pose' },
  { id: 'kneeschest', name: 'ברכיים לחזה בשכיבה (שניות)', muscle: 'back', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Hug_Knees_To_Chest' },
  { id: 'spinestretch', name: 'סיבוב גב בישיבה על כיסא (שניות)', muscle: 'back', bodyweight: true, where: 'home', eq: 'chair', img: 'Spinal_Stretch' },
  { id: 'hamstretch', name: 'מתיחת ירך אחורית בישיבה (שניות)', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Seated_Floor_Hamstring_Stretch' },
  { id: 'hipflexor', name: 'מתיחת מכופפי ירך על הברך (שניות)', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Kneeling_Hip_Flexor' },
  { id: 'lungetwist', name: 'לאנג׳ עם סיבוב גוף (שניות)', muscle: 'full', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Worlds_Greatest_Stretch' },
  { id: 'calfwall', name: 'מתיחת שוק מול קיר (שניות)', muscle: 'legs', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Calf_Stretch_Hands_Against_Wall' },
  { id: 'chestopen', name: 'פתיחת חזה, מרפקים לאחור (שניות)', muscle: 'chest', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Elbows_Back' },
  { id: 'tricepstretch', name: 'מתיחת יד אחורית מעל הראש (שניות)', muscle: 'arms', bodyweight: true, where: 'home', eq: 'bodyweight', img: 'Triceps_Stretch' },
];
export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id);
export const WHERE_NAMES: Record<'gym' | 'home', string> = { gym: 'חדר כושר', home: 'בבית' };
export const EQ_NAMES: Record<Equipment, string> = {
  barbell: 'מוט', dumbbell: 'משקולות יד', machine: 'מכונה', cable: 'כבל', band: 'גומייה', bodyweight: 'משקל גוף', chair: 'כיסא', bench: 'ספסל', kettlebell: 'קטלבל',
};
/** Exercises for a place: 'both' fits either; 'all' is no filter. */
export const fitsWhere = (e: Exercise, w: 'gym' | 'home' | 'all') => w === 'all' || e.where === 'both' || e.where === w;
/** The photo files of an exercise (start and end position). */
export const exerciseImages = (e: Exercise): [string, string] | null => (e.img ? [`exercises/${e.img}-0.webp`, `exercises/${e.img}-1.webp`] : null);
/** A small photo (240 px) for lists; the two full photos are for the info sheet. */
export const exerciseThumb = (e: Exercise): string | null => (e.img ? `exercises/${e.img}-t.webp` : null);
/** The exercises offered in the picker. */
export const pickable = () => EXERCISES.filter((e) => !e.hidden);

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
  bwsquat: [['quads', 'glutes'], ['hamstrings']], bwlunge: [['quads', 'glutes'], ['hamstrings', 'calves']], splitsquat: [['quads', 'glutes'], ['hamstrings']],
  jumpsquat: [['quads', 'glutes'], ['calves']], stepup: [['quads', 'glutes'], ['hamstrings', 'abs']], bridge: [['glutes'], ['hamstrings', 'lowerback']],
  slbridge: [['glutes'], ['hamstrings']], dbsquat: [['quads', 'glutes'], ['hamstrings']], dbrdl: [['hamstrings', 'glutes'], ['lowerback']],
  bandsquat: [['quads', 'glutes'], ['hamstrings']], inclinepush: [['chest'], ['triceps', 'shoulders']], declinepush: [['chest', 'shoulders'], ['triceps']],
  widepush: [['chest', 'triceps'], ['shoulders']], floorpress: [['chest'], ['triceps', 'shoulders']], chairdips: [['triceps'], ['chest', 'shoulders']],
  dbrow2: [['lats'], ['biceps', 'traps']], superman: [['lowerback'], ['glutes', 'hamstrings']], bandflye: [['traps', 'shoulders'], ['lats']],
  bandpull: [['shoulders'], ['traps']], bandpress: [['shoulders'], ['triceps']], bandlateral: [['shoulders'], ['traps']], arnold: [['shoulders'], ['triceps']],
  reversefly: [['shoulders'], ['traps']], dbcurl: [['biceps'], ['forearms']], kickback: [['triceps'], []], bandskull: [['triceps'], []],
  sideplank: [['obliques'], ['abs', 'shoulders']], mountain: [['abs'], ['shoulders', 'quads']], russian: [['obliques'], ['abs']],
  deadbug: [['abs'], ['obliques']], flutter: [['abs'], ['quads']], airbike: [['abs', 'obliques'], []],
  catcow: [['lowerback'], ['abs']], childpose: [['lowerback', 'lats'], ['shoulders']], kneeschest: [['lowerback'], ['glutes']],
  spinestretch: [['obliques', 'lowerback'], ['glutes']], hamstretch: [['hamstrings'], ['calves', 'lowerback']], hipflexor: [['quads'], ['abs']],
  lungetwist: [['hamstrings', 'glutes'], ['quads', 'obliques']], calfwall: [['calves'], []], chestopen: [['chest'], ['shoulders']],
  tricepstretch: [['triceps'], ['lats']],
};

// ---------------------------------------------------------------- ready-made templates

export interface TemplateExercise { id: string; sets: number; reps: number }
export interface Template { id: string; name: string; hint: string; where: 'gym' | 'home'; ex: TemplateExercise[] }
const tx = (id: string, sets: number, reps: number): TemplateExercise => ({ id, sets, reps });
/** Six gym splits and five home workouts. Names and hints are Hebrew keys, translated where shown. */
export const TEMPLATES: Template[] = [
  { id: 'fullbody', where: 'gym', name: 'גוף מלא למתחילים', hint: 'פעמיים-שלוש בשבוע, תרגילים בסיסיים ובטוחים',
    ex: [tx('legpress', 3, 12), tx('dbbench', 3, 10), tx('pulldown', 3, 10), tx('dbohp', 3, 10), tx('legcurl', 3, 12), tx('plank', 3, 30)] },
  { id: 'push', where: 'gym', name: 'דחיפה', hint: 'חזה, כתפיים ויד אחורית',
    ex: [tx('bench', 4, 8), tx('incline', 3, 10), tx('ohp', 3, 8), tx('lateral', 3, 12), tx('triceps', 3, 12), tx('dips', 3, 10)] },
  { id: 'pull', where: 'gym', name: 'משיכה', hint: 'גב, יד קדמית ואמות',
    ex: [tx('deadlift', 3, 5), tx('pullup', 3, 8), tx('row', 4, 8), tx('cablerow', 3, 10), tx('facepull', 3, 15), tx('curl', 3, 12), tx('hammer', 3, 12)] },
  { id: 'legs', where: 'gym', name: 'רגליים', hint: 'ארבע ראשי, המסטרינג, ישבן ושוקיים',
    ex: [tx('squat', 4, 8), tx('rdl', 3, 10), tx('legpress', 3, 12), tx('lunge', 3, 10), tx('legcurl', 3, 12), tx('calf', 4, 15)] },
  { id: 'upper', where: 'gym', name: 'פלג גוף עליון', hint: 'חזה, גב, כתפיים וידיים באימון אחד',
    ex: [tx('bench', 4, 8), tx('row', 4, 8), tx('ohp', 3, 10), tx('pulldown', 3, 10), tx('curl', 3, 12), tx('triceps', 3, 12)] },
  { id: 'lower', where: 'gym', name: 'פלג גוף תחתון', hint: 'רגליים, ישבן ובטן',
    ex: [tx('squat', 4, 8), tx('rdl', 3, 10), tx('hipthrust', 3, 10), tx('legext', 3, 12), tx('legcurl', 3, 12), tx('calf', 3, 15), tx('legraise', 3, 12)] },
  // home
  { id: 'homefull', where: 'home', name: 'גוף מלא בלי ציוד', hint: 'רק משקל גוף ומקום על הרצפה',
    ex: [tx('bwsquat', 3, 15), tx('pushup', 3, 10), tx('bridge', 3, 15), tx('superman', 3, 12), tx('plank', 3, 30), tx('mountain', 3, 20)] },
  { id: 'homeupper', where: 'home', name: 'פלג גוף עליון בבית', hint: 'משקולות יד, כיסא וגומייה',
    ex: [tx('pushup', 3, 12), tx('dbrow2', 3, 12), tx('arnold', 3, 10), tx('chairdips', 3, 12), tx('dbcurl', 3, 12), tx('bandpull', 3, 15)] },
  { id: 'homelegs', where: 'home', name: 'רגליים וישבן בבית', hint: 'משקולות יד ומדרגה או כיסא יציב',
    ex: [tx('dbsquat', 3, 12), tx('splitsquat', 3, 10), tx('dbrdl', 3, 12), tx('slbridge', 3, 12), tx('stepup', 3, 10), tx('jumpsquat', 3, 10)] },
  { id: 'homecore', where: 'home', name: 'בטן וליבה', hint: 'שישה תרגילי ליבה, בלי ציוד',
    ex: [tx('plank', 3, 40), tx('sideplank', 3, 30), tx('deadbug', 3, 12), tx('russian', 3, 20), tx('flutter', 3, 20), tx('airbike', 3, 20)] },
  { id: 'homeband', where: 'home', name: 'גומיות בלבד', hint: 'גומיית התנגדות אחת לכל הגוף',
    ex: [tx('bandsquat', 3, 15), tx('bandpress', 3, 12), tx('bandflye', 3, 15), tx('bandlateral', 3, 15), tx('bandskull', 3, 12), tx('bandpull', 3, 15)] },
  { id: 'yoga15', where: 'home', name: 'יוגה ומתיחות, 15 דקות', hint: 'עשר תנוחות מתיחה רגועות, בלי ציוד. סט אחד הוא החזקה בשניות',
    ex: [tx('catcow', 2, 40), tx('childpose', 2, 45), tx('lungetwist', 2, 40), tx('hipflexor', 2, 40), tx('hamstretch', 2, 45),
      tx('calfwall', 2, 30), tx('spinestretch', 2, 40), tx('chestopen', 2, 30), tx('tricepstretch', 2, 30), tx('kneeschest', 2, 45)] },
  // lower body and back focus (the 8-week strength program, at the gym or at home)
  { id: 'lowergym', where: 'gym', name: 'ישבן ורגליים', hint: 'היפ טראסט, סקוואט ודדליפט רומני',
    ex: [tx('hipthrust', 4, 10), tx('squat', 3, 8), tx('rdl', 3, 10), tx('legcurl', 3, 12), tx('lunge', 3, 10), tx('calf', 3, 15)] },
  { id: 'backgym', where: 'gym', name: 'גב וכתפיים', hint: 'משיכות, חתירות ויציבה',
    ex: [tx('pulldown', 4, 10), tx('cablerow', 3, 10), tx('dbrow', 3, 10), tx('facepull', 3, 15), tx('lateral', 3, 12), tx('plank', 3, 40)] },
  { id: 'fullgym', where: 'gym', name: 'גוף מלא, דגש על רגליים', hint: 'רגליים וגב, ועוד קצת חזה ובטן',
    ex: [tx('squat', 3, 8), tx('hipthrust', 3, 10), tx('pulldown', 3, 10), tx('dbbench', 3, 10), tx('legcurl', 3, 12), tx('plank', 3, 40)] },
  { id: 'lowerhome', where: 'home', name: 'ישבן ורגליים עם משקולות יד', hint: 'סקוואט, דדליפט וגשר ישבן',
    ex: [tx('dbsquat', 4, 12), tx('dbrdl', 3, 12), tx('slbridge', 3, 12), tx('splitsquat', 3, 10), tx('stepup', 3, 10), tx('bandsquat', 3, 15)] },
  { id: 'backhome', where: 'home', name: 'גב וכתפיים בבית', hint: 'משקולות יד וגומייה ליציבה וגב חזק',
    ex: [tx('dbrow2', 4, 12), tx('bandflye', 3, 15), tx('reversefly', 3, 12), tx('superman', 3, 12), tx('arnold', 3, 10), tx('sideplank', 3, 30)] },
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
