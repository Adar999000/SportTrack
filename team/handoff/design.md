# Handoff: design

## Done
- T5: six new team cards in `public/team/` (stretch, protein, steps, weekend, warmup, mindful), 720×900 webp, same layout as the existing six.
- Reproducible generator: `node scripts/team-cards/generate.cjs [id ...]` (Playwright renders 1080×1350 HTML, ImageMagick `convert` makes webp 720px wide, quality 80). Needs network once for the Heebo font from Google Fonts. Card content lives in the `CARDS` array at the top.
- No photos, no stock images, no logos. Emojis only (no people).

## Post texts for `TEAM_IMAGE_POSTS` (apps-script/server.js), for the chief to wire in
```js
['stretch', 'מתיחות אחרי ריצה 🌿 5 דקות עדינות מספיקות: מחזיקים כל מתיחה 20–30 שניות, נושמים לאט, ושומרים על תחושה נעימה ולא כואבת.'],
['protein', 'חלבון בלי סיבוכים 🥚 ביצה, יוגורט או קטניות בכל ארוחה, ורבע מהצלחת לחלבון. פשוט וטעים.'],
['steps', 'הליכה יומית 👟 מטרה מוכרת היא 10,000 צעדים. הליכה של 10 דקות אחרי כל ארוחה כבר מקרבת אתכם לשם.'],
['weekend', 'גם בסוף השבוע 🎯 בוחרים הרגל קטן אחד ולא מוותרים עליו, אפילו אימון קצר. ה-V בטבלה נשאר ירוק!'],
['warmup', 'חימום לפני כוח 🔥 8 דקות של תנועה קלה, סיבובי מפרקים וסט ראשון עם משקל קל. מעלים משקל בהדרגה ומקשיבים לגוף.'],
['mindful', 'אכילה מודעת 🍽️ יושבים, מניחים את הטלפון, לועסים לאט ועוצרים באמצע לשאול: עדיין רעבים?'],
```
Note: `TEAM_SEEDED2` is already used, so these need a new flag (e.g. `TEAM_SEEDED3`) to be posted on existing servers.

## T18 (install experience)
- `public/install/{today,progress,workout,store}.webp`: 1080×1920 real-app screens, made by `node scripts/team-cards/install-shots.cjs` (starts the mock server + `vite preview`, so run `VITE_API_URL=http://localhost:8787 npx vite build` first). Map tiles are grey on the workout screen because the tiles need internet.
- `vite.config.ts`: manifest `screenshots` (4 entries, `form_factor: narrow`, Hebrew labels). Nothing else changed; `tsc` and build pass.
- Maskable icon checked: the glyph's farthest corner is about 178px from the centre, inside the 205px (80%) safe circle, so it survives a circular mask. No change needed. Note: the icon is green (#2f6f5e) while the team look is ink/lime; say if you want it restyled.
- `scripts/team-cards/recap-template.html`: weekly recap story, 1080×1920, `{{name}} {{range}} {{workouts}} {{dWorkouts}} {{full}} {{meals}} {{focus}}` placeholders documented in the file header (they match `WeekRecap`). `render-recap.cjs` renders it with sample values.
- Screenshots precache with the service worker (about 45 KB each).

## T32 (icons on buttons, never emoji)
Merged the release branch first. `tsc`, `vitest` (167), `i18n-keys --missing` (empty) and `npm run e2e` (18 pass, including axe in light and dark) all pass.
- New SVG icons in `src/ui/icons.ts` (same 24px stroke style): play, pause, watch, gift, mic, share, flag, block, heart, globe, pin, image, trophy, eye, flame, check, edit, refresh, swords, message, menu, target, bell, palette, bag, smile, sparkle, thumb, ring, hourglass, smoke, run, walk, hike, bike.
- Replaced emoji with icons on: workout buttons (start, pause, resume, watch, new), report/block (`confirmButton` now also accepts nodes), tracker chips, plan card, week lock buttons and lock cell, profile 2FA, admin refresh and jump chips, settings jump chips, duel buttons, mode toggle and prize badges, quest steps and claim button, smart chips (streak, smoke-free), feed (like, comments, share, meetup, composer buttons, visibility), share card buttons, shop (tabs, lock, popular, try, unlocks), stories (like, replies, views, composer templates, gallery), landing (menu, demo play/pause, hero chips), onboarding goal chips, workout type chips.
- English keys: renamed the emoji-prefixed keys in `src/i18n-en.ts` (e.g. "⚔️ מי מנצח" → "מי מנצח"). `<option>` text can't hold an SVG, so the visibility select now has plain text.
- CSS: `.btn svg` alignment rule, and the locked swatch/mascot badge uses a lock SVG mask instead of the 🔒 character.
- Left alone on purpose (content, not controls): mascot speech, toasts, feed/story/share-card content and achievement/badge emoji (they are drawn into shared images), sport/event-type emoji in event titles and selects (`EVENT_TYPES`), user-chosen tracker icons (`ICONS` picker), shop item previews, medals, chart marks, confetti, the `✓` and `⋯` text glyphs, and the CSS `.w-streak::after` flame badge.
- Not touched (frontend's files): `src/nudges.ts:72` has `💪` inside a nudge sentence (content). `src/ui/feedbackCard.ts` and `src/ui/surveyCard.ts` don't exist on this branch yet; please re-audit them after they merge.

Per the chief's later message, `src/ui/chatPanel.ts` is reverted to the release version (the chief replaces the 🎙 mic icon; the `mic` icon is already in icons.ts).

## T35 (landing motion)
Merged the release branch (resolved icons.ts/styles.css: kept the chief's `mic`/`send` icons and chat CSS, plus mine). In `src/ui/landingView.ts` (`landingMotion()`) and the end of `src/styles.css`:
- Scroll-reveal with IntersectionObserver for each section, staggered via `--rv-i` (steps, feature cards, level ladder, install columns, trust items, FAQ). Classes are removed after the entrance so hover transforms work.
- Aurora: three drifting gradient blobs behind the hero (`.hb-aurora`, transform only, paused when the hero is off screen, hidden in high-contrast).
- Gentle parallax on the hero phone (CSS `translate` driven by one passive, rAF-throttled scroll listener that removes itself when the landing is gone).
- Count-up (`countUp` from dom.ts) for the coin pill in the mock and the level numbers.
- Slow shimmer on the primary CTAs (hero, final, sticky), hover lift on cards (pointer devices only).
- Off under `prefers-reduced-motion` and `.a11y-motion`: `landingMotion` adds no class then, so the page is fully static; CSS guards cover a live toggle.
- Hero is never hidden; only opacity/transform animate. 390px and 1280px check: CLS about 0.0004, no page errors, no leftover hidden elements after scrolling, reduced-motion run has none of the classes. `tsc`, vitest 167, i18n, e2e (18 + 4) pass.
- No new strings, so no i18n changes. I did not touch mascot*.ts, peek.ts or chatPanel.ts.

## T45 (sellable: pricing, Pro look, fresh visuals)
Merged the release branch twice (6.17.1 last; conflicts in icons.ts, styles.css, i18n-en.ts resolved by keeping both sides, and the duplicate T35 CSS block removed).
1. **Pricing section** (`pricingSection()` in `src/ui/landingView.ts`), reworked after the chief's resume message: copy comes from `team/specs/pro-copy.md` (origin/team/content: "נסו 14 ימים בחינם", "אחרי 14 ימים: {price} לחודש. אפשר לבטל בכל עת.", "מה כלול ב-Pro", "להמשיך בחינם", "תשלום מאובטח דרך Paddle", the free-core line). `pro-landing-copy.md` does not exist on origin/team/growth, so it was not used. Perk lines follow the plan matrix in `team/specs/pro.md` and the backend limits (60 AI messages, unlimited trackers, advanced stats and monthly report, full GPS history and export, unlocked characters).
   - **Gating:** the section is built only when the public `siteConfig` call returns `config.proEnabled === true` and `config.prices`; otherwise (flag off, offline, no backend, or the field missing) nothing renders. Prices are never hard-coded: monthly, yearly and founding come from the server, the founding ribbon appears only while `prices.founding` is non-null, and the yearly line shows the monthly equivalent and the saving.
   - **Server side (done by me at the chief's request):** `publicSiteConfig()` in apps-script/server.js now returns `proEnabled` (PRO_ENABLED === '1') and, only when on, `prices {monthly, yearly, founding|null, foundingLeft, currency}`; mirrored in Supabase (`publicProConfig` in `_shared/logic.ts`, `publicPro()` in `_shared/billing.ts`, merged in `api/index.ts` siteConfig). Tests: `tests/subscriptions.test.ts` (off / on / founding sold out), `tests/supabase-subscriptions.test.ts` (parity), and the exact-match siteConfig expectation in `tests/backend.test.ts` now includes `proEnabled: false`. The client keeps `FALLBACK_PRICES` only for a server that says Pro is on but sends no prices.
   - **Copy conflict to settle:** the content copy says the price is charged after the 14-day trial, while `team/specs/pro.md` says the trial needs no card. I used the content copy; the CTA only goes to sign-up (checkout is frontend T41/T42).
   - Verified at 390px with a stubbed `siteConfig` (off: hidden; on: both cards with founding ribbon; sold out: ribbon hidden). T35 reveal/shimmer/hover apply to the late-inserted section.
2. **Pro visual language** (end of `src/styles.css`, plus `crown` icon in icons.ts) for frontend T42:
   - Tokens: `--pro` gold fill, `--pro-2` light, `--pro-3` deep, `--pro-ink` text on gold, `--pro-text` gold text (dark-mode aware), `--pro-soft` tint, `--pro-line` border, `--pro-grad`, `--pro-glow`. Gold is only for Pro.
   - Components: `.pro-badge` (+ `.sm`; markup: `<span class="pro-badge">` crown icon + "Pro"), `.btn.pro-btn` (one per screen, the upgrade action), `.card.pro-card` and `.pro-ribbon`, `.pro-locked` (+ `.pro-lock-icon`, `.pro-text`) for locked features, and the unlock sheet: `openSheet(...)` body made of `.unlock-hero` (`.unlock-crown` icon tile, h3, p), `.unlock-perks` (li with check icon), `.unlock-price`, `.unlock-cta` (a `.btn.pro-btn` plus a `.link-btn` "not now"), with the sheet itself getting class `unlock-sheet` (gold top edge, tint). High-contrast mode and `.a11y-motion` are handled.
3. **Fresh visuals:** `scripts/team-cards/install-shots.cjs` now also captures a chat screen (the assistant marking a meal, the lion avatar and the floating lion are visible) and regenerates both `public/install/*` (now 5, manifest lists them) and `public/shots/*` (landing peek) from the current app. `scripts/team-cards/og.cjs` renders the new `public/og.jpg` from those screenshots. Run order: build with `VITE_API_URL=http://localhost:8787`, `install-shots.cjs`, `og.cjs`.
Checks: `tsc`, vitest (226), i18n, e2e (4 + 7 + 18) pass; 390px and 1280px pricing checked (light and dark), no horizontal scroll, no page errors. Did not touch mascot code.

## T61 (polish: Today, table, workout summary, Me)
Merged release 6.30.1 first and removed the unused `publicProConfig` from `_shared/logic.ts` (the chief kept backend's version). Compared the new screens at 390px in light and dark against `team/screens/` and `team/screens/pro/`. CSS only, appended to `src/styles.css` under "T61 polish":
- Today: the sport tile was the 4th tile of a 3-column grid and sat half-width with a gap; it now spans the full row.
- Disabled primary buttons (e.g. "עוד 3 ל-100 מטבעות"): were the accent at 50% opacity (white-on-grey in light, washed lime in dark); now a dashed neutral surface with muted text, legible in both themes.
- Workout summary: the date line under the title had a full paragraph margin on top of the card gap; now tight under the title.
- Checked and left as is: the weekly table (spacing, header, selected-day state, dashed empty cells), Me (grouped menu sections, chevrons, logout colour), dark-mode contrast of tiles, rows and the Pro trial banner.
- Not touched: plan.ts, proView, settingsView, landingView FAQ.
- Possible follow-up for frontend (not CSS): the floating lion button covers the first table column edge on 390px while scrolling.
Checks: `tsc`, vitest (305), i18n, e2e (all suites) pass.

## Dev round: progress photos, measurements, "my year" (base 6.48.0)
- Progress now has tabs (statistics, photos, measurements, my year) inside `renderStats` (`src/ui/statsView.ts`); the Me tab has "המסע שלי" and (from December or for an admin) "השנה שלי" rows (`profileView.ts`, via `openProgressTab`).
- Photos: `src/progressPhotos.ts` + `src/ui/progressPhotos.ts`. Device only (IndexedDB through db.ts, never in docs, sync or export), camera or gallery, resized to 1080px, dated, side-by-side compare with a slider, delete any. The screen says it is private.
- Measurements: `src/measurements.ts` + `src/ui/measurementsView.ts`. Synced docs `measure:<date>` (waist, belly, chest, hips, arm, optional body fat %), chart per measure and change from the first entry.
- My year: `src/wrapped.ts` (pure) + `src/ui/wrapped.ts`. Cards only from real data (workouts and full days, longest streak, weight change only if the user opts in, most common lift and PR, coins and level), each with "share as story" (achievement story). Opens in December; admins can preview any time.
- Konjo look: ink cards, lime numbers, rings, level badge. CSS and English strings are at the end of `styles.css` / `i18n-en.ts`.
- Tests: `tests/measurements.test.ts`, `tests/progressPhotos.test.ts`, `tests/wrapped.test.ts`, and `tests/e2e/progress.e2e.mjs` (added to the list in `tests/e2e/run.mjs`; axe on all tabs at 390 and 1280, Hebrew and English, light and dark; also checks that photos are never sent anywhere).
- Note for the chief: in `main.ts` the Progress page puts the bento/gym/run cards above the stats block, so the tab bar sits below them. A one-line move of the stats container to the top would make the tabs the first thing on the page; I did not touch main.ts.

## Round 3 (tours, empty states, design pass; base 3dfa11a)
- Tours (`src/ui/tour.ts`): new first-time tours (2-3 steps) for plans (`.plan-*`), gym with the interval timer (`.gym-home`, `.gym-tool`; the timer itself is a sheet, so the tour points at its button), progress photos / measurements / my year (one per Progress tab, `setTourContext` from statsView), kudos (on the share page, `.friends-card`) and accountability partner (on Today, `.partner-card`). They never start over the terms screen, any open dialog or sheet (`.backdrop`, `.consent-gate`, `[aria-modal]`) or another tour, only for visible elements, and a new "דלג על הכל" link stops all tours for that user (Settings can reset them). Several tours can follow each other on one page (Today then partner).
- Empty states with one clear button: photos ("לצלם את התמונה הראשונה"), measurements ("למדוד עכשיו"), my year ("לסמן את היום"), Me (a "complete your profile" card when height, birth date and goal weight are all empty), and Progress (icon instead of emoji).
- Design pass at 390 and 1280, light and dark, on the round-2 screens (Today, gym, food, plans, report, share, Me, rewards, Pro, the Progress tabs): spacing, buttons and cards were consistent; floating buttons clear the end of every page. Added only the empty-state styles at the end of `styles.css`.
- Left for the client team (not my files): `kudosSheet.ts` and `partnerCard.ts` still use emoji on buttons (🎁, 👋), against the icons-not-emoji rule.
- Checks: tsc, vitest (397), i18n `[]`, e2e all suites (new spec checks the tour per tab, skip-all, axe at 390/1280, he/en, light/dark).

## In progress
Nothing.

## Requests to other agents
- chief: wire the texts above into server.js (new seed flag).

## Notes for the chief
Tips are general, non-medical wellness hints.
