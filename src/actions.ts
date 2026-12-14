/** Actions the assistant asked to perform; applied locally (then synced like any edit). */
import { formatShort, sundayOf, dayIndex } from './dates';
import { sportFromLabel, sportMark } from './model';
import { editWeek, getWeek } from './store';
import type { Mark, Week } from './types';
import { t, tr } from './i18n';
import { getWater, setWater, waterGoal } from './food';
import { activePlan, planDef, todayState } from './plans';
import { todayISO } from './dates';
import { HASH } from './ui/router';

export interface AgentAction {
  type: 'mark_meal' | 'log_sport' | 'set_weight' | 'set_note' | 'cell_text' | 'open_page' | 'add_water' | 'start_plan';
  /** add_water: how many glasses to add today (1–8). */
  glasses?: number;
  date?: string;
  meal?: 'breakfast' | 'lunch' | 'dinner';
  row?: 'breakfast' | 'lunch' | 'dinner';
  mark?: Mark | 'clear';
  status?: Mark | 'clear';
  label?: string;
  kg?: number;
  text?: string;
  page?: string;
}

const MEAL = { breakfast: 'ארוחת בוקר', lunch: 'ארוחת צהריים', dinner: 'ארוחת ערב' } as const;
const PAGES: Record<string, string> = { week: '#week', history: '#history', rewards: '#rewards', share: '#share', profile: '#profile', settings: '#prefs' };

export interface Applied { summary: string[]; undo: () => void }

/** Apply actions; returns human-readable lines and an undo that restores the touched weeks. */
export function applyActions(actions: AgentAction[]): Applied {
  const before = new Map<string, Week>();
  const keep = (sunday: string) => { if (!before.has(sunday)) before.set(sunday, structuredClone(getWeek(sunday))); };
  const summary: string[] = [];
  const undoMore: (() => void)[] = [];
  for (const a of actions) {
    if (a.type === 'add_water') {
      const today = todayISO(), was = getWater(today);
      const now = setWater(today, was + Math.max(1, Math.min(8, Math.round(Number(a.glasses) || 1))));
      undoMore.push(() => setWater(today, was));
      summary.push(tr`מים היום: ${now} מתוך ${waterGoal()} כוסות`);
      continue;
    }
    if (a.type === 'start_plan') {
      summary.push(startPlanWorkout());
      continue;
    }
    if (a.type === 'open_page') {
      if (a.page && PAGES[a.page]) location.hash = PAGES[a.page];
      continue;
    }
    if (!a.date || !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) continue;
    const sunday = sundayOf(a.date);
    const i = dayIndex(a.date);
    const when = formatShort(a.date);
    keep(sunday);
    if (a.type === 'mark_meal' && a.meal && MEAL[a.meal]) {
      const m = a.mark === 'clear' ? null : (a.mark as Mark);
      editWeek(sunday, (w) => {
        w.days[i][a.meal!] = m;
        if (w.days[i].text?.[a.meal!]) delete w.days[i].text![a.meal!];
      });
      summary.push(tr`${t(MEAL[a.meal])} ${when}: ${m ?? t('נוקה')}`);
    } else if (a.type === 'log_sport') {
      editWeek(sunday, (w) => {
        w.days[i].sport = a.status === 'V' ? (a.label ? sportFromLabel(a.label) : { status: 'V', countsAsWorkout: true }) : sportMark(a.status === 'clear' ? null : (a.status as 'X' | '-'));
      });
      summary.push(tr`ספורט ${when}: ${a.status === 'V' ? a.label || 'V' : a.status === 'clear' ? t('נוקה') : a.status}`);
    } else if (a.type === 'set_weight' && typeof a.kg === 'number') {
      editWeek(sunday, (w) => (w.startWeight = Math.round(a.kg! * 10) / 10));
      summary.push(tr`שקילה לשבוע ${formatShort(sunday)}: ${a.kg} ק"ג`);
    } else if (a.type === 'set_note' && a.text) {
      editWeek(sunday, (w) => (w.note = a.text));
      summary.push(tr`הערה לשבוע ${formatShort(sunday)}`);
    } else if (a.type === 'cell_text' && a.row && MEAL[a.row] && a.text) {
      editWeek(sunday, (w) => {
        w.days[i][a.row!] = null;
        w.days[i].text = { ...w.days[i].text, [a.row!]: a.text };
      });
      summary.push(tr`${t(MEAL[a.row])} ${when}: "${a.text}"`);
    }
  }
  return {
    summary,
    undo: () => { before.forEach((w, sunday) => editWeek(sunday, (cur) => Object.assign(cur, structuredClone(w)))); undoMore.forEach((f) => f()); },
  };
}

/** "תתחיל לי את אימון התוכנית": a run opens the GPS workout; other plans open Today at the plan card. */
export function startPlanWorkout(today = todayISO()): string {
  const a = activePlan();
  const p = a && planDef(a.planId);
  if (!a || !p) { location.hash = HASH.plans; return t('אין תוכנית פעילה. פתחתי את מסך התוכניות.'); }
  const st = todayState(a, p, today);
  if (st.state === 'finished') return t('סיימת את כל האימונים בתוכנית!');
  if (st.state === 'doneToday') return t('האימון של היום בתוכנית כבר בוצע');
  const s = p.session(st.index);
  if (s.kind === 'run') location.hash = HASH.workout();
  else {
    location.hash = '#week';
    setTimeout(() => document.querySelector('.plan-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
  }
  return tr`פתחתי את האימון: ${s.headline}`;
}

