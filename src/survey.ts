/**
 * Day-3 / day-7 micro-survey (spec: team/specs/beta-feedback.md §1). The server decides who is asked
 * (`surveyStatus`) and keeps answered / snoozed / dismissed state per user (`submitSurvey`), so a second
 * device never asks again. Answers given offline wait in a small queue and are sent when back online.
 *
 * Server actions (backend T26, apps-script/server.js):
 *   surveyStatus()  -> { survey: 'd3' | 'd7' | null, snoozedUntil, answers }   (answers: the user's own, for the export)
 *   submitSurvey({ survey, score: 1..5, text?, wantsReply? })                  answer (a repeat is ignored)
 *   dismissSurvey({ survey, forever? })                                        "לא עכשיו" (2-day snooze) / "לא להציג שוב"
 *   adminFeedback() -> { feedback: { d3: FeedbackAgg, d7: FeedbackAgg } }      (admin only, no ids or emails)
 * A server without these actions answers "unknown action": the card simply stays hidden.
 */
import { call, hasBackend, NetworkError } from './api';
import { kvGet, kvSet } from './db';

export type SurveyId = 'd3' | 'd7';
export const TEXT_MAX = 500;

export interface SurveyAnswer { survey: SurveyId; score: number; text?: string; wantsReply?: boolean }
export interface SurveySkip { survey: SurveyId; skip: 'later' | 'never' }
/** One of the user's own answers, as `surveyStatus` returns it. */
export interface OwnAnswer { survey: SurveyId; at: string; score: number; text: string; wantsReply: boolean }
export type SurveyPayload = SurveyAnswer | SurveySkip;

/** `messageId`: the inbox message created for a reply request (only when `wantsReply`). */
export interface FeedbackItem { at: string; firstName: string; day?: number | null; score: number; text: string; wantsReply: boolean; messageId?: string }
/** `distribution`: score → count ({1: n, …, 5: n}); an array of 5 is accepted too. */
export interface FeedbackAgg { count: number; average?: number | null; distribution: Record<string, number> | number[]; latest: FeedbackItem[] }
export interface FeedbackResponse { feedback: Partial<Record<SurveyId, FeedbackAgg>> }

/** The average is shown only from this many answers (spec §1.4). */
export const MIN_ANSWERS = 5;

export const isUnknownAction = (e: unknown) => /לא מוכרת|Unknown action|UNKNOWN_ACTION/i.test(String((e as Error)?.message ?? e));

/** Clean an answer before sending: score 1..5, text trimmed to 500, "contact me" only with text. Null if invalid. */
export function buildAnswer(survey: SurveyId, score: number | null, text: string, wantsReply: boolean): SurveyAnswer | null {
  if (!score || !Number.isInteger(score) || score < 1 || score > 5) return null;
  const clean = text.trim().slice(0, TEXT_MAX);
  return { survey, score, ...(clean ? { text: clean, wantsReply: !!wantsReply } : {}) };
}

/** Average to show, or null when there are too few answers (the server may also omit it). */
export function shownAverage(a: FeedbackAgg): number | null {
  if (a.count < MIN_ANSWERS) return null;
  if (typeof a.average === 'number') return Math.round(a.average * 10) / 10;
  const d = dist5(a.distribution);
  const n = d.reduce((s, x) => s + x, 0);
  return n ? Math.round((d.reduce((s, x, i) => s + x * (i + 1), 0) / n) * 10) / 10 : null;
}

/** Distribution as 5 counts (score 1..5), from the server's {1..5} object or an array. */
export function dist5(d: Record<string, number> | number[] | undefined): number[] {
  return Array.from({ length: 5 }, (_, i) => Number(Array.isArray(d) ? d[i] : d?.[String(i + 1)]) || 0);
}

// ---------------------------------------------------------------- status (once per app start)

let status: { userId: string; survey: SurveyId | null } | null = null;
let asking = '';
let onChange: (() => void) | null = null;
/** Re-render hook (Today), set by the card module. */
export const setSurveyChangeHandler = (fn: () => void) => { onChange = fn; };

/** The survey to show now, or null (unknown yet, none, or the server has no survey actions). */
export function currentSurvey(userId: string): SurveyId | null {
  if (!hasBackend()) return null;
  if (status?.userId === userId) return status.survey;
  if (asking !== userId) {
    asking = userId;
    call<{ survey: SurveyId | null }>('surveyStatus')
      .then((r) => { status = { userId, survey: r.survey === 'd3' || r.survey === 'd7' ? r.survey : null }; if (status.survey) onChange?.(); })
      .catch((e) => { if (isUnknownAction(e)) status = { userId, survey: null }; else asking = ''; }); // offline: ask again later
  }
  return null;
}
/** After an answer or a skip the card is done for this app run (the server keeps the state). */
export const closeSurvey = (userId: string) => { status = { userId, survey: null }; };

// ---------------------------------------------------------------- offline queue

const QKEY = 'outbox-survey';
let flushing = false;

const send = (p: SurveyPayload) => ('skip' in p
  ? call('dismissSurvey', { survey: p.survey, ...(p.skip === 'never' ? { forever: true } : {}) })
  : call('submitSurvey', { ...p }));

/** Send now, or keep for later when offline. A server refusal is dropped (e.g. already answered). */
export async function sendSurvey(p: SurveyPayload): Promise<'sent' | 'queued' | 'dropped'> {
  try { await send(p); return 'sent'; } catch (e) {
    if (!(e instanceof NetworkError)) return 'dropped';
    try {
      const list = (await kvGet<SurveyPayload[]>(QKEY)) ?? [];
      // one entry per survey: the newest wins
      await kvSet(QKEY, [...list.filter((x) => x.survey !== p.survey), p].slice(-4));
    } catch { /* no storage: lost, the server will ask again */ }
    return 'queued';
  }
}

export async function flushSurveyQueue(): Promise<number> {
  if (flushing || !hasBackend() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 0;
  flushing = true;
  let sent = 0;
  try {
    let list = (await kvGet<SurveyPayload[]>(QKEY)) ?? [];
    for (const p of [...list]) {
      try { await send(p); sent++; } catch (e) { if (e instanceof NetworkError) break; }
      list = list.filter((x) => x !== p);
      await kvSet(QKEY, list);
    }
  } catch { /* storage unavailable */ } finally { flushing = false; }
  return sent;
}

/** The user's own answers for the data export ([] without a server or the survey actions). */
export async function ownAnswers(): Promise<OwnAnswer[]> {
  if (!hasBackend()) return [];
  try { return (await call<{ answers?: OwnAnswer[] }>('surveyStatus')).answers ?? []; } catch { return []; }
}

export function initSurveyQueue(): void {
  addEventListener('online', () => { void flushSurveyQueue(); });
  setTimeout(() => void flushSurveyQueue(), 5000);
}
