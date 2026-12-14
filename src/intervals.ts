/** Interval timer plans: HIIT, Tabata and EMOM, as a list of phases. Pure; the UI is ui/intervalTimer.ts. */

export type IntervalMode = 'hiit' | 'tabata' | 'emom';
export type PhaseKind = 'prep' | 'work' | 'rest';
export interface Phase { kind: PhaseKind; secs: number; round: number; rounds: number }
export interface IntervalCfg { work: number; rest: number; rounds: number; prep: number }

export const DEFAULTS: Record<IntervalMode, IntervalCfg> = {
  hiit: { work: 40, rest: 20, rounds: 8, prep: 10 },
  tabata: { work: 20, rest: 10, rounds: 8, prep: 10 },
  emom: { work: 60, rest: 0, rounds: 10, prep: 10 },
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));
/** Keeps the settings sane: work 5–600 s, rest 0–600 s, rounds 1–60, prep 0–60 s. Tabata is always 20/10. */
export function normalize(mode: IntervalMode, c: Partial<IntervalCfg>): IntervalCfg {
  const d = DEFAULTS[mode];
  const cfg = { work: clamp(c.work ?? d.work, 5, 600), rest: clamp(c.rest ?? d.rest, 0, 600), rounds: clamp(c.rounds ?? d.rounds, 1, 60), prep: clamp(c.prep ?? d.prep, 0, 60) };
  if (mode === 'tabata') { cfg.work = 20; cfg.rest = 10; }
  if (mode === 'emom') { cfg.work = 60; cfg.rest = 0; }
  return cfg;
}

/** The phases in order. No rest after the last round. EMOM: one 60-second block per minute. */
export function buildPhases(mode: IntervalMode, c: Partial<IntervalCfg>): Phase[] {
  const cfg = normalize(mode, c);
  const out: Phase[] = [];
  if (cfg.prep) out.push({ kind: 'prep', secs: cfg.prep, round: 0, rounds: cfg.rounds });
  for (let r = 1; r <= cfg.rounds; r++) {
    out.push({ kind: 'work', secs: cfg.work, round: r, rounds: cfg.rounds });
    if (cfg.rest && r < cfg.rounds) out.push({ kind: 'rest', secs: cfg.rest, round: r, rounds: cfg.rounds });
  }
  return out;
}

export const totalSecs = (phases: Phase[]) => phases.reduce((s, p) => s + p.secs, 0);

/** Which phase is running after `elapsed` seconds, and how many seconds are left in it (null when done). */
export function phaseAt(phases: { secs: number }[], elapsed: number): { index: number; left: number } | null {
  let t = elapsed;
  for (let i = 0; i < phases.length; i++) {
    if (t < phases[i].secs) return { index: i, left: Math.ceil(phases[i].secs - t) };
    t -= phases[i].secs;
  }
  return null;
}
