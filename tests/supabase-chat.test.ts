/**
 * The Supabase port of chat/publicChat sends exactly the OpenAI request Apps Script sends (6.14.0 persona,
 * 12-message history, max_tokens 500, temperature 0.7, gpt-4.1-mini, price table), and validates tools the same way.
 */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain JS helper
import { createBackend } from './gas/mock.mjs';
import {
  CHAT_MAX_REPLY_TOKENS, CHAT_TEMPERATURE, CHAT_TOOLS, chatCost, chatHistory, chatSystemPrompt, chatUserContext, DEFAULT_MODEL, MODEL_PRICES,
  PUBLIC_CHAT_HISTORY, publicSystemPrompt, rewardsFor, todayStr, toolAction, TOOLS_GUIDE,
} from '../backend/supabase/functions/_shared/logic';

const NOW = '2026-12-09T10:00:00Z';
const json = (s: unknown, fb: any) => { try { return s ? JSON.parse(String(s)) : fb; } catch { return fb; } };
const num = (v: unknown) => (v === '' || v === null || v === undefined ? null : Number(v));
const openaiCalls = (be: any) => be.fetches.filter((f: any) => /openai/.test(f.url)).map((f: any) => JSON.parse(f.opts.payload));

function world(reply?: any) {
  const be = createBackend({ now: NOW, ...(reply ? { openaiReply: reply } : {}) });
  be.properties.set('OPENAI_API_KEY', 'test-key-not-real');
  be.properties.set('REWARDS_START', '2026-11-01');
  const reg = (k: string) => be.post({ action: 'register', email: `${k}@example.com`, password: 'secret12', name: `${k} כהן`, terms: true });
  return { be, admin: reg('admin'), u: reg('dana') };
}

const longHistory = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'system', content: 'הודעה ' + i + ' '.repeat(i === 14 ? 2000 : 0) }));

describe('chat: same OpenAI request as Apps Script', () => {
  it('system prompt (persona + user context + tools guide), 12-message history, model, tokens, temperature, tools', () => {
    const { be, u } = world();
    be.post({ action: 'updateProfile', token: u.token, profile: { gender: 'female', goalWeight: 70 } });
    const wk = (sunday: string, kg: number, days: any[], note = '') => ({ sundayDate: sunday, updatedAt: 5, summary: { startWeight: kg, workouts: 2, mealsPct: 60 }, data: { sundayDate: sunday, startWeight: kg, days, ...(note ? { note } : {}) } });
    const weeks = ['2026-09-06', '2026-09-13', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06']
      .map((s, i) => wk(s, 80 - i * 0.3, [{ breakfast: 'V', sport: { status: 'V', label: 'ריצה', countsAsWorkout: true } }], i === 11 ? 'שבוע טוב' : ''));
    be.post({ action: 'putWeeks', token: u.token, weeks });
    expect(be.post({ action: 'chat', token: u.token, messages: longHistory }).reply).toBeTruthy();
    const [p] = openaiCalls(be);

    const users: any[][] = be.sheets.Users.data.slice(1);
    const row = users.find((r) => r[0] === u.user.userId)!;
    const mine = be.sheets.Weeks.data.slice(1).filter((r: any[]) => r[0] === row[0]);
    const rw = rewardsFor({
      user: { id: row[0], createdAt: String(row[6]), role: row[3], historyApproved: false, profile: json(row[9], {}), invitedBy: null, frame: '', chatCredits: 0 },
      weeks: mine.map((r: any[]) => ({ sunday: String(r[1]), data: r[7] })), ledger: [], invitees: [], rewardsStart: '2026-11-01', today: todayStr(new Date(NOW)),
    });
    const context = 'נתוני המשתמש:\n\n' + chatUserContext({ name: row[2], profile: json(row[9], {}) },
      mine.map((r: any[]) => ({ sunday: String(r[1]), weight: num(r[2]), workouts: num(r[3]), mealsPct: num(r[4]), data: r[7] })), rw);
    // the mock's Utilities.formatDate ignores "EEEE" and "H": date only, hour NaN
    expect(p.messages[0]).toEqual({ role: 'system', content: chatSystemPrompt('2026-12-09', NaN, context) + '\n\n' + TOOLS_GUIDE });
    expect(p.messages.slice(1)).toEqual(chatHistory(longHistory));
    expect(p.messages).toHaveLength(13);
    expect(p).toMatchObject({ model: DEFAULT_MODEL, max_tokens: CHAT_MAX_REPLY_TOKENS, temperature: CHAT_TEMPERATURE });
    expect(p.tools).toEqual(CHAT_TOOLS);
    expect(DEFAULT_MODEL).toBe('gpt-4.1-mini');
    expect(context).toContain('פנה/י אליה בלשון נקבה.');
    expect(context).toContain('סיכום חודשי');
  });

  it('counts the same cost against the monthly budget (price table)', () => {
    const { be, u } = world();
    be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'היי' }] });
    const spent = Number(be.properties.get('AI_SPEND_' + NOW.slice(0, 7)));
    expect(spent).toBeCloseTo(chatCost(DEFAULT_MODEL, { prompt_tokens: 2000, completion_tokens: 300 }), 6);
    expect(chatCost('gpt-4o', { prompt_tokens: 1e6, completion_tokens: 1e6 })).toBe(MODEL_PRICES['gpt-4o'][0] + MODEL_PRICES['gpt-4o'][1]);
    expect(chatCost('unknown', { prompt_tokens: 1e6 })).toBe(MODEL_PRICES[DEFAULT_MODEL][0]);
  });

  it('validates tool calls the same way (actions returned to the app)', () => {
    const calls = [
      { name: 'mark_meal', args: { date: '2026-12-09', meal: 'lunch', mark: 'V' } },
      { name: 'log_sport', args: { date: '2026-12-08', status: 'V', label: 'x'.repeat(100) } },
      { name: 'set_weight', args: { date: '2026-12-01', kg: 500 } },
      { name: 'set_note', args: { date: '2026-01-01', text: 'old' } },
      { name: 'open_page', args: { page: 'rewards' } },
      { name: 'bogus', args: { date: '2026-12-09' } },
    ];
    let n = 0;
    const { be, u } = world(() => (n++ === 0
      ? { content: '', tool_calls: calls.map((c, i) => ({ id: 't' + i, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
      : { content: 'בוצע' }));
    const r = be.post({ action: 'chat', token: u.token, messages: [{ role: 'user', content: 'סמני' }] });
    const results = openaiCalls(be)[1].messages.filter((m: any) => m.role === 'tool').map((m: any) => m.content);
    const port = calls.map((c) => toolAction(c.name, c.args, '2026-12-09'));
    expect(port.map((x) => x.result)).toEqual(results);
    expect(port.filter((x) => x.action).map((x) => x.action)).toEqual(r.actions);
  });
});

describe('publicChat: same OpenAI request as Apps Script', () => {
  it('visitor prompt, 6-message history of 500 chars, no tools', () => {
    const { be } = world();
    expect(be.post({ action: 'publicChat', client: 'abc', messages: longHistory }).reply).toBeTruthy();
    const [p] = openaiCalls(be);
    expect(p.messages[0]).toEqual({ role: 'system', content: publicSystemPrompt() });
    expect(p.messages.slice(1)).toEqual(chatHistory(longHistory, PUBLIC_CHAT_HISTORY, 500));
    expect(p).toMatchObject({ model: DEFAULT_MODEL, max_tokens: CHAT_MAX_REPLY_TOKENS, temperature: CHAT_TEMPERATURE });
    expect(p.tools).toBeUndefined();
  });
});
