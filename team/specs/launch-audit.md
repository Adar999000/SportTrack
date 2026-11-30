# Launch-readiness audit (new stranger, mock backend)

Author: pm. Date: 2026-11-30. Build: release branch at 6.16.0 (merged into `team/pm` first).

## How this was done
Built the app against the mock backend (`scripts/mock-server.mjs`, real `apps-script/server.js`), ran it in headless Chromium at 390×844 (phone, Hebrew), and walked as a brand-new user: landing → sign-up (short password, missing consent, success) → onboarding → welcome + tour → Today (marks, quest) → community feed → store/rewards → settings → invite → profile. Screenshots and the text of every screen were read. Also grepped the code for Pro/pricing.

**Not covered (say so plainly):** the Pro page (does not exist yet), the day-3 and day-7 survey (needs a 3-day-old account with 2 active days; only its unit test exists, `tests/survey.test.ts`), the Progress tab, real e-mail codes, GPS recording, Strava/Spotify.

## Re-check on release 6.17.1 (after merging the release branch)
Release 6.17.0/6.17.1 added the subscription **server** (off by default) and its Supabase mirror. On the client nothing a stranger can see has changed: still no price, Pro page or trial button in `src`, the landing FAQ at `landingView.ts:236` still says "אין מנוי ואין תשלום", and `settingsView.ts:227` still says data is stored only on this device. All findings A1–A14 and tickets T51–T60 stand unchanged (T51–T60 are still `todo`). The server work lowers the risk of T41/T42/T44, but the stranger-can-pay gate (T51) and the claim fixes (T52, T56) are still needed.

## The question: "would a stranger pay ₪19.90?"
**Today: no, because they cannot.** There is no price, no Pro page, no trial button, no checkout, no plan state anywhere in the app. The landing FAQ still says the opposite (A1). Everything below is ranked by how much it affects that decision: **Blocker** (cannot pay), **High** (stranger would hesitate or distrust), **Medium** (friction before they ever see value), **Low** (polish).

## Findings (ranked)

### Blockers
**A1. No Pro product exists, and the landing page contradicts it.**
- `grep` for `19.90` / `משמעת פרו` in `src`, `docs`, `apps-script`: nothing. `#pro` and `#plans` silently fall back to the Today screen. All Pro tickets (T41–T50) are `todo`.
- `src/ui/landingView.ts:236` FAQ: "חינם. אין מנוי ואין תשלום בכסף בתוך האפליקציה." Launching Pro without changing this is a false statement on the page where people decide to pay.
- Hero checks say "✓ חינם". Fine today, misleading once Pro exists unless qualified.
- Why it matters: this is the whole question. Everything else only matters once a stranger can reach a price.
- Fix: T41–T44 are the chain (entitlements → limits → Pro page → payment). New: T51 makes "a stranger can pay in the sandbox" an automated gate, T56 fixes the landing claims.

**A2. Subscription terms and billing paths are absent.**
- `src/ui/legalPages.ts` (terms/privacy) has no subscription, renewal, cancellation or refund text; there is no "my plan", cancel, or invoice screen.
- Why: Israeli distance-sale rules and basic trust both need the cancel path visible *before* paying (spec `pro.md` §5, §7).
- Fix: T49 (content, draft for counsel) + T43/T44. Covered by existing tickets; no new ticket.

### High
**A3. The app tells signed-in users their data lives only on their device.**
- `src/ui/settingsView.ts:225-227`: "הנתונים נשמרים רק במכשיר הזה" is shown to every signed-in user, but their data is synced to the server (the quest, community and sync all depend on it).
- Why: a payer asks "is my data safe, where is it?" The two statements on the same product disagree.
- Fix: T52 (accurate text and a small "where is my data" card), T53 (wording).

**A4. The privacy answer a stranger gets is "a Google Sheet owned by the app admin".**
- Landing FAQ ("הנתונים נשמרים בגיליון Google פרטי של מנהל האפליקציה") and earlier sign-up copy. It is honest, and it is a poor basis for asking for money. Supabase (T3) is the structural fix; until then the wording must be as clear and reassuring as the truth allows.
- Fix: T53.

**A5. Account deletion and export exist but are not proven end to end, and Pro adds a subscription to cancel.**
- `deleteAccount` exists (`server.js:77`, UI `profileView.ts:225`), export exists in Settings. Nothing checks that deleting a paying account cancels renewal (spec `pro.md` §7.4).
- Fix: T54.

**A6. Launch-day e-mail capacity.**
- Codes for verification, password reset and 2FA go through `safeMail` (`server.js`, 9 call sites). A free Gmail-backed Apps Script account sends about 100 mails a day with a 20-mail reserve. Each new user who wants to post needs a code; a modest launch day exhausts it, and then verification (and with it community) silently stops working.
- Fix: T60.

**A7. A stranger who signs up in the evening is told to eat breakfast.**
- Walked at 22:xx: greeting "לילה טוב, דנה" and "הבא בתור: ארוחת בוקר". `nextTask()` in `src/ui/weekView.ts` always treats breakfast as due when empty. Most strangers sign up in the evening, so their very first Today screen looks confused.
- Fix: T55.

### Medium
**A8. Pro has no hook inside the product.** A new user at level 1 sees a store where everything is locked and "חסרים 50" at 0 coins, a perfect place for "Pro unlocks all" but there is nothing yet (depends on T41/T45). The coin economy is also explained with admin jargon: rewards screen "ההיסטוריה שלך מלפני ההצטרפות נספרת כבונוס פתיחה מוגבל (עד 500). מנהל האפליקציה יכול לאשר ספירה מלאה" is shown to people with no history. → T58.

**A9. The "אני" tab is an 11-row flat list.** Community, store, training plans, music, goals, AI, bug report, about, invite, accessibility and settings are one scroll, and the tab name does not say any of that. Where a "משמעת פרו / התוכנית שלי" row would live is undecided. → T57.

**A10. Three overlays stack before the first mark.** Onboarding (2 questions + optional weight + "דלג") is now light and good. Then a 2-slide welcome dims Today, then a 3-step spotlight tour. A user who skips each needs 3 taps just to start. Welcome and tour could be one. (`src/ui/tour.ts`.) → covered by the earlier T12 follow-up if it is not already done; note for frontend, no new ticket.

**A11. First screen credibility on a phone.** At 390 px the floating accessibility button and the "ליגת זהב · מקום 2" chip overlap the demo tiles in the landing hero (`landingView.ts` hero visual). The rest of the landing is long (≈7,800 px, 8 sections) with no price, no Pro, no "who is this for" beyond the hero. → T56.

**A12. Community first view is a chore plus an empty stories bar.** Feed opens with the verify-email card above the content and an empty "שלך / גלריה" stories row. Better than the old dead end (T9 landed), but the first thing a stranger sees in the community is a task.

**A13. Official posts look like live activity.** In the mock all team posts are stamped "לפני 1–3 דק'" for a brand-new account because they are seeded at start. In production check the real timestamps; if the posts were all created in one sitting, relative times will mislead (decisions.md: "no fake activity"). Not ticketed; chief to check production data.

**A14. Day-3 survey and the whole day-3/7/14 timeline have never been walked end to end.** Only unit tests. → T59.

### Low
- Settings: "1 שבועות שמורים" (plural agreement), version number and 14 toggles on the first Settings screen.
- Invite page: "הצטרפו עם הקוד שלך: 0 · קיבלת מטבעות על 0 מתוך 5" is hard to parse.
- Product names in Latin letters inside Hebrew rows (WhatsApp, Telegram, X) are fine but not in the English UI audit.
- No "support response time" promise next to "מצאתי באג / יש לי רעיון".

## What works (keep)
- Sign-up: 4 fields, invite collapsed, show/hide password, short-password and consent errors inline (`authView.ts`).
- Onboarding: gender, goals, optional current weight, "דלג"; no name asked twice.
- Today: three tiles plus sport and a GPS button, with the quest below it, not above; quest steps tappable.
- Verify-email card inline in the feed; official labeled team posts exist so the feed is never blank.
- Account export and delete exist; accessibility button and RTL layout are solid.

## Top 10 tickets (T51–T60)
Added to `team/backlog.md`. Order = impact on "would a stranger pay".

| # | Ticket | Owner | Fixes |
|---|---|---|---|
| 1 | T51 "Stranger can pay" e2e gate in sandbox | qa | A1, A2 |
| 2 | T52 Accurate data-location text and "where is my data" card | frontend | A3 |
| 3 | T53 Privacy and data-safety wording for payers | content | A3, A4 |
| 4 | T54 Delete/export/cancel verified end to end | backend | A5 |
| 5 | T55 Today evening logic (no breakfast prompt at night) | frontend | A7 |
| 6 | T56 Landing: fix "no subscription" FAQ and hero claims, remove overlaps, Pro section behind a flag | frontend | A1, A11 |
| 7 | T57 "אני" tab grouping with a "התוכנית שלי" row first | frontend | A9 |
| 8 | T58 Store first-run simplification and Pro hook | frontend | A8 |
| 9 | T59 Day-3/7/14 timeline fixtures and a 390×844 screenshot pack | qa | A14, A11 |
| 10 | T60 E-mail code capacity and admin warning | backend | A6 |
