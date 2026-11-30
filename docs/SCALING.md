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
