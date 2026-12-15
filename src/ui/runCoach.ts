/** Walk-run coach on the GPS screen for a run-plan session: what to do now, time left, round, with beeps and vibration. */
import { h } from './dom';
import { icon } from './icons';
import { t, tr } from '../i18n';
import { phaseAt } from '../intervals';
import { planDef, runPhases, weekAndSession, type RunPhase } from '../plans';
import { beep } from './beep';

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** What is running after `moving` seconds of moving time (pauses don't count). */
export function coachAt(phases: RunPhase[], moving: number): { phase: RunPhase; left: number | null; next: RunPhase | null } | null {
  const at = phaseAt(phases, moving);
  if (at) return { phase: phases[at.index], left: at.left, next: phases[at.index + 1] ?? null };
  const last = phases[phases.length - 1];
  return last && last.secs === 0 ? { phase: last, left: null, next: null } : null;
}

export function runCoach(index: number): { el: HTMLElement; update: (moving: number, started: boolean) => void } {
  const plan = planDef('run5k')!;
  const phases = runPhases(index);
  const { week, session } = weekAndSession(index, plan.perWeek);
  const now = h('p', { class: 'rc-now' });
  const left = h('p', { class: 'rc-left', role: 'timer' });
  const sub = h('p', { class: 'rc-sub muted small' });
  const live = h('p', { class: 'sr-only', 'aria-live': 'assertive' });
  const el = h('section', { class: 'rc', 'aria-label': t('הדרכת הליכה וריצה') },
    h('p', { class: 'rc-title' }, icon('run', 18), ' ', tr`${plan.name()} · שבוע ${week}, אימון ${session}`),
    h('p', { class: 'muted small' }, plan.session(index).headline),
    now, left, sub, live);
  let lastKey = '';
  const name = (p: RunPhase) => (p.kind === 'run' ? t('ריצה') : p.round === 0 ? t('הליכת חימום') : p.round > p.rounds ? t('הליכת שחרור') : t('הליכה'));
  const update = (moving: number, started: boolean) => {
    if (!started) { el.dataset.kind = ''; now.textContent = t('מתחילים בהליכה מהירה של 5 דקות'); left.textContent = ''; sub.textContent = tr`${phases.length} שלבים`; return; }
    const c = coachAt(phases, moving);
    if (!c) { el.dataset.kind = 'done'; now.textContent = t('סיימת את האימון! אפשר לשמור.'); left.textContent = ''; sub.textContent = ''; if (lastKey !== 'done') { lastKey = 'done'; live.textContent = now.textContent; beep(true); navigator.vibrate?.([200, 100, 400]); } return; }
    el.dataset.kind = c.phase.kind;
    now.textContent = c.left === null ? t('רצים עד 5 ק"מ') : name(c.phase);
    left.textContent = c.left === null ? '' : mmss(c.left);
    sub.textContent = c.phase.kind === 'run' && c.phase.rounds > 1 ? tr`סבב ${c.phase.round} מתוך ${c.phase.rounds}` : c.next ? tr`אחר כך: ${name(c.next)}` : '';
    const key = phases.indexOf(c.phase) + '';
    if (key !== lastKey) {
      const first = lastKey === '';
      lastKey = key;
      live.textContent = c.left === null ? now.textContent : tr`${name(c.phase)}, ${mmss(c.left)}`;
      if (!first) { beep(c.phase.kind === 'run'); navigator.vibrate?.(c.phase.kind === 'run' ? [300] : [120, 80, 120]); }
    }
  };
  return { el, update };
}
