# Handoff: backend

## Done
### Chat 6.14.0 mirrored in the Supabase port (status: review)
- `chat` and `publicChat` were not ported yet, so they are now (`_shared/chat.ts`): same system prompts (generated from server.js
  into `logic.ts`), 12-message history (1200 chars) / 6 for visitors (500), max_tokens 500, temperature 0.7, `gpt-4.1-mini`,
  `MODEL_PRICES` + monthly budget, daily limits + level chat bonus + chat credits, tools (actions returned to the app, contact_admin
  via createMessage). Not yet: the admin's statistical views (scope "all" / another user) — they need `userSummary`.
- `tests/supabase-chat.test.ts` compares the exact OpenAI request (system prompt incl. user context, history, model, tokens,
  temperature, tools), the budget cost and tool validation with Apps Script. If the prompt changes again, update both
  (or regenerate the `logic.ts` block from server.js); the test fails when they differ.

### listUsers testAccount (follow-up, status: review)
- `listUsers` (Apps Script) returns `testAccount` per user, so the admin switch shows the real state after a reload.
- Supabase: `listUsers` is now ported (`_shared/admin.ts`, rules in `logic.ts` `listUserRow`), with `testAccount`; removed from NOT_PORTED.
- Tests: `tests/metrics.test.ts` (flag on/off in listUsers), `tests/supabase-metrics.test.ts` (port rows deep-equal Apps Script). SERVER_VERSION kept 6.13.0.

### T31 — Supabase port kept complete (status: review)
- Ported to `backend/supabase`: `landing` (public), `adminFunnel` (cached 10 min in `settings`), `setTestAccount`, `surveyStatus`,
  `submitSurvey`, `dismissSurvey`, `adminFeedback`, plus `createMessage` (for the survey's reply thread). Quest `claimed`/`expiresAt`
  was already mirrored. Rules live in `_shared/logic.ts` (`funnelFor`, `surveyPick`, `checkSurveyAnswer`, `dismissPatch`, `feedbackSummary`).
- `schema.sql`: `profiles.test_account`, `profiles.survey` (not user-writable: column grants), `feedback` table (unique user+survey,
  FK to the reply message, cascade on account deletion, RLS: own rows + admins, writes only via the function),
  `bump_analytics()` atomic counter (used by `track` and `landing`), index on `analytics_users(user_id, day)`.
- Export script: `Feedback.csv` tab, `test_account`/`survey` from `extra`.
- Tests: `tests/supabase-metrics.test.ts` mirrors the GAS tests — the funnel deep-equals `adminFunnel` for 7/30/90 days on two days,
  survey choice matches `surveyStatus` at every step, stored dismiss state equals the server's, answer errors match, `feedbackSummary`
  deep-equals `adminFeedback` (incl. `messageId`). Also checked on local Postgres 16: schema re-run, feedback RLS, column grants,
  `bump_analytics`, and the export round-trip with a survey answer + reply thread + snooze + test flag. `deno check`/`lint` clean.

### Batch for server 6.10.0 (SERVER_VERSION bumped once): T22, T21, T13, T26 (status: review)
- **T22 `adminFunnel(days)`** (admin): spec §3 shape, counts only, cached 10 min per period+day. New admin action
  `setTestAccount(userId, on)` sets `extra.testAccount` (excluded like admins; clears today's funnel cache).
  Decisions: cohort = sign-up day (Israel calendar) in `[today-days, today]`; day-3 eligible at age ≥ 4, day-7 at age ≥ 8
  (window c+7..c+9); "first mark" = any V/X/- or text on a meal/sport cell, or a weight; median uses the earliest marked week's
  `updatedAt` (spec's approximation). All 5 QA tests in `tests/funnel.test.ts` run and pass; extras in `tests/metrics.test.ts`.
- **T21 `landing {event}`** (no sign-in): allow-list `landing:view`, `landing:cta`, `landing:signup-open`; one Analytics row per
  day+event with users `[]`; nothing else read or stored. Decision: Apps Script can't see IPs, so the "per source" limit is a
  global cap of 2000 per event per hour, and the client sends each name at most once per browser session (`trackLanding` in
  `src/analytics.ts`, called from `renderLanding` and `renderAuth('register')`).
- **T13**: `questStatus`/`claimQuest` return `claimed` (= paid) and `expiresAt` (sign-up + 14 days). The "-" rule already held in
  `done()`; now a shared `dayDone()` and a test lock it in. Pay-once and 14-day close tested. Supabase port mirrors the fields.
- **T26 survey** (spec `team/specs/beta-feedback.md`): `Feedback` sheet; `surveyStatus` → `{survey, snoozedUntil, answers}`;
  `submitSurvey {survey, score, text?, wantsReply?}`; `dismissSurvey {survey, forever?}`; `adminFeedback` (admin).
  Decisions: state in `Users.extra.survey` (any device); an expired d3 window also unblocks d7 (people who started late still get d7);
  the 24 h gap is measured from the d3 answer/dismiss time (the server can't see when a card was shown); answers are accepted
  from the opening day even after the window (offline queue); answers are linked to the user id (spec open question 1, default)
  and the "2 active days" rule is kept (open question 2, default); `createMessage` for reply requests keeps its usual single admin
  notice (spec 1.4 accepts it) — the answer itself never emails; the admin payload has first name, day of use, score, text, time,
  wantsReply, `messageId` of the reply thread when one was opened (support message id, not a user id), no user ids/emails; average only with 5+ answers. If the daily message limit blocks the thread, the answer is still saved. Account deletion removes answers; `answers` in `surveyStatus` is for the
  client export.

### T3 — Supabase migration prep (status: merged in 6.6.0)
- `backend/supabase/schema.sql`: every Sheet as a table (profiles, weeks, docs, posts + likes/comments/reports/story views/meetup RSVPs,
  duels + members, duel_chat, ledger, events, messages, errors, analytics, invites, audit) plus `counters`/`auth_codes`/`settings`
  in place of CacheService/Script properties. Indexes, `put_weeks`/`put_docs` (newer wins, one statement, no lock), RLS:
  own rows, feed all/friends, hidden posts, blocking both ways, story replies private, admins. Column grants stop users
  changing role/verified/coins. Re-runnable.
- `backend/supabase/functions/api`: one Edge Function with the same action names/answers as `server.js`.
  Ported: auth (register/login/2FA/refresh/reset/verify/profile/password/logout-all/delete), weeks/docs/photos,
  rewards/store/frame/leaderboard/league/quest/invite, feed/stories/posts/likes/comments/reports/meetups/blocking/friends,
  status/siteConfig/clientError/track/publicContact. Everything else is in `NOT_PORTED` (clear error, TODO).
  Rules in `_shared/logic.ts` are pure and checked against the Apps Script server.
- `src/api.ts`: `VITE_BACKEND=supabase` → `src/backend/supabase.ts` (bearer token, hidden refresh token, one retry
  after refresh). Default (no flag) is exactly the old request. `hasBackend()` follows the selected backend.
- `vite.config.ts`: CSP connect-src also gets `VITE_SUPABASE_URL`'s origin when set (no change otherwise).
- `backend/supabase/migrate-from-sheets.mjs` + `.md`: CSV per tab → auth users (Admin API, only with `--create-users`)
  + `data.sql`. Old passwords keep working (legacy hash checked once, then upgraded).
- Tests: `tests/api-transport.test.ts` (switch, headers, refresh, errors), `tests/supabase-logic.test.ts`
  (rewards deep-equal to Apps Script for an admin with goal/freezes/referral and a regular user; spend and post
  errors; league; story cleaning; legacy hashes). `npx tsc --noEmit && npx vitest run` → 123+ pass.
- Also verified locally (no accounts): schema + RLS on Postgres 16 with auth/storage stand-ins; export script
  round-trip into that DB; `deno check` + `deno lint` on the functions.

## What the owner must create (names only, no values here)
- A Supabase project (free tier, region eu-central / Frankfurt).
- A Resend account with the app's sending domain verified (SPF + DKIM).
- Edge Function secrets: `RESEND_API_KEY`, `MAIL_FROM`, `ALLOWED_ORIGINS`, optional `MAIL_DAILY_LIMIT`;
  later `OPENAI_API_KEY`, `OPENAI_MODEL`, `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`.
  (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` come with the project.)
- Build settings for a Supabase build (public, not secrets): `VITE_BACKEND=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Full steps: `backend/supabase/migrate-from-sheets.md`.

## In progress / left
- Port the rest: duels (+ nightly settle via pg_cron), events, support messages, moderation/admin, chat/publicChat, Strava, team drip posts.
- Photo copy Drive → Storage script (step 10 in the .md).
- Leaderboard is still computed for all users (cached 5 min) like today; for scale make it a table refreshed by a scheduled job.
- Chat: the admin's statistical views (scope all / another user) wait for `userSummary`.
- `getPhoto` still returns base64; switch to signed URLs with a small client change.

## Requests to other agents
- frontend (T27): include `surveyStatus().answers` in the JSON export (settings → ייצוא JSON) so users get their own answers.
- frontend/T23/T28: admin cards can call `adminFunnel` and `adminFeedback` (shapes above); `setTestAccount` needs a toggle in the users list.
- chief/frontend: `src/errorReport.ts` posts straight to `API_URL` (Apps Script). On a Supabase build it should go through
  `call('clientError', …)` or the Supabase URL. Not changed (outside my area).

## Notes for the chief
- Decisions taken by default: one `api` function (not one per action) to keep cold starts and the client contract simple;
  likes/comments/etc. as rows instead of JSON cells; 2FA keeps the new session server-side until the code is entered;
  "log out everywhere" revokes refresh tokens (access tokens expire within 1 h).
