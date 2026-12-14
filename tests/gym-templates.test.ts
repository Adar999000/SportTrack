import { describe, expect, it } from 'vitest';
import { EXERCISES, MUSCLE_MAP, TEMPLATES, gymStoryOf, sessionFromTemplate, templateById, templateMuscles, type StrengthSession } from '../src/strength';

describe('strength templates', () => {
  it('has the six splits, each with known exercises and sane sets', () => {
    expect(TEMPLATES.filter((x) => x.where === 'gym').map((x) => x.id).slice(0, 6)).toEqual(['fullbody', 'push', 'pull', 'legs', 'upper', 'lower']);
    for (const tpl of TEMPLATES) {
      expect(tpl.ex.length).toBeGreaterThanOrEqual(5);
      expect(new Set(tpl.ex.map((e) => e.id)).size).toBe(tpl.ex.length);
      for (const e of tpl.ex) {
        expect(EXERCISES.some((x) => x.id === e.id)).toBe(true);
        expect(MUSCLE_MAP[e.id]).toBeTruthy();
        expect(e.sets).toBeGreaterThanOrEqual(tpl.id === 'yoga15' ? 2 : 3);
        expect(e.reps).toBeGreaterThan(0);
      }
    }
  });
  it('push has no leg work and legs has no chest work', () => {
    expect(templateMuscles(templateById('push')!)).not.toContain('quads');
    expect(templateMuscles(templateById('legs')!)).not.toContain('chest');
    expect(templateMuscles(templateById('legs')!)).toEqual(expect.arrayContaining(['quads', 'hamstrings', 'glutes', 'calves']));
  });
  it('opens a session with the planned sets and the last weights used', () => {
    const past: StrengthSession = { id: 'p', name: 'x', start: 1, end: 2, exercises: [{ id: 'bench', sets: [{ kg: 60, reps: 8, done: true }, { kg: 62.5, reps: 6, done: true }] }] };
    const s = sessionFromTemplate(templateById('push')!, [past], 'Push', 1000, 'abc');
    expect(s).toMatchObject({ id: 'abc', name: 'Push', start: 1000 });
    expect(s.end).toBeUndefined();
    expect(s.exercises.map((e) => e.id)).toEqual(templateById('push')!.ex.map((e) => e.id));
    expect(s.exercises[0].sets).toEqual([{ kg: 60, reps: 8, done: false }, { kg: 62.5, reps: 8, done: false }, { kg: 62.5, reps: 8, done: false }, { kg: 62.5, reps: 8, done: false }]);
    expect(s.exercises[1].sets.every((x) => x.kg === 0 && x.reps === 10 && !x.done)).toBe(true);
  });
  it('sums up a finished session for the story', () => {
    const a: StrengthSession = { id: 'a', name: 'A', start: 1, end: 2, exercises: [{ id: 'bench', sets: [{ kg: 50, reps: 10, done: true }] }] };
    const b: StrengthSession = { id: 'b', name: 'Push day', start: 3, end: 4, exercises: [
      { id: 'bench', sets: [{ kg: 60, reps: 10, done: true }, { kg: 60, reps: 8, done: true }] },
      { id: 'triceps', sets: [{ kg: 20, reps: 12, done: true }] }] };
    const st = gymStoryOf(b, [b, a]);
    expect(st).toMatchObject({ name: 'Push day', exercises: 2, sets: 3, volume: 1320, prs: 2 });
    expect(st.primary).toEqual(['chest', 'triceps']);
    expect(st.secondary).toEqual(['shoulders']);
  });
});
