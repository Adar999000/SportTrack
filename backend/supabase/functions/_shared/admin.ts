/** Admin screens ported so far: the users list (listUsers). The rest are still listed in NOT_PORTED. */
import { type Me, type Profile, requireAdmin, rewardsStart, selectAll } from './ctx.ts';
import { type LedgerEntry, listUserRow, type ListWeekIn, rewardsFor, type RewardWeek } from './logic.ts';
import { rewardUser } from './rewards.ts';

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
