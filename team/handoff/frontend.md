# Handoff: frontend

## Done
- **T2 training plans** (branch `team/frontend`)
  - `src/plans.ts`: two plans, 8 weeks × 3 sessions each: "ריצה ראשונה: 5 ק"מ ב-8 שבועות" (walk-run intervals → 5 km) and "כוח בבית, 3 פעמים בשבוע" (3 rotating bodyweight workouts, more rounds/reps each week). Active plan is the synced doc `plan:active` `{ planId, startedAt, days, done[] }`. Pure schedule logic: `todayState` (due / rest / doneToday / finished), `nextTrainingDate`, `planWeek`, `withDone`. A missed day never skips a session; the next one waits for the next training day.
  - `src/ui/planCard.ts`: card on Today (under `questCard()`): week x/8 + progress bar, today's steps, "התחל אימון עם GPS" (runs, `#workout`) and "סיימתי את האימון". Marking done writes today's sport as V with the session name (`editWeek`), and only advances the plan if the day isn't locked (the store's locked toast shows). Rest days show the next session and "לעשות אותו היום". Celebration when the plan is finished.
  - `src/ui/plansView.ts` (lazy-loaded, route `#plans`): plan cards with week overview, 3-day picker (aria-pressed toggles, 44px), start/switch, active plan with progress and "עצירת התוכנית" (tap twice). Entry "תוכניות אימון" in the Me menu.
  - All strings in `src/i18n-en.ts`; "/" forms for gendered text. Styles at the end of `src/styles.css` (light + dark use theme tokens).
  - Tests: `tests/plans.test.ts` (11 tests). tsc, vitest (105 tests) and i18n check pass. Checked in Chromium at 390px, light and dark: start plan → Today card → mark done fills the sport row, no console errors.

- **T8 Today first**: the Today panel now renders before the plan and quest cards (`src/ui/weekView.ts`). Each unfinished quest step is a button that scrolls to and focuses its control (first meal button, `#start-weight`, sport button, first empty button), with a short outline highlight (no animation under reduced motion). Done steps keep ✓ and the `sr-only` status; claiming unchanged. Checked at 360×640 with an open quest: the meal buttons end at y≈265.
- **T9 verify in the feed**: `verifyCard` moved to `src/ui/verifyCard.ts` (Profile and feed share it). On the posts tab an unverified non-admin sees the card in place of the composer, with a one-line reason. Wrong code, resend ("שלחנו קוד חדש") and send errors show in a live region next to the field (not only a toast). After a correct code the composer appears without a reload and gets focus. Admins skip it, because the server exempts them. Checked against the mock server: wrong code → "הקוד לא נכון", then the real code → composer.
- **T11 lighter sign-up** (`src/ui/authView.ts`): the invite field is behind "יש לי קוד הזמנה" and opens by itself when the link has a code. The privacy paragraph is now one line. Name, email, password and consent errors show under each field (`aria-describedby`, `aria-invalid`), and focus moves to the first invalid field. Sign-up and reset both check for 8 characters (`minlength` 8 on reset). There is a show/hide password button (`aria-pressed`, labelled in both languages, 44px). Server errors still use the general alert.

- **T20 events + questStatus**: merged in 6.5.0.
- **T23 admin Funnel card** (`src/ui/funnelCard.ts`, logic in `src/funnel.ts`, tests `tests/funnel.test.ts`): the card goes above "אנליטיקס שימוש" on the admin screen. It calls `adminFunnel(days)` and expects the shape in beta-metrics §3. Period 7/30/90 (aria-pressed). A 9-row table shows count, % of signed-up (day-3/7: % of eligible) and % of previous step. A row's percentages show "מעט מדי" when the base is under 5. Visitor rows are marked "מבקרים, בלי חשבון". Also: a median time-to-first-mark tile, an "איך סופרים?" note and a sign-up-weeks table. Until T22 lands, the server says unknown action and the card shows "עוד אין נתונים למשפך…". Checked with a stubbed response at 390px (no horizontal scroll), light + dark.

- **T10 shorter onboarding** (`src/ui/profileView.ts`): onboarding is now `renderOnboarding`. It asks only gender, goal chips and an optional "משקל נוכחי", with "שמור והמשך" and a visible "דלג". Skip marks the profile complete (`onboarding:skip`). Save sends `onboarding:done`, and an entered weight sets this week's start weight (`mark:weight`), so quest step 2 shows done on Today. The name isn't asked (it comes from sign-up and shows in the greeting). Name, photo, birth date, height, goal weight and goal text stay in Profile edit (goal chips: "המטרות שלי").

- **T12 one welcome, one skip** (`src/ui/tour.ts`): the welcome has 2 slides (mark the day / weigh weekly). The intro slide and the AI slide are gone, and the first Today tour no longer has the assistant step (3 steps). "דלג" on the welcome also marks the Today tour as seen, so one skip ends everything. "בואו נתחיל" still leads into the 3-step tour. The existing checks are unchanged: no auto-start while a sheet is open, and smooth scroll is off with reduced motion.

- **T14 empty community** (`src/ui/feedView.ts`): with zero posts, the "הכל" tab shows "הקהילה עוד שקטה…" and a primary "הזמנת חבר (50 מטבעות לשניכם)" link to the share page. If the user has a saved workout (GPS/Strava), it also shows "שיתוף האימון האחרון", which opens the story composer with that workout. Team posts still render first, because the empty state appears only when the list is empty. The "חברים"/"שלי" empty states are unchanged. Checked with an empty stubbed feed: both actions work with Enter.

- **T27 survey card** (`src/ui/surveyCard.ts`, logic + offline queue in `src/survey.ts`, tests `tests/survey.test.ts`): shown on Today below the plan/quest cards only when `surveyStatus` names `d3`/`d7`. It never shows during onboarding, while a workout is recording, or with a sheet, dialog or tour open. It has five score buttons in a `radiogroup` (roving tab stop, arrow keys follow RTL, labelled ends) and an optional text field (500 chars, counter). "אפשר לחזור אליי" appears only once there is text. Buttons: "שליחה", "לא עכשיו" (`skip: 'later'`) and ✕ "לא להציג שוב" (`skip: 'never'`). The thank-you is `aria-live="polite"` and goes after 6 s. Offline answers wait in `outbox-survey` (one per survey) and are sent once when back online. An unknown action means no card. Restored the funnel row tests as `tests/funnel-rows.test.ts` (QA's T24 took over `tests/funnel.test.ts`).
- **T28 admin feedback** (`src/ui/feedbackCard.ts`): per survey it shows answers count, average (or "מעט מדי תשובות" under 5), a 1–5 distribution table with text values, and the latest written answers (first name, day, score, date). "בקשה לתשובה: לשרשור בפניות" finds and opens the inbox thread that holds `messageId`, using `adminInbox`/`adminThread`. The card removes itself when `adminFeedback` is unknown. A "סקירה שבועית (30 דקות)" list at the top of the admin screen jumps to funnel, feedback, inbox, analytics, errors and users in the spec §2 order. The jump now moves focus too, and respects reduced motion.

- **T27/T28 aligned with the real 6.10.0 actions**: "לא עכשיו" = `dismissSurvey {survey}`, ✕ = `dismissSurvey {survey, forever: true}`. `adminFeedback` is read as `{ feedback: { d3, d7 } }` with distribution `{1..5}`. The reply link opens the thread by `messageId` and shows a plain "רוצה מענה" label when the id is missing. Copy is from content's T30 (`team/specs/survey-copy.md`); I kept content's English entries where they duplicated mine. Under 5 answers the card shows the raw scores and the T30 note. Emoji are gone from both cards: new `close` and `check` icons in `src/ui/icons.ts`, `mail` icon for the reply. My client tests moved to `tests/survey-client.test.ts`; backend's server tests are `tests/survey.test.ts`.

- **Follow-ups**:
  - **(a) export**: "ייצוא JSON (הכול)" now includes `surveyAnswers` (from `surveyStatus().answers`; omitted when empty or with no server). `toBackup` and the `Backup` type in `src/io.ts` gained the field.
  - **(b) test-account toggle**: each non-admin row in the admin users list has a "חשבון בדיקה" switch (`aria-pressed`, 44px). It calls `setTestAccount {userId, on}` and shows a toast.
  - **(c) days left**: the quest card shows "נשארו X ימים" / "נשאר יום אחד" / "היום אחרון", in warning colour at 2 days or fewer. It uses `questStatus.expiresAt` and falls back to sign-up + 14 days; the card hides once closed. The helper is `src/quest.ts`, with tests in `tests/quest.test.ts`.

- **Retention notes (growth spec §1)**: the rules are in `src/retention.ts` (pure, tests in `tests/retention.test.ts`), called first in `checkNudges` (`src/nudges.ts`).
  - Messages: 1.1 evening of day 1; 1.2 morning of day 2 with nothing marked; 1.3 two empty days (at most every 3 days); 1.4 day-7 look back (any weekday, so the spec's "not only Saturday" request is done); 1.5 freeze kept the streak; 1.6 friend joined (first name only); 1.7 welcome back after 5–14 days (once per gap).
  - Priority and cap: 1.5/1.6 are one-off events and bypass the 2-a-day cap. The rest count toward it and fill the current part of the day. Sent keys persist in the nudge state (`ret`).
  - Off switch: new "הודעות מהעוזר" toggle in Settings (`Settings.assistantNotes`, default on). It turns off all assistant notes.
  - 1.6 wording is neutral ("הצטרפות חדשה דרך הקישור שלך: {name}") because "/" forms follow the reader's gender, not the friend's.
  - Not done: the spec's per-message "buttons". Notes are plain chat text (the assistant already understands "תסמן לי…").

- **T42 Pro client**:
  - `src/plan.ts`: entitlements from `user.pro`, plus `isPro`, `proOn`, limits, prices, trial days and the once-a-day prompt cap. Tests are in `tests/pro.test.ts`.
  - `#pro` (`src/ui/proView.ts`, loaded on demand): the comparison table (check/close icons with sr text), a monthly/yearly radiogroup, the founding price, "להתחיל ניסיון חינם ל-14 יום" (`startTrial`), checkout (`checkoutUrl {period}`, https only, then `location.assign`), and a state card with trial days or the renewal date plus the `manageUrl` link.
  - Soft prompts (`src/ui/upsell.ts`): the AI daily limit (chat error), a 3rd tracker (blocked, prompt or toast), GPX export (`src/gpx.ts`, new workout button), the monthly report link, and "או כל הדמויות ב-Pro" in the store. At most one prompt sheet a day, always with "לא עכשיו". A blocked action after that gets a short toast, and a user-initiated tap opens `#pro`.
  - Other surfaces: a trial banner on Today (after the Today panel), a Pro badge on the profile avatar and in the feed (`author.pro`), a Pro row in Settings and a Pro item in the Me menu. Pro owns every mascot.
  - Hidden: with no `user.pro` or `proEnabled: false`, nothing shows and nothing is limited (checked against the mock server). An unknown action on startTrial/checkout gives a toast "Pro עוד לא זמין".
  - Not built (needs backend/AI): the weekly AI plan, advanced stats and the full monthly report itself. The comparison table lists them per the CEO matrix.

- **T42 aligned with backend T41 and pm's pro.md**:
  - `src/plan.ts` reads the real `user.plan` (`enabled`, `pro`, `until`, `source`, `trialAvailable`, `limits.chatDaily/trackers`, `prices` with `foundingLeft`). With `enabled: false` nothing shows and nothing is limited (checked against the mock server). It defines `planKind` (free/trial/gift/pro) and the proactive cap: one card per 7 days, none within 7 days of a dismissal, each key once. Tests are in `tests/pro.test.ts`.
  - Moments:
    - M1: day 4+ and the quest is over. Shown once, again 14 days after a dismissal; starts the trial in one tap.
    - M2: inline in the chat at the AI limit, with wait / coins / Pro.
    - M3: inline in the new-tracker sheet.
    - M4: on Progress, after 4+ weeks of data, once a month.
    - M5: inline lock under "ייצוא GPX".
    - M6: "או כל הדמויות ב-Pro" opens #pro, not a popup.
    - M7: #pro, reachable from Me and Settings.
    - M8: trial day 12 and the last day.
    - Launch-gift reminders at 7 days and 1 day before the end; Today shows a status line for a trial or gift.
    - A server "PRO:" refusal ('need-pro' event) opens a short sheet (max one per 10 s).
  - #pro:
    - Monthly is pre-selected; yearly shows ₪12.42/month and a ₪89.80 (38%) saving; founding shows "נשארו N מתוך 100" and disappears at 0.
    - VAT note and the renewal line come before "תשלום מאובטח דרך Paddle" (`checkoutUrl {plan}`).
    - Trial: no card, no auto-charge.
    - Also the matrix from pro.md §1, a FAQ, and a state card for trial/gift/paid/past_due.
  - Analytics names follow pro.md §2.
  - Copy from content's `pro-copy.md` where it matches how the app actually behaves. Not used: the strings that say the trial renews and is charged automatically, because the spec and backend say there's no card and no auto-charge.

- **T52 data location** (`src/ui/settingsView.ts`): signed-in users no longer see "נשמרים רק במכשיר הזה". The backup hint now says data syncs to the account. A new "איפה הנתונים שלי" card lists what syncs to the account, what sits on the server (the admin's Google Sheet and Drive; admin sees summaries only) and what stays on the device (display settings, assistant chats, unsynced changes). It also shows sync status (pending count) and two working buttons: "ייצוא הנתונים" (the full JSON) and "מחיקת החשבון" (the existing sheet, now exported from profileView). Content (T53) may refine the wording.

- **T55 evening-aware Today**: the greeting and "next up" logic moved to `src/today.ts` (tests in `tests/today.test.ts`). From 21:00, an empty morning and noon gives "לסגור את היום: מסמנים מה היה" (never breakfast). Otherwise it suggests the latest missing item (dinner, then sport), then "close the day". The greeting says "לילה טוב" from 21:00, which matches the close-the-day line.

- **Pro cancel**: "ביטול מנוי" on #pro for Paddle subscribers. A second tap confirms and calls `cancelSubscription`; `plan.cancelAt` then shows "בוטל, פעיל עד X" on #pro and in Settings.
- **T56 (my parts)**:
  - The hero "✓ חינם" is tagged `data-only="free"`, with a hidden `data-only="pro"` "✓ חינם להתחלה". The release's siteConfig toggle now covers every `[data-only]`, not only FAQ items.
  - At ≤600px the two floating chips sit in a row under the mock phone, the phone parallax is off, and the phone keeps a 60px gutter on the side of the fixed accessibility button. At 390×844 nothing overlaps the demo tiles, at the top or after scrolling (measured), and there is no horizontal scroll. Screenshot: `team/handoff/t56-landing-390.png`.

- **T57 "אני" tab** (`src/ui/profileView.ts`): four labelled groups, each a `section` with an `h2` and `aria-labelledby`: קהילה וחנות (community, store, invite friends), הכלים שלי (training plans, goals, AI assistant, music), עזרה (bug/idea, accessibility, about), הגדרות (settings, admin). When Pro is on, a "התוכנית שלי" row comes first with the plan state (free / trial days / gift / active / cancelled until). Every item is one tap away; DOM order matches the visual order.

- **T58 store first-run** (`src/ui/rewardsView.ts`):
  - The opening-bonus note shows only when the user has weeks dated before signing up, and is reworded without admin jargon.
  - Category tabs: הכל / סקינים / שימושי / דמויות plus "עוד" (`aria-expanded`), which reveals the rest. Pressed state works across both rows.
  - With Pro on, unowned characters and assistant accessories ("auras") show a Pro badge that links to #pro (M6, no popup), plus the "או כל הדמויות/הסטייל ב-Pro" link. Pro users own them all.

- **T64 Pro feature screens** (`src/ui/proFeatures.ts`, `src/ui/reportView.ts`, helpers `src/insights.ts` + `tests/insights.test.ts`):
  - **Weekly plan** (`weeklyPlan`): card on Today (after the training-plan card) and on #pro for Pro users.
    - The first time each week it shows "לבנות תוכנית לשבוע" (one assistant message); after that it auto-loads the server's cached plan.
    - Shows the habit, then today's row prominently (or the first day, labelled "the week starting Sunday X", when the plan is for next week), and "כל השבוע" in a `details`.
    - "תוכנית חדשה" with regenerationsLeft (2 a week); `aria-busy` while building.
    - Hidden when Pro is off (an assistant cost nobody asked for). Free users get no Today card; M1 covers the offer.
  - **Monthly report** (`#report`, `#report-YYYY-MM`, under the Progress tab): month navigation, tiles (full days %, healthy meals %, workouts, recorded minutes / km, weight change, best streak, strongest weekday), changes vs last month in words with ▲/▼ (not colour), meals by type as bars, and "שיתוף כתמונה" through `shareOutside`. Linked from Progress ("הדוח החודשי" card) and from the M4 moment.
  - **12-week trends** (`advancedStats`) on Progress: five inline-SVG line charts (meals %, workouts, full days, weight, recorded minutes) with gaps for missing weeks. Each has `role="img"` and an aria-label summary (last value and change).
  - Access: free users with Pro on see locked previews linking to #pro; with Pro off, report and trends are open to all.
  - Checked against the mock with PRO_ENABLED=1: the real monthlyReport/advancedStats, and a stubbed weeklyPlan (the mock's AI reply isn't JSON).

- **T46 Pro events + admin Pro card**:
  - Events go through `promptShown`/`promptDismissed` in `src/ui/upsell.ts`, using the server's allow-listed names `pro:prompt:m1..m8` and `pro:prompt-dismiss:m1..m8`:
    - Proactive cards are counted once per app session (they used to be counted on every Today re-render).
    - M2 is counted when the inline limit message shows (it used to be on the link tap).
    - The Pro page sends `pro:view` plus `pro:prompt:m7` (server attribution treats m7 as the page).
    - The unsupported `pro:prompt:locked` is gone.
    - `pro:trial-start`, `pro:checkout-start` and `pro:cancel` are unchanged.
    - Verified against the PRO_ENABLED mock: the server stored m3, the m3 dismiss, m7, view and trial-start.
  - `src/ui/proAdminCard.ts` (admin screen, after the funnel card; hidden when Pro is off or `adminPro` is unknown):
    - 7/30/90 toggle.
    - Tiles: trial starts and rate, trial→paid (converted / ended), paid now, MRR, 30-day churn, founding used, Pro page viewers, checkouts and cancels.
    - A per-moment table: shown / dismissed / dismiss rate / credited trials, plus trials with no offer.
    - Rates show "מעט מדי" when the server sends null.
    - Also added to the weekly-review list.

- **Launch mode (T67 client)**:
  - Admin site settings: a "מצב השקה" checkbox under spam protection, with a hint showing the grace hours and "on since". `setSiteConfig` gets `launchMode` only when the box changed, because switching it on restarts the launch clock on the server.
  - Verify card (`src/ui/verifyCard.ts`): the client can't know the grace state up front. When "שליחת קוד" gets `{ launchMode: true }`, it remembers the grace until sign-up + 48 h, shows a toast, and hides the card in the feed (composer shows) and in Profile. After 48 h the card comes back by itself.
  - Checked on the real mock with the toggle on: a new account posted without verifying.

- **T68 launch readiness** (`src/readiness.ts` rules + `tests/readiness.test.ts`, `src/ui/readinessCard.ts`): an admin-only "מוכנות להשקה" card at the top of the admin screen, built from `adminSettings` + `stravaStatus`, with a refresh button.
  - Ten checks: Pro on, Paddle key (+ live/sandbox), price ids, OpenAI key, AI budget (warn at 80%, red at the cap or with no cap), mail left today (red at/under the reserve, warn under twice the reserve), launch mode, Strava, Spotify, and the last backup (red when missing or older than 2 days).
  - Each row shows a status word and an icon (not colour alone). Red or warn rows carry a one-line Hebrew fix naming the Script property or the settings field.
  - Items the server doesn't report yet show "לא ידוע", not red.

- **T68 on the real T69 fields**: the card reads `adminSettings.readiness` (+ `mail.reserve`, `launch.since`); the `stravaStatus` call is dropped. There are 11 rows now:
  - Paddle and price rows are real; OpenAI shows the model.
  - New "Webhook מ-Paddle" row: verified = green; arrived but never verified = red, with the fix (webhook URL and key environment); none yet = warning when a key is set.
  - My tests moved to `tests/readiness-client.test.ts`; backend's are `tests/readiness.test.ts`.

- **T68 follow-up + #pro table**:
  - The webhook row now also warns when Pro is on and no webhook has ever arrived (it used to warn only when a Paddle key was set).
  - The #pro comparison table uses a fixed layout: the feature column takes 46%, and cells wrap with a smaller font at phone width. At 390px, feature names take 1–3 lines (was 4–5) with no horizontal scroll (QA screens/pro/06).

- **Client improvement round (Dec 2026)**, starting from 6.46.0 / `72532d8`:
  - **Performance** (details and before/after numbers in `team/specs/perf-2026-12.md`):
    - Main JS 726 → 289 kB (gzip 240 → 98). Service worker 318 → 24 kB. Precache 3.3 → 1.4 MB.
    - Time until the Hebrew landing is visible on a slow link: 3.0 s → 1.3 s.
    - New entry `src/boot.ts` loads English strings only for English users.
    - food, gym, workout, chat, feed, music and legal now lazy-load (`lazy()` in `main.ts`).
    - Optional pictures load at runtime and are cached cache-first (`pics-v1` in `sw.ts`); offline was checked.
  - **Gym**:
    - `TEMPLATES` in `src/strength.ts` (full body for beginners, push, pull, legs, upper, lower). They appear as a card on the #gym home screen and open the logger with the exercises, planned sets and reps, and last-time weights (`sessionFromTemplate`).
    - "שתף כסטורי" appears on the "workout saved" card after finishing and on the detail screen. `ui/gymStory.ts` draws a 1080×1920 picture (name, exercises, volume, PRs, muscle map) and opens the existing composer as a photo story. The server's story whitelist is unchanged.
  - **Food**:
    - "הוספה מהירה" with Recent and starred Favorites: one tap adds to the selected meal. Stored in the synced doc `nutri:quick`; the star also appears on meal items.
    - Water: synced docs `water:<date>` `{glasses}` and goal `nutri:water` `{goal}` (default 8, 4–19 in the picker). Shown on the Today card (`ui/foodToday.ts`) and on #food.
  - **Cleanup**:
    - Removed dead exports `daysAround`, `GOAL_IDS`, `pendingCount`, `ensureWeek`, `PROACTIVE`, `hasFaces`, `peekNow` and `weeklyPlanTeaser`. About 20 module-internal functions are no longer exported.
    - Removed 211 English entries whose Hebrew key appears nowhere in src, apps-script or backend. Kept entries with named placeholders and those used in tests.
  - **Tests**: `tests/gym-templates.test.ts` and `tests/food-quick-water.test.ts`.

- **Exercise library round (Dec 2026)**, starting from 6.48.0 / `c1b28a3`:
  - **Library** (`src/strength.ts`):
    - Every exercise has `where` (gym / home / both), `eq` (barbell, dumbbell, machine, cable, band, bodyweight, chair, bench, kettlebell) and `img`.
    - 32 new home exercises. 5 home templates next to the 6 gym ones, with a gym/home switch on the templates card.
    - Burpee has no photo in the dataset, so it is `hidden`: kept for old sessions, not offered in the picker. Jumping Jacks were dropped for the same reason.
  - **Photos**:
    - From free-exercise-db: The Unlicense, checked at commit `c8b2106` (https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md).
    - 130 WebP files in `public/exercises/` (480 px, 1.6 MB in total, 20 KB at most), with a note in `public/exercises/SOURCE.md`.
    - Shown in the picker (`ui/exerciseUi.ts`), the exercise card and the detail screen. The info sheet has both photos, the equipment and place, and the muscle map.
    - Kept out of precache. `sw.ts` caches them cache-first in `ex-v1`, and the gym screen warms that cache in the background (skipped with Save-Data). Checked: 130/130 cached after one visit, and they work offline.
    - Credit added in `renderCopyright`.
  - **Picker**: search, plus place, equipment (with icons) and muscle filters. Equipment tag with icon on every exercise.
  - **Muscle map**: anatomical polygons from react-body-highlighter (MIT, checked at commit `28035c2`: https://github.com/giavinh79/react-body-highlighter/blob/master/LICENSE), ported to `ui/bodyData.ts` with the MIT notice and no React. wger was not used: its repo is AGPL-3.0 and the SVGs point to Wikimedia Commons, which is blocked here.
    - `bodyMap.ts` draws front and back side by side, with primary and secondary muscles in two colours plus a legend. Each figure's `aria-label` names the muscles.
    - Our muscle names map to theirs via `REGIONS` (e.g. lats → upperBack, shoulders → front + back delts).
    - The viewBox is 1000×2220, because a few upstream back-view calf points reach 2200.
    - The story image draws the same polygons. Credit added on the copyright page.
  - **Programs** (`src/programs.ts`, `ui/programCard.ts`, synced doc `gym:program`):
    - "8 שבועות מתחילים, בבית" and "8 שבועות כוח, בחדר כושר", 3 sessions a week.
    - The next session gets the targets. When every planned set reached the target reps, the next target is +2.5 kg, or +1 rep for body weight.
    - Weeks follow sessions done, so a missed week never skips ahead.
  - **Tools** (`ui/gymTools.ts`):
    - Interval timer (`src/intervals.ts`): HIIT, Tabata (fixed 20/10) and EMOM, with a get-ready phase. Big numbers, `role=timer`, `aria-live` on phase changes, beep (on/off) and vibration, pause and stop.
    - Plate calculator (`src/plates.ts`): plates per side on a 20 kg bar, and a % of estimated 1RM table.
  - **Tests**: `tests/gym-library.test.ts`. Every offered exercise has 2 photos ≤ 40 KB, a place, equipment and a muscle map; the file also covers home templates, program progression, plates and intervals.

- **Round 3 (Dec 2026)**, starting from 6.49 / `3dfa11a`:
  - **Instructions**: `src/exerciseGuide.ts`, 3–4 steps and 2 tips (technique, safety) for all 76 exercises, in original wording. They are written in gender-neutral plural Hebrew with no medical promises, and the 428 strings have English in `i18n-en.ts`. They show in the info sheet with a "general instructions, not medical advice" line. The chunk loads dynamically and is precached.
  - **0 to 5 km**:
    - The `run5k` plan is renamed and gains `runPhases(i)`.
    - The Today card's GPS button says "התחל את אימון X של שבוע Y". It passes the session to `#workout` through sessionStorage (`mishmaat-run-plan`).
    - `ui/runCoach.ts` shows walk / run / time left / round on the recorder, following moving time, with beeps, vibration and aria-live.
    - Saving the GPS workout marks the plan session (`markSessionDone`).
  - **Yoga template**: `yoga15` uses 10 new stretches with photos, held in seconds.
  - **Women's strength program**: `women8`, "כוח לנשים, בבית ובחדר כושר". It has a `places` rotation for gym or home, chosen at the start, and stored as `place` in `gym:program`. The focus is lower body and back. There are 5 new templates; the content itself is neutral.
  - **Empty states** (`ui/emptyState.ts`) on #gym and on the GPS card, each with an explanation and a clear start button.
  - **Perf**:
    - 240 px thumbnails (`-t.webp`) for lists. The background warm-up dropped from 1.78 MB to 318 KB.
    - The strength chunk stays at 38 kB.
    - Numbers are in `team/specs/perf-2026-12.md` (Round 3).
  - **Tests**:
    - Unit: `tests/round3-plans.test.ts`.
    - e2e: `tests/e2e/gym.e2e.mjs`, added to `run.mjs`. It covers the empty state, picker filters and photo, a program session, the timer, the plate calculator, and the run plan → coach.

## In progress

## Requests to other agents
- backend (T41): the client expects `user.pro = { proEnabled, plan: 'free'|'trial'|'pro', trialEndsAt?, renewsAt?, period?, trialUsed?, founding?, manageUrl?, limits?: { aiPerDay, trackers }, prices?: { month, year, founding? } }` on login/me, `startTrial() -> { user }`, `checkoutUrl({ period }) -> { url }` (https), and `author.pro` on feed posts. Server-side limits (AI messages, trackers) must still be enforced there; the client gate is only UX.
- backend: please add `testAccount: !!extraOf(r).testAccount` to each row of `listUsers`, so the admin toggle shows the saved state after a reload. Until then it shows only what was toggled in the current session.
- backend (T26): the client uses `surveyStatus() -> { survey: 'd3'|'d7'|null, snoozedUntil? }`, `submitSurvey({ survey, score, text?, wantsReply? })`, `submitSurvey({ survey, skip: 'later'|'never' })` for snooze/dismiss, and `adminFeedback() -> { surveys: { d3, d7 } }` with each `{ count, average?, distribution: [5], latest: [{ at, firstName, day?, score, text, wantsReply, messageId? }] }`. `messageId` = the id of the message created through `createMessage` when the user asked for a reply (used to open the inbox thread; no user id needed).
- qa (T29): survey card selectors `.survey-card`, `.sv-score[role=radio]`, `.sv-thanks`; admin `.feedback-card`, `.fb-reply`, `.review-jump`.
- content: please review the plan copy in `src/plans.ts` / `src/ui/planCard.ts` / `src/ui/plansView.ts` and the English entries under "// training plans" in `src/i18n-en.ts`.
- qa: an e2e case for T2: `#plans` → start the run plan with today as a training day → Today shows `.plan-card` → "סיימתי את האימון" → today's sport cell shows "ריצה: שבוע 1, אימון 1".

## Notes for the chief
- T42: **no cancel/manage action exists on the server yet** (pro.md §5 needs cancel in two taps on the Pro page). #pro shows a note for Paddle subscribers: cancel through "פנייה למנהל" until the action exists. I need a `cancelSubscription` (or a Paddle portal URL) to wire it.
- T42: content's pro-copy says the trial auto-renews and charges. That contradicts pro.md §2/§5 and backend's no-card trial, so I didn't use those lines; content should fix them.
- T42 not built (needs backend/AI): weekly AI plan, advanced stats, the monthly report itself, GPS history beyond 5, and the "48 h after a support message" prompt rule (the client can't see support messages).
- T20: onboarding:skip now comes from the real "דלג" button (T10), not the earlier "nothing filled in" guess.
- T8: the step 4 rule ("-" sport counts) is T13 (backend), so I didn't change it. Step labels are unchanged for content (T16).
- T11: the email check is a simple `x@y.z` pattern, and the server still has the final say.
- In local-only mode (no backend) the Me tab opens Settings, so the plans entry isn't in a menu there; `#plans` still works. Can add a link in Settings if wanted.
- Finishing a GPS run doesn't advance the plan by itself (the run marks the sport row with distance); the user taps "סיימתי" afterwards, which replaces the label with the session name. Could be automated later.
