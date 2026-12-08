import { describe, expect, it } from 'vitest';
import { readinessChecks, readinessSummary, type Readiness, type ReadinessInput } from '../src/readiness';

const NOW = Date.parse('2026-12-01T10:00:00Z');
const R: Readiness = {
  proEnabled: true, paddleApiKey: true, paddleEnv: 'live', priceMonthly: true, priceYearly: true, priceFounding: true,
  openaiKey: true, model: 'gpt-4.1-mini', aiBudget: 20, aiSpent: 3, mailLeftToday: 80, launchMode: true,
  stravaConfigured: true, spotifyConfigured: true, lastBackupAt: '2026-12-01T02:00:00Z',
  webhookLastSeenAt: '2026-11-30T09:00:00Z', webhookLastOkAt: '2026-11-30T09:00:00Z',
};
const input = (r: Partial<Readiness> = {}): ReadinessInput => ({ now: NOW, readiness: { ...R, ...r }, mail: { reserve: 20 }, launch: { since: '2026-12-01T08:00:00Z' } });
const byId = (c: ReturnType<typeof readinessChecks>, id: string) => c.find((x) => x.id === id)!;

describe('launch readiness (client)', () => {
  it('all green when everything is set', () => {
    const c = readinessChecks(input());
    expect(c.every((x) => x.state === 'ok')).toBe(true);
    expect(readinessSummary(c)).toEqual({ ok: 11, bad: 0, total: 11 });
    expect(byId(c, 'openai').detail).toContain('gpt-4.1-mini');
  });

  it('red items name the Script property to fix', () => {
    const c = readinessChecks(input({ proEnabled: false, paddleApiKey: false, priceYearly: false, priceFounding: false, openaiKey: false, lastBackupAt: null }));
    for (const id of ['pro', 'paddle', 'prices', 'openai', 'backup']) expect(byId(c, id).state).toBe('bad');
    expect(byId(c, 'pro').fix).toContain('PRO_ENABLED');
    expect(byId(c, 'paddle').fix).toContain('PADDLE_API_KEY');
    expect(byId(c, 'prices').detail).toContain('yearly, founding');
    expect(byId(c, 'openai').fix).toContain('OPENAI_API_KEY');
  });

  it('webhook: verified is green, seen but never verified is red, none yet is a warning with a key', () => {
    expect(byId(readinessChecks(input()), 'webhook').state).toBe('ok');
    expect(byId(readinessChecks(input({ webhookLastOkAt: null })), 'webhook').state).toBe('bad');
    expect(byId(readinessChecks(input({ webhookLastOkAt: null, webhookLastSeenAt: null })), 'webhook').state).toBe('warn');
    expect(byId(readinessChecks(input({ webhookLastOkAt: null, webhookLastSeenAt: null, paddleApiKey: false })), 'webhook').state).toBe('warn'); // Pro on
    expect(byId(readinessChecks(input({ webhookLastOkAt: null, webhookLastSeenAt: null, paddleApiKey: false, proEnabled: false })), 'webhook').state).toBe('unknown');
  });

  it('warnings: sandbox, budget near the cap, launch mode off; an old backup is red', () => {
    const c = readinessChecks(input({ paddleEnv: 'sandbox', aiSpent: 17, launchMode: false, lastBackupAt: '2026-11-27T02:00:00Z' }));
    expect(byId(c, 'paddle').state).toBe('warn');
    expect(byId(c, 'budget').state).toBe('warn');
    expect(byId(c, 'launch').state).toBe('warn');
    expect(byId(c, 'backup').state).toBe('bad');
  });

  it('mail at or under the reserve is red, under twice the reserve a warning', () => {
    expect(byId(readinessChecks(input({ mailLeftToday: 15 })), 'mail').state).toBe('bad');
    expect(byId(readinessChecks(input({ mailLeftToday: 30 })), 'mail').state).toBe('warn');
  });

  it('a server without readiness gives one unknown row', () => {
    expect(readinessChecks({ now: NOW }).map((c) => c.state)).toEqual(['unknown']);
  });
});
