import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { EQ_NAMES, EXERCISES, MUSCLE_MAP, TEMPLATES, exerciseImages, exerciseThumb, fitsWhere, pickable, type StrengthSession } from '../src/strength';
import { PROGRAMS, nextSession, position, progressTarget, recordSession, startProgram } from '../src/programs';
import { platesFor, percentTable } from '../src/plates';
import { buildPhases, normalize, phaseAt, totalSecs } from '../src/intervals';

describe('exercise library', () => {
  it('every offered exercise has a photo pair (≤ 40 KB), a place, equipment and a muscle map', () => {
    for (const e of pickable()) {
      expect(['gym', 'home', 'both']).toContain(e.where);
      expect(Object.keys(EQ_NAMES)).toContain(e.eq);
      expect(MUSCLE_MAP[e.id], e.id).toBeTruthy();
      const thumb = exerciseThumb(e)!;
      expect(existsSync('public/' + thumb), thumb).toBe(true);
      expect(statSync('public/' + thumb).size).toBeLessThanOrEqual(12 * 1024);
      const imgs = exerciseImages(e);
      expect(imgs, e.id).not.toBeNull();
      for (const f of imgs!) {
        expect(existsSync('public/' + f), f).toBe(true);
        expect(statSync('public/' + f).size).toBeLessThanOrEqual(40 * 1024);
      }
    }
  });
  it('only exercises without a photo are hidden, and ids are unique', () => {
    expect(EXERCISES.filter((e) => e.hidden).every((e) => !e.img)).toBe(true);
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
  });
  it('has at least 20 home-only exercises and filters by place', () => {
    expect(EXERCISES.filter((e) => e.where === 'home').length).toBeGreaterThanOrEqual(20);
    const home = EXERCISES.filter((e) => fitsWhere(e, 'home'));
    expect(home.some((e) => e.eq === 'barbell' || e.eq === 'machine' || e.eq === 'cable')).toBe(false);
    expect(home.some((e) => e.id === 'pushup')).toBe(true);
    expect(EXERCISES.filter((e) => fitsWhere(e, 'all')).length).toBe(EXERCISES.length);
  });
  it('has 6 gym templates and at least 4 home templates whose exercises fit home', () => {
    expect(TEMPLATES.filter((x) => x.where === 'gym').length).toBeGreaterThanOrEqual(6);
    const home = TEMPLATES.filter((x) => x.where === 'home');
    expect(home.length).toBeGreaterThanOrEqual(4);
    for (const tpl of home) for (const e of tpl.ex) expect(fitsWhere(EXERCISES.find((x) => x.id === e.id)!, 'home'), e.id).toBe(true);
  });
});

describe('multi-week programs', () => {
  const home = PROGRAMS.find((p) => p.id === 'home8')!, gym = PROGRAMS.find((p) => p.id === 'gym8')!;
  it('has the two 8-week programs, each pointing at real templates', () => {
    for (const p of [home, gym]) {
      expect(p.weeks).toBe(8);
      for (const id of p.rotation) expect(TEMPLATES.some((x) => x.id === id)).toBe(true);
    }
  });
  it('adds 2.5 kg or a rep only when every planned set hit the target', () => {
    const all = (reps: number, n = 3) => Array.from({ length: n }, () => ({ kg: 60, reps, done: true }));
    expect(progressTarget({ kg: 60, reps: 8 }, all(8), 3, false)).toEqual({ kg: 62.5, reps: 8 });
    expect(progressTarget({ kg: 60, reps: 8 }, all(7), 3, false)).toEqual({ kg: 60, reps: 8 });
    expect(progressTarget({ kg: 60, reps: 8 }, all(8, 2), 3, false)).toEqual({ kg: 60, reps: 8 });
    expect(progressTarget({ kg: 0, reps: 10 }, [{ kg: 0, reps: 10, done: true }, { kg: 0, reps: 12, done: true }], 2, true)).toEqual({ kg: 0, reps: 11 });
  });
  it('rotates sessions, counts weeks by sessions done, and carries targets forward', () => {
    let st = startProgram('gym8', 0);
    expect(position(st, gym)).toMatchObject({ week: 1, session: 1, finished: false });
    expect(position(st, gym).next?.id).toBe('push');
    const s1 = nextSession(st, gym, [], 'Push', 1, 's1')!;
    expect(s1).toMatchObject({ program: 'gym8', tpl: 'push' });
    s1.exercises.forEach((ex) => ex.sets.forEach((x) => { x.kg = 50; x.reps = 8; x.done = true; }));
    s1.end = 2;
    st = recordSession(st, gym, s1, [s1]);
    expect(st.done).toEqual(['s1']);
    expect(st.targets.bench).toEqual({ kg: 52.5, reps: 8 });
    expect(st.targets.dips).toEqual({ kg: 50, reps: 10 }); // 8 of 10 reps: the target stays
    expect(recordSession(st, gym, s1, [s1])).toBe(st); // counted once
    expect(position(st, gym).next?.id).toBe('pull');
    st = { ...st, done: ['a', 'b', 'c'] };
    expect(position(st, gym)).toMatchObject({ week: 2, session: 1 });
    st = { ...st, done: Array.from({ length: 24 }, (_, i) => 'x' + i) };
    expect(position(st, gym)).toMatchObject({ week: 8, finished: true, next: null });
    expect(nextSession(st, gym, [], 'x')).toBeNull();
  });
  it('starts from the last weight used when there is no target yet', () => {
    const past: StrengthSession = { id: 'p', name: 'x', start: 1, end: 2, exercises: [{ id: 'bench', sets: [{ kg: 70, reps: 5, done: true }] }] };
    const s = nextSession(startProgram('gym8'), gym, [past], 'Push')!;
    expect(s.exercises[0].sets[0]).toEqual({ kg: 70, reps: 8, done: false });
  });
});

describe('plate calculator', () => {
  it('loads plates per side on a 20 kg bar', () => {
    expect(platesFor(100)).toEqual({ perSide: [25, 15], total: 100, exact: true, tooLight: false });
    expect(platesFor(62.5).perSide).toEqual([20, 1.25]);
    expect(platesFor(20)).toMatchObject({ perSide: [], total: 20, exact: true });
    expect(platesFor(10)).toMatchObject({ perSide: [], tooLight: true, exact: false });
  });
  it('falls back to the closest weight below when not exact', () => {
    expect(platesFor(101)).toMatchObject({ perSide: [25, 15], total: 100, exact: false });
  });
  it('builds a % table from the estimated 1RM', () => {
    const t = percentTable(100);
    expect(t[0]).toEqual({ pct: 50, kg: 50 });
    expect(t.find((x) => x.pct === 85)!.kg).toBe(85);
    expect(percentTable(103).find((x) => x.pct === 75)!.kg).toBe(77.5);
  });
});

describe('interval timer', () => {
  it('builds Tabata as 8 × 20/10 with no rest after the last round', () => {
    const ph = buildPhases('tabata', { prep: 0, work: 99, rest: 99 });
    expect(ph.length).toBe(15);
    expect(ph[0]).toMatchObject({ kind: 'work', secs: 20, round: 1 });
    expect(ph[ph.length - 1].kind).toBe('work');
    expect(totalSecs(ph)).toBe(8 * 20 + 7 * 10);
  });
  it('builds EMOM as one minute per round and HIIT from the settings', () => {
    expect(buildPhases('emom', { rounds: 5, prep: 0 }).map((p) => p.secs)).toEqual([60, 60, 60, 60, 60]);
    const h = buildPhases('hiit', { work: 30, rest: 15, rounds: 3, prep: 5 });
    expect(h.map((p) => p.kind)).toEqual(['prep', 'work', 'rest', 'work', 'rest', 'work']);
    expect(normalize('hiit', { work: 1, rounds: 999 })).toMatchObject({ work: 5, rounds: 60 });
  });
  it('finds the running phase and the seconds left', () => {
    const ph = buildPhases('hiit', { work: 30, rest: 10, rounds: 2, prep: 0 });
    expect(phaseAt(ph, 0)).toEqual({ index: 0, left: 30 });
    expect(phaseAt(ph, 30.2)).toEqual({ index: 1, left: 10 });
    expect(phaseAt(ph, 69)).toEqual({ index: 2, left: 1 });
    expect(phaseAt(ph, 70)).toBeNull();
  });
});

import { REGIONS, regionLevel } from '../src/ui/bodyMap';
import { BACK_BODY, FRONT_BODY } from '../src/ui/bodyData';
import { M_NAMES, type M } from '../src/strength';

describe('anatomical muscle map', () => {
  it('maps every muscle name to regions that exist in the body data', () => {
    const regions = new Set([...FRONT_BODY, ...BACK_BODY].map(([r]) => r));
    for (const m of Object.keys(M_NAMES) as M[]) {
      expect(REGIONS[m].length, m).toBeGreaterThan(0);
      for (const r of REGIONS[m]) expect(regions.has(r), `${m} → ${r}`).toBe(true);
    }
  });
  it('colours primary over secondary, and every polygon has an even list of numbers', () => {
    expect(regionLevel('chest', ['chest'], ['triceps'])).toBe('p');
    expect(regionLevel('triceps', ['chest'], ['triceps'])).toBe('s');
    expect(regionLevel('head', ['chest'], [])).toBe('');
    expect(regionLevel('frontDelts', ['shoulders'], [])).toBe('p');
    for (const [, polys] of [...FRONT_BODY, ...BACK_BODY]) for (const p of polys) {
      const n = p.trim().split(/\s+/).map(Number);
      expect(n.length % 2).toBe(0);
      expect(n.every((x) => x >= 0 && x <= 2220)).toBe(true);
    }
  });
});
