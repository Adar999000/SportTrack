# Moving from Google Sheets to Supabase

This is the runbook for docs/SCALING.md steps 1–5. Nothing here touches the live Sheet. Until the
switch, the app keeps using Apps Script; Supabase is used only by a build made with `VITE_BACKEND=supabase`.

## What is in `backend/supabase/`

| File | What it is |
|---|---|
| `schema.sql` | Tables, indexes, SQL functions (`put_weeks`, `put_docs`, `bump_counter`), row-level security, the `photos` bucket. Safe to re-run. |
| `functions/api/index.ts` | One Edge Function answering the same `call(action, payload)` requests as `server.js` (same names, same JSON, same `AUTH:` / `VERIFY:` errors). |
| `functions/_shared/logic.ts` | Rules ported 1:1 from `server.js` (rewards, store, quest, league, stories, post checks, password rules). No imports, so the vitest suite checks them against the Apps Script server (`tests/supabase-logic.test.ts`). |
| `functions/_shared/{auth,sync,rewards,feed}.ts` | Data access for each area. |
| `functions/_shared/ctx.ts` | Clients, the signed-in caller, rate limits, settings, mail (Resend), photos (Storage), audit. |
| `config.toml` | Supabase CLI settings (`verify_jwt = false` for `api`). |
| `migrate-from-sheets.mjs` | The one-time export (below). |

### Ported vs. not yet
Everything the app calls is ported (T62): every action of `server.js` 6.20 answers the same JSON from `functions/api`,
plus `strava-callback` (Strava's OAuth redirect) as its own function. The rules that decide numbers (coins, levels, store,
quest, league, funnel, survey, plans, duels, events, Strava mapping, inbox, admin summaries and analytics, chat prompts,
team posts) live in `functions/_shared/logic.ts` and are checked against the Apps Script server by the vitest suite
(`tests/supabase-*.test.ts`).
Only `backupNow` and `serverUpdate` stay Apps Script-only (Supabase keeps its own backups; functions deploy with the CLI).
Known differences on purpose: passwords are bcrypt (old hashes accepted once, then replaced); "log out everywhere" revokes
refresh tokens (access tokens expire within 1 hour); the Paddle webhook also checks `Paddle-Signature`; a founding seat
frees up if that founder deletes their account; photos are served as base64 like today (signed URLs are a later client change).

## Mapping Sheets → Postgres

| Sheet | Table(s) | Notes |
|---|---|---|
| Users | `auth.users` + `profiles` (+ `legacy_passwords`, `blocks`, `strava_tokens`) | `extra` JSON becomes columns: invited_by, email_verified, two_factor, history_approved, frame, chat_credits, consent. User ids become UUIDs; the old id is kept in `profiles.legacy_id`. |
| Weeks | `weeks` | PK (user, sunday). `put_weeks` keeps "newer updatedAt wins". |
| Docs | `docs` | PK (user, docId). |
| Posts | `posts`, `post_likes`, `post_comments`, `post_reports`, `story_views`, `meetup_going` | The JSON cells become rows. Team posts: `team = true`, `author_id = null`; the API still sends `author.userId = 'team'`. |
| Duels | `duels`, `duel_members` | |
| DuelChat | `duel_chat` | |
| Ledger | `ledger` | Unique (user, ref) except `chat10`: a prize or purchase can't be paid twice. |
| Events | `events` | |
| Messages | `messages` | `guest:<email>` rows → `guest_email`. |
| Errors, Audit | `errors`, `audit` | Not copied (diagnostics). |
| Analytics | `analytics`, `analytics_users` | |
| Invites | `invites` | |
| Subscriptions | `subscriptions` | Audit log; the current plan is `profiles.plan` (from `extra.plan`). |
| Feedback | `feedback` | One answer per user and survey; `message_id` points to the reply thread in `messages`. `extra.survey` / `extra.testAccount` become `profiles.survey` / `profiles.test_account`. |
| CacheService | `counters`, `auth_codes` | Rate limits and emailed codes. |
| Script properties | `settings` + function secrets | `REWARDS_START`, `VERIFY_POSTING`, `SITE_CONFIG`; keys go to secrets. |
| Drive photos | Storage bucket `photos` | Paths `<userId>/...`; migrated files at `migrated/<driveFileId>.jpg`. |

Passwords: Supabase stores bcrypt hashes, so old hashes can't be loaded directly. The script creates each
user with a random password and copies the old hash to `legacy_passwords`. On the first sign-in the
function checks the old hash, sets it as the real password and deletes the old one. Nobody has to reset.

## Steps

1. **Owner creates the accounts** (free tiers): a Supabase project (region Frankfurt, close to Israel) and
   a Resend account with the sending domain verified (SPF + DKIM).
2. **Schema**: Supabase dashboard → SQL editor → paste `schema.sql` → Run (safe to run again after updates).
   Authentication → Providers → Email: on; "Confirm email": off (the app sends its own codes).
3. **Secrets** (Dashboard → Edge Functions → Secrets, or `supabase secrets set`), names only here:
   - mail: `RESEND_API_KEY`, `MAIL_FROM`, optional `MAIL_DAILY_LIMIT`, `MAIL_RESERVE`
   - app: `ALLOWED_ORIGINS` (the app's URL), `APP_URL` (for the Strava page's "back to the app" link)
   - assistant: `OPENAI_API_KEY`, optional `OPENAI_MODEL`, `CHAT_MAX_REPLY_TOKENS`, `CHAT_DAILY_LIMIT`, `CHAT_GLOBAL_DAILY_LIMIT`,
     `MONTHLY_AI_BUDGET` (the admin screen can change it later), `AI_PRICE_IN`, `AI_PRICE_OUT`
   - subscriptions: `PRO_ENABLED`, `PADDLE_API_KEY`, `PADDLE_ENV`, `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_YEARLY`,
     `PADDLE_PRICE_FOUNDING`, `PADDLE_WEBHOOK_SECRET`, optional `CHAT_FREE_LIMIT`, `CHAT_PRO_LIMIT`
   - Strava: `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, optional `STRAVA_STATE_SECRET`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase.
4. **Deploy**: `supabase link --project-ref <ref>`, then `supabase functions deploy api --no-verify-jwt` and
   `supabase functions deploy strava-callback --no-verify-jwt` (`config.toml` sets the same).
5. **Point the outside services at the new server**: Paddle webhook destination → `<SUPABASE_URL>/functions/v1/api`
   (same events as today); Strava app → "Authorization Callback Domain" = the project's domain (redirect
   `<SUPABASE_URL>/functions/v1/strava-callback`).
6. **Try it with no real data**: build the app with
   `VITE_BACKEND=supabase VITE_SUPABASE_URL=https://<ref>.supabase.co VITE_SUPABASE_ANON_KEY=<anon key> npm run build`
   (the anon key is public by design). Sign up, fill a week, post, open a challenge, chat, see the feed.
7. **Freeze the Sheet** for the move (announce a short maintenance window; the old app keeps reading).
8. **Export the Sheet**: File → Download → CSV, once per tab (Users, Weeks, Docs, Posts, Duels, DuelChat,
   Ledger, Events, Messages, Analytics, Invites, Feedback, Subscriptions), into one folder named `<Tab>.csv`. Note the Script
   properties `REWARDS_START`, `VERIFY_SINCE` and `TEAM_DRIP_N`. Keep the folder off GitHub (it has personal data).
9. **Dry run**: `node backend/supabase/migrate-from-sheets.mjs --csv <folder> --rewards-start <REWARDS_START> --verify-since <VERIFY_SINCE> --team-drip-n <TEAM_DRIP_N>`
   and read `migration-out/data.sql`.
10. **Create users** (on the owner's computer; the key stays in the shell):
    `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node backend/supabase/migrate-from-sheets.mjs --csv <folder> --rewards-start ... --verify-since ... --team-drip-n ... --create-users`
    It is re-runnable (keeps `migration-out/id-map.json`).
11. **Load data**: run `migration-out/data.sql` in the SQL editor (or `psql`).
12. **Photos**: in Apps Script, add the Script properties `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, then (as admin) call
    `migratePhotos` repeatedly (`{limit: 40}` per call) until `finished: true`; retry failures with `{restart: true}`.
    It copies every profile, week and post photo to `photos/migrated/<id>.jpg`, the paths the export wrote.
    Remove the key from the Script properties afterwards.
13. **Check**: for a few users compare `rewards` balance/level, the feed, weeks and the admin funnel on both servers.
14. **Dual run → switch**: a build with `VITE_BACKEND=supabase` for testers, then everyone. Keep the Sheet read-only for 30 days.

## Go-live checklist (owner)
- [ ] Supabase project created (Frankfurt), `schema.sql` run, Email auth on, "Confirm email" off
- [ ] Resend domain verified (SPF + DKIM), test code mail received in Gmail and Outlook (not in spam)
- [ ] All secrets above set (names only in this file; values only in the Supabase dashboard)
- [ ] `api` and `strava-callback` deployed; `ALLOWED_ORIGINS` = the production app URL only
- [ ] Paddle webhook and Strava callback point to the new URLs (sandbox first, then live)
- [ ] Test build: sign-up with code, 2FA admin sign-in, reset password, week sync on two devices, photo, post + like,
      story, challenge with a friend, chat, store purchase, quest claim, survey, delete a test account
- [ ] Sheet frozen, CSVs exported, `--create-users` run, `data.sql` loaded, `migratePhotos` finished
- [ ] Spot-check 3 real users (coins, weeks, feed) and the admin screens (funnel, inbox, mail, subscriptions)
- [ ] Production build with `VITE_BACKEND=supabase` released; watch the admin Errors card for 48 hours
- [ ] After 30 days: archive the Sheet, remove the Supabase key from the Apps Script properties

## Checked so far (without any account)
- `schema.sql` applied twice to a local Postgres 16 with small stand-ins for `auth`/`storage`; RLS tried
  as different users: friends-only posts, hidden posts, blocking both ways, story-reply privacy,
  no self-promotion to admin, no forged ledger rows or team posts, `put_weeks` rejects older data.
- The export script on CSVs made from the test Sheet (quotes, commas, line breaks, Hebrew), loaded into
  that database: all rows and links arrive.
- `deno check` and `deno lint` on the functions.
- Parity: every ported rule is compared with the Apps Script server on the same data (`tests/supabase-*.test.ts`).
