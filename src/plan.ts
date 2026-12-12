/**
 * Pro plan on the client (T42; spec team/specs/pro.md). The server decides everything: the user object from
 * `login` / `me` carries `plan` (backend T41, `entitlements()` in apps-script/server.js). With `enabled: false`
 * (PRO_ENABLED off) every Pro surface stays hidden and nothing is limited here.
 *
 *   user.plan = { enabled, tier: 'free'|'pro', pro, until, source: 'trial'|'paddle'|'admin'|'launch'|null, status,
 *                 trialAvailable, limits: { chatDaily, trackers: number|null }, features: { weeklyPlan, gpsExport },
 *                 prices: { monthly, yearly, founding: number|null, foundingLeft, currency } }
 *   startTrial()                                   -> { plan }
 *   checkoutUrl({ plan: 'monthly'|'yearly'|'founding' }) -> { url }
 *   errors "PRO: ..." -> ProRequiredError + a 'need-pro' window event (src/api.ts)
 *   feed posts: author.pro?: boolean
 */
import { currentUser, isRealAdmin } from './session';
import { viewAsUser } from './viewAs';

export type Source = 'trial' | 'paddle' | 'admin' | 'launch' | 'gift' | null;
export interface Entitlements {
  enabled: boolean;
  tier?: 'free' | 'pro';
  pro: boolean;
  until?: string | null;
  source?: Source;
  status?: string | null;
  trialAvailable?: boolean;
  limits?: { chatDaily?: number; trackers?: number | null };
  features?: { weeklyPlan?: boolean; gpsExport?: boolean };
  /** Set after the user cancelled: Pro stays until this date, then it ends (no renewal). */
  cancelAt?: string | null;
  /** Paddle customer portal, when the server provides one (hidden otherwise). */
  manageUrl?: string | null;
  prices?: { monthly?: number; year?: number; yearly?: number; founding?: number | null; foundingLeft?: number; currency?: string };
}
/** What the UI shows: free, a trial, the 30-day launch gift, or a paid/admin Pro. */
export type PlanKind = 'free' | 'trial' | 'gift' | 'pro';
export type Period = 'monthly' | 'yearly' | 'founding';

/** The published matrix; the server's numbers win when it sends them. */
export const DEFAULTS = {
  free: { aiPerDay: 5, trackers: 2 },
  pro: { aiPerDay: 60 },
  prices: { monthly: 19.9, yearly: 149, founding: 9.9 },
  trialDays: 14,
};

export function entitlements(): Entitlements | null {
  const e = currentUser()?.plan ?? null;
  return e && isRealAdmin() && viewAsUser() ? asRegularUser(e) : e;
}

/** What a regular free user would get: Pro only from a real source (trial/paid/gift), never from the admin role. */
export function asRegularUser(e: Entitlements): Entitlements {
  if (e.source !== 'admin') return e;
  return { ...e, tier: 'free', pro: false, source: null, until: null,
    limits: { chatDaily: DEFAULTS.free.aiPerDay, trackers: DEFAULTS.free.trackers }, features: { weeklyPlan: false, gpsExport: false } };
}

/** Pro exists on this server at all (PRO_ENABLED). */
export const proOn = (e: Entitlements | null = entitlements()): e is Entitlements => !!e && e.enabled === true;
/** Beta: Pro features are locked ("coming soon") and nothing can be bought yet. */
export const isBeta = (e: Entitlements | null = entitlements()) => !!(e as any)?.beta;

/** Pro features are unlocked, as the server says (an end date in the past means it ran out since). */
export function isPro(e: Entitlements | null = entitlements(), now = Date.now()): boolean {
  if (!proOn(e) || !e.pro) return false;
  return !e.until || Date.parse(e.until) > now;
}

export function planKind(e: Entitlements | null = entitlements(), now = Date.now()): PlanKind {
  if (!isPro(e, now)) return 'free';
  return e!.source === 'trial' ? 'trial' : e!.source === 'launch' || e!.source === 'gift' ? 'gift' : 'pro';
}

/** Whole days left (rounded up) of a trial or the launch gift; null otherwise. */
export function daysLeft(e: Entitlements | null = entitlements(), now = Date.now()): number | null {
  const k = planKind(e, now);
  if ((k !== 'trial' && k !== 'gift') || !e?.until) return null;
  return Math.max(0, Math.ceil((Date.parse(e.until) - now) / 864e5));
}
/** Days left in a trial only. */
export const trialDaysLeft = (e: Entitlements | null = entitlements(), now = Date.now()) => (planKind(e, now) === 'trial' ? daysLeft(e, now) : null);

/** How many custom trackers this user may create (Infinity when unlimited). */
export function trackerLimit(e: Entitlements | null = entitlements()): number {
  if (!proOn(e) || isPro(e)) return Infinity;
  const n = e.limits?.trackers;
  return n === null ? Infinity : n ?? DEFAULTS.free.trackers;
}
export const canAddTracker = (count: number, e: Entitlements | null = entitlements()) => count < trackerLimit(e);

export function aiPerDay(e: Entitlements | null = entitlements()): number | null {
  if (!proOn(e)) return null;
  return e.limits?.chatDaily ?? (isPro(e) ? DEFAULTS.pro.aiPerDay : DEFAULTS.free.aiPerDay);
}

/** Prices; `founding` is null once the 100 founding places are gone. */
export function prices(e: Entitlements | null = entitlements()) {
  const p = e?.prices ?? {};
  return {
    monthly: p.monthly ?? DEFAULTS.prices.monthly,
    yearly: p.yearly ?? p.year ?? DEFAULTS.prices.yearly,
    founding: p.founding === null ? null : p.founding ?? (e?.prices ? null : DEFAULTS.prices.founding),
    foundingLeft: typeof p.foundingLeft === 'number' ? p.foundingLeft : null,
  };
}

/** "₪19.90" */
export const shekels = (n: number) => '₪' + (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Yearly saving vs. 12 monthly payments: whole percent and shekels. */
export function yearlySaving(p: { monthly: number; yearly: number } = prices()): { pct: number; ils: number } {
  return { pct: Math.max(0, Math.round((1 - p.yearly / (p.monthly * 12)) * 100)), ils: Math.max(0, Math.round((p.monthly * 12 - p.yearly) * 100) / 100) };
}

/** A trial can be started (one per account, server decides). */
export const canStartTrial = (e: Entitlements | null = entitlements()) => proOn(e) && !isBeta(e) && !isPro(e) && !!e.trialAvailable;

// ---------------------------------------------------------------- prompt caps (spec §4)

/**
 * Moments: M1 day-4 trial card, M2 AI limit (inline), M3 third tracker (inline), M4 monthly report preview,
 * M5 GPS export / history, M6 Pro-only character, M8 trial day 12 / 14. M7 is the #pro page itself.
 * Proactive cards (M1, M4, M8) share one cap: at most one per 7 days, none within 7 days of a dismissal.
 */
export type Moment = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6' | 'M7' | 'M8';
const WEEK = 7 * 864e5;

export interface PromptLog { lastShown?: number; lastDismissed?: number; byKey?: Record<string, number> }

/** May a proactive card be shown now? `key` = the card's own once-key (e.g. "M1", "M1:again", "M8:12"). */
export function mayShowProactive(log: PromptLog, key: string, now = Date.now(), opts: { recentSupport?: boolean } = {}): boolean {
  if (opts.recentSupport) return false;
  if (log.byKey?.[key]) return false;
  if (log.lastShown && now - log.lastShown < WEEK) return false;
  if (log.lastDismissed && now - log.lastDismissed < WEEK) return false;
  return true;
}
export const noteShown = (log: PromptLog, key: string, now = Date.now()): PromptLog => ({ ...log, lastShown: now, byKey: { ...(log.byKey ?? {}), [key]: now } });
export const noteDismissed = (log: PromptLog, now = Date.now()): PromptLog => ({ ...log, lastDismissed: now });

const logKey = (uid: string) => 'pro-prompts:' + uid;
export function loadPromptLog(uid: string): PromptLog {
  try { return JSON.parse(localStorage.getItem(logKey(uid)) || '{}') as PromptLog; } catch { return {}; }
}
export function savePromptLog(uid: string, log: PromptLog): void {
  try { localStorage.setItem(logKey(uid), JSON.stringify(log)); } catch { /* ignore */ }
}
