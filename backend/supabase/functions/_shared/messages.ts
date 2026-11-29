/**
 * Support messages to the admin. Only createMessage is ported so far (the survey's reply thread uses it);
 * contactAdmin, myMessages, unreadCount and the admin inbox are still listed in NOT_PORTED.
 */
import { admin, adminEmails, dailyCount, fail, type Me, must, sendMail } from './ctx.ts';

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
