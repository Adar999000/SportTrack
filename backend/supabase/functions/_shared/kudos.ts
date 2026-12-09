/**
 * Kudos ("פירגון"), ported from server.js giveKudos / kudosState / adminKudos. Rules live in logic.ts.
 * A gift is a ledger row on the receiver: ref "kudos:<from>:<to>:<id>". The sender's balance is never touched.
 */
import { admin, audit, fail, type Me, must, requireAdmin, type Req } from './ctx.ts';
import { friendsOf, hiddenFor } from './feed.ts';
import { dropLeaderboardCache } from './rewards.ts';
import { KUDOS_MONTHLY, kudosAdminFor, kudosBlocker, kudosGiven, type KudosGift, kudosOf, kudosProblem, kudosStateFor, todayStr } from './logic.ts';

type Row = { user_id: string; at: string; amount: number; ref: string };
const toGifts = (rows: Row[]): KudosGift[] =>
  rows.map((r) => { const k = kudosOf(r.ref); return k ? { from: k.from, to: k.to, amount: Number(r.amount) || 0, at: new Date(r.at).toISOString() } : null; })
    .filter((x): x is KudosGift => !!x);

/** Gifts given or received by `uid` (or every gift when uid is null). */
async function gifts(uid: string | null): Promise<KudosGift[]> {
  let q = admin().from('ledger').select('user_id, at, amount, ref').like('ref', 'kudos:%');
  if (uid) q = q.or(`user_id.eq.${uid},ref.like.kudos:${uid}:%`);
  return toGifts(must(await q.order('at', { ascending: false }).limit(5000), 'kudos') as Row[]);
}

const blockerOf = (me: Me) => kudosBlocker({ role: me.p.role, verified: !!me.p.email_verified, createdAt: me.p.created_at });

export async function giveKudos(me: Me, req: Req) {
  const to = String(req.to || '');
  const [friends, hidden, mine] = await Promise.all([friendsOf(me), hiddenFor(me.id), gifts(me.id)]);
  const left = KUDOS_MONTHLY - kudosGiven(mine, me.id, todayStr().slice(0, 7));
  const why = kudosProblem({ blocker: blockerOf(me), amount: req.amount, to, uid: me.id, friend: !!friends[to], hidden: !!hidden[to], left });
  if (why) fail(why);
  const amount = Number(req.amount);
  // TODO (scale): two parallel gifts can both pass the allowance check; move the check into an SQL function if it matters.
  must(await admin().from('ledger').insert({ user_id: to, amount, ref: 'kudos:' + me.id + ':' + to + ':' + crypto.randomUUID().slice(0, 8), label: 'פירגון מ' + me.p.name }), 'kudos');
  await dropLeaderboardCache();
  await audit(me.id, 'kudos', String(amount));
  return { ok: true, to, amount, left: left - amount, allowance: KUDOS_MONTHLY };
}

export async function kudosState(me: Me, req: Req) {
  const all = await gifts(me.id);
  const ids = [...new Set(all.flatMap((k) => [k.from, k.to]))];
  const people = ids.length ? must(await admin().from('profiles').select('id, name').in('id', ids), 'names') as { id: string; name: string }[] : [];
  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const seenAt = me.p.kudos_seen_at;
  const res = kudosStateFor(all, me.id, names, seenAt ? new Date(seenAt).toISOString() : '', blockerOf(me));
  const newest = all.filter((k) => k.to === me.id).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (req.markSeen && newest && newest.at > (seenAt ? new Date(seenAt).toISOString() : '')) {
    await admin().from('profiles').update({ kudos_seen_at: newest.at }).eq('id', me.id);
  }
  return res;
}

export async function adminKudos(me: Me) {
  requireAdmin(me);
  return kudosAdminFor(await gifts(null));
}
