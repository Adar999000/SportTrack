import { describe, expect, it } from 'vitest';
import { runPhases, weekAndSession, planDef } from '../src/plans';
import { coachAt } from '../src/ui/runCoach';
import { PROGRAMS, position, rotationOf, startProgram } from '../src/programs';
import { EXERCISES, TEMPLATES, fitsWhere, templateById } from '../src/strength';

describe('0 to 5 km plan → GPS coach', () => {
  it('names the session as week / workout', () => {
    expect(weekAndSession(0)).toEqual({ week: 1, session: 1 });
    expect(weekAndSession(7)).toEqual({ week: 3, session: 2 });
    expect(planDef('run5k')!.weeks).toBe(8);
  });
  it('week 1: warm-up walk, 8 runs of 1 min with 1.5 min walks between, cool-down walk', () => {
    const ph = runPhases(0);
    expect(ph[0]).toMatchObject({ kind: 'walk', secs: 300, round: 0 });
    expect(ph.filter((p) => p.kind === 'run').map((p) => p.secs)).toEqual(Array(8).fill(60));
    expect(ph.filter((p) => p.kind === 'walk' && p.round >= 1 && p.round <= 8).every((p) => p.secs === 90)).toBe(true);
    expect(ph[ph.length - 1]).toMatchObject({ kind: 'walk', secs: 300 });
    expect(ph.length).toBe(1 + 8 + 7 + 1);
  });
  it('week 7 is one continuous run, and the last session is open-ended', () => {
    expect(runPhases(18).filter((p) => p.kind === 'run')).toEqual([{ kind: 'run', secs: 1200, round: 1, rounds: 1 }]);
    const last = runPhases(23);
    expect(last).toHaveLength(2);
    expect(last[1]).toMatchObject({ kind: 'run', secs: 0 });
  });
  it('the coach follows moving time and says what comes next', () => {
    const ph = runPhases(0);
    expect(coachAt(ph, 0)).toMatchObject({ phase: { kind: 'walk', round: 0 }, left: 300 });
    expect(coachAt(ph, 301)).toMatchObject({ phase: { kind: 'run', round: 1 }, left: 59, next: { kind: 'walk' } });
    const total = ph.reduce((s, p) => s + p.secs, 0);
    expect(coachAt(ph, total + 1)).toBeNull();
    expect(coachAt(runPhases(23), 4000)).toMatchObject({ phase: { kind: 'run', secs: 0 }, left: null });
  });
});

describe('more templates and programs', () => {
  it('has the 15-minute yoga and stretching template at home, about 15 minutes of holds', () => {
    const y = templateById('yoga15')!;
    expect(y.where).toBe('home');
    const secs = y.ex.reduce((s, e) => s + e.sets * e.reps, 0);
    expect(secs).toBeGreaterThanOrEqual(10 * 60);
    expect(secs).toBeLessThanOrEqual(15 * 60);
    for (const e of y.ex) expect(fitsWhere(EXERCISES.find((x) => x.id === e.id)!, 'home')).toBe(true);
  });
  it('the strength program can be done at the gym or at home, focused on lower body and back', () => {
    const p = PROGRAMS.find((x) => x.id === 'women8')!;
    expect(p.weeks).toBe(8);
    for (const place of ['gym', 'home'] as const) {
      const st = startProgram('women8', 0, place);
      const rot = rotationOf(p, st);
      expect(position(st, p).next?.id).toBe(rot[0]);
      for (const id of rot) {
        const tpl = templateById(id)!;
        expect(tpl, id).toBeTruthy();
        expect(tpl.where).toBe(place);
      }
      const muscles = rot.flatMap((id) => templateById(id)!.ex.map((e) => EXERCISES.find((x) => x.id === e.id)!.muscle));
      const lowerOrBack = muscles.filter((m) => m === 'legs' || m === 'back').length;
      expect(lowerOrBack / muscles.length).toBeGreaterThan(0.55);
    }
    // gender-neutral content: no gendered verbs in the hints of its templates
    for (const id of [...p.places!.gym, ...p.places!.home]) expect(templateById(id)!.hint).not.toMatch(/\/|תעשי|תעשה/);
  });
  it('every template points at known exercises', () => {
    for (const tpl of TEMPLATES) for (const e of tpl.ex) expect(EXERCISES.some((x) => x.id === e.id), `${tpl.id}:${e.id}`).toBe(true);
  });
});

import { GUIDE } from '../src/exerciseGuide';
import { EN } from '../src/i18n-en';

describe('exercise instructions', () => {
  it('every exercise has 3–4 steps and 2 tips, with no medical promises', () => {
    for (const e of EXERCISES) {
      const g = GUIDE[e.id];
      expect(g, e.id).toBeTruthy();
      expect(g.steps.length).toBeGreaterThanOrEqual(3);
      expect(g.steps.length).toBeLessThanOrEqual(4);
      expect(g.tips).toHaveLength(2);
      for (const x of [...g.steps, ...g.tips]) expect(x).not.toMatch(/מונע פציע|מרפא|מבטיח|מובטח/);
    }
  });
  it('every instruction, exercise, template and program string has English', () => {
    const keys = [
      ...Object.values(GUIDE).flatMap((g) => [...g.steps, ...g.tips]),
      ...EXERCISES.map((e) => e.name),
      ...TEMPLATES.flatMap((x) => [x.name, x.hint]),
      ...PROGRAMS.flatMap((x) => [x.name, x.hint]),
    ];
    const missing = keys.filter((k) => !EN[k]);
    expect(missing).toEqual([]);
  });
});
