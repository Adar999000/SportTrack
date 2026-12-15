/**
 * Accountability partner ("שותף אחריות"), ported from server.js partnerRequest / partnerRespond / partnerEnd /
 * partnerNudge / partnerState. One link row per user (partner_links), written on both sides; reminders in
 * partner_nudges (one a day, enforced by a unique index). Rules in logic.ts (partnerRequestPlan, markedTodayFrom).
 */
import { admin, audit, fail, type Me, must, type Req } from './ctx.ts';
import { friendsOf, hiddenFor } from './feed.ts';
import { markedTodayFrom, type PartnerLink, partnerRequestPlan, type RewardWeek, sundayStr, todayStr } from './logic.ts';

type LinkRow = { user_id: string; partner_id: string; status: 'out' | 'in' | 'active'; at: string };
async function linkOf(uid: string): Promise<PartnerLink | null> {
  const r = must(await admin().from('partner_links').select('user_id, partner_id, status').eq('user_id', uid).maybeSingle(), 'partner') as LinkRow | null;
  return r ? { with: r.partner_id, status: r.status } : null;
}
async function setLinks(rows: { user_id: string; partner_id: string; status: string }[]) {
  must(await admin().from('partner_links').upsert(rows.map((r) => ({ ...r, at: new Date().toISOString() }))), 'partner');
}
/** Remove my link and theirs if it still points back (clearPartner). */
async function clearLink(uid: string) {
  const mine = await linkOf(uid);
  if (mine) await admin().from('partner_links').delete().eq('user_id', mine.with).eq('partner_id', uid);
  await admin().from('partner_links').delete().eq('user_id', uid);
}

export async function partnerState(me: Me, req: Req = {}) {
  const found = await linkOf(me.id);
  const link = found && !(await hiddenFor(me.id))[found.with] ? found : null; // a block hides the link
  const other = link ? must(await admin().from('profiles').select('id, name, photo_path').eq('id', link.with).maybeSingle(), 'partner') as { id: string; name: string; photo_path: string | null } | null : null;
  let marked: boolean | null = null;
  if (link && other && link.status === 'active') {
    const today = todayStr();
    const weeks = must(await admin().from('weeks').select('sunday, data').eq('user_id', other.id).eq('sunday', sundayStr(today)), 'weeks') as { sunday: string; data: unknown }[];
    marked = markedTodayFrom(weeks.map((w) => ({ sunday: String(w.sunday), data: w.data })) as RewardWeek[], today);
  }
  const seenAt = me.p.nudges_seen_at ? new Date(me.p.nudges_seen_at).toISOString() : '';
  let q = admin().from('partner_nudges').select('from_id, at').eq('to_id', me.id).order('at').limit(10);
  if (seenAt) q = q.gt('at', seenAt);
  const fresh = must(await q, 'nudges') as { from_id: string; at: string }[];
  const names = fresh.length ? Object.fromEntries((must(await admin().from('profiles').select('id, name').in('id', [...new Set(fresh.map((n) => n.from_id))]), 'names') as { id: string; name: string }[]).map((p) => [p.id, p.name])) : {};
  const sent = must(await admin().from('partner_nudges').select('id').eq('from_id', me.id).eq('day', todayStr()).limit(1), 'nudges') as unknown[];
  if (req.markSeen && fresh.length) await admin().from('profiles').update({ nudges_seen_at: fresh[fresh.length - 1].at }).eq('id', me.id);
  return {
    status: link && other ? link.status : 'none',
    partner: link && other ? { userId: other.id, name: other.name, photoId: other.photo_path || null } : null,
    markedToday: marked,
    nudgedToday: sent.length > 0,
    newNudges: fresh.map((n) => ({ name: names[n.from_id] || '—', at: new Date(n.at).toISOString() })),
  };
}

export async function partnerRequest(me: Me, req: Req) {
  const to = String(req.to || '');
  const [friends, hidden, mine, theirs] = await Promise.all([friendsOf(me), hiddenFor(me.id), linkOf(me.id), to ? linkOf(to) : Promise.resolve(null)]);
  const plan = partnerRequestPlan(me.id, to, mine, theirs, !!friends[to], !!hidden[to]);
  if ('error' in plan) fail(plan.error);
  const p = plan as { do: 'accept' | 'request'; withdraw: boolean };
  if (p.withdraw) await clearLink(me.id);
  if (p.do === 'accept') await setLinks([{ user_id: me.id, partner_id: to, status: 'active' }, { user_id: to, partner_id: me.id, status: 'active' }]);
  else { await setLinks([{ user_id: me.id, partner_id: to, status: 'out' }, { user_id: to, partner_id: me.id, status: 'in' }]); await audit(me.id, 'partner_request', ''); }
  return partnerState(me);
}

export async function partnerRespond(me: Me, req: Req) {
  const mine = await linkOf(me.id);
  if (!mine || mine.status !== 'in') fail('אין בקשה פתוחה');
  if (!req.accept) { await clearLink(me.id); return partnerState(me); }
  await setLinks([{ user_id: me.id, partner_id: mine!.with, status: 'active' }, { user_id: mine!.with, partner_id: me.id, status: 'active' }]);
  await audit(me.id, 'partner_accept', '');
  return partnerState(me);
}

export async function partnerEnd(me: Me) {
  await clearLink(me.id);
  return partnerState(me);
}

export async function partnerNudge(me: Me) {
  const mine = await linkOf(me.id);
  if (!mine || mine.status !== 'active' || (await hiddenFor(me.id))[mine.with]) fail('אין שותף אחריות פעיל');
  const ins = await admin().from('partner_nudges').insert({ from_id: me.id, to_id: mine!.with, day: todayStr() });
  if (ins.error) fail(/duplicate/i.test(ins.error.message) ? 'כבר שלחת תזכורת היום. אפשר שוב מחר' : 'שגיאת שרת. נסו שוב.');
  return { ok: true };
}
