# QA bug bash (T43)

Sweep: every screen (landing, login, sign-up, terms, privacy, accessibility, about, Today, history, stats, settings, profile, profile edit, feed/events/duels, workout, music, goals, rewards/shop, chat, share, admin) at 390 and 1280 px, light and dark, Hebrew and English, female user, male admin, signed out. Per page: page errors, console errors, horizontal overflow, broken images, untranslated Hebrew in English mode, unnamed controls, axe WCAG 2.0/2.1 A+AA and 2.2 AA target size. Script: `tests/e2e/bugbash.mjs` (`E2E_QUICK=1` for a short re-check). 198 raw findings, all collapse into the items below.

## Fixed by QA (pushed to team/qa)
1. Gender picker (`role=radio`) also had `aria-pressed`: invalid ARIA (axe `aria-allowed-attr`), on every sign-up/edit-profile screen. Removed; CSS selected state now also matches `aria-checked`. `src/ui/genderPicker.ts`, `src/styles.css`.
2. Workout map was `role=img` but contains Leaflet's focusable zoom/attribution controls (axe `nested-interactive`). Now `role=group`. `src/ui/workoutView.ts`.
3. English missing for the challenge period badges and the leaderboard tab: "שבועי / חודשי / שנתי / כל הזמנים" showed Hebrew in English mode (Rewards). Added to `src/i18n-en.ts`.
4. Lighthouse landing (mobile): fonts stylesheet was render-blocking (about 840 ms) and the CSP forbids inline handlers, so it now loads with `media=print` switched to `all` in `main.ts` (`index.html` has a `<noscript>` fallback); `.a11y-hide` was 22 px (target size) now 24 px; landing demo buttons had accessible names that did not contain their visible text (`label-content-name-mismatch`).
   Result: Performance 91 → 97, Accessibility 96 → 100, Best Practices 100.

## Open (small, for frontend)
5. **Stats screen target size (390 px, English)**: axe `target-size`: a `.btn[type=button]` and the `a[href$="#workout"]` button are closer than 24 px to a neighbour or smaller than 24 px. Repro: sign in, open "Progress"/stats at 390 px, run axe with tag `wcag22aa`. Only fails in English (longer labels wrap). Expected: all targets at least 24x24 or spaced. Actual: 2 nodes. Hebrew passes.

## Not bugs (environment)
- `#workout`: OpenStreetMap tile requests fail in the sandbox (`ERR_TUNNEL_CONNECTION_FAILED`), so the map shows broken tiles and console errors. Real devices are fine. If we want a graceful offline map, show a plain background when tiles fail (optional polish).
- "Untranslated" hits for user names, user-written text and the official team posts are content, not UI. `שפה / Language` in Settings is intentionally bilingual.

## Clean
No horizontal overflow, no page errors and no unnamed controls on any screen/viewport/theme/language/gender combination. Contrast (axe `color-contrast`) passes in light and dark everywhere.

## Still to do
- Lighthouse for the signed-in app shell (Today/feed/settings): the automated run through a logged-in Chrome hung in this sandbox; needs another approach (Lighthouse user-flow API).
- (done) Pro e2e: `tests/e2e/pro.e2e.mjs`, 7 tests with `PRO_ENABLED=1` (run.mjs starts the mock with `MOCK_PRO=1` for this file): free plan limits, API refuses the 3rd tracker (`PRO:`), upgrade line in the UI, AI-limit message with upgrade link, #pro page, trial start, limits lifted, trial can't restart. Paddle checkout/cancel not covered (no sandbox keys).

## T59 additions
6. **Fixed: Pro reminder cards vanished on re-render** (`src/ui/upsell.ts`). A proactive card (gift ends in 7 days / tomorrow, trial day 12/14, monthly report teaser) was logged as "shown" when it was created; any later re-render of Today (sync, survey state) then found "already shown this week", returned the small status line instead, and the card was gone for good. Found by `tests/e2e/timeline.e2e.mjs` (day 23 and 29). Fix: remember cards already on screen in this session (`shownThisSession`), release on dismiss.
7. **Fixed: sign-up/login password field, the typed characters ran under the "הצגה" (show) button** in Hebrew (the input is LTR, the button sits at the start edge of the RTL page). Seen in `team/screens/04-signup-consent-error.jpg`. `src/styles.css`: padding on the side of the button.
