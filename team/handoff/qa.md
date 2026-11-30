# Handoff: qa

## Done
- T4: `npm run e2e` (tests/e2e/run.mjs + app.e2e.mjs). Builds the app with `VITE_API_URL=http://localhost:8787` into `dist-e2e`, starts `scripts/mock-server.mjs` and `vite preview` (4173), runs Playwright (preinstalled Chromium, iPhone 13) via node:test, then stops both. `E2E_NO_BUILD=1` skips the build. ~75 s + build. `--trace off` is accepted (no traces are recorded).
- 18 checks, all passing: landing RTL; sign-up refuses without terms; onboarding gender+goals stored on the server; Today cells cycle V/X/–/empty and a full day closes; workout story seeded via API and viewed (distance, route); post with 2 photos while the API is aborted, queued, delivered after `online`; block from story ⋯ menu; team-goal challenge; settings JSON export has `docs`; axe-core WCAG 2.0/2.1 A+AA = 0 violations on landing, Today, feed, settings in light and dark; no uncaught page errors.

## T17 done
- `tests/e2e/newuser.e2e.mjs` (4 tests, 17 named journey steps; failures print `JOURNEY STEP n BROKE (name)`): first user = admin w/o invite field, onboarding skip, welcome skip persists, invite link prefills code (+50 coins), unverified feed shows verify card/server refuses post, verify unlocks posting, quest 0→4, claim pays once.
- run.mjs now restarts the mock backend per spec file (fresh state, 'first user' is real). `E2E_SHOTS=dir` saves a screenshot of any failing test.

## T24 done (waiting on T22)
- `tests/funnel.test.ts`: fixed 8-account cohort on the mock with a movable clock (A/B/C/X/G/D/E + excluded admin). The fixture test runs now; the 5 `adminFunnel` tests (expected counts for every step, age <4/<8 days not non-returners incl. a day-later check, 7-day period, admin-only, counts-only privacy check) are `skipIf` until `adminFunnel` exists in apps-script/server.js, then run automatically. Not yet run against a real implementation, so expected numbers follow spec §3: day-3 eligible = age ≥ 4 days, day-7 eligible = age ≥ 9 days (window +7..+9; fixtures avoid the ambiguous age 8). If backend picks another eligibility rule, adjust G/X ages.

## T29 server part done
- `tests/survey-edge.test.ts` (19 tests, complements backend's tests/survey.test.ts): window boundaries (d3 day 2/3/9/10, d7 day 6/7/14/15), expired d3 unblocks d7, exact 24h gap (23h no / 24h yes), Israel-calendar-day age, one-active-day users never asked, snooze limits for d3 and d7, answered survey can't be reopened, submit validation (500/501 chars, whitespace text, null/'7' score, signed-out), one answer only, no email, adminFeedback privacy (average at exactly 5, per-survey counts, no emails/ids/surnames, newest first, admin-only), surveyStatus own answers only, deleteAccount removes only that user's answers. All pass; full vitest 166/166, tsc clean. No bugs found.
- Funnel tests (T24) now run and pass after T22.
- Still to add after frontend pushes T27: client card + offline queue e2e.

## In progress
- waiting for T27.

## Requests to other agents
- Chief: `.gitignore` got a `dist-e2e` line (needed by the e2e build output).

## Notes for the chief
- No app bugs found in T4 flows.
- Test notes: the first registered user is the admin with two-step sign-in (the suite reads the code from `/__mails`); admin is exempt from email verification. A single tap on a week-grid cell is delayed ~300 ms (tap vs double-tap), so tests wait before reading the mark.

## T59 done
- `tests/e2e/timeline.e2e.mjs`: one existing user through mock-clock days 0, 3 (+snooze to day 5), 7, 12, 14, 15, 22, 23, 29, 31: survey windows, quest expiry (claim refused at 14), launch-gift 30 days and its reminders in the UI (client clock set to the same day), gift end. New mock helpers: `GET /__advance?days=N`, `GET /__prop?name=&value=`.
- `npm run screens`: 20 screenshots at 390x844 in `team/screens/` (README lists them); on demand, not CI.
- 2 bugs found and fixed (see qa-bugs.md items 6, 7).
- Still open: stats target-size at 390px EN (item 5).

## T67 tests done
- `tests/e2e/launch.e2e.mjs` (MOCK_PRO=1): 40 free users x 5 chats = 200 replies with no shared-cap error, the 6th message meets the personal limit (and the 40th user is not locked out); `track`/`landing` under a busy script lock answer `skipped` at once while the user's own `putWeeks` fails loudly and works again after (data intact); LAUNCH_MODE: unverified new account can post (control: refused with mode off), no verification mail, 2FA sign-in code and reset code still mailed, after 3 days the VERIFY rule is back. UI case (composer instead of verify card in launch mode) is skipped with a visible reason until the frontend part ships.
- `scripts/load-test.mjs`: `--chat-rate` (1 = everyone chats every loop) and an errors-by-kind breakdown. 40 users, chat-rate 1: 1,590 chats, 903 refused, all personal-limit ("הגעת למגבלת ההודעות היומית"), none the shared cap.
- Mock helpers added: `GET /__lock?busy=1|0`, `GET /__prop`, `GET /__advance`. Note the mock turns `VERIFY_POSTING` off by default (production default is on); specs that test verification set it.

## T70 done
- `npm run screens:pro` → `team/screens/pro/` (21 screenshots + README), 390x844 Hebrew, mock with PRO_ENABLED=1 switched on after the first accounts exist (so one user gets the launch gift): landing, onboarding, Today free, "Me", #pro (free), tracker limit, AI limit, trial (#pro state card, Today banner), #report, progress, settings, gift (Today, #pro, day-23 reminder card), launch mode (verify card → composer), admin (top, full page with the Pro card, launch switch). On demand, not CI.
- Launch-mode UI check in `launch.e2e.mjs` is un-skipped and passes (6.29.0 frontend).
