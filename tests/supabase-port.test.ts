/** T62 parity: the last Supabase-port rules (logic.ts) against apps-script/server.js on the same data. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import { inboxFor, type MsgRow } from '../backend/supabase/functions/_shared/logic';

const NOW = '2026-12-09T10:00:00Z';

function world(now: any = NOW) {
  const be = createBackend({ now });
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: `${k} שם`, terms: true });
  return { be, reg, admin: reg('admin') };
}
const people = (be: any) => Object.fromEntries(be.sheets.Users.data.slice(1).map((r: any[]) => [r[0], { name: r[2], photoId: r[8] || null }]));

describe('T62: support messages', () => {
  it('admin inbox threads match adminInbox (users and visitors, unread counts, newest first)', () => {
    let t = Date.parse(NOW);
    const w = world(() => t);
    const a = w.reg('a'), b = w.reg('b');
    w.be.post({ action: 'contactAdmin', token: a.token, subject: 'שאלה', text: 'היי' }); t += 6e4;
    w.be.post({ action: 'publicContact', name: 'אורח', email: 'g@example.com', text: 'שלום' }); t += 6e4;
    w.be.post({ action: 'contactAdmin', token: b.token, subject: '', text: 'באג' }); t += 6e4;
    w.be.post({ action: 'adminReply', token: w.admin.token, userId: a.user.userId, text: 'בודקים' }); t += 6e4;
    w.be.post({ action: 'contactAdmin', token: a.token, subject: 'עוד', text: 'תודה' });
    const rows: MsgRow[] = w.be.sheets.Messages.data.slice(1).map((r: any[]) => ({ id: r[0], key: r[1], at: String(r[2]), from: r[3], subject: r[4], text: r[5], status: r[6] }));
    expect(inboxFor(rows, people(w.be))).toEqual(w.be.post({ action: 'adminInbox', token: w.admin.token }).threads);
  });
});
