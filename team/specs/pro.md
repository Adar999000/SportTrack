# משמעת פרו: the Pro package (T40)

Author: pm. The plan matrix below is the CEO/chief decision; this spec refines it (rules, entitlements, conversion moments, KPIs, launch checklist) and flags the few places where two decisions collide. Builders can start from §1–§3 now.

## 0. Facts from the code that shape this
- AI chat limit today: `CHAT_DAILY_LIMIT` default **20/day** + level bonus (`perksFor(level).chatBonus`, up to +50) + 10-message packs bought with coins (`chat()` and `COSTS.chat10` in `apps-script/server.js:1666`, `:873`). Global cap 150/day for everyone (`CHAT_GLOBAL_DAILY_LIMIT`).
- Mascots, skins, frames, effects, backgrounds and colors are sold for coins (`CATALOG`, `server.js:876`). Custom trackers are unlimited today (`src/trackers.ts`).
- No payment, plan or entitlement concept exists anywhere yet. The user's `extra` JSON (`server.js:445`) is the natural home for plan data; coins stay a game currency with no cash value (`docs/help.md:46`), and **Pro must never be purchasable with coins or convertible to cash.**
- The app is a PWA served from a web page, so billing is web checkout, not an app store.

## 1. Plans (final matrix)

| | Free | משמעת פרו |
|---|---|---|
| Tracking table, Today, first-week quest | Full | Full |
| Community, stories, leagues, challenges | Full | Full |
| Basic stats (weight chart, % meals, workouts/week, streaks) | Yes | Yes |
| AI assistant | **5 messages/day** | **60 messages/day** + weekly AI plan |
| Custom trackers | **2** | Unlimited |
| Advanced stats (quarterly trend, per-meal/day-of-week breakdowns, compare periods) + monthly report (PDF/share) | No | Yes |
| GPS workout history and export (GPX/CSV) | Last 5 workouts viewable; no export | Full history and export |
| Mascots and auras | Free ones | **All unlocked** while Pro |
| Pro badge | No | Yes (profile and posts) |
| Support | Normal queue | Priority (marked in the admin inbox, answered first) |
| Price | ₪0 | **₪19.90/month or ₪149/year**; 14-day trial, no card; **founding ₪9.90/month for the first 100 subscribers, locked for life** |

Rules for the matrix:
- Prices are shown **VAT included**, in ₪, with the yearly price also shown as "₪12.42/month" (149 ÷ 12) and the saving vs monthly (₪89.80, about 38%).
- The free plan keeps everything that makes the habit loop work. Nothing the loop depends on moves to Pro. Pro sells depth, convenience and extras.
- Pro-unlocked cosmetics are *loaned*: when Pro ends they revert to the user's equipped free item; anything bought with coins stays forever.
- Coins and Pro are independent. Pro gives no coins, coins buy no Pro. Pro users still earn coins and can still buy items.
- "Weekly AI plan" = once a week the assistant proposes next week's targets from the user's own data (a message in the chat plus a card on Today, dismissible). Counts as one AI message.

### Collisions between decisions (default chosen, change if you disagree)
1. **"Existing users keep everything" vs "Free = 5 AI messages/day".** Today every user has 20/day. Cutting them to 5 would take something away. **Default:** accounts created **before the launch date** are flagged `legacy` and keep their current base limit (20/day plus earned bonuses) and every tracker/item they have **forever**; the 30 days of Pro are an extra gift on top. New accounts get the new free limits. (If the cost of AI forces it, the chief can later lower the legacy base with 30 days' notice; not at launch.)
2. **Trackers over the limit.** A free user who already has more than 2 trackers keeps and can use them all; they just cannot create a new one until under 2 (or Pro). Nothing is hidden or deleted.
3. **Founding price needs a counter.** "First 100 subscribers" = the first 100 *paid* conversions (not trials), counted server-side with an atomic lock; the locked price is stored on the user and never changes while the subscription stays active. If it lapses for more than 60 days, the founding rate is lost (stated in the terms).

## 2. Entitlement model (builders: this is the contract)

User plan record, stored in the user's `extra.plan` (server only; the client gets a read-only copy on the `User` object):
```
plan: {
  tier: 'free' | 'pro',
  state: 'none' | 'trial' | 'active' | 'grace' | 'canceled' | 'expired',
  trialEndsAt, currentPeriodEnd, interval: 'month'|'year',
  founding: boolean, priceIls: number,
  legacy: boolean,            // created before launch
  grantEndsAt                // the 30-day grandfather gift
}
```
- **Pro is active** when `state` is `trial`, `active`, `grace` (3 days after a failed renewal), or `canceled` while `now < currentPeriodEnd`, or `now < grantEndsAt`.
- One server helper `isPro(user)` is the only place that decides it; every enforcement point and the client UI use its result. The client never decides on its own.
- **Enforcement points (server side, never only in the UI):**
  - `chat()` daily limit: base 5 (60 for Pro; legacy users keep 20 on free), plus earned level bonus (kept for everyone). Message shown at the limit offers: wait until tomorrow, buy 10 more with coins (existing), or Pro.
  - Tracker creation: reject create when free and `count >= 2` (existing trackers untouched).
  - Cosmetic equip: reject equipping a Pro-only mascot/aura when not Pro and not owned.
  - Advanced stats, monthly report, GPS export and history beyond 5: gated by `isPro`.
  - Priority flag on new support messages from Pro users (`Messages` gets a `priority` marker; the admin inbox sorts those first).
- **Trial:** one per account, started by a button (no card, no email). It cannot be restarted; deleting and re-registering with the same email is blocked by the existing unique email rule. Ends on its own with no charge (there is no card). A reminder at day 12 and a short summary at day 14.
- **Webhooks from the payment provider** (backend) set `active` / `grace` / `canceled`; all transitions are idempotent and logged in the existing audit sheet.
- **Analytics events** (names exact, see §6): `pro:view`, `pro:prompt:<moment>`, `pro:trial-start`, `pro:checkout-start`, `pro:paid`, `pro:cancel`, `pro:prompt-dismiss`.

## 3. Grandfathering (existing users)
- On launch every existing account gets `legacy: true` and `grantEndsAt = launch + 30 days` (Pro features on, "Pro" badge shown with an "מתנה" label), plus the one-time trial is **not** consumed by the grant (they can still start the 14-day trial after, so effectively up to 44 days).
- Announced once by an in-app message and one admin post (team post, labeled official), never by email blast.
- Day 23 and day 29 of the grant: one soft reminder each ("המתנה מסתיימת בעוד X ימים, מה שיצרתם נשאר שלכם"), dismissible, then nothing.
- After the grant: legacy users keep their current AI base limit, all trackers, all owned items and all history; only the Pro-only extras stop (advanced stats, report, export, unlocked-but-not-owned cosmetics, 60/day, weekly plan).

## 4. Conversion moments (where, when, how often)

Principle: ask only when the user has just hit a real limit or just got value, never in the first 3 days, never during a workout recording, a post, or a dialog.

| # | Moment | Where | Prompt | Frequency cap |
|---|---|---|---|---|
| M1 | Day 4+, after the first-week quest is claimed or expired | Today, one card | "מנסים פרו 14 יום בחינם. בלי כרטיס אשראי." with 3 bullet benefits | Once; if dismissed, once more after 14 days; never again unless the user opens the Pro page |
| M2 | AI daily limit reached | In the chat panel, in place of the error | "הגעת ל-5 הודעות היום. פרו נותן 60, או אפשר לקנות 10 במטבעות או לחכות למחר" | Every time they hit it (it is a real limit and the other two options are listed first-class); no popup, only inline |
| M3 | Creating the 3rd custom tracker | Inline in the new-tracker sheet | "במסלול החינמי יש 2 מעקבים. פרו: ללא הגבלה" with "לא תודה" | Each time it is attempted |
| M4 | After 4+ weeks of data (or month end) | Progress tab: a locked preview of the monthly report with a sample the user can open | "הדוח החודשי שלכם מוכן: מתנה בפרו" | Max once per month, dismissible |
| M5 | Recording or opening a GPS workout beyond the 5th, or tapping Export | Workout history | Inline lock with one line | Each time (it is a tap on a locked item) |
| M6 | Equipping a Pro-only mascot or aura in the store | Store | Item shows a Pro badge; tap opens the Pro page, not a popup | Each time |
| M7 | Settings → "משמעת פרו" page | Reachable from Me and Settings always | Full matrix, price, trial button, FAQ | Always available |
| M8 | Trial day 12 and day 14 | Today card | Day 12: "נשארו יומיים"; day 14: summary of what they used and the choice | Once each |

Hard limits across all prompts: **at most one proactive upgrade card (M1, M4, M8) per 7 days**; none when the user dismissed one in the last 7 days; none for users who have reported a bug or sent a support message in the last 48 hours; never a countdown timer or a "last chance" wording; never on the landing before sign-up beyond the pricing section.

## 5. No dark patterns (binding checklist)
- No card is needed for the trial and no auto-charge after it. To pay is a deliberate second step.
- Prices, VAT, billing interval and renewal date are shown before the pay button; the yearly plan is never pre-selected over monthly without being labeled.
- **Cancel in the same place as subscribe**: Settings → "משמעת פרו" → "ביטול מנוי", two taps, no "are you sure" loops, no phone call, no email requirement. After cancel, Pro runs to the end of the paid period.
- A renewal reminder 7 days before a yearly renewal and 3 days before a monthly one, by in-app message and email (critical-mail lane).
- No fake scarcity: the founding offer shows the real remaining number ("נשארו N מתוך 100"), from the server, and disappears when it reaches 0.
- Dismissing a prompt is one tap and is remembered. No guilt wording ("לא רוצה להצליח?").
- The free plan never degrades after sign-up for existing users (§1 collisions, §3).
- Pro features are described accurately: no promise of medical or weight-loss results.

## 6. KPIs

All computed server-side from `Users.extra.plan` + Analytics, shown as a "Pro" card on the admin screen (next to the Funnel card from T22–T23). Counts first, percentages with a "too few" note under 5 in the denominator.

| KPI | Definition | Early target (first 100 active users) |
|---|---|---|
| Pro page view rate | Users with `pro:view` ÷ active users (30 d) | 40% |
| **Trial start rate** | Trials started ÷ users who saw any prompt or the Pro page | 15% (sees) / 8% of all active |
| **Trial → paid** | Paid within 3 days after trial end ÷ trials ended | 12% (floor 6%) |
| Prompt-to-trial by moment | `pro:trial-start` attributed to M1–M8 (last prompt before start) | find the best 2 moments, remove the worst |
| Paid conversion (all active) | Paying ÷ active users | 3% |
| Founding slots used | Founding subscribers ÷ 100 | track weekly |
| ARPU / MRR | Sum of monthly-equivalent prices of active paid users | report weekly |
| **Churn** | Paying users at month start who are not paying at month end ÷ paying at month start | monthly under 8%; yearly renewal rate above 60% |
| Cancel reason | Optional one-tap reason at cancel (price, not using, missing feature, other) | read weekly, never required |
| Prompt dismiss rate | `pro:prompt-dismiss` ÷ prompts shown | keep under 70%; above that, reduce frequency |
| Guardrails | Support messages mentioning billing; complaints; refund requests | zero refund disputes lost; all billing messages answered in 24 h |

Weekly review addition (`beta-feedback.md` §2): read the Pro card right after the Funnel card; if trial→paid is under the floor for 2 weeks, change the offer or the moment, not the free plan.

## 7. Payments, legal and operations (open items for the chief/CEO, each with a default)
1. **Payment provider** (Israeli cards, ₪, recurring, invoices, webhooks, hosted checkout so no card data touches our server). Default: a hosted-checkout provider with recurring billing and automatic invoices/receipts. Needs the CEO's business registration and a merchant account; **none of that exists in code and nothing is chargeable until it does.** Apps Script must only verify provider webhooks and never see card details.
2. **Invoices:** every payment produces a tax invoice/receipt (חשבונית מס/קבלה) through the provider or an invoicing service; the accountant needs a monthly export. Default: provider-issued.
3. **Legal pages:** update Terms and Privacy for subscriptions (price, renewal, cancellation, refund, founding-rate rules, trial), and the in-app consent line; keep the age rule (16+). Consumer-law cancellation and refund wording for distance sales in Israel needs a lawyer's review before launch. Default: monthly cancel anytime without partial refund, yearly refundable within 14 days of purchase if unused, as a policy to be confirmed by counsel.
4. **Data:** plan state lives only in the user's record; no card data stored; billing e-mail is the account e-mail. The export of user data includes plan history; account deletion cancels the subscription first.
5. **Scale:** the AI cost per Pro user (60/day) must be below the monthly price: the chief should confirm cost per message with the real provider before launch (global cap `CHAT_GLOBAL_DAILY_LIMIT` is 150/day total, so it **must be raised or made per-tier** or Pro users will be starved).

## 8. Launch checklist

**Before any real payment (blocking)**
- [ ] Payment provider account approved; sandbox flow tested end to end (start, renew, fail, cancel, refund) with webhooks verified by signature.
- [ ] `isPro` and every enforcement point implemented server side with tests; free users cannot reach Pro features by editing the client.
- [ ] Legacy grandfathering run on a copy of the data first; nobody loses a tracker, item, or limit; the 30-day grant dates are correct.
- [ ] `CHAT_GLOBAL_DAILY_LIMIT` raised/per-tier, AI cost per Pro user checked against ₪19.90 and ₪9.90.
- [ ] Terms, Privacy, cancellation and refund text approved by counsel; invoice flow produces valid documents; VAT included on all displayed prices.
- [ ] Cancel flow works in two taps and ends Pro at period end.
- [ ] Founding counter atomic, shows the real number, closes at 100.

**Quality**
- [ ] e2e: trial start/end, upgrade, cancel, grace, legacy user after grant, free limits at 5 AI messages, 2 trackers, Pro cosmetic revert (QA).
- [ ] Accessibility: pricing page and prompts keyboard/screen-reader usable, no color-only cues; every new string has English and feminine forms.
- [ ] Offline: Pro state cached so a paying user is not downgraded when offline; limits re-checked when online.

**Go-live**
- [ ] Soft launch to the beta users only (founding price) for 1 week; read the Pro card daily; fix before widening.
- [ ] Admin Pro card live; weekly review updated; support macro for billing questions; priority flag working.
- [ ] One in-app announcement and one official team post; landing "Pro" section and pricing (growth); help page on Pro and cancellation (content).
- [ ] Rollback plan: a server flag `PRO_ENABLED=false` hides all prompts and treats everyone as on the current free limits without losing plan data.

**After launch (first 4 weeks)**
- [ ] Review KPIs weekly; move/remove the worst conversion moment; test yearly vs monthly default only with the user's consent; no price change for founding subscribers.

## 9. Backlog items created
See `team/backlog.md` (T41–T50). Order for building: T41 and T42 first (entitlements and limits, the contract everything else reads), then T43–T46 in parallel, QA and growth/content alongside.
