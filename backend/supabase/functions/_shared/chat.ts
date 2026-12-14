/**
 * The AI assistant (chat) and the visitor assistant on the landing page (publicChat), ported from server.js 6.14.0.
 * Prompts, history size, tokens, temperature, model and prices come from logic.ts and are checked against the
 * Apps Script request in tests/supabase-chat.test.ts.
 *
 * Secrets / settings: OPENAI_API_KEY (secret), OPENAI_MODEL, CHAT_MAX_REPLY_TOKENS, CHAT_DAILY_LIMIT,
 * CHAT_GLOBAL_DAILY_LIMIT, MONTHLY_AI_BUDGET, AI_PRICE_IN, AI_PRICE_OUT (optional function env vars).
 */
import { admin, bump, env, fail, getSetting, type Me, must, peekCounter, type Req, selectAll, setSetting } from './ctx.ts';
import { summaryOf } from './admin.ts';
import {
  adminChatContext, chatGlobalLimitFor, CHAT_HISTORY, CHAT_MAX_REPLY_TOKENS, CHAT_TEMPERATURE, CHAT_TOOLS, chatCost, chatHistory, chatSystemPrompt,
  chatUserContext, DEFAULT_AI_BUDGET, deviceLines, partnerLineFor, DEFAULT_MODEL, perksFor, PUBLIC_CHAT_HISTORY, publicSystemPrompt, todayStr, toolAction, TOOLS_GUIDE,
} from './logic.ts';
import { entitlementsOf } from './billing.ts';
import { createMessage } from './messages.ts';
import { rewardsOf } from './rewards.ts';
import { partnerState } from './partners.ts';

type Msg = { role: string; content: string; tool_calls?: unknown[]; tool_call_id?: string };

const day = () => new Date().toISOString().slice(0, 10);
const spendKey = () => 'AI_SPEND_' + new Date().toISOString().slice(0, 7);

export function apiKey(): string {
  const k = env('OPENAI_API_KEY');
  if (!k) fail('הבוט עדיין לא הוגדר (חסר מפתח OpenAI)');
  return k;
}

/** One chat completion, counted against the monthly budget (openai). */
export async function openai(key: string, messages: Msg[], tools: unknown[] | null, opts?: { json?: boolean; maxTokens?: number }) {
  const budget = Number(await getSetting<number>('MONTHLY_AI_BUDGET', 0)) || Number(env('MONTHLY_AI_BUDGET')) || DEFAULT_AI_BUDGET;
  if ((await getSetting<number>(spendKey(), 0)) >= budget) fail('העוזר הגיע לתקציב החודשי שלו ויחזור בתחילת החודש הבא.');
  const payload: Record<string, unknown> = {
    model: env('OPENAI_MODEL') || DEFAULT_MODEL,
    messages,
    max_tokens: Number(env('CHAT_MAX_REPLY_TOKENS')) || CHAT_MAX_REPLY_TOKENS,
    temperature: CHAT_TEMPERATURE,
  };
  if (tools && tools.length) payload.tools = tools;
  if (opts?.json) payload.response_format = { type: 'json_object' };
  if (opts?.maxTokens) payload.max_tokens = opts.maxTokens;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) fail('שגיאה מ-OpenAI: ' + ((body.error && body.error.message) || res.status));
  const cost = chatCost(String(payload.model), body.usage, Number(env('AI_PRICE_IN')), Number(env('AI_PRICE_OUT')));
  // TODO: concurrent calls can lose a few cents of spend tracking; move to an SQL increment if it matters.
  if (cost > 0) await setSetting(spendKey(), Math.round(((await getSetting<number>(spendKey(), 0)) + cost) * 1e6) / 1e6);
  return body.choices[0].message as Msg;
}

/** "2026-12-09 Wednesday" and the hour in Israel. */
function israelNow() {
  const now = new Date();
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', weekday: 'long' }).format(now);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(now));
  return { dateLine: todayStr(now) + ' ' + weekday, hour };
}

/** "היום:" lines: the device's facts (deviceLines) and the accountability partner (server.js chat). */
async function todayContext(me: Me, device: unknown): Promise<string> {
  let partner = '';
  try { const st = await partnerState(me); if (st.partner) partner = partnerLineFor(st.status, st.partner.name, st.markedToday); } catch { /* optional */ }
  const lines = deviceLines(device).concat([partner]).filter(Boolean);
  return lines.length ? '\nהיום:\n' + lines.join('\n') : '';
}

export async function chat(me: Me, req: Req) {
  const key = apiKey();
  const rw = await rewardsOf(me.p).catch(() => null);
  // free 5 / pro 60 when subscriptions are on, otherwise CHAT_DAILY_LIMIT (20); plus the level bonus
  const limit = (await entitlementsOf(me.p)).limits.chatDaily + (rw ? perksFor(rw.level.n).chatBonus : 0);
  const budget = Number(await getSetting<number>('MONTHLY_AI_BUDGET', 0)) || Number(env('MONTHLY_AI_BUDGET')) || DEFAULT_AI_BUDGET;
  const globalLimit = chatGlobalLimitFor(Number(env('CHAT_GLOBAL_DAILY_LIMIT')), budget, env('OPENAI_MODEL') || DEFAULT_MODEL, Number(env('AI_PRICE_IN')), Number(env('AI_PRICE_OUT')));
  const ck = 'chat-' + me.id + '-' + day(), gk = 'chat-all-' + day();
  let useCredit = false;
  if ((await peekCounter(ck)) >= limit) {
    if ((Number(me.p.chat_credits) || 0) > 0) useCredit = true;
    else fail('הגעת למגבלת ההודעות היומית לבוט (' + limit + '). אפשר לחזור מחר או לקנות הודעות במטבעות.');
  }
  // Pro (and everyone while subscriptions are off) isn't stopped by the shared cap; the monthly budget still applies.
  if ((await peekCounter(gk)) >= globalLimit && !(await entitlementsOf(me.p)).pro) fail('הבוט הגיע למגבלה היומית הכללית. אפשר לחזור מחר.');

  const isAdmin = me.p.role === 'admin';
  const adminScope = isAdmin && (req.scope === 'all' || (req.userId && req.userId !== me.id));
  const weeks = must(await me.db.from('weeks').select('sunday, start_weight, workouts, meals_pct, data').eq('user_id', me.id), 'weeks') as
    { sunday: string; start_weight: number | null; workouts: number | null; meals_pct: number | null; data: unknown }[];
  // The admin's views of others get statistical summaries only, and no tools that change data.
  const context = adminScope
    ? adminChatContext(req.scope === 'all'
      ? await Promise.all((await selectAll<{ id: string }>('profiles', 'id')).map((p) => summaryOf(p.id)))
      : [await summaryOf(String(req.userId))], req.scope !== 'all')
    : 'נתוני המשתמש:\n\n' + chatUserContext({ name: me.p.name, profile: me.p.profile || {} },
    weeks.map((w) => ({ sunday: String(w.sunday), weight: w.start_weight === null ? null : Number(w.start_weight), workouts: w.workouts, mealsPct: w.meals_pct === null ? null : Number(w.meals_pct), data: w.data })), rw) +
      await todayContext(me, req.device);
  const { dateLine, hour } = israelNow();
  const msgs: Msg[] = [{ role: 'system', content: chatSystemPrompt(dateLine, hour, context) + '\n\n' + TOOLS_GUIDE }, ...chatHistory(req.messages, CHAT_HISTORY, 1200)];
  let msg = await openai(key, msgs, adminScope ? CHAT_TOOLS.filter((t) => t.function.name === 'open_page') : CHAT_TOOLS);
  const actions: Record<string, unknown>[] = [];
  if (msg.tool_calls && msg.tool_calls.length) {
    const calls = (msg.tool_calls as { id: string; function: { name: string; arguments?: string } }[]).slice(0, 8);
    const results: Msg[] = [];
    for (const tc of calls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(tc.function.arguments || '{}'); } catch { /* ignore bad arguments */ }
      let content: string;
      if (tc.function.name === 'contact_admin') {
        await createMessage(me, String(args.subject || ''), String(args.message || ''));
        content = 'הפנייה נשלחה למנהל.';
      } else {
        const r = toolAction(tc.function.name, args);
        if (r.action) actions.push(r.action);
        content = r.result;
      }
      results.push({ role: 'tool', tool_call_id: tc.id, content });
    }
    msg = await openai(key, [...msgs, { role: 'assistant', content: msg.content || '', tool_calls: calls }, ...results], null);
  }
  if (useCredit) must(await admin().from('profiles').update({ chat_credits: (Number(me.p.chat_credits) || 0) - 1 }).eq('id', me.id), 'credits');
  await bump(ck, 1e9, 6 * 3600, '');
  await bump(gk, 1e9, 6 * 3600, '');
  return { reply: msg.content || '', actions };
}

/** The visitor assistant: app questions only, no user data, tight limits. */
export async function publicChat(req: Req) {
  const key = apiKey();
  const client = String(req.client || 'anon').replace(/[^\w-]/g, '').slice(0, 40) || 'anon';
  const ak = 'pubchat-' + day(), mk = 'pubchat-' + day() + '-' + client;
  if ((await peekCounter(ak)) >= 200) fail('העוזר עמוס היום. אפשר לשלוח פנייה למנהל בלשונית "פנייה למנהל".');
  if ((await peekCounter(mk)) >= 15) fail('הגעת למגבלת השאלות היומית. אפשר להירשם (בחינם) או לשלוח פנייה למנהל.');
  const msg = await openai(key, [{ role: 'system', content: publicSystemPrompt() }, ...chatHistory(req.messages, PUBLIC_CHAT_HISTORY, 500)], null);
  await bump(ak, 1e9, 6 * 3600, '');
  await bump(mk, 1e9, 6 * 3600, '');
  return { reply: msg.content || '' };
}
