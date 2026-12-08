/** Competitions & events: suggestions by users, approval by admins (ported from server.js). */
import { admin, adminEmails, audit, dailyCount, fail, type Me, must, type Req, requireAdmin, sendMail } from './ctx.ts';
import { type EventIn, eventOutFor, gz, listEventsFor, planEvent } from './logic.ts';

type Row = { id: string; title: string; date: string; location: string; type: string; url: string; details: string; status: string; created_by: string | null };
const toIn = (r: Row): EventIn => ({ id: r.id, title: r.title, date: String(r.date), location: r.location, type: r.type, url: r.url, details: r.details, status: r.status, by: r.created_by });
const COLS = 'id, title, date, location, type, url, details, status, created_by';

export async function listEvents(me: Me) {
  const rows = must(await admin().from('events').select(COLS).or(`status.eq.approved,and(status.eq.pending,created_by.eq.${me.id})`), 'events') as Row[];
  return { events: listEventsFor(rows.map(toIn), me.id) };
}

export async function suggestEvent(me: Me, req: Req) {
  const isAdmin = me.p.role === 'admin';
  const e = planEvent(req, isAdmin);
  if (!isAdmin) await dailyCount('evt-' + me.id, 5, 'אפשר להציע עד 5 תחרויות ביום');
  const row = must(await admin().from('events').insert({ ...e, created_by: me.id }).select(COLS).single(), 'event') as Row;
  if (!isAdmin) {
    for (const a of await adminEmails()) await sendMail(a, 'הצעה לתחרות חדשה', me.p.name + gz(' הציע/ה: ', (me.p.profile || {}).gender) + e.title + ' (' + e.date + '). אפשר לאשר בלוח המנהל ← תחרויות.');
  }
  return { event: eventOutFor(toIn(row)) };
}

export async function adminEvents(me: Me) {
  requireAdmin(me);
  const rows = must(await admin().from('events').select(COLS).order('date'), 'events') as Row[];
  return { events: rows.map((r) => eventOutFor(toIn(r))) };
}

export async function setEventStatus(me: Me, req: Req) {
  requireAdmin(me);
  const r = must(await admin().from('events').select('id, title').eq('id', String(req.id || '')).maybeSingle(), 'event') as { id: string; title: string } | null;
  if (!r) fail('התחרות לא נמצאה');
  if (req.status === 'delete') must(await admin().from('events').delete().eq('id', r!.id), 'event');
  else if (req.status === 'approved' || req.status === 'rejected') must(await admin().from('events').update({ status: req.status }).eq('id', r!.id), 'event');
  else fail('פעולה לא מוכרת');
  await audit(me.id, 'event_' + req.status, r!.title);
  return { ok: true };
}
