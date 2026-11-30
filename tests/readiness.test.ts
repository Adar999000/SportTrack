/** T69: launch-readiness payload in adminSettings (secrets only as booleans). */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import { readinessFor } from '../backend/supabase/functions/_shared/logic';

const SECRETS = { PADDLE_API_KEY: 'pdl_secret_value_123', PADDLE_PRICE_MONTHLY: 'pri_monthly_secret_01', PADDLE_PRICE_YEARLY: 'pri_yearly_secret_001',
  OPENAI_API_KEY: 'sk-secret-openai', STRAVA_CLIENT_ID: 'strava-id-secret', STRAVA_CLIENT_SECRET: 'strava-secret-value' };

function world() {
  const subs: Record<string, any> = {};
  const be = createBackend({
    now: '2026-12-09T10:00:00Z',
    fetchHandler: (url: string) => {
      const m = /^https:\/\/sandbox-api\.paddle\.com\/subscriptions\/(sub_\w+)$/.exec(url);
      if (m) return subs[m[1]] ? { body: { data: subs[m[1]] } } : { code: 404, body: {} };
      return undefined;
    },
  });
  const admin = be.post({ action: 'register', email: 'admin@example.com', password: 'secret12', name: 'admin' });
  return { be, admin, subs, readiness: () => be.post({ action: 'adminSettings', token: admin.token }).readiness };
}

describe('adminSettings.readiness', () => {
  it('starts with everything off and fills in as the owner configures; never exposes a secret', () => {
    const w = world();
    expect(w.readiness()).toEqual({
      proEnabled: false, paddleApiKey: false, paddleEnv: 'sandbox', priceMonthly: false, priceYearly: false, priceFounding: false,
      openaiKey: false, model: 'gpt-4.1-mini', aiBudget: 5, aiSpent: 0, mailLeftToday: 100, launchMode: false,
      stravaConfigured: false, spotifyConfigured: false, lastBackupAt: null, webhookLastSeenAt: null, webhookLastOkAt: null,
    });
    for (const [k, v] of Object.entries(SECRETS)) w.be.properties.set(k, v);
    w.be.properties.set('PRO_ENABLED', '1'); w.be.properties.set('PADDLE_ENV', 'live'); w.be.properties.set('OPENAI_MODEL', 'gpt-4o-mini');
    w.be.properties.set('AI_SPEND_2026-12', '1.23456'); w.be.properties.set('LAUNCH_MODE', '1');
    w.be.post({ action: 'setSiteConfig', token: w.admin.token, spotifyClientId: 'a'.repeat(32) });
    w.be.post({ action: 'backupNow', token: w.admin.token });
    w.be.setMailQuota(42);
    const r = w.readiness();
    expect(r).toMatchObject({
      proEnabled: true, paddleApiKey: true, paddleEnv: 'live', priceMonthly: true, priceYearly: true, priceFounding: false,
      openaiKey: true, model: 'gpt-4o-mini', aiSpent: 1.2346, mailLeftToday: 42, launchMode: true, stravaConfigured: true, spotifyConfigured: true,
    });
    expect(r.lastBackupAt).toMatch(/^2026-/);
    const text = JSON.stringify(r);
    for (const v of Object.values(SECRETS)) expect(text).not.toContain(v);
    expect(text).not.toContain('a'.repeat(32));
  });

  it('records when a Paddle webhook last arrived and when one was verified', () => {
    const w = world();
    w.be.properties.set('PADDLE_API_KEY', 'k');
    w.be.post({ event_type: 'subscription.updated', data: { id: 'sub_unknown000001' } }); // arrives, Paddle says 404
    expect(w.readiness()).toMatchObject({ webhookLastSeenAt: '2026-12-09T10:00:00.000Z', webhookLastOkAt: null });
    w.subs.sub_known00000001 = { id: 'sub_known00000001', status: 'active', custom_data: { userId: 'nobody' }, items: [] };
    w.be.post({ event_type: 'subscription.updated', data: { id: 'sub_known00000001' } });
    expect(w.readiness().webhookLastOkAt).toBe('2026-12-09T10:00:00.000Z');
    w.be.post({ event_type: 'subscription.updated', data: { id: 'junk' } }); // junk never counts as seen
  });

  it('the Supabase port builds the same object from the same facts', () => {
    const w = world();
    for (const [k, v] of Object.entries(SECRETS)) w.be.properties.set(k, v);
    w.be.properties.set('PRO_ENABLED', '1');
    const gas = w.readiness();
    const port = readinessFor({
      env: (k: string) => w.be.properties.get(k) || '', spotifyClientId: '', aiBudget: 5, aiSpent: 0, mailLeftToday: 100, launchMode: false,
      lastBackupAt: null, webhookLastSeenAt: null, webhookLastOkAt: null,
    });
    expect(port).toEqual(gas);
  });
});
