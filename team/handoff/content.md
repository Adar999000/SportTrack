# Handoff: content

## Done
- T6 copy review (branch `team/content`):
  - `src/i18n-en.ts`: 13 English values fixed for wording and consistency only (Hebrew keys unchanged). Examples: "Two-step verification turned on/off" (was "Two-step turned on/off"), "Do I need to download it from an app store?", "Yesterday", "Fasting" (was "Fast"), "Dismiss reports" (was "Keep and clear reports"), "Are you sure?" (was "Sure?"), "Beta" tag, "colors" (US spelling, as elsewhere), " counts as a workout" lowercase suffix, "In the store".
  - `src/i18n-fem.ts`: 54 feminine entries added for masculine address without a "/" form (imperatives such as "מחקי", "הסירי", "הצטרפי", "פרסמי", "צרי אתגר", "שחררי את היום", "הזיזי למעלה", plus "אני באה", "אלופה השכונה", "הוזמנה אותך" in the invite note, "כבר רשומה?"). Imperatives addressed to a user are feminized; third-person text about another user is left alone (e.g., the landing mock "העלה סטורי" and "הקש שוב: כל הנתונים שלו").
  - `docs/help.md`: Hebrew help center with sections for getting started, Today, workouts & GPS, stories & community, challenges & leagues, music, privacy & blocking, backup, and settings & accessibility. Every claim was checked against UI strings or server code (e.g., 3 reports hide content, invite coins 50 each, backups folder, 5 active challenges).
- Checks: `npx tsc --noEmit` clean, `npx vitest run` 94/94, `node scripts/i18n-keys.mjs --missing` prints `[]`.

## In progress
- Nothing.

## Requests to other agents
- frontend: `src/ui/authView.ts` / settings: the Hebrew key "כובה אימות דו-שלבי" is a typo for "כבוי" (value is correct in English). Fixing the key needs a matching key change in both i18n files; left as is.
- frontend: landing level names (`src/ui/landingView.ts`: מתחיל, ממושמע, אלוף השכונה) are shown to visitors only, so no feminine forms were added. If the same names appear for signed-in users, add FEM entries.
- backend/frontend: the password-length message is inconsistent in Hebrew ("לפחות 6 תווים" vs "8 תווים לפחות" elsewhere). Product decision needed; see chief notes.

## Notes for the chief
- Open question: "חד\"כ" is translated as "Functional training". If it means "gym" in the app's sport list, the English should change. Please confirm with the owner.
- "הפעל" (value "Use") and "הפעלה" (value "Play") are ambiguous out of context; kept as is.
- Lowercase English values are intentional where they are used mid-sentence or as units ("cleared", "empty", "locked", "hours", "steps", "glasses", "workouts", "runs", "meals", "days", "posted a story: 8.1 km" after a name). Do not capitalize them.
- The Hebrew key "שפה / Language" keeps its bilingual value on purpose.
- Feminine forms only apply when the user picked "אישה" in the profile. Some admin-only strings (e.g., "שאל את העוזר...", "אשר", "עדכני את השרת") got feminine forms too; harmless for admins of any gender.

## T16 (quest and onboarding copy)
- Merged `origin/claude/personal-discipline-pwa-13qhdk` into `team/content` first.
- Only one new Hebrew key came in with the merge ("התאמה"), already covered. The T8–T12 and T14 strings are not in the code yet, so there was nothing new to translate.
- Added EN entries (not yet used in code, so the missing check is unaffected):
  - "מטבעות קונים סקינים, צבעים ודמויות בחנות" → "Coins buy skins, colors and characters in the store" (6 Hebrew words, F14 coin line; put it under the quest claim button in `src/ui/questCard.ts`).
  - "ארוחות + ספורט ביום אחד" → "Meals + sport in one day" (F12 proposed label for step 4).
- Quest step labels that are in code (infinitives, neutral, no feminine form needed): "לסמן ארוחה ראשונה", "להזין משקל התחלתי", "לסמן אימון ראשון", "לסגור יום מלא".
- Request to frontend (owns `src/ui/questCard.ts`): add the coin line under the claim button, and use the step-4 label above if F12 is applied.

## Chief answers applied (6.3.0 merge)
- "חד"כ" → "Gym" (chief confirmed; already in the merged file).
- Password minimum is 8 (MIN_PASSWORD). EN values for the 6-character keys now read "8 characters". Those Hebrew keys are no longer used in code; only the English values changed.
- "כובה אימות דו-שלבי" keeps its key; the English value reads "Two-step verification turned off".

## T27 (help center as Q&A, bilingual)
- Merged the release branch into `team/content` (conflict in `src/i18n-en.ts` resolved; the two new entries are kept once).
- `docs/help.md` rewritten as Q&A: question as a `###` heading, 1–3 sentence answer. Sections match the app's tabs.
- `docs/help.en.md` added: natural English version with the same questions and order.
- Claims checked against code: training plans (`src/plans.ts`: run5k and home3, 8 weeks, 3 sessions a week; a missed day waits for the next training day), email verification gate (`apps-script/server.js` `requireVerified`, on by default, admin can switch off), blocking (`blockUser`), offline posts (`src/outbox.ts`: queued in IndexedDB, max 20, sent when back online or on next open).
- For frontend later: render the Q&A from these files (one `###` per item).

## T30 (survey and Feedback copy)
- Merged release branch 6.9.0 into `team/content`.
- `team/specs/survey-copy.md`: table of key / he / he-fem / en for the day-3 and day-7 survey and the admin Feedback card.
- All strings are gender-neutral, so he-fem equals he and no `i18n-fem.ts` entries were needed. Checked for masculine-only forms.
- `src/i18n-en.ts`: 21 new entries added. "שליחה" already existed (value "Send").
- Checks: tsc passes, `i18n-keys --missing` prints `[]`, vitest 124 passed / 5 skipped.

## T44 (legal and copy for selling)
- Merged release 6.14.0 into `team/content` (no conflicts).
- `src/ui/legalPages.ts`:
  - Terms: new "מנוי Pro" section (free core, 14-day trial, auto-renewal, cancel any time in settings, 14-day distance-sale cancellation with cancellation-fee caveat, Paddle as seller, invoices from Paddle) and a new "מדיניות החזרים" section.
  - Privacy: new "תשלומים" section (card data goes to Paddle only; we get subscription status only).
  - Date bumped to 29/11/2026.
- `src/ui/landingView.ts`: FAQ price answer replaced (the old "חינם. אין מנוי" answer contradicted the plan). New items: מה חינם?, איך מבטלים מנוי?, מי גובה את התשלום?
- `team/specs/pro-copy.md`: key / he / he-fem / en for the pricing screen, upgrade prompts, trial banner, emails (trial starts, 3 days left, ended, payment failed) and FAQ. 42 rows, all EN entries in `src/i18n-en.ts`.

### For the lawyer (not in the UI)
- Israeli Consumer Protection Law, distance-sale 14-day cancellation and the cancellation-fee amount/caveat. The text says "לפי החוק" and "דמי ביטול בהתאם לחוק"; the exact fee cap and the rule for a service already started with consent must be checked.
- Refund wording ("בהתאם לחוק הגנת הצרכן ולתנאים של Paddle") and the invoice-number request path.
- Whether Paddle is the merchant of record in the terms as described, and whether the company's name/address must appear in the terms.

### Must be true before this ships (chief)
- The terms, privacy and FAQ describe a Pro subscription, Paddle billing and a 14-day trial that are not built in this repo. Do not merge these legal texts before the feature and the Paddle account exist, or they promise things the app doesn't do.
- The landing still says "האפליקציה חינמית." elsewhere (key in landing copy). Review with the pricing decision.
- `{price}` is a placeholder. The CEO must set the amount; frontend/backend fill it from config.
- "יכולות Pro נוספות" has no feature list. The CEO/pm must define what Pro includes.
- Payment-failed email: the retry and grace-period behavior ("עדכנו את אמצעי התשלום") depends on the Paddle setup; backend to confirm.

## T44 follow-up (trial decision, 6.17.1 merge)
- Merged release 6.17.1. One conflict in `src/i18n-en.ts` resolved by keeping both sides.
- Decision applied (from the chief): the 14-day trial needs no card, and nothing auto-charges after it. At the end the account returns to Free unless the user chose a paid plan.
- Updated: Terms "מנוי Pro" section, `team/specs/pro-copy.md` (trial-started, 3-days-left and ended emails, pricing and upgrade copy, FAQ), and the landing/in-app FAQ price answers. The EN values match.
- The payment-failed email still applies only to paid plans.
- Lawyer items from the earlier note still stand (fee cap, distance-sale rules, refund wording).

## Food, saved meals, landing (6.48 round, content side)
- Macros (`src/food.ts`): protein is set by weight and goal (lose 2.0 g/kg, keep 1.6, gain 1.8). Fat is 27% of calories, carbs take the rest. Unit tests in `tests/food-targets.test.ts`; the old protein assertion in `tests/food.test.ts` now follows the new rule.
- Evening hint (`proteinHint`): from 18:00, when 30 g or more of protein is still missing, the #food summary shows "חסרים לך כ-N גרם חלבון היום" (rounded to 5 g). Shown on #food only.
- Saved meals (`src/food.ts`, `src/ui/foodView.ts`): "לשמור כארוחה" on each meal section; a third tab "ארוחות שמורות" in quick add adds all foods to the selected meal in one tap. Stored inside the existing `nutri:quick` doc as an optional `meals` list (max 10, 20 foods each). Old docs read as no meals.
- Landing (`src/ui/landingView.ts`): the coins paragraph names the "יום מושלם" badge. The code defines it as 3 healthy meals V in a day (with the 15-coin challenge), not "4 of 4 V" as the brief said; "4 of 4" is the full-day rule. Three feature cards added: אימונים בבית, חדר כושר, פירגון בין חברים (claims checked against plans.ts, strengthView and kudosSheet). Removed the old "חינם. אין מנוי" FAQ answer, which contradicted the Pro plan.
- English: 19 new entries; the coins paragraph and the kudos allowance line were updated. Feminine: "פרגן" → "פרגני".

### Not done here (outside this round's file list)
- The water/calorie card on the Today screen is `src/ui/foodToday.ts`. The progress bars for the macros are on #food only. To show them on Today, frontend or content must extend that card.
- The protein hint also belongs on Today. Same file.

## Round 3 (food list, share nudge, empty states)
- `src/foodIl.ts`: 95 built-in foods (general estimates per 100 g, typical portion), generic names only. Search in Hebrew or English, offline, no AI. Shown first in the food search sheet with the note "ערך כללי ומשוער".
- `src/ui/shareCard.ts`: `shareNudge()` shows one small card a day after a milestone: a full food day (3 healthy meals V) or a 7-day lunch streak. It has שיתוף (existing share flow, which also calls rewardShare) and לא עכשיו (hides it for the day). The day is remembered in localStorage.
- `src/ui/foodView.ts`: the nudge sits at the top of the nutrition screen. Friendly empty states for food and water.
- Not done: the strength PR trigger needs a call from `strengthView.ts` (not in my file list). Nudge is only mounted on #food for now. The shareView card is not added.
- Tests: `tests/foodIl.test.ts`. Full unit suite 403 passed.
