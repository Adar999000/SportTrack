/**
 * Mishmaat API - one Edge Function that answers the same `call(action, payload)` requests the client
 * sends to Apps Script today (route() in apps-script/server.js). One function instead of ~80 keeps
 * cold starts rare and lets the client switch transports without touching any screen.
 *
 * Request:  POST /functions/v1/api   body { action, ...payload }   Authorization: Bearer <access token | anon key>
 * Response: 200 with the action's JSON, or 200 { error: "<message>" } (same contract as Apps Script,
 *           including the "AUTH:" / "VERIFY:" prefixes the client understands).
 *
 * Deploy: supabase functions deploy api --no-verify-jwt   (sign-in actions run without a user token)
 */
import * as adminScreens from '../_shared/admin.ts';
import * as auth from '../_shared/auth.ts';
import * as kudos from '../_shared/kudos.ts';
import * as partners from '../_shared/partners.ts';
import * as billing from '../_shared/billing.ts';
import * as chatBot from '../_shared/chat.ts';
import * as duels from '../_shared/duels.ts';
import * as events from '../_shared/events.ts';
import * as strava from '../_shared/strava.ts';
import { admin, authenticate, bump, fail, getSetting, launchModeOn, launchStatus, mailStatus, type Me, must, requireAdmin, verifyRequired, type Req, UserError } from '../_shared/ctx.ts';
import * as feed from '../_shared/feed.ts';
import * as metrics from '../_shared/metrics.ts';
import * as pro from '../_shared/pro.ts';
import * as support from '../_shared/messages.ts';
import * as rw from '../_shared/rewards.ts';
import * as sync from '../_shared/sync.ts';
import { readinessFor, redact, todayStr, trackAllowed } from '../_shared/logic.ts';

const SERVER_VERSION = 'supabase-0.1.0';

/** Allowed browser origins (comma separated secret ALLOWED_ORIGINS); empty = any (dev only). */
function cors(origin: string | null): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = !allowed.length || (origin && allowed.includes(origin));
  return {
    'Access-Control-Allow-Origin': ok ? (origin || '*') : allowed[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

type Public = (req: Req, jwt: string) => Promise<unknown>;
type Private = (me: Me, req: Req) => Promise<unknown>;

/** Actions that work without signing in. */
const PUBLIC: Record<string, Public> = {
  register: (r) => auth.register(r),
  login: (r) => auth.login(r),
  login2fa: (r) => auth.login2fa(r),
  refresh: (r) => auth.refresh(r),
  requestReset: (r) => auth.requestReset(r),
  confirmReset: (r) => auth.confirmReset(r),
  publicContact: (r) => auth.publicContact(r),
  landing: (r) => metrics.landing(r),
  status: async () => {
    const { count } = await admin().from('profiles').select('id', { count: 'exact', head: true });
    return { ok: true, hasUsers: (count || 0) > 0, serverVersion: SERVER_VERSION };
  },
  siteConfig: async () => {
    const c = await getSetting<Record<string, string>>('SITE_CONFIG', {});
    return { config: { a11yName: c.a11yName || '', a11yPhone: c.a11yPhone || '', a11yEmail: c.a11yEmail || '', spotifyClientId: c.spotifyClientId || '',
      proEnabled: billing.proEnabled(), prices: await billing.publicPrices() } };
  },
  clientError: async (r, jwt) => {
    let who: Me | null = null;
    try { who = jwt ? await authenticate(jwt) : null; } catch { /* signed out */ }
    return clientError(r, who);
  },
  publicChat: (r) => chatBot.publicChat(r),
};

/** Actions for signed-in users (admin checks inside). */
const PRIVATE: Record<string, Private> = {
  me: async (me) => ({ user: await billing.userWithPlan(me.p) }),
  plan: (me) => billing.planAction(me),
  startTrial: (me) => billing.startTrial(me),
  checkoutUrl: billing.checkoutUrl,
  weeklyPlan: pro.weeklyPlan,
  monthlyReport: pro.monthlyReport,
  advancedStats: (me) => pro.advancedStats(me),
  adminGrantPro: billing.adminGrantPro,
  adminSubscriptions: (me) => billing.adminSubscriptions(me),
  adminPro: billing.adminPro,
  cancelSubscription: (me) => billing.cancelSubscription(me),
  duels: (me) => duels.myDuels(me),
  createDuel: duels.createDuel,
  respondDuel: duels.respondDuel,
  joinDuel: duels.joinDuel,
  duelCheckin: duels.duelCheckin,
  leaveDuel: duels.leaveDuel,
  duelChat: duels.duelChat,
  duelSay: duels.duelSay,
  events: (me) => events.listEvents(me),
  suggestEvent: events.suggestEvent,
  adminEvents: (me) => events.adminEvents(me),
  setEventStatus: events.setEventStatus,
  stravaStatus: (me) => strava.stravaStatus(me),
  stravaAuthUrl: (me) => strava.stravaAuthUrl(me),
  stravaImport: strava.stravaImport,
  stravaDisconnect: (me) => strava.stravaDisconnect(me),
  contactAdmin: support.contactAdmin,
  myMessages: (me) => support.myMessages(me),
  unreadCount: (me) => support.unreadCount(me),
  adminInbox: (me) => support.adminInbox(me),
  adminThread: support.adminThread,
  adminReply: support.adminReply,
  exportData: (me) => billing.exportData(me),
  adminSettings: (me) => adminSettingsView(me),
  setSiteConfig: (me, r) => adminScreens.setSiteConfig(me, r, adminSettingsView),
  userSummary: adminScreens.userSummary,
  createInvite: (me) => adminScreens.createInvite(me),
  listInvites: (me) => adminScreens.listInvites(me),
  setRole: adminScreens.setRole,
  approveHistory: adminScreens.approveHistory,
  auditLog: (me) => adminScreens.auditLog(me),
  adminErrors: (me) => adminScreens.adminErrors(me),
  adminAnalytics: adminScreens.adminAnalytics,
  modQueue: (me) => feed.modQueue(me),
  modAction: feed.modAction,
  updateProfile: auth.updateProfile,
  changePassword: auth.changePassword,
  logoutAll: (me) => auth.logoutAll(me),
  setTwoFactor: auth.setTwoFactor,
  deleteAccount: auth.deleteAccount,
  sendVerifyCode: (me) => auth.sendVerifyCode(me),
  verifyEmail: auth.verifyEmail,

  getWeeks: sync.getWeeks,
  putWeeks: sync.putWeeks,
  setWeekPhoto: sync.setWeekPhoto,
  getDocs: sync.getDocs,
  putDocs: sync.putDocs,
  getPhoto: sync.getPhoto,

  rewards: (me) => rw.rewards(me),
  spend: rw.spend,
  setFrame: rw.setFrame,
  leaderboard: rw.leaderboard,
  league: (me) => rw.league(me),
  questStatus: (me) => rw.questStatus(me),
  claimQuest: (me) => rw.claimQuest(me),
  shareReward: (me) => rw.shareReward(me),
  giveKudos: (me, req) => kudos.giveKudos(me, req),
  partnerState: (me, req) => partners.partnerState(me, req),
  partnerRequest: (me, req) => partners.partnerRequest(me, req),
  partnerRespond: (me, req) => partners.partnerRespond(me, req),
  partnerEnd: (me) => partners.partnerEnd(me),
  partnerNudge: (me) => partners.partnerNudge(me),
  kudosState: (me, req) => kudos.kudosState(me, req),
  adminKudos: (me) => kudos.adminKudos(me),
  myInvite: (me) => rw.myInvite(me),

  feed: feed.feed,
  createPost: feed.createPost,
  stories: (me) => feed.stories(me),
  viewStory: feed.viewStory,
  likePost: feed.likePost,
  commentPost: feed.commentPost,
  deleteComment: feed.deleteComment,
  deletePost: feed.deletePost,
  reportPost: feed.reportPost,
  rsvpPost: feed.rsvpPost,
  blockUser: feed.blockUser,
  myBlocks: (me) => feed.myBlocks(me),
  friends: (me) => feed.friends(me),

  track: (me, r) => track(me, r.events),

  adminFunnel: metrics.adminFunnel,
  setTestAccount: metrics.setTestAccount,
  listUsers: (me) => adminScreens.listUsers(me),
  chat: chatBot.chat,
  surveyStatus: (me) => metrics.surveyStatus(me),
  submitSurvey: metrics.submitSurvey,
  dismissSurvey: metrics.dismissSurvey,
  adminFeedback: (me) => metrics.adminFeedback(me),
};

/**
 * Actions the client calls that are not ported yet. They answer with a clear error, so a screen that
 * uses one shows a message instead of breaking. Port them area by area (docs/SCALING.md step 3).
 */
export const NOT_PORTED = [
  // Apps Script only, no Supabase equivalent: backupNow (Supabase backups), serverUpdate (deploys via CLI)
  'backupNow', 'serverUpdate',
  // food photo/text AI (Apps Script for now; port with the chat helpers)
  'foodAnalyze',
];

/** Admin overview (partial port: no Drive backups; Supabase keeps its own). */
async function adminSettingsView(me: Me) {
  // Partial port: no Drive backups here (Supabase takes them); config, AI spend, mail capacity (T60), subscriptions.
  requireAdmin(me);
  const c = await getSetting<Record<string, string>>('SITE_CONFIG', {});
  const month = new Date().toISOString().slice(0, 7);
  const mail = await mailStatus();
  return {
    config: { a11yName: c.a11yName || '', a11yPhone: c.a11yPhone || '', a11yEmail: c.a11yEmail || '', spotifyClientId: c.spotifyClientId || '' },
    ai: { month, spend: Math.round((await getSetting<number>('AI_SPEND_' + month, 0)) * 10000) / 10000, budget: Number(await getSetting<number>('MONTHLY_AI_BUDGET', 0)) || Number(Deno.env.get('MONTHLY_AI_BUDGET')) || 5 },
    backups: [],
    mail,
    verifyPosting: await verifyRequired(),
    subscriptions: await billing.adminSubscriptions(me),
    launch: await launchStatus(),
    // Supabase keeps its own daily backups; LAST_BACKUP_AT is set only if the owner schedules an extra export.
    readiness: readinessFor({
      env: (k) => Deno.env.get(k) || '', spotifyClientId: c.spotifyClientId || '',
      aiBudget: Number(await getSetting<number>('MONTHLY_AI_BUDGET', 0)) || Number(Deno.env.get('MONTHLY_AI_BUDGET')) || 5,
      aiSpent: await getSetting<number>('AI_SPEND_' + month, 0), mailLeftToday: mail.left, launchMode: await launchModeOn(),
      lastBackupAt: (await getSetting<string>('LAST_BACKUP_AT', '')) || null,
      webhookLastSeenAt: (await getSetting<string>('WEBHOOK_LAST_SEEN', '')) || null, webhookLastOkAt: (await getSetting<string>('WEBHOOK_LAST_OK', '')) || null,
    }),
  };
}

async function route(body: Req, jwt: string): Promise<unknown> {
  const a = String(body.action || '');
  if (PUBLIC[a]) return PUBLIC[a](body, jwt);
  if (!PRIVATE[a] && !NOT_PORTED.includes(a)) fail('פעולה לא מוכרת');
  const me = await authenticate(jwt);
  if (!PRIVATE[a]) fail('הפעולה עוד לא זמינה בשרת החדש');
  return PRIVATE[a](me, body);
}

// ------------------------------------------------------------------ small actions kept here

/** Client crash reports, emails scrubbed, at most 500 an hour (clientError). */
async function clientError(req: Req, me: Me | null) {
  try { await bump('err-' + new Date().toISOString().slice(0, 13), 500, 3700, 'flood'); } catch { return { ok: true }; }
  const clip = (x: unknown, k: number) => redact(x).slice(0, k);
  await admin().from('errors').insert({
    version: clip(req.version, 20), screen: clip(req.screen, 40), message: clip(req.message, 300), stack: clip(req.stack, 900),
    agent: clip(req.agent, 160), user_id: me ? me.id : null,
  });
  return { ok: true };
}

/** Count feature use per day: totals and distinct users; no content (track). */
async function track(me: Me, events: unknown) {
  if (!events || typeof events !== 'object') return { ok: true };
  const ev = events as Record<string, unknown>;
  const keys = Object.keys(ev).filter((k) => /^[a-z0-9:_\-]{1,40}$/.test(k) && trackAllowed(k)).slice(0, 60);
  if (!keys.length) return { ok: true };
  const day = todayStr();
  const db = admin();
  for (const k of keys) must(await db.rpc('bump_analytics', { p_day: day, p_event: k, p_n: Math.round(Number(ev[k]) || 1) }), 'analytics');
  must(await db.from('analytics_users').upsert(keys.map((k) => ({ day, event: k, user_id: me.id })), { ignoreDuplicates: true }), 'analytics');
  return { ok: true };
}

// ------------------------------------------------------------------ HTTP

/** Unexpected server errors go to the errors table as screen "server" (server.js logServerError); no request data. */
async function logServerError(msg: string, stack?: string) {
  try {
    await bump('serr-' + new Date().toISOString().slice(0, 13), 200, 3700, 'flood');
    await admin().from('errors').insert({ version: 'supabase', screen: 'server:', message: redact(msg).slice(0, 300), stack: redact(stack).slice(0, 900), agent: 'server' });
  } catch { /* flood cap reached or the table is down: the console log is enough */ }
}

Deno.serve(async (request) => {
  const headers = { ...cors(request.headers.get('origin')), 'Content-Type': 'application/json' };
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return new Response(JSON.stringify({ ok: true, app: 'mishmaat-ishit' }), { headers });
  let out: unknown;
  try {
    const raw = await request.text();
    let body: Req = {};
    try { body = JSON.parse(raw || '{}'); } catch { /* not JSON */ }
    // Paddle posts its own event body (event_type + data, no action); only the id is used, the state is fetched from Paddle.
    if (body.action === 'paddleWebhook' || (!body.action && body.event_type && body.data)) {
      return new Response(JSON.stringify(await billing.paddleWebhook(body, raw, request.headers.get('paddle-signature'))), { headers });
    }
    const jwt = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    // The anon key is also sent as a bearer token when signed out; it is not a user.
    const userJwt = jwt && jwt !== Deno.env.get('SUPABASE_ANON_KEY') ? jwt : '';
    out = await route(body, userJwt);
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    // Rule errors (UserError, or the Hebrew messages thrown by logic.ts) go to the user; anything else stays in the log.
    const msg = String((e as Error)?.message || e);
    if (!(e instanceof UserError) && !/[\u0590-\u05FF]/.test(msg)) await logServerError(msg, (e as Error)?.stack);
    out = { error: e instanceof UserError || /[\u0590-\u05FF]/.test(msg) ? msg : 'שגיאת שרת. נסו שוב.' };
  }
  return new Response(JSON.stringify(out), { headers });
});
