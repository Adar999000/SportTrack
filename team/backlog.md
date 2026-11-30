# Backlog (owned by pm, approved by chief)

Priority: P1 now, P2 next, P3 later. Status is mirrored on the office dashboard.

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T1 | P1 | Prioritized backlog with acceptance criteria + new-user UX review of the code paths (onboarding → Today → first week) | pm | review |
| T2 | P1 | Ready-made training plans ("5 km in 8 weeks", "home strength 3×/week"): pick a plan, today's session appears on Today, marking it fills the sport row | frontend | todo |
| T3 | P1 | Supabase migration prep: `backend/supabase/schema.sql` (tables + RLS mirroring the Sheets), Edge Function skeletons for auth/weeks/feed, and a transport adapter in `src/api.ts` behind a flag. No keys, no live calls | backend | todo |
| T4 | P1 | Playwright e2e suite in `tests/e2e/` against the mock server: sign-up+consent, Today marking, workout story, post with photos offline→online, block user, challenge, settings export. `npm run e2e` | qa | todo |
| T5 | P2 | Six more team post cards (weekly tips series) as webp + a reproducible generator script in `scripts/team-cards/` | design | todo |
| T6 | P2 | Copy review: English quality in `src/i18n-en.ts`, missing feminine forms (list for `src/i18n-fem.ts`), help page content `docs/help.md` | content | todo |
| T7 | P2 | Launch kit `docs/growth.md`: invite messages (WhatsApp/Instagram/SMS), SEO keywords, Search Console steps, first-20-users plan | growth | todo |

## New items from the new-user review (`team/specs/new-user-review.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T8 | P1 | Today first: move the quest card below the Today panel (or make it a compact strip) and make each quest step tappable (F11, F12) | frontend | todo |
| T9 | P1 | Verify-email prompt inside the community feed instead of a dead end (F7) | frontend | todo |
| T10 | P1 | Shorter onboarding: step 1 = gender + goal chips + explicit "דלג"; the rest moves to Profile edit; optional current weight fills quest step 2 (F8, F9) | frontend | todo |
| T11 | P1 | Lighter sign-up: invite code collapsed, one-line privacy hint, inline consent/password errors, password rule aligned to 8 (F4, F5) | frontend | todo |
| T12 | P2 | One welcome, one skip: merge welcome + first tour into 2 slides, drop the AI step, a single "דלג" ends all (F10) | frontend | todo |
| T13 | P2 | Quest rules and deadline: allow a "-" sport mark to count for a full day, show days left, rule change only; the client switches to the existing `questStatus` call (F12, F13) | backend | todo |
| T14 | P2 | Empty community state with "invite a friend" and "share your first workout" actions (F15) | frontend | todo |
| T15 | P2 | Landing restructure proposal: steps right under the hero, 4 core features first, lead paragraph about the 30-second habit, mark the mock as an example (F1, F2, F3) | growth | todo |
| T16 | P3 | Copy for onboarding and quest: coin explanation line, quest step labels, English and feminine forms (F14) | content | todo |
| T17 | P3 | e2e coverage for the new-user path: first-user vs invited sign-up, onboarding skip, quest 0→4 claim, unverified-email feed (F6) | qa | todo |

### Acceptance criteria

**T8** (frontend)
- On a 360×640 viewport the Today meal buttons are visible without scrolling for a user with an open quest.
- Tapping an unfinished quest step scrolls to and focuses the related control (meal row, `#start-weight`, sport row).
- Completed steps keep the check mark and the `sr-only` status text; claiming still works.
- `npx tsc --noEmit && npx vitest run && node scripts/i18n-keys.mjs --missing` pass.

**T9** (frontend)
- A signed-in user with `emailVerified === false` sees a verify card in place of the composer on the posts tab, with a one-line reason.
- After a correct code the composer appears without a page reload and a toast confirms.
- Wrong code and resend show an error/confirmation message (no silent failure); the card is keyboard- and screen-reader-accessible.

**T10** (frontend)
- Onboarding shows only gender and goal chips plus "שמור והמשך" and a visible "דלג"; skipping still marks the profile complete.
- Name, birth date, height, goal weight and goal text remain editable in Profile edit.
- An optional current-weight field, when filled, sets this week's start weight and quest step 2 shows done on Today.
- Name is not asked twice (pre-filled from sign-up or hidden).

**T11** (frontend)
- The invite field is collapsed unless an invite code is present in the link; the privacy hint is at most one line plus the existing links.
- Consent and password errors appear next to their fields, with `aria-describedby` and focus moved to the first invalid field.
- The reset-password input's `minlength` matches the "8 characters" label.
- A show/hide password button is keyboard accessible and labelled in both languages.

**T12** (frontend)
- The welcome has at most 2 slides; the first Today tour has no AI-assistant step.
- A single "דלג" on the welcome marks the first tour as seen as well.
- The tour does not auto-start while a sheet or dialog is open and respects reduced motion (existing behavior unchanged).

**T13** (backend, with chief approval for the rule change)
- `claimQuest` counts a "-" sport mark as satisfying the sport part of the "full day" step; unit/mock tests cover it.
- `questStatus` (already exists, `server.js:1295`) also returns `expiresAt`; same "-" rule applies to its `full` step. (Using it in the client is T20.)
- Claiming twice never pays twice (existing guarantee kept, test added).
- No change to the live server data in tests; use `tests/gas/mock.mjs`.

**T14** (frontend)
- With zero posts, the "all" tab shows an invite action (opens the share page) and, when the user has at least one workout, a "share your first workout" action.
- Official team posts (when present) still render first; empty state only appears when nothing exists.
- Both actions have visible labels and work with keyboard only.

**T15** (growth, text only in `docs/growth.md` or the handoff; chief applies)
- A proposed section order and replacement hero lead paragraph, Hebrew and English.
- Keeps every claim true to the current app (no GPS/AI promise stronger than the feature).
- Suggested "example" label wording for the landing mock.

**T16** (content)
- English entries for every new or changed string in T8–T12, T14; feminine forms listed for `src/i18n-fem.ts`.
- One-sentence coin explanation under the quest claim button, max 12 Hebrew words.
- `node scripts/i18n-keys.mjs --missing` clean.

**T17** (qa)
- e2e specs for: invited sign-up with prefilled code, onboarding skip, quest 0→4 then claim (+100 once), unverified-email feed, all against the mock server.
- Each spec runs in `npm run e2e` in under 60 seconds and leaves no state behind.
- A failing assertion prints which step of the journey broke.

## Beta metrics and funnel (`team/specs/beta-metrics.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T19 | P1 | Beta success metrics and funnel spec | pm | review |
| T20 | P1 | Client events: `onboarding:done`, `onboarding:skip`, `mark:weight`, `day:full`, `invite:share`, `verify:done`, `quest:claim`; and use the existing `questStatus` call instead of the `localStorage` flag in the quest card | frontend | todo |
| T21 | P1 | Anonymous landing counters (`landing:view`, `landing:cta`, `landing:signup-open`) as a new server action with no user id, plus the client calls | backend | todo |
| T22 | P1 | `adminFunnel(days)` server action: cohort funnel from Users + Weeks + Analytics, cached 10 min, excludes admin/test accounts (new user flag) | backend | todo |
| T23 | P1 | Admin "Funnel" card in `adminView.ts` showing `adminFunnel` (period 7/30/90, funnel rows, sign-up-weeks table, "too few" rule) | frontend | todo |
| T24 | P2 | Tests for the funnel: mock-server data with known cohorts, day-3/day-7 eligibility edge cases, privacy check (no personal fields in the response) | qa | todo |

**T20** (frontend)
- Each listed event fires exactly once per action, via `track()` from `src/analytics.ts`, and names match the spec exactly.
- The quest card reads `questStatus` (`paid`, `open`) from the server; the card stays hidden after a claim on a second device.
- No new personal data is sent; `node scripts/i18n-keys.mjs --missing` and the other checks pass.

**T21** (backend)
- A new unauthenticated action increments a per-day counter per event name from an allow-list of three names; it stores no user id, IP or free text.
- Rate-limited per request source so it cannot flood the sheet; unknown names are ignored.
- Mock-server test covers a call without a token and a call with an unknown name.

**T22** (backend)
- `adminFunnel(days)` (admin only) returns the shape in section 3 of the spec; non-admins get the usual error.
- Day-3 and day-7 rates use the "eligible" denominator; results are cached for 10 minutes.
- Response has counts only, no names, emails or user ids; admin and flagged test accounts are excluded.
- Tested against `tests/gas/mock.mjs` with a fixed cohort.

**T23** (frontend)
- The card shows all nine steps with count, % of signed-up and % of previous step, readable without colour.
- Period selector 7/30/90; percentages hidden with a "too few" note when the denominator is under 5.
- Hebrew and English strings, keyboard and screen-reader accessible, works on a phone width.

**T24** (qa)
- Known-cohort fixtures produce the expected counts for every step.
- Users younger than 4 / 8 days are not counted as non-returners.
- The response is checked to contain no personal fields.

## Beta feedback loop (`team/specs/beta-feedback.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T25 | P1 | Beta feedback loop spec (day-3/day-7 survey, weekly review ritual) | pm | review |
| T26 | P1 | Survey server side: `Feedback` sheet, `surveyStatus` and `submitSurvey` actions, eligibility and snooze state per user, optional reply thread via `createMessage`, `adminFeedback` aggregates; no email per answer | backend | todo |
| T27 | P1 | Survey card on Today (day 3 and day 7): five labelled buttons, optional text, snooze/dismiss, offline queue | frontend | todo |
| T28 | P2 | Admin "Feedback" card (average, distribution, latest texts, link to the reply thread) and a weekly-review shortcut list on the admin screen | frontend | todo |
| T29 | P2 | Tests for the survey: eligibility edge cases, snooze limits, privacy of the admin payload, offline queue | qa | todo |
| T30 | P3 | Survey and admin-card copy in Hebrew and English with feminine forms | content | todo |

**T26** (backend)
- `surveyStatus` returns `{survey: 'd3'|'d7'|null, snoozedUntil}` using the rules in spec 1.2 (age, 2 active days, d3 before d7, 24 h gap, window); `submitSurvey` accepts `survey`, `score` 1–5, optional `text` (max 500) and `wantsReply`, validates all, and ignores a second answer to the same survey.
- Snooze and dismiss are stored per user and survive a new device; max 2 snoozes then the survey closes.
- Sending an answer never sends email; with `wantsReply` and text, one message is created through `createMessage` with the survey subject.
- `adminFeedback` (admin only) returns counts, average (omitted under 5 answers), the 1–5 distribution and the latest texts with first name only, no email; tested in `tests/gas/mock.mjs`.
- The user's own answers are included in the data export; account deletion removes them.

**T27** (frontend)
- The card appears on Today below the Today panel only when `surveyStatus` says so, never in onboarding, a workout, or with a dialog open.
- Five score buttons in a `radiogroup` with visible labels, a character-limited optional text, "שליחה", "לא עכשיו" and "לא להציג שוב"; all keyboard and screen-reader usable, `aria-live="polite"` thank-you.
- Offline: the answer is queued and sent later (existing outbox pattern), and the card shows a thank-you immediately.
- Strings in `src/i18n-en.ts`; `npx tsc --noEmit && npx vitest run && node scripts/i18n-keys.mjs --missing` pass.

**T28** (frontend)
- The Feedback card shows, per survey, the count, average (or "too few answers"), the distribution and the latest texts; wants-reply items link to the inbox thread.
- The admin screen has a short "weekly review" list of the six places in spec section 2, each a shortcut to its card.
- Readable without colour, usable at phone width, Hebrew and English.

**T29** (qa)
- Fixtures for a user at day 2, 3, 6, 7, 10 and 15 confirm which survey (if any) is offered; snooze twice then the survey is gone.
- The admin payload is checked to contain no email or user id; the average is hidden under 5 answers.
- An answer submitted offline appears on the server after reconnecting, exactly once.

**T30** (content)
- Hebrew and English strings for both surveys, the thank-you and the admin card, with feminine forms listed for `src/i18n-fem.ts`; neutral, short, no pressure ("לא עכשיו" never guilt-trips).

## Growth to 100 users (T36 spec: `team/specs/growth-100.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| G1 | P2 | Share card after a good week: when the week reaches the 3-workout target, offer the existing achievement share card (`shareCard.ts`). Never automatic, never on onboarding | frontend | todo |
| G2 | P2 | Invite prompt on day 3: one dismissible card on Today linking to the existing share view (`shareView.ts`, personal code). Shown once, not on the same day as the day-3 survey (T27) | frontend | todo |
| G3 | P3 | Group challenge from Today: after day 7, a "create challenge and invite friends" action that reuses the existing duel creation and invite (`duelsView.ts`) | frontend | todo |
| G4 | P3 | Survey day 3/7 and invite prompt never on the same day: a shared "one prompt per day" rule (coordinate with T27/T38) | frontend | todo |
| G5 | P2 | Missing events from `team/specs/beta-metrics.md` section 2: `onboarding:done`, `onboarding:skip`, `invite:share`, `landing:view`, `landing:signup-open`, `landing:cta`. Names only, no content | frontend + backend | todo |

### Acceptance criteria
**T37** (frontend): the card appears only after a week with at least 3 workouts (`workoutsInWeek`); the share text has no user name or route; dismissing it hides it for that week; keyboard and screen reader usable; Hebrew and English strings in `src/i18n-en.ts`.

**T38** (frontend): shown at most once per user, only on day 3 after sign-up, never during onboarding, a dialog, or the tour; the "invite" action opens the existing share view; a "not now" choice hides it for good; the invite code is the user's own (`myInvite`), never a made-up code.

**T39** (frontend): shown only after day 7 and only if the user has no active challenge; reuses the existing duel creation flow, so no new server field; tests cover the trigger.

**T40** (frontend): when the day-3 survey and the day-3 invite prompt would both apply, only the survey shows; the other waits one day; tests cover both orders.

**T41** (frontend + backend): each event name is in the allow-list of `track` (or `landingHit` for anonymous counters); no user id, free text or IP is sent with the anonymous counters; the admin funnel (`adminFunnel`) gets the counts without new fields for names.
## משמעת פרו (`team/specs/pro.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T40 | P1 | Pro package spec (matrix, entitlements, conversion moments, KPIs, launch checklist) | pm | review |
| T41 | P1 | Entitlement core: `extra.plan`, `isPro(user)`, `legacy` flag + 30-day grant migration (dry-run on a copy), trial start/end, `PRO_ENABLED` kill switch, plan on the `User` object | backend | todo |
| T42 | P1 | Server enforcement: AI limit per tier (5 / 60, legacy keeps 20, level bonus kept, global cap per tier), tracker cap 2 (existing untouched), cosmetic equip gate, Pro priority flag on support messages | backend | todo |
| T43 | P1 | Pro page + upgrade prompts M1–M8 with frequency caps and one-tap dismiss; trial start button; limit messages in chat and tracker sheet | frontend | todo |
| T44 | P1 | Payment integration: hosted checkout, signed webhooks, monthly/yearly + founding price with atomic counter of 100, cancel in two taps, renewal reminders (needs provider decision) | backend | todo |
| T45 | P2 | Pro features: advanced stats, monthly report PDF/share, GPS history beyond 5 + GPX/CSV export, weekly AI plan card, Pro badge | frontend | todo |
| T46 | P2 | Admin "Pro" card: trial starts, trial→paid, paid, MRR, churn, founding used, prompt dismiss rate, by moment | frontend | todo |
| T47 | P2 | Pro analytics events (`pro:view`, `pro:prompt:<moment>`, `pro:trial-start`, `pro:checkout-start`, `pro:paid`, `pro:cancel`, `pro:prompt-dismiss`) and the `adminPro(days)` aggregate | backend | todo |
| T48 | P2 | e2e and unit tests for plans: trial, upgrade, cancel, grace, legacy after grant, free limits, offline Pro cache, no client-side bypass | qa | todo |
| T49 | P2 | Pro copy: Hebrew/English pricing page, prompts, cancel flow, legal-style texts for counsel review, help page section on Pro and cancellation; feminine forms | content | todo |
| T50 | P2 | Pro landing section + pricing, founding-price announcement text, official team post copy (text proposals; chief applies) | growth | todo |

**T41** (backend)
- `isPro(user)` is the single decision point and follows spec §2 (trial, active, grace, canceled-until-period-end, legacy grant); unit-tested for each state and date edge.
- Migration sets `legacy: true` and `grantEndsAt = launch + 30 days` for all existing users; run first as a dry run that prints counts only; idempotent.
- One trial per account; cannot restart; `PRO_ENABLED=false` makes every enforcement a no-op and hides plan data from the client.
- Plan data is never exposed to other users; the client gets a read-only copy for its own account only.

**T42** (backend)
- `chat()` uses 5/day (free, new accounts), 60/day (Pro), keeps 20 base for legacy free users, always adds the earned level bonus; the global daily cap scales by tier so Pro users are not starved.
- Creating a tracker as free with 2 or more is rejected with a clear message; existing trackers stay usable and editable.
- Equipping a Pro-only mascot/aura without Pro or ownership is rejected; on Pro end, equipped Pro-only items revert to a free default, owned items stay.
- Support messages from Pro users carry a priority marker and sort first in the admin inbox.
- Tests in `tests/gas/mock.mjs` cover legacy vs new, Pro vs free, and the downgrade path.

**T43** (frontend)
- Settings → "משמעת פרו" page shows the matrix, VAT-included prices, yearly ≈ monthly figure, founding remaining count from the server, trial button, and "ביטול מנוי" in the same place.
- Prompts M1–M8 follow the table and caps in spec §4 (max one proactive card per 7 days, none in first 3 days, none during workout/dialog, one-tap dismiss remembered).
- No countdown timers, no pre-selected yearly without label, no guilt wording; keyboard and screen-reader accessible; every string has an English entry.
- `npx tsc --noEmit && npx vitest run && node scripts/i18n-keys.mjs --missing` pass.

**T44** (backend)
- Provider checkout is hosted (no card data in our code); webhooks verified by signature, idempotent, logged to the audit sheet; states move between `trial/active/grace/canceled/expired` per spec.
- Founding price: first 100 paid conversions counted atomically; locked price stored; lost after 60 days lapsed; remaining count exposed to the client.
- Cancel from the app ends renewal immediately and keeps Pro until the period end; renewal reminders sent 7 days (yearly) / 3 days (monthly) before.
- Works in sandbox only until the CEO supplies the merchant account; no real charge code path is enabled without it (flag).

**T45** (frontend, using server gates from T42)
- Advanced stats, monthly report (PDF and share image), GPS history and GPX/CSV export, weekly AI plan card and Pro badge are visible only when `isPro`; locked previews open the Pro page.
- Free users still see the last 5 workouts and basic stats unchanged.
- Report and export work offline for data already on the device.

**T46** (frontend, data from T47)
- The Pro card shows every KPI in spec §6 with count, percentage and a "too few" note under 5; by-moment breakdown readable without color.
- Period 7/30/90 days, Hebrew and English, phone width.

**T47** (backend)
- The seven events are accepted by `track` (names exact) and `adminPro(days)` (admin only) returns counts only, no emails or ids; cached 10 minutes.
- Attribution rule for "last prompt before trial start" is documented in the code comment and tested.

**T48** (qa)
- Specs for every row in spec §8 "Quality"; a free user editing client state or calling the API directly cannot use a Pro feature or exceed 2 trackers or 5 AI messages.
- Legacy fixtures: before-launch account keeps 20 AI/day and all trackers after the grant ends; new account gets 5.
- Each spec under 60 seconds in `npm run e2e` and leaves no state behind.

**T49** (content)
- All strings for T43/T45/T46 in Hebrew and English with feminine forms listed; honest wording, no health promises, no pressure.
- Cancellation and refund text clearly marked "draft for counsel review"; help page section "משמעת פרו" with the same cancel steps the UI uses.

**T50** (growth, text only in `docs/growth.md` or the handoff)
- A pricing section for the landing, an announcement for founding subscribers, and an official team post text; every claim matches the matrix exactly.
- Messages for existing users about the 30-day gift and what stays free.

## Launch readiness (`team/specs/launch-audit.md`)

| id | P | Task | Owner | Status |
|---|---|---|---|---|
| T51 | P1 | "Stranger can pay" e2e gate in the sandbox: sign-up → Pro page → trial → feature unlocked → cancel; must pass before Pro goes live | qa | todo |
| T52 | P1 | Accurate data-location text for signed-in users and a small "איפה הנתונים שלי" card in Settings (export, delete, sync) | frontend | todo |
| T53 | P1 | Privacy and data-safety wording for paying users (landing FAQ, sign-up hint, Settings card), honest about Google Sheets until Supabase | content | todo |
| T54 | P1 | Account deletion, export and subscription cancel verified end to end (deleting a paying account stops renewal) | backend | todo |
| T55 | P1 | Today: evening-aware "next up" and greeting (no breakfast prompt at 22:00) | frontend | todo |
| T56 | P1 | Landing: fix "אין מנוי ואין תשלום" FAQ and "✓ חינם" hero claims, remove chip/FAB overlap at 390 px, add Pro/pricing section behind the Pro flag | frontend | todo |
| T57 | P2 | "אני" tab grouped into 4 sections with a "התוכנית שלי / משמעת פרו" row first | frontend | todo |
| T58 | P2 | Store/rewards first-run: hide admin-jargon bonus text for users with no history, collapse category tabs, add "Pro unlocks all" hook | frontend | todo |
| T59 | P2 | Day-3/7/14 timeline fixtures (mock clock) for survey, quest expiry and grant reminders, plus a 390×844 screenshot pack of the whole new-user journey | qa | todo |
| T60 | P2 | E-mail code capacity: monitor the daily quota in the admin screen, warn at 80%, "try again later" path for codes, reserve for critical mails | backend | todo |

**T51** (qa)
- One spec runs the full path against the mock: new account, open the Pro page from the "אני" tab, start the 14-day trial (no card), see a Pro-only feature unlock, cancel in two taps, see Pro end at period end.
- A free account cannot use a Pro feature by calling the API directly (AI over limit, 3rd tracker).
- Runs in `npm run e2e` under 60 s; fails with the name of the step that broke; skipped with a visible message while `PRO_ENABLED` is off.

**T52** (frontend)
- No signed-in user sees "נשמרים רק במכשיר הזה"; the text says what is synced and what stays on the device, in Hebrew and English.
- Settings has a short card: where data lives, export, delete account, with working buttons.
- `npx tsc --noEmit && npx vitest run && node scripts/i18n-keys.mjs --missing` pass.

**T53** (content)
- Three short texts (FAQ answer, sign-up one-liner, Settings card), Hebrew and English with feminine forms, true to the current architecture and easy to update when Supabase goes live.
- Marks every claim that depends on a technical fact for the chief to verify; no promises about encryption or location beyond what exists.

**T54** (backend)
- `deleteAccount` removes or anonymizes the user's rows, posts and photos and cancels any active subscription; export returns the plan history; both are covered by tests in `tests/gas/mock.mjs`.
- Deleting twice or while a payment webhook arrives is safe (idempotent, no error loops).

**T55** (frontend)
- From 21:00, if breakfast and lunch are empty, "next up" suggests "סגור את היום" (mark what happened) instead of breakfast; the greeting matches the time of day and does not contradict the suggestion.
- Unit tests for 07:00, 13:00, 19:00 and 22:00 with empty and partly filled days.

**T56** (frontend; copy from growth/content)
- The FAQ answer and hero checks are true once Pro exists ("חינם להתחלה", free plan and Pro described); gated by the same flag as Pro.
- No floating element overlaps the demo tiles at 390×844; screenshot attached to the handoff.
- A pricing section (matrix, ₪19.90 / ₪149, 14-day trial, founding offer) appears only when the Pro flag is on; accessible and mobile-friendly.

**T57** (frontend)
- The "אני" list has four labelled groups (community and store, my progress tools, help, settings); "התוכנית שלי" row is first once Pro exists.
- Bug/idea and "about" move under Help; every item still reachable in at most 2 taps; keyboard and screen-reader order matches the visual order.

**T58** (frontend)
- A user with no history does not see the "בונוס פתיחה מוגבל… מנהל האפליקציה" paragraph; category tabs are 4 or fewer with "more".
- When Pro is on, locked mascots/auras show a Pro badge that opens the Pro page (no popup); no fake scarcity text.

**T59** (qa)
- Fixtures advance the mock clock to day 3, 7, 12, 14 and 29 and assert which survey, quest state and reminder appears; a snooze test included.
- A script saves 390×844 screenshots of landing, sign-up, onboarding, Today, feed, store, "אני" and Settings for review; run on demand, not in CI.

**T60** (backend)
- The admin screen shows mail quota left and skipped mails, with a visible warning at 80% used.
- When the quota is exhausted, sign-in and reset codes get a clear "נסו שוב בעוד שעה" message instead of a silent failure; critical codes keep their reserve.
- Test with a mocked quota.

## Owns (areas)
- frontend: `src/ui/*` (except admin/legal), `src/styles.css`
- backend: `apps-script/*`, `backend/*`, `src/api.ts`, `src/sync.ts`, `scripts/load-test.mjs`
- qa: `tests/e2e/*`, `playwright.config.*`, `package.json` scripts (`e2e` only)
- design: `public/team/*`, `public/shots/*`, `scripts/team-cards/*`
- content: `src/i18n-en.ts`, `src/i18n-fem.ts`, `docs/help.md`
- growth: `docs/growth.md`, landing copy proposals (as text in the handoff; the chief applies them)
- pm: `team/backlog.md`, `team/specs/*`
