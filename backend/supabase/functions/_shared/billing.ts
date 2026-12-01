/**
 * Subscriptions (T41): free / pro through Paddle Billing, mirroring server.js. Off unless PRO_ENABLED=1.
 * Function env / secrets (names only): PRO_ENABLED, PADDLE_API_KEY, PADDLE_ENV (sandbox|live), PADDLE_PRICE_MONTHLY,
 * PADDLE_PRICE_YEARLY, PADDLE_PRICE_FOUNDING, PADDLE_WEBHOOK_SECRET (optional extra check), CHAT_DAILY_LIMIT,
 * CHAT_FREE_LIMIT, CHAT_PRO_LIMIT.
 * The webhook trusts only what it fetches from the Paddle API; here (unlike Apps Script) the Paddle-Signature header
 * is also checked when PADDLE_WEBHOOK_SECRET is set.
 */
import { admin, audit, bump, dailyCount, env, fail, getSetting, type Me, must, type Profile, publicUser, type Req, requireAdmin, selectAll, setSetting } from './ctx.ts';
import {
  entitlementsFor, FOUNDING_SEATS, grantPatch, hasLiveSubscription, publicPricesFor, launchGiftPatch, type Plan, type PlanConfig, type PriceIds, subscriptionPatch, subscriptionStatsFor,
  proKpisFor, todayStr, trialPatch,
} from './logic.ts';
import { analyticsRows } from './metrics.ts';

type WithPlan = Profile & { plan?: Plan };

export const proEnabled = () => env('PRO_ENABLED') === '1';
const priceIds = (): PriceIds => ({ monthly: env('PADDLE_PRICE_MONTHLY'), yearly: env('PADDLE_PRICE_YEARLY'), founding: env('PADDLE_PRICE_FOUNDING') });

async function launchAt(): Promise<string> {
  let t = await getSetting<string>('PRO_LAUNCH', '');
  if (!t) { t = new Date().toISOString(); await setSetting('PRO_LAUNCH', t); }
  return t;
}

/** For the landing pricing section (siteConfig). */
export async function publicPrices() { return publicPricesFor(await foundingLeft()); }

async function foundingLeft(): Promise<number> {
  const rows = must(await admin().from('subscriptions').select('user_id').eq('plan', 'founding').eq('event', 'activated'), 'founding') as { user_id: string }[];
  return Math.max(0, FOUNDING_SEATS - new Set(rows.map((r) => r.user_id)).size);
}

async function config(): Promise<PlanConfig> {
  // beta (default until PRO_ENABLED=1): Pro features locked, no payments; PRO_MODE=off opens everything
  if (!proEnabled() && env('PRO_MODE') !== 'off') return { enabled: true, beta: true, chatBeta: Number(env('CHAT_BETA_LIMIT')) || 10, chatPro: Number(env('CHAT_PRO_LIMIT')) || 60, foundingLeft: 0, launchAt: '' };
  if (!proEnabled()) return { enabled: false, chatDaily: Number(env('CHAT_DAILY_LIMIT')) || 20, foundingLeft: 0, launchAt: '' };
  return { enabled: true, chatFree: Number(env('CHAT_FREE_LIMIT')) || 5, chatPro: Number(env('CHAT_PRO_LIMIT')) || 60, foundingLeft: await foundingLeft(), launchAt: await launchAt() };
}

async function savePlan(p: WithPlan, patch: Plan): Promise<Plan> {
  const plan = { ...(p.plan || {}), ...patch, updatedAt: new Date().toISOString() };
  must(await admin().from('profiles').update({ plan }).eq('id', p.id), 'plan');
  p.plan = plan;
  return plan;
}

async function log(userId: string, event: string, plan: Plan, ref = '') {
  await admin().from('subscriptions').insert({ user_id: userId, event, status: plan.status || '', plan: plan.priceKind || '', until: plan.until || null, source: plan.source || '', ref: ref.slice(0, 120) });
}

/** Entitlements for a profile (applies the one-time launch gift, like server.js). */
export async function entitlementsOf(p: WithPlan) {
  const cfg = await config();
  if (cfg.enabled) {
    const gift = launchGiftPatch(p.plan || {}, p.created_at, cfg.launchAt);
    if (gift) { const saved = await savePlan(p, gift); if (gift.tier) await log(p.id, 'launch_gift', saved); }
  }
  return entitlementsFor(p.plan || {}, p.role, cfg);
}

/** publicUser + plan (what login/me return). */
export async function userWithPlan(p: Profile) {
  return { ...publicUser(p), plan: await entitlementsOf(p as WithPlan) };
}

export async function requirePro(me: Me) {
  if (!(await entitlementsOf(me.p as WithPlan)).pro) fail('PRO: התכונה הזאת זמינה במסלול Pro');
}

export async function planAction(me: Me) {
  return { plan: await entitlementsOf(me.p as WithPlan) };
}

export async function startTrial(me: Me) {
  if (!proEnabled()) fail('המסלולים עוד לא פתוחים');
  const p = me.p as WithPlan;
  await entitlementsOf(p); // launch gift first, so a gifted user can't also start a trial
  const saved = await savePlan(p, trialPatch(p.plan || {}));
  await log(p.id, 'trial_started', saved);
  await audit(p.id, 'trial_started', '');
  return { plan: await entitlementsOf(p) };
}

// ----- Paddle API

function paddleBase() { return env('PADDLE_ENV') === 'live' ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com'; }
async function paddle(method: string, path: string, body?: unknown) {
  const key = env('PADDLE_API_KEY');
  if (!key) fail('התשלומים עוד לא הוגדרו');
  const res = await fetch(paddleBase() + path, {
    method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const out = await res.json().catch(() => ({}));
  return { code: res.status, data: out.data || null };
}

export async function checkoutUrl(me: Me, req: Req) {
  if (!proEnabled()) fail('המסלולים עוד לא פתוחים');
  const kind = ['monthly', 'yearly', 'founding'].indexOf(req.plan) >= 0 ? req.plan as keyof PriceIds : 'monthly';
  if (kind === 'founding' && (await foundingLeft()) <= 0) fail('המקומות במחיר המייסדים נגמרו');
  const priceId = priceIds()[kind];
  if (!priceId) fail('התשלומים עוד לא הוגדרו');
  await dailyCount('checkout-' + me.id, 20, 'יותר מדי ניסיונות תשלום היום. נסו שוב מחר.');
  const r = await paddle('POST', '/transactions', { items: [{ price_id: priceId, quantity: 1 }], custom_data: { userId: me.id }, collection_mode: 'automatic' });
  const url = r.data?.checkout?.url;
  if (r.code >= 300 || !url) fail('לא הצלחנו לפתוח את דף התשלום. נסו שוב בעוד רגע.');
  await audit(me.id, 'checkout_open', kind);
  return { url, plan: kind };
}

/** Paddle-Signature: "ts=<unix>;h1=<hex hmac-sha256 of `${ts}:${body}`>" (only when PADDLE_WEBHOOK_SECRET is set). */
async function signatureOk(raw: string, header: string | null): Promise<boolean> {
  const secret = env('PADDLE_WEBHOOK_SECRET');
  if (!secret) return true;
  const parts = Object.fromEntries(String(header || '').split(';').map((x) => x.split('=') as [string, string]));
  if (!parts.ts || !parts.h1 || Math.abs(Date.now() / 1000 - Number(parts.ts)) > 300) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(parts.ts + ':' + raw)));
  const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  let diff = hex.length ^ parts.h1.length;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ (parts.h1.charCodeAt(i) || 0);
  return diff === 0;
}

/** Webhook: only the object id is taken from the body; the state is fetched from Paddle and applied to its owner. */
export async function paddleWebhook(body: Req, raw: string, signature: string | null) {
  if (!(await signatureOk(raw, signature))) return { ok: false };
  try { await bump('paddle-hook-' + new Date().toISOString().slice(0, 13), 600, 3700, 'flood'); } catch { return { ok: false }; }
  const id = String(body?.data?.id || body?.id || '');
  if (!/^(sub|txn)_[a-z0-9]{10,40}$/.test(id)) return { ok: false };
  await setSetting('WEBHOOK_LAST_SEEN', new Date().toISOString()); // launch readiness: Paddle reaches us
  let subId = id;
  if (id.startsWith('txn_')) {
    const t = await paddle('GET', '/transactions/' + id);
    if (t.code !== 200 || !t.data?.subscription_id) return { ok: false };
    subId = t.data.subscription_id;
  }
  const s = await paddle('GET', '/subscriptions/' + subId);
  if (s.code !== 200 || !s.data) return { ok: false };
  await setSetting('WEBHOOK_LAST_OK', new Date().toISOString()); // ...and our key can read the subscription back
  const uid = String(s.data.custom_data?.userId || '');
  const p = uid ? must(await admin().from('profiles').select('*').eq('id', uid).maybeSingle(), 'profile') as WithPlan | null : null;
  if (!p) return { ok: false };
  const change = subscriptionPatch(p.plan || {}, s.data, priceIds());
  if (change.kind === 'ignore') return { ok: false };
  if (change.kind === 'unchanged') return { ok: true, unchanged: true };
  const saved = await savePlan(p, change.patch);
  await log(uid, change.event, saved, s.data.id + ' ' + String(body.event_type || ''));
  await admin().from('settings').delete().eq('key', 'lb-v1');
  return { ok: true };
}

export async function adminGrantPro(me: Me, req: Req) {
  requireAdmin(me);
  const p = must(await admin().from('profiles').select('*').eq('id', String(req.userId || '')).maybeSingle(), 'profile') as WithPlan | null;
  const patch = grantPatch((p?.plan) || {}, Math.round(Number(req.days)));
  if (!p) fail('המשתמש לא נמצא');
  const saved = await savePlan(p!, patch);
  const days = Math.round(Number(req.days));
  await log(p!.id, days === 0 ? 'admin_revoke' : 'admin_grant', saved, me.id + ' ' + days + 'd');
  await audit(me.id, 'grant_pro', p!.id + ' ' + days);
  return { ok: true, until: saved.until, tier: saved.tier === 'pro' && Date.parse(saved.until || '') > Date.now() ? 'pro' : 'free' };
}

export async function adminSubscriptions(me: Me) {
  requireAdmin(me);
  const plans = (await selectAll<{ plan: Plan }>('profiles', 'plan')).map((r) => r.plan || {});
  return subscriptionStatsFor(plans, priceIds(), proEnabled(), await foundingLeft());
}

// ----- T54: cancel on delete, cancel renewal, export

/** Before deleting an account: cancel a live Paddle subscription immediately so it never renews. */
export async function cancelOnDelete(p: Profile) {
  const plan = (p as WithPlan).plan || {};
  if (!hasLiveSubscription(plan)) return;
  const r = await paddle('POST', '/subscriptions/' + plan.subscriptionId + '/cancel', { effective_from: 'immediately' });
  let ok = r.code === 200 && r.data?.status === 'canceled';
  if (!ok) { const g = await paddle('GET', '/subscriptions/' + plan.subscriptionId); ok = g.code === 200 && g.data?.status === 'canceled'; }
  if (!ok) fail('לא הצלחנו לבטל את המנוי כרגע, ולכן החשבון לא נמחק. נסו שוב בעוד כמה דקות.');
  await log(p.id, 'canceled_on_delete', { ...plan, status: 'canceled', until: new Date().toISOString() }, plan.subscriptionId || '');
}

/** Stop renewal; Pro stays until the end of the paid period. */
export async function cancelSubscription(me: Me) {
  const p = me.p as WithPlan;
  const plan = p.plan || {};
  if (!hasLiveSubscription(plan)) fail('אין מנוי פעיל לביטול');
  const r = await paddle('POST', '/subscriptions/' + plan.subscriptionId + '/cancel', { effective_from: 'next_billing_period' });
  if (r.code !== 200 || !r.data) fail('לא הצלחנו לבטל את המנוי כרגע. נסו שוב בעוד כמה דקות.');
  const change = subscriptionPatch(plan, r.data, priceIds());
  if (change.kind === 'apply') { const saved = await savePlan(p, change.patch); await log(p.id, change.event, saved, String(plan.subscriptionId) + ' user_cancel'); }
  return { plan: await entitlementsOf(p) };
}

/** The user's own server-side data for the export file: user + plan, plan history, survey answers. */
export async function exportData(me: Me) {
  const hist = must(await admin().from('subscriptions').select('at, event, status, plan, until, source').eq('user_id', me.id).order('id'), 'history') as
    { at: string; event: string; status: string; plan: string; until: string | null; source: string }[];
  const fb = must(await me.db.from('feedback').select('survey, at, score, text, wants_reply').eq('user_id', me.id).order('id'), 'feedback') as
    { survey: string; at: string; score: number; text: string; wants_reply: boolean }[];
  return {
    exportedAt: new Date().toISOString(),
    user: await userWithPlan(me.p),
    planHistory: hist.map((h) => ({ at: h.at, event: h.event, status: h.status, plan: h.plan, until: h.until || null, source: h.source })),
    surveyAnswers: fb.map((r) => ({ survey: r.survey, at: r.at, score: r.score, text: r.text || '', wantsReply: !!r.wants_reply })),
  };
}

// ----- T66: the admin "Pro" card

/** Pro KPIs (counts only), cached 10 minutes per period and day. */
export async function adminPro(me: Me, req: Req) {
  requireAdmin(me);
  const days = [7, 30, 90].indexOf(Number(req.days)) >= 0 ? Number(req.days) : 30;
  const today = todayStr();
  const key = 'adminpro-v1-' + days + '-' + today;
  const hit = await getSetting<{ at: number; out: unknown } | null>(key, null);
  if (hit && Date.now() - hit.at < 600_000) return hit.out;
  const profiles = await selectAll<{ id: string; role: string; test_account: boolean }>('profiles', 'id, role, test_account');
  const cohort: Record<string, boolean> = {};
  profiles.forEach((p) => { if (p.role !== 'admin' && !p.test_account) cohort[p.id] = true; });
  const log = (await selectAll<{ at: string; user_id: string | null; event: string }>('subscriptions', 'at, user_id, event'))
    .filter((r) => r.user_id).map((r) => ({ at: r.at, userId: r.user_id as string, event: r.event }));
  const out = proKpisFor(await analyticsRows(), log, cohort, await adminSubscriptions(me), days, today);
  await setSetting(key, { at: Date.now(), out });
  return out;
}
