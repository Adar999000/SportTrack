import { describe, expect, it } from 'vitest';
import { needsConsent } from '../src/ui/consentGate';

describe('terms gate', () => {
  const u = (termsVersion?: string, termsCurrent?: string) => ({ userId: 'a', termsVersion, termsCurrent }) as any;
  it('asks again when the terms version changed, not when it matches or the server has no gate', () => {
    expect(needsConsent(u('2026-12-01', '2026-12-01'))).toBe(false);
    expect(needsConsent(u('2026-12-01', '2027-01-15'))).toBe(true);
    expect(needsConsent(u('', '2026-12-01'))).toBe(true);
    expect(needsConsent(u(undefined, undefined))).toBe(false);
  });
});
