/**
 * Pro plan on the client (T42). The server is the source of truth: the user object from `login` / `me`
 * carries `pro` (entitlements). Without it, or with `proEnabled: false`, every Pro surface stays hidden
 * and nothing is limited.
 *
 * Contract (backend T41):
 *   user.pro = { proEnabled, plan: 'free'|'trial'|'pro', trialEndsAt?, renewsAt?, period?: 'month'|'year',
 *                trialUsed?, founding?, manageUrl?, limits?: { aiPerDay, trackers }, prices?: { month, year, founding? } }
 *   startTrial()               -> { user }          14 days, no card
 *   checkoutUrl({ period })    -> { url }           opens the payment page
 *   posts: author.pro?: boolean                      Pro badge in the feed
 */
import { currentUser } from './session';

export type PlanName = 'free' | 'trial' | 'pro';
export type Period = 'month' | 'year';
export interface Entitlements {
  proEnabled: boolean;
  plan: PlanName;
  trialEndsAt?: string | null;
  renewsAt?: string | null;
  period?: Period | null;
  trialUsed?: boolean;
  founding?: boolean;
  manageUrl?: string | null;
  limits?: { aiPerDay?: number; trackers?: number };
  prices?: { month?: number; year?: number; founding?: number | null };
}

/** The published matrix; the server's numbers win when it sends them. */
export const DEFAULTS = {
  free: { aiPerDay: 5, trackers: 2 },
  pro: { aiPerDay: 60, trackers: Infinity },
  prices: { month: 19.9, year: 149, founding: 9.9 },
  trialDays: 14,
};

export const entitlements = (): Entitlements | null => currentUser()?.pro ?? null;

/** Pro exists on this server at all. */
export const proOn = (e: Entitlements | null = entitlements()): e is Entitlements => !!e && e.proEnabled === true;

/** Pro features are unlocked: a paid plan, or a trial that hasn't ended. With Pro switched off everyone is unlimited. */
export function isPro(e: Entitlements | null = entitlements(), now = Date.now()): boolean {
  if (!proOn(e)) return false;
  if (e.plan === 'pro') return true;
  return e.plan === 'trial' && (!e.trialEndsAt || Date.parse(e.trialEndsAt) > now);
}

/** Whole days left in the trial (rounded up), or null when not on a trial. */
export function trialDaysLeft(e: Entitlements | null = entitlements(), now = Date.now()): number | null {
  if (!proOn(e) || e.plan !== 'trial' || !e.trialEndsAt) return null;
  return Math.max(0, Math.ceil((Date.parse(e.trialEndsAt) - now) / 864e5));
}

/** How many custom trackers this user may have (Infinity when unlimited). */
export function trackerLimit(e: Entitlements | null = entitlements()): number {
  if (!proOn(e) || isPro(e)) return Infinity;
  return e.limits?.trackers ?? DEFAULTS.free.trackers;
}
export const canAddTracker = (count: number, e: Entitlements | null = entitlements()) => count < trackerLimit(e);

export function aiPerDay(e: Entitlements | null = entitlements()): number | null {
  if (!proOn(e)) return null;
  return e.limits?.aiPerDay ?? (isPro(e) ? DEFAULTS.pro.aiPerDay : DEFAULTS.free.aiPerDay);
}

export function prices(e: Entitlements | null = entitlements()) {
  const p = e?.prices ?? {};
  return { month: p.month ?? DEFAULTS.prices.month, year: p.year ?? DEFAULTS.prices.year, founding: p.founding === null ? null : p.founding ?? DEFAULTS.prices.founding };
}

/** "₪19.90" */
export const shekels = (n: number) => '₪' + (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Yearly saving vs. 12 monthly payments, in whole percent. */
export function yearlySaving(p = prices()): number {
  return Math.max(0, Math.round((1 - p.year / (p.month * 12)) * 100));
}

/** A trial can be started: Pro is on, the user is on the free plan and never had a trial. */
export const canStartTrial = (e: Entitlements | null = entitlements()) => proOn(e) && e.plan === 'free' && !e.trialUsed;

// ---------------------------------------------------------------- soft prompts: at most one a day

export type UpsellReason = 'ai' | 'trackers' | 'gpx' | 'report' | 'mascot';
const promptKey = (uid: string) => 'upsell-day:' + uid;
const day = (now: number) => new Date(now).toISOString().slice(0, 10);

export function mayPrompt(uid: string, now = Date.now(), store: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try { return store?.getItem(promptKey(uid)) !== day(now); } catch { return true; }
}
export function notePrompt(uid: string, now = Date.now(), store: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try { store?.setItem(promptKey(uid), day(now)); } catch { /* ignore */ }
}
function safeStorage(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
