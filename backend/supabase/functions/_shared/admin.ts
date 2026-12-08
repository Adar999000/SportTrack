/** Admin screens, ported from server.js (aggregates only about other users). */
import { admin, adminEmails, audit, fail, getSetting, type Me, must, type Profile, type Req, requireAdmin, rewardsStart, selectAll, sendMail, setSetting } from './ctx.ts';
import {
  addDaysStr, adminAnalyticsFor, adminErrorsFor, errorDigestFor, type LedgerEntry, listUserRow, type ListWeekIn, rewardsFor, type RewardWeek, siteConfigPatch, todayStr, type UserSummary,
  userSummaryFor,
} from './logic.ts';
import { dropLeaderboardCache, newCode, rewardsOf, rewardUser } from './rewards.ts';

/** Every user with statistics only (no profile details, notes or absolute weight), plus the test-account flag. */
export async function listUsers(me: Me) {
  requireAdmin(me);
  // TODO (scale): page this list and compute coins from a leaderboard table instead of every user's weeks.
  const users = await selectAll<Profile & { test_account: boolean }>('profiles', '*');
  const weeks = await selectAll<{ user_id: string; sunday: string; start_weight: number | null; workouts: number | null; meals_pct: number | null; data: unknown }>(
    'weeks', 'user_id, sunday, start_weight, workouts, meals_pct, data');
  const ledger = await selectAll<LedgerEntry & { user_id: string }>('ledger', 'user_id, at, amount, ref, label');
  const start = await rewardsStart();
  const wk: Record<string, { list: ListWeekIn[]; data: RewardWeek[] }> = {};
  weeks.forEach((w) => {
    const b = wk[w.user_id] ||= { list: [], data: [] };
    b.list.push({ sunday: String(w.sunday), weight: w.start_weight === null ? null : Number(w.start_weight), workouts: w.workouts, mealsPct: w.meals_pct === null ? null : Number(w.meals_pct) });
    b.data.push({ sunday: String(w.sunday), data: w.data });
  });
  const led: Record<string, LedgerEntry[]> = {};
  ledger.forEach((l) => (led[l.user_id] ||= []).push({ at: l.at, amount: l.amount, ref: l.ref, label: l.label }));
  const byInviter: Record<string, Profile[]> = {};
  users.forEach((u) => { if (u.invited_by) (byInviter[u.invited_by] ||= []).push(u); });
  return {
    users: users.map((u) => {
      let rw = null;
      try {
        const invitees = (byInviter[u.id] || []).map((i) => ({ id: i.id, name: i.name, createdAt: i.created_at, weeks: wk[i.id]?.data || [] }));
        rw = rewardsFor({ user: rewardUser(u), weeks: wk[u.id]?.data || [], ledger: led[u.id] || [], invitees, rewardsStart: start });
      } catch { /* like Apps Script: a broken row just has no coins */ }
      return listUserRow({ id: u.id, email: u.email, name: u.name, role: u.role, createdAt: u.created_at, lastSeen: u.last_seen, photoId: u.photo_path, testAccount: !!u.test_account },
        wk[u.id]?.list || [], rw);
    }),
  };
}

// ------------------------------------------------------------------ the rest of the admin screens (T62)

/** One user's monthly aggregates (what an admin may see). The view is audited. */
export async function summaryOf(userId: string): Promise<UserSummary> {
  const u = must(await admin().from('profiles').select('*').eq('id', userId).maybeSingle(), 'user') as Profile | null;
  if (!u) fail('המשתמש לא נמצא');
  const weeks = must(await admin().from('weeks').select('sunday, start_weight, workouts, meals_pct').eq('user_id', userId), 'weeks') as
    { sunday: string; start_weight: number | null; workouts: number | null; meals_pct: number | null }[];
  const rw = await rewardsOf(u!);
  return userSummaryFor({ id: u!.id, name: u!.name, email: u!.email, photoId: u!.photo_path, createdAt: u!.created_at, lastSeen: u!.last_seen, historyApproved: u!.role === 'admin' || !!u!.history_approved },
    weeks.map((w) => ({ sunday: String(w.sunday), weight: w.start_weight === null ? null : Number(w.start_weight), workouts: w.workouts, mealsPct: w.meals_pct === null ? null : Number(w.meals_pct) })), rw);
}

export async function userSummary(me: Me, req: Req) {
  requireAdmin(me);
  const s = await summaryOf(String(req.userId || ''));
  await audit(me.id, 'admin_view', s.userId);
  return { summary: s };
}

export async function createInvite(me: Me) {
  requireAdmin(me);
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    if (!(await admin().from('invites').insert({ code, created_by: me.id, multi: false })).error) return { code };
  }
  fail('שגיאת שרת. נסו שוב.');
}

export async function listInvites(me: Me) {
  requireAdmin(me);
  const rows = await selectAll<{ code: string; created_at: string; used_by: string | null; used_at: string | null }>('invites', 'code, created_at, used_by, used_at');
  return { invites: rows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).map((r) => ({ code: r.code, createdAt: r.created_at, usedBy: r.used_by || null, usedAt: r.used_at || null })) };
}

export async function setRole(me: Me, req: Req) {
  requireAdmin(me);
  if (req.userId === me.id) fail('אי אפשר לשנות את התפקיד של עצמך');
  const done = must(await admin().from('profiles').update({ role: req.role === 'admin' ? 'admin' : 'user' }).eq('id', String(req.userId || '')).select('id'), 'role') as unknown[];
  if (!done.length) fail('המשתמש לא נמצא');
  await audit(me.id, 'role_change', req.userId + ' -> ' + req.role);
  return { ok: true };
}

export async function approveHistory(me: Me, req: Req) {
  requireAdmin(me);
  const done = must(await admin().from('profiles').update({ history_approved: !!req.approved }).eq('id', String(req.userId || '')).select('id'), 'history') as unknown[];
  if (!done.length) fail('המשתמש לא נמצא');
  await dropLeaderboardCache();
  await audit(me.id, 'history_approval', req.userId + ' ' + !!req.approved);
  return { ok: true };
}

export async function auditLog(me: Me) {
  requireAdmin(me);
  const rows = must(await admin().from('audit').select('at, user_id, event, detail').order('at', { ascending: false }).limit(200), 'audit') as
    { at: string; user_id: string | null; event: string; detail: string }[];
  return { entries: rows.map((r) => ({ at: r.at, userId: r.user_id || '', event: r.event, detail: r.detail })) };
}

/**
 * Daily error digest (server.js errorDigest): one non-critical mail a day to each admin, only when there were
 * errors in the last 24 h. Meant for the hourly scheduled job (schema.sql); safe to call every hour.
 */
export async function errorDigest() {
  const day = todayStr();
  if ((await getSetting<string>('ERROR_DIGEST_DAY', '')) === day) return { skipped: 'sent today' };
  await setSetting('ERROR_DIGEST_DAY', day);
  const since = new Date(Date.now() - 864e5).toISOString();
  const rows = must(await admin().from('errors').select('at, version, screen, message, stack, agent, user_id').gte('at', since), 'errors') as
    { at: string; version: string; screen: string; message: string; stack: string; agent: string; user_id: string | null }[];
  const appUrl = (Deno.env.get('APP_URL') || 'https://adar999000.github.io/SportTrack/').replace(/\/?$/, '/');
  const d = errorDigestFor(rows.map((r) => ({ ...r, userId: r.user_id })), Date.now(), appUrl + '#admin');
  if (!d) return { skipped: 'no errors' };
  let sent = 0;
  for (const to of await adminEmails()) if (await sendMail(to, d.subject, d.body, false)) sent++;
  return { count: d.count, sent };
}

export async function adminErrors(me: Me) {
  requireAdmin(me);
  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const rows = must(await admin().from('errors').select('at, version, screen, message, stack, agent, user_id').gte('at', since), 'errors') as
    { at: string; version: string; screen: string; message: string; stack: string; agent: string; user_id: string | null }[];
  return adminErrorsFor(rows.map((r) => ({ at: r.at, version: r.version, screen: r.screen, message: r.message, stack: r.stack, agent: r.agent, userId: r.user_id })));
}

export async function adminAnalytics(me: Me, req: Req) {
  requireAdmin(me);
  const days = Math.max(7, Math.min(90, Number(req.days) || 30));
  const from = addDaysStr(todayStr(), -(days - 1));
  const counts = must(await admin().from('analytics').select('day, event, count').gte('day', from), 'analytics') as { day: string; event: string; count: number }[];
  const users = await selectAll<{ day: string; event: string; user_id: string }>('analytics_users', 'day, event, user_id');
  const by: Record<string, string[]> = {};
  users.filter((u) => String(u.day) >= from).forEach((u) => (by[u.day + '|' + u.event] ||= []).push(u.user_id));
  const { count } = await admin().from('profiles').select('id', { count: 'exact', head: true });
  return adminAnalyticsFor(counts.map((c) => ({ day: String(c.day), event: c.event, count: c.count, users: by[c.day + '|' + c.event] || [] })), days, count || 0);
}

/** Admin site settings; returns the admin settings view like server.js. */
export async function setSiteConfig(me: Me, req: Req, settingsView: (me: Me) => Promise<unknown>) {
  requireAdmin(me);
  const p = siteConfigPatch(await getSetting<Record<string, string>>('SITE_CONFIG', {}), req);
  await setSetting('SITE_CONFIG', p.config);
  if (p.verifyPosting !== undefined) await setSetting('VERIFY_POSTING', p.verifyPosting ? '1' : '0');
  if (p.aiBudget !== undefined) await setSetting('MONTHLY_AI_BUDGET', p.aiBudget);
  if (p.launchMode !== undefined) {
    await setSetting('LAUNCH_MODE', p.launchMode ? '1' : '0');
    if (p.launchMode) await setSetting('LAUNCH_SINCE', new Date().toISOString());
  }
  await audit(me.id, 'site_config', '');
  return settingsView(me);
}
