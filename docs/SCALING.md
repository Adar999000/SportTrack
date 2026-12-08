# Scaling plan: from Google Sheets to a real backend

## Where we are
- Backend: Google Apps Script web app reading and writing a Google Sheet; photos in Drive; email via MailApp.
- Good for: up to a few hundred active users, a few dozen at the same time.
- Hard limits of a free Google account (approximate, they change):
  - ~30 simultaneous script executions; requests beyond that wait or fail.
  - 6 minutes per execution; daily totals for UrlFetch and triggers.
  - ~100 emails a day (MailApp).
  - Every request reads whole sheets. Feed/stories now read only the newest rows, but Users/Weeks still grow linearly.
  - No push notifications when the app is closed (Web Push needs crypto Apps Script doesn't have).

## Warning signs (watch in Admin)
- Load test p95 above ~5 s at the expected peak (`node scripts/load-test.mjs --url <test copy> --users 50`).
- "Mails left today" hitting the reserve often.
- Errors card showing timeouts / "Service invoked too many times".
- More than ~300 weekly active users, or ~50 people active in the same hour.

## Target architecture (recommended: Supabase)
| Need | Today | Target |
|---|---|---|
| Database | Sheets | Postgres (Supabase), row-level security per user |
| Auth | own tokens + email codes | Supabase Auth (email OTP, Google / Apple sign-in) |
| Photos | Drive | Supabase Storage (public CDN for team images, signed URLs for private) |
| Email | MailApp (~100/day) | Resend / Postmark (thousands/day, SPF+DKIM, no spam folder) |
| Push | none | Web Push (VAPID) from an Edge Function, iOS 16.4+ when installed |
| Server logic | server.js | Edge Functions (TypeScript) – rewards, duels, leagues, AI |
| Realtime | polling every 8 s | Supabase Realtime channels (duel chat, stories) |
| Cron | Apps Script triggers | pg_cron / scheduled Edge Functions (backups, settle duels) |

Why Supabase over Firebase: relational data (weeks, duels, leagues, ledger) fits SQL; free tier is enough to start; open source, no lock-in; Postgres backups.

## Migration steps (no downtime)
1. Owner creates a Supabase project and a Resend account (free); keys go into project secrets, never into chat or code.
2. Add a backend adapter in the client (`api.ts` already funnels every call through `call(action, payload)`): same action names, new transport.
3. Port actions one area at a time with the existing test suite (tests/*.test.ts) as the contract: auth → weeks/docs → rewards → feed/stories → duels/leagues → admin.
4. One-time export script: Sheets → Postgres (users keep passwords via a "set new password" email, or keep the same hash format).
5. Dual-run: new sign-ups on Supabase behind a flag, compare, then switch everyone; keep the Sheet read-only for 30 days.
6. Add push notifications and realtime chat once on the new backend.

## Status (T62)
- The Supabase backend is **complete and ready to switch on**: `backend/supabase/` has the schema with row-level security,
  one `api` Edge Function answering every action the app calls (same names, same answers), a `strava-callback`
  function, the Sheets → Postgres export, and a photo copy (`migratePhotos`).
- The client switches with one build setting (`VITE_BACKEND=supabase`); without it nothing changes.
- The rules (coins, plans, duels, funnel, survey, chat prompts…) are shared and tested against the Apps Script server.
- What is still optional after the switch: Web Push, realtime chat instead of polling, signed photo URLs, a leaderboard table
  for very large audiences, Google/Apple sign-in.
- Runbook and the owner's go-live checklist: `backend/supabase/migrate-from-sheets.md`.

## Go-live checklist (short)
1. Create the Supabase project and the Resend account; verify the mail domain.
2. Run `schema.sql`; set the secrets (names listed in the runbook); deploy `api` and `strava-callback`.
3. Point Paddle's webhook and Strava's callback to the new URLs.
4. Test with a `VITE_BACKEND=supabase` build and no real data.
5. Freeze the Sheet, export CSVs, create users, load `data.sql`, copy photos with `migratePhotos`.
6. Spot-check, release the Supabase build, keep the Sheet read-only for 30 days.

## Load test and quota risks for a 100-user launch (T65)

**Method.** `scripts/load-test.mjs` against `scripts/mock-server.mjs` (the real `apps-script/server.js` on in-memory sheets, Pro on).
Each simulated person registers, then loops: `putWeeks`, `feed`, `stories`, `rewards`, `plan`, sometimes `league`, `chat` (mocked AI), `login`;
plus `siteConfig` and `startTrial` once. One minute, think time 3–7 s as a real person.
Run it yourself: `MOCK_PRO=1 node scripts/mock-server.mjs 8788` then `node scripts/load-test.mjs --url http://localhost:8788 --users 100 --minutes 1 --ramp 30`.

**What the numbers mean.** The mock is one Node thread with no network, so these are the cost of *our code* (sheet scans, hashing, JSON), not of Google. Apps Script adds roughly 150–600 ms per call and runs up to ~30 executions in parallel. Treat them as a floor and as a regression check, not as production latency.

| Action (ms) | 100 users p50 / p95 | errors | 500 users p50 / p95 | errors |
|---|---|---|---|---|
| register | 25 / 64 | 0 | 5890 / 7187 | 200 (hourly sign-up cap, by design) |
| siteConfig | 4 / 67 | 0 | 20 / 64 | 0 |
| login | 20 / 41 | 0 | 23 / 48 | 0 |
| plan (Pro check) | 1 / 21 | 0 | 5 / 33 | 0 |
| putWeeks | 2 / 6 | 0 | 4 / 29 | 0 |
| feed | 2 / 7 | 0 | 6 / 33 | 0 |
| chat (mock AI) | 3 / 7 | 32 (global daily AI cap) | 6 / 34 | 315 (same) |
| rewards, stories, league | 1–2 / 6–9 | 0 | 4–6 / 32–34 | 0 |

500 users registering in 5 seconds is a worst case: the 5.9 s register p50 is mostly queueing behind password hashing on one thread (Apps Script runs them in parallel), and `updateProfile` waits behind it. Everything else stays under 50 ms p95 even at 500 people and about 3,000 calls a minute. No call is slow because of data size at this scale.

| Risk at ~100 users | Already in code | Missing / do before launch |
|---|---|---|
| **AI global cap**: `CHAT_GLOBAL_DAILY_LIMIT` default 150 messages/day for everyone. The load test hit it (32 of 182 chats at 100 users). 30 free users using their 5 messages exhaust it for all | per-user limit (5 free / 60 Pro), global cap, per-day cache counters, "come back tomorrow" message | **Decide the cap and set it as a Script property** (e.g. 100 users × 5 = 500; 500 × 2 UrlFetch ≈ 1,000 fetches). Budget: `MONTHLY_AI_BUDGET` exists. The global-cap message already differs from the personal one ("הבוט הגיע למגבלה היומית הכללית"), but the client shows it as a plain warning without the upgrade prompt: correct, since Pro does not help |
| **UrlFetch quota** (about 20,000 calls/day on a free account): OpenAI (1–2 per chat, 2 when a tool runs), Paddle (checkout, subscription), Strava, the loader fetching `server.js` from GitHub | loader caches the code 10 min and keeps a Drive copy; Paddle calls only on checkout/cancel; Strava only for connected users | Fine for 100 users (about 1,000 chat fetches/day at the cap). Watch it in the Apps Script dashboard; the Supabase move removes it |
| **Mail quota** (about 100/day, `MailApp`): sign-in/reset/verify codes, support mail, duel invites | `safeMail` skips non-critical mail below a reserve (default 20), codes are critical, skipped count and 80% warning in Admin (T60), "try again in an hour" message | 100 sign-ups on launch day = 100 verification mails: the **whole daily quota**. Mitigate: keep `VERIFY_POSTING` on only after launch day, or lift the quota (Google Workspace account: 1,500/day) or switch to Resend (Supabase plan) before a push of more than ~60 sign-ups a day |
| **6-minute execution limit** | each request is short (one or two sheet reads/writes); leaderboard cached 5 min (`lb-v1`); backup is a daily trigger | `backupNow` copies the whole spreadsheet and the daily trigger budget is 90 min/day on a free account: fine now, re-check at 10,000 rows per sheet. `listUsers` / `adminAnalytics` scan whole sheets: admin-only, fine |
| **Lock contention**: `withLock` takes the single script-wide lock (35 call sites), `waitLock(20000)`. Every write (`putWeeks`, `putDocs`, `createPost`, `track`, `register`…) is serialized. If a write holds the lock 0.5 s, 40 writes queued = 20 s and the next one fails with a lock error | client debounces sync (`src/sync.ts`) and retries; most reads take no lock; mass actions batch (`putWeeks` takes many weeks per call) | At 100 people each syncing every ~minute the queue is short (about 2 writes/s). Becomes a risk above ~300 active users or with a launch-hour spike. Cheap mitigation that is **not in code**: make `track` best-effort (skip it when the lock is busy) so analytics never delays a user's own save; shorten the critical sections that call `UrlFetch` inside the lock (none today: OpenAI/Paddle calls run outside it) |
| **Sign-up flood**: 300/hour cap (`REG_PER_HOUR`) | enforced and tested (the load test hit it at 500 in 5 s) | Raise `REG_PER_HOUR` before a press/ad push; it is a protection against bots, not a capacity limit |
| **Simultaneous executions (~30)** | web app is `ANYONE` access with `USER_DEPLOYING`; calls are short | Above ~30 requests *in flight* Apps Script queues or fails. 100 users with 5 s think time is about 20 requests/s peak only if everyone taps at once; realistic peak is 3–5 in flight |

**Verdict.** 100 users on launch week is safe on the current stack if (1) `CHAT_GLOBAL_DAILY_LIMIT` is raised on purpose, (2) the first-day mail demand is planned (verification codes), and (3) someone watches the Admin mail card and the Apps Script quota page the first three days. The Supabase switch (status above) remains the plan for more than ~300 weekly actives.
