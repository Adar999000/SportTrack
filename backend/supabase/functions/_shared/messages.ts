/**
 * Support messages between users (or visitors) and the admin, ported from server.js.
 */
import { admin, adminEmails, dailyCount, fail, type Me, must, type Req, requireAdmin, selectAll, sendMail } from './ctx.ts';
import { inboxFor, msgOut, type MsgRow } from './logic.ts';

/** A user's question or request to the admin; the admins get one email (createMessage). */
export async function createMessage(me: Me, subject: string, text: string) {
  subject = subject.trim().slice(0, 120);
  text = text.trim().slice(0, 2000);
  if (!text) fail('נא לכתוב את הפנייה');
  await dailyCount('msg-' + me.id, 10, 'אפשר לשלוח עד 10 פניות ביום');
  const row = must(await admin().from('messages').insert({ user_id: me.id, from: 'user', subject: subject || 'פנייה', text, status: 'new' })
    .select('id, at, from, subject, text, status').single(), 'message') as { id: string; at: string; from: string; subject: string; text: string; status: string };
  for (const a of await adminEmails()) {
    await sendMail(a, 'פנייה חדשה במשמעת אישית: ' + (subject || 'פנייה'), 'מאת: ' + me.p.name + ' (' + me.p.email + ')\n\n' + text + '\n\nאפשר לענות בלוח המנהל באפליקציה.');
  }
  return row;
}

// ------------------------------------------------------------------ the rest of support messages (T62)

type Row = { id: string; user_id: string | null; guest_email: string | null; at: string; from: string; subject: string; text: string; status: string };
const toMsg = (r: Row): MsgRow => ({ id: r.id, key: r.user_id || 'guest:' + (r.guest_email || ''), at: r.at, from: r.from, subject: r.subject, text: r.text, status: r.status });
const COLS = 'id, user_id, guest_email, at, from, subject, text, status';

export async function contactAdmin(me: Me, req: Req) {
  return { message: await createMessage(me, String(req.subject || ''), String(req.text || '')) };
}

/** My thread with the admin; the admin's unread answers become read (myMessages). */
export async function myMessages(me: Me) {
  const rows = must(await admin().from('messages').select(COLS).eq('user_id', me.id).order('at'), 'messages') as Row[];
  const unread = rows.filter((r) => r.from === 'admin' && r.status === 'unread');
  if (unread.length) await admin().from('messages').update({ status: 'read' }).in('id', unread.map((r) => r.id));
  return { messages: rows.map((r) => msgOut(toMsg(r))), unread: unread.length };
}

export async function unreadCount(me: Me) {
  const { count } = await admin().from('messages').select('id', { count: 'exact', head: true }).eq('user_id', me.id).eq('from', 'admin').eq('status', 'unread');
  return { unread: count || 0 };
}

export async function adminInbox(me: Me) {
  requireAdmin(me);
  const rows = (await selectAll<Row>('messages', COLS)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const ps = await selectAll<{ id: string; name: string; photo_path: string | null }>('profiles', 'id, name, photo_path');
  const people: Record<string, { name: string; photoId: string | null }> = {};
  ps.forEach((p) => (people[p.id] = { name: p.name, photoId: p.photo_path }));
  return { threads: inboxFor(rows.map(toMsg), people) };
}

/** One person's (or visitor's "guest:<email>") thread; their new messages become read. */
export async function adminThread(me: Me, req: Req) {
  requireAdmin(me);
  const key = String(req.userId || '');
  let q = admin().from('messages').select(COLS).order('at');
  q = key.startsWith('guest:') ? q.is('user_id', null).eq('guest_email', key.slice(6)) : q.eq('user_id', key);
  const rows = must(await q, 'thread') as Row[];
  const fresh = rows.filter((r) => r.from === 'user' && r.status === 'new');
  if (fresh.length) await admin().from('messages').update({ status: 'read' }).in('id', fresh.map((r) => r.id));
  return { messages: rows.map((r) => msgOut(toMsg(r))) };
}

export async function adminReply(me: Me, req: Req) {
  requireAdmin(me);
  const text = String(req.text || '').trim().slice(0, 2000);
  if (!text) fail('נא לכתוב תשובה');
  const u = must(await admin().from('profiles').select('id, name, email').eq('id', String(req.userId || '')).maybeSingle(), 'user') as { id: string; name: string; email: string } | null;
  if (!u) fail('המשתמש לא נמצא');
  const row = must(await admin().from('messages').insert({ user_id: u!.id, from: 'admin', subject: '', text, status: 'unread' }).select(COLS).single(), 'reply') as Row;
  await sendMail(u!.email, 'קיבלת תשובה במשמעת אישית', 'שלום ' + u!.name + ',\n\nהמנהל ענה לפנייה שלך:\n\n' + text + '\n\nאפשר להמשיך את השיחה בעוזר שבאפליקציה.');
  return { message: msgOut(toMsg(row)) };
}
