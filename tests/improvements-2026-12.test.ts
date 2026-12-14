/**
 * December 2026 round: security fixes, the daily error digest, coins for a real invite and for sharing,
 * the shorter chat prompt. All against the mock server (no real mail, no real data).
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS mock
import { createBackend } from './gas/mock.mjs';
import { CHAT_MAX_REPLY_TOKENS, errorDigestFor, passwordProblem, redact } from '../backend/supabase/functions/_shared/logic';

const day = (o: any = {}) => ({ breakfast: '', lunch: '', dinner: '', sport: { status: '', countsAsWorkout: false }, ...o });
const full = () => day({ breakfast: 'V', lunch: 'V', dinner: 'V', sport: { status: 'V', label: 'ריצה', countsAsWorkout: true } });
const wk = (sunday: string, days: any[]) => ({ sundayDate: sunday, updatedAt: Date.now(), data: { sundayDate: sunday, days }, summary: {} });

function verify(be: any, token: string) {
  be.post({ action: 'sendVerifyCode', token });
  const code = /(\d{6})/.exec(be.mails[be.mails.length - 1].body)![1];
  return be.post({ action: 'verifyEmail', token, code });
}

describe('security review (2026-12)', () => {
  it('the public status never carries the raw mail-alias error', () => {
    const be = createBackend();
    be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    be.properties.set('MAIL_ALIAS_ERR', 'send: alias owner@company.com is not verified');
    const st = be.post({ action: 'status' });
    expect(st.mailAlias).toBe('no');
    expect(JSON.stringify(st)).not.toMatch(/@|alias owner/);
  });

  it('redacts emails, session tokens and keys from stored client errors and the audit log', () => {
    const be = createBackend();
    const u = be.post({ action: 'register', email: 'dana@x.com', password: 'secret12', name: 'דנה' });
    be.post({ action: 'clientError', token: u.token, message: 'failed for ' + u.token + ' token=abc123 key sk-proj-ABCDEFGHIJKLMNOP', stack: 'a@b.co', version: '1', screen: '#', agent: 'x' });
    const row = be.sheets.Errors.data[1];
    expect(row.join(' ')).not.toContain(u.token);
    expect(row[3]).toContain('[token]');
    expect(row[3]).toContain('token=[hidden]');
    expect(row[3]).toContain('[secret]');
    expect(row[4]).toBe('[email]');
    for (let i = 0; i < 6; i++) be.post({ action: 'login', email: 'dana@x.com', password: 'wrong-pass' });
    const audit = be.sheets.Audit.data.slice(1).map((r: any[]) => r.join(' ')).join('\n');
    expect(audit).not.toContain('dana@x.com');
  });

  it('caps password length (no hashing of huge input) in both ports', () => {
    const be = createBackend();
    const long = 'a1'.repeat(101);
    expect(be.post({ action: 'register', email: 'a@x.com', password: long, name: 'א' }).error).toMatch(/ארוכה מדי/);
    expect(passwordProblem(long)).toMatch(/ארוכה מדי/);
    expect(passwordProblem('a1'.repeat(100))).toBe('');
  });

  it('caps reset codes at 5 a day per address, still answering ok', () => {
    let clock = Date.parse('2026-12-08T08:00:00Z');
    const be = createBackend({ now: () => clock });
    be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    be.post({ action: 'register', email: 'u@x.com', password: 'secret12', name: 'דנה' });
    const before = be.mails.length;
    for (let i = 0; i < 7; i++) { expect(be.post({ action: 'requestReset', email: 'u@x.com' })).toEqual({ ok: true }); clock += 2 * 60_000; }
    expect(be.mails.length - before).toBe(5);
    expect(redact('mail me: x@y.com')).toBe('mail me: [email]');
  });
});

describe('daily error digest (autoUpdate)', () => {
  it('mails the admins once a day, only after errors, with the count, the top messages and the admin link', () => {
    let clock = Date.parse('2026-12-08T08:00:00Z');
    const be = createBackend({ now: () => clock });
    const adm = be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    const u = be.post({ action: 'register', email: 'u@x.com', password: 'secret12', name: 'דנה' });
    const mails = () => be.mails.filter((m: any) => /שגיאות/.test(m.subject));

    be.run('autoUpdate');
    expect(mails()).toHaveLength(0); // no errors: no mail
    expect(be.properties.get('ERROR_DIGEST_DAY')).toBe('2026-12-08');

    clock += 864e5; // next day
    for (let i = 0; i < 3; i++) be.post({ action: 'clientError', token: u.token, message: 'x is undefined', stack: '', version: '6.46', screen: '#week', agent: 'ua' });
    be.post({ action: 'clientError', message: 'other', stack: '', version: '6.46', screen: '#', agent: 'ua' });
    expect(be.post({ action: 'putWeeks', token: u.token, weeks: [null] }).error).toBeTruthy(); // a server bug
    expect(be.sheets.Errors.data.slice(1).some((r: any[]) => r[2] === 'server:putWeeks')).toBe(true);
    be.post({ action: 'createPost', token: u.token, text: 'x' }); // a Hebrew rule message is not a server error
    expect(be.sheets.Errors.data.length - 1).toBe(5);

    be.run('autoUpdate');
    be.run('autoUpdate'); // hourly: only one a day
    expect(mails()).toHaveLength(1);
    const m = mails()[0];
    expect(m.to).toBe('adm@x.com');
    expect(m.subject).toContain('5');
    expect(m.body).toContain('1. x is undefined (3)');
    expect(m.body).toContain('1 בשרת');
    expect(m.body).toContain('#admin');

    // parity: the port builds the same mail from the same rows
    const rows = be.sheets.Errors.data.slice(1).map((r: any[]) => ({ at: r[0], version: r[1], screen: r[2], message: r[3], stack: r[4], agent: r[5], userId: r[6] || null }));
    const d = errorDigestFor(rows, clock, 'https://adar999000.github.io/SportTrack/#admin')!;
    expect([d.subject, d.body]).toEqual([m.subject, m.body]);
    expect(errorDigestFor(rows, clock + 2 * 864e5, '')).toBeNull();
    expect(adm.user.role).toBe('admin');
  });

  it('skips the digest when the mail quota is low (non-critical mail)', () => {
    const be = createBackend();
    be.post({ action: 'register', email: 'adm@x.com', password: 'secret12', name: 'מנהל' });
    be.post({ action: 'clientError', message: 'boom', stack: '', version: '1', screen: '#', agent: 'ua' });
    be.setMailQuota(10);
    be.run('autoUpdate');
    expect(be.mails.filter((m: any) => /שגיאות/.test(m.subject))).toHaveLength(0);
  });
});

describe('coins for a real invite and for sharing', () => {
  it('pays the sender 50 once, only after the friend verified the email and had a full day', () => {
    const be = createBackend({ now: Date.parse('2026-12-08T09:00:00Z') });
    const a = be.post({ action: 'register', email: 'a@x.com', password: 'secret12', name: 'אדר' });
    const { code } = be.post({ action: 'myInvite', token: a.token });
    const f = be.post({ action: 'register', email: 'f@x.com', password: 'secret12', name: 'נועה', invite: code });
    const referral = () => be.post({ action: 'rewards', token: a.token }).rewards.items.filter((x: any) => x.kind === 'referral');

    expect(referral()).toHaveLength(0); // signing up alone pays nothing any more
    be.post({ action: 'putWeeks', token: f.token, weeks: [wk('2026-12-06', [day(), day(), full()])] });
    expect(referral()).toHaveLength(0); // not verified yet
    expect(verify(be, f.token).user.emailVerified).toBe(true);
    expect(referral()).toEqual([expect.objectContaining({ amount: 50, label: 'חבר הצטרף: נועה' })]);
    be.post({ action: 'putWeeks', token: f.token, weeks: [wk('2026-12-13', [full()])] });
    expect(referral()).toHaveLength(1);
    expect(be.sheets.Ledger.data.slice(1).filter((r: any[]) => r[3] === 'invite:' + f.user.userId)).toHaveLength(1);
    // the friend's own joining bonus is unchanged
    expect(be.post({ action: 'rewards', token: f.token }).rewards.items.some((x: any) => x.label === 'הצטרפת עם קוד הזמנה')).toBe(true);
  });

  it('verifying first and marking the full day later also pays (once)', () => {
    const be = createBackend({ now: Date.parse('2026-12-08T09:00:00Z') });
    const a = be.post({ action: 'register', email: 'a@x.com', password: 'secret12', name: 'אדר' });
    const { code } = be.post({ action: 'myInvite', token: a.token });
    const f = be.post({ action: 'register', email: 'f@x.com', password: 'secret12', name: 'נועה', invite: code });
    verify(be, f.token);
    expect(be.sheets.Ledger.data.length).toBe(1); // header only
    be.post({ action: 'putWeeks', token: f.token, weeks: [wk('2026-12-06', [full()])] });
    expect(be.sheets.Ledger.data.slice(1).map((r: any[]) => [r[0], r[2], r[3]])).toEqual([[a.user.userId, 50, 'invite:' + f.user.userId]]);
  });

  it('shareReward: +5 once a day', () => {
    let clock = Date.parse('2026-12-08T09:00:00Z');
    const be = createBackend({ now: () => clock });
    const u = be.post({ action: 'register', email: 'u@x.com', password: 'secret12', name: 'דנה' });
    expect(be.post({ action: 'shareReward', token: u.token })).toEqual({ ok: true, awarded: 5, already: false, date: '2026-12-08' });
    expect(be.post({ action: 'shareReward', token: u.token })).toEqual({ ok: true, awarded: 0, already: true, date: '2026-12-08' });
    clock += 864e5;
    expect(be.post({ action: 'shareReward', token: u.token }).awarded).toBe(5);
    const items = be.post({ action: 'rewards', token: u.token }).rewards.items.filter((x: any) => x.label === 'שיתוף האפליקציה');
    expect(items.map((x: any) => [x.kind, x.amount])).toEqual([['bonus', 5], ['bonus', 5]]);
    expect(be.post({ action: 'shareReward' }).error).toBeTruthy(); // signed-in only
  });
});

describe('chat cost', () => {
  it('replies are capped at 350 tokens by default in both ports', () => {
    const be = createBackend();
    const u = be.post({ action: 'register', email: 'u@x.com', password: 'secret12', name: 'דנה' });
    be.properties.set('OPENAI_API_KEY', 'sk-test');
    be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'היי' }] });
    const call = be.fetches.find((f: any) => /openai/.test(f.url));
    expect(JSON.parse(call.opts.payload).max_tokens).toBe(350);
    expect(CHAT_MAX_REPLY_TOKENS).toBe(350);
  });
});
