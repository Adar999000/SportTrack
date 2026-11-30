import { describe, expect, it } from 'vitest';
import { readinessChecks, readinessSummary, type ReadinessInput } from '../src/readiness';

const NOW = Date.parse('2026-12-01T10:00:00Z');
const ready: ReadinessInput = {
  now: NOW, subscriptions: { enabled: true }, ai: { spend: 3, budget: 20 }, mail: { left: 80, reserve: 20 },
  launch: { on: true, since: '2026-12-01T08:00:00Z' }, config: { spotifyClientId: 'abc' }, backups: [{ at: '2026-12-01T02:00:00Z' }],
  readiness: { openaiKey: true, paddleKey: true, paddleEnv: 'live', prices: { monthly: true, yearly: true, founding: true } }, strava: { configured: true },
};
const byId = (c: ReturnType<typeof readinessChecks>, id: string) => c.find((x) => x.id === id)!;

describe('launch readiness', () => {
  it('all green when everything is set', () => {
    const c = readinessChecks(ready);
    expect(c.every((x) => x.state === 'ok')).toBe(true);
    expect(readinessSummary(c)).toEqual({ ok: 10, bad: 0, total: 10 });
  });

  it('red items name the Script property to fix', () => {
    const c = readinessChecks({ ...ready, subscriptions: { enabled: false }, readiness: { openaiKey: false, paddleKey: false, prices: { monthly: true } }, backups: [] });
    for (const id of ['pro', 'paddle', 'prices', 'openai', 'backup']) expect(byId(c, id).state).toBe('bad');
    expect(byId(c, 'pro').fix).toContain('PRO_ENABLED');
    expect(byId(c, 'paddle').fix).toContain('PADDLE_API_KEY');
    expect(byId(c, 'prices').detail).toContain('yearly, founding');
    expect(byId(c, 'openai').fix).toContain('OPENAI_API_KEY');
  });

  it('unknown, not red, when the server does not report secrets yet', () => {
    const rest: ReadinessInput = { ...ready, readiness: undefined, strava: null };
    const c = readinessChecks(rest);
    for (const id of ['paddle', 'prices', 'openai', 'strava']) expect(byId(c, id).state).toBe('unknown');
  });

  it('warnings: sandbox, budget near the cap, launch mode off; an old backup is red', () => {
    const c = readinessChecks({ ...ready, readiness: { ...ready.readiness, paddleEnv: 'sandbox' }, ai: { spend: 17, budget: 20 }, launch: { on: false }, backups: [{ at: '2026-11-27T02:00:00Z' }] });
    expect(byId(c, 'paddle').state).toBe('warn');
    expect(byId(c, 'budget').state).toBe('warn');
    expect(byId(c, 'launch').state).toBe('warn');
    expect(byId(c, 'backup').state).toBe('bad');
  });

  it('mail at or under the reserve is red, under twice the reserve a warning', () => {
    expect(byId(readinessChecks({ ...ready, mail: { left: 15, reserve: 20 } }), 'mail').state).toBe('bad');
    expect(byId(readinessChecks({ ...ready, mail: { left: 30, reserve: 20 } }), 'mail').state).toBe('warn');
  });
});
