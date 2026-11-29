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
| T37 | P2 | Share card after a good week: when the week reaches the 3-workout target, offer the existing achievement share card (`shareCard.ts`). Never automatic, never on onboarding | frontend | todo |
| T38 | P2 | Invite prompt on day 3: one dismissible card on Today linking to the existing share view (`shareView.ts`, personal code). Shown once, not on the same day as the day-3 survey (T27) | frontend | todo |
| T39 | P3 | Group challenge from Today: after day 7, a "create challenge and invite friends" action that reuses the existing duel creation and invite (`duelsView.ts`) | frontend | todo |
| T40 | P3 | Survey day 3/7 and invite prompt never on the same day: a shared "one prompt per day" rule (coordinate with T27/T38) | frontend | todo |
| T41 | P2 | Missing events from `team/specs/beta-metrics.md` section 2: `onboarding:done`, `onboarding:skip`, `invite:share`, `landing:view`, `landing:signup-open`, `landing:cta`. Names only, no content | frontend + backend | todo |

### Acceptance criteria
**T37** (frontend): the card appears only after a week with at least 3 workouts (`workoutsInWeek`); the share text has no user name or route; dismissing it hides it for that week; keyboard and screen reader usable; Hebrew and English strings in `src/i18n-en.ts`.

**T38** (frontend): shown at most once per user, only on day 3 after sign-up, never during onboarding, a dialog, or the tour; the "invite" action opens the existing share view; a "not now" choice hides it for good; the invite code is the user's own (`myInvite`), never a made-up code.

**T39** (frontend): shown only after day 7 and only if the user has no active challenge; reuses the existing duel creation flow, so no new server field; tests cover the trigger.

**T40** (frontend): when the day-3 survey and the day-3 invite prompt would both apply, only the survey shows; the other waits one day; tests cover both orders.

**T41** (frontend + backend): each event name is in the allow-list of `track` (or `landingHit` for anonymous counters); no user id, free text or IP is sent with the anonymous counters; the admin funnel (`adminFunnel`) gets the counts without new fields for names.

## Owns (areas)
- frontend: `src/ui/*` (except admin/legal), `src/styles.css`
- backend: `apps-script/*`, `backend/*`, `src/api.ts`, `src/sync.ts`, `scripts/load-test.mjs`
- qa: `tests/e2e/*`, `playwright.config.*`, `package.json` scripts (`e2e` only)
- design: `public/team/*`, `public/shots/*`, `scripts/team-cards/*`
- content: `src/i18n-en.ts`, `src/i18n-fem.ts`, `docs/help.md`
- growth: `docs/growth.md`, landing copy proposals (as text in the handoff; the chief applies them)
- pm: `team/backlog.md`, `team/specs/*`
