/**
 * Friend challenges (duels), group goals and challenge chat, ported from server.js.
 * Rules live in logic.ts (duelScore, duelOutFor, duelWinners, planDuel) and are checked against Apps Script
 * in tests/supabase-port.test.ts. Settling is safe to run twice: the status flip is conditional and prizes use the
 * ledger's unique (user, ref) index.
 */
import { admin, dailyCount, fail, type Me, must, type Profile, type Req, requireVerified, sendMail, shortId } from './ctx.ts';
import { friendsOf, hiddenFor, peopleIndex } from './feed.ts';
import { checkinProblem, checkinScore, type DuelIn, duelMeta, duelOutFor, duelScore, duelWinners, gz, planDuel, rewardsFor, type RewardWeek, todayStr } from './logic.ts';
import { dropLeaderboardCache, rewardsInput } from './rewards.ts';

type DuelRow = { id: string; created_by: string; title: string; metric: string; start_date: string; end_date: string; code: string; status: string; created_at: string; winners: string[] };
type MemberRow = { duel_id: string; user_id: string; status: string; checkins: string[] | null };

async function loadDuels(filter: (q: any) => any): Promise<DuelIn[]> {
  const rows = must(await filter(admin().from('duels').select('*')), 'duels') as DuelRow[];
  if (!rows.length) return [];
  const mem = must(await admin().from('duel_members').select('duel_id, user_id, status, checkins').in('duel_id', rows.map((r) => r.id)), 'members') as MemberRow[];
  return rows.map((r) => ({
    id: r.id, by: r.created_by, title: r.title, metric: r.metric, start: String(r.start_date), end: String(r.end_date), code: r.code, status: r.status,
    winners: r.winners || [], members: mem.filter((m) => m.duel_id === r.id).map((m) => ({ userId: m.user_id, status: m.status, checkins: (m.checkins || []).map(String) })),
    createdAt: r.created_at,
  } as DuelIn & { createdAt: string }));
}

/** Scores for a set of duels: loads each member's weeks once, and rewards only when a coins duel needs them. */
async function scorer(duels: DuelIn[]) {
  const ids = [...new Set(duels.flatMap((d) => d.members.filter((m) => m.status === 'in').map((m) => m.userId)))];
  const weeks: Record<string, RewardWeek[]> = {};
  ids.forEach((id) => (weeks[id] = []));
  if (ids.length) {
    const rows = must(await admin().from('weeks').select('user_id, sunday, data').in('user_id', ids), 'weeks') as { user_id: string; sunday: string; data: unknown }[];
    rows.forEach((r) => weeks[r.user_id]?.push({ sunday: String(r.sunday), data: r.data }));
  }
  const coins: Record<string, { date: string; amount: number; kind: string }[]> = {};
  const needCoins = duels.some((d) => /coins/.test(d.metric));
  if (needCoins && ids.length) {
    const ps = must(await admin().from('profiles').select('*').in('id', ids), 'profiles') as Profile[];
    for (const p of ps) coins[p.id] = rewardsFor(await rewardsInput(p)).items;
  }
  const today = todayStr();
  return (d: DuelIn) => (uid: string) => duelMeta(d.metric).base === 'checkin'
    ? checkinScore(d.members.find((m) => m.userId === uid)?.checkins, d.start, d.end, today)
    : duelScore(d.metric, d.start, d.end, weeks[uid] || [], coins[uid] || null, today);
}

/** Close finished challenges and pay the winners once (settleDuels). Also callable from a nightly job. */
export async function settleDuels() {
  const due = await loadDuels((q) => q.eq('status', 'active').lt('end_date', todayStr()));
  if (!due.length) return { settled: 0 };
  const score = await scorer(due);
  let settled = 0;
  for (const d of due) {
    const members = d.members.filter((m) => m.status === 'in');
    const scores = members.map((m) => ({ userId: m.userId, score: score(d)(m.userId) }));
    const w = duelWinners(d.metric, scores);
    const flipped = must(await admin().from('duels').update({ status: 'done', winners: w.winners }).eq('id', d.id).eq('status', 'active').select('id'), 'settle') as unknown[];
    if (!flipped.length) continue; // someone else settled it
    settled++;
    if (w.winners.length) {
      await admin().from('ledger').upsert(w.winners.map((u) => ({ user_id: u, amount: w.prize, ref: 'duel:' + d.id, label: w.label + d.title })),
        { onConflict: 'user_id,ref', ignoreDuplicates: true });
    }
  }
  if (settled) await dropLeaderboardCache();
  return { settled };
}

export async function myDuels(me: Me) {
  await settleDuels();
  const mine = must(await admin().from('duel_members').select('duel_id').eq('user_id', me.id).neq('status', 'declined'), 'mine') as { duel_id: string }[];
  if (!mine.length) return { duels: [] };
  const list = (await loadDuels((q) => q.in('id', mine.map((m) => m.duel_id)).order('created_at', { ascending: false }).limit(30)));
  const [score, people] = await Promise.all([scorer(list), peopleIndex()]);
  return { duels: list.map((d) => duelOutFor(d, me.id, score(d), people)) };
}

export async function createDuel(me: Me, req: Req) {
  await requireVerified(me);
  const plan = planDuel(req);
  const { count } = await admin().from('duels').select('id', { count: 'exact', head: true }).eq('created_by', me.id).eq('status', 'active');
  if ((count || 0) >= 5) fail('אפשר לנהל עד 5 אתגרים פעילים בו זמנית');
  const friends = await friendsOf(me);
  const invite = (Array.isArray(req.invite) ? req.invite : []).map(String).filter((id: string) => friends[id]).slice(0, 9);
  const id = shortId(8);
  const code = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
  must(await admin().from('duels').insert({ id, created_by: me.id, title: plan.title, metric: plan.metric, start_date: plan.start, end_date: plan.end, code, status: 'active', winners: [] }), 'duel');
  must(await admin().from('duel_members').insert([{ duel_id: id, user_id: me.id, status: 'in' }, ...invite.map((u: string) => ({ duel_id: id, user_id: u, status: 'invited' }))]), 'members');
  if (invite.length) {
    const g = (me.p.profile || {}).gender;
    const us = must(await admin().from('profiles').select('email').in('id', invite), 'invitees') as { email: string }[];
    for (const u of us) {
      await sendMail(u.email, me.p.name + gz(' הזמין/ה אותך לאתגר', g), me.p.name + gz(' הזמין/ה אותך לאתגר "', g) + plan.title + '" ב-Konjo. אפשר להצטרף בלשונית קהילה ← אתגרים.');
    }
  }
  const [d] = await loadDuels((q) => q.eq('id', id));
  const [score, people] = await Promise.all([scorer([d]), peopleIndex()]);
  return { duel: duelOutFor(d, me.id, score(d), people) };
}

/** "עמדתי ביעד היום" in a checkin challenge (server.js duelCheckin). */
export async function duelCheckin(me: Me, req: Req) {
  const d = await findDuel(String(req.id || ''));
  const today = todayStr();
  const why = checkinProblem(d, me.id, today);
  if (why) fail(why);
  const mine = d.members.find((m) => m.userId === me.id)!;
  if (!(mine.checkins || []).includes(today)) {
    mine.checkins = [...(mine.checkins || []), today];
    must(await admin().from('duel_members').update({ checkins: mine.checkins }).eq('duel_id', d.id).eq('user_id', me.id), 'checkin');
  }
  const [score, people] = await Promise.all([scorer([d]), peopleIndex()]);
  return { duel: duelOutFor(d, me.id, score(d), people) };
}

async function findDuel(id: string): Promise<DuelIn> {
  const [d] = await loadDuels((q) => q.eq('id', id));
  if (!d) fail('האתגר לא נמצא');
  return d;
}

export async function respondDuel(me: Me, req: Req) {
  const d = await findDuel(String(req.id || ''));
  if (!d.members.find((m) => m.userId === me.id)) fail('האתגר לא נמצא');
  if (d.status !== 'active') fail('האתגר כבר הסתיים');
  must(await admin().from('duel_members').update({ status: req.accept ? 'in' : 'declined' }).eq('duel_id', d.id).eq('user_id', me.id), 'respond');
  return { ok: true };
}

export async function joinDuel(me: Me, req: Req) {
  const code = String(req.code || '').trim().toUpperCase();
  const [d] = code ? await loadDuels((q) => q.eq('code', code).eq('status', 'active')) : [];
  if (!d) fail('קוד האתגר לא תקין או שהאתגר הסתיים');
  if (d.members.find((m) => m.userId === me.id)) {
    must(await admin().from('duel_members').update({ status: 'in' }).eq('duel_id', d.id).eq('user_id', me.id), 'join');
    return { ok: true };
  }
  if (d.members.length >= 10) fail('האתגר מלא (עד 10 משתתפים)');
  must(await admin().from('duel_members').insert({ duel_id: d.id, user_id: me.id, status: 'in' }), 'join');
  return { ok: true };
}

/** The creator leaving deletes the challenge; anyone else just steps out. */
export async function leaveDuel(me: Me, req: Req) {
  const d = await findDuel(String(req.id || ''));
  if (d.by === me.id) { must(await admin().from('duels').delete().eq('id', d.id), 'delete'); return { ok: true }; }
  if (d.members.find((m) => m.userId === me.id)) must(await admin().from('duel_members').update({ status: 'declined' }).eq('duel_id', d.id).eq('user_id', me.id), 'leave');
  return { ok: true };
}

async function duelMember(me: Me, id: string, needIn: boolean) {
  const m = must(await admin().from('duel_members').select('status').eq('duel_id', id).eq('user_id', me.id).maybeSingle(), 'member') as { status: string } | null;
  if (!m || m.status === 'declined' || (needIn && m.status !== 'in')) fail('האתגר לא נמצא');
}

/** The challenge's own chat (members only): the last 100, or those after `after`. */
export async function duelChat(me: Me, req: Req) {
  const id = String(req.id || '');
  await duelMember(me, id, false);
  const [people, hidden] = await Promise.all([peopleIndex(), hiddenFor(me.id)]);
  const rows = (must(await admin().from('duel_chat').select('id, user_id, at, text').eq('duel_id', id).order('at'), 'chat') as { id: string; user_id: string; at: string; text: string }[])
    .filter((r) => !hidden[r.user_id]);
  const after = String(req.after || '');
  const from = after ? rows.findIndex((r) => r.id === after) + 1 : 0;
  return {
    messages: rows.slice(Math.max(from, rows.length - 100))
      .map((r) => ({ id: r.id, userId: r.user_id, name: people[r.user_id]?.name || '—', at: r.at, text: r.text, mine: r.user_id === me.id })),
  };
}

export async function duelSay(me: Me, req: Req) {
  await requireVerified(me);
  const id = String(req.id || '');
  const text = String(req.text || '').trim().slice(0, 500);
  if (!text) fail('נא לכתוב הודעה');
  await duelMember(me, id, true);
  await dailyCount('dchat-' + me.id, 150, 'אפשר לשלוח עד 150 הודעות ביום');
  const row = must(await admin().from('duel_chat').insert({ duel_id: id, user_id: me.id, text }).select('id, at').single(), 'say') as { id: string; at: string };
  return { message: { id: row.id, userId: me.id, name: me.p.name, at: row.at, text, mine: true } };
}
