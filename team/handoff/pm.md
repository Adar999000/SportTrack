# Handoff: pm

## Done
- T1: new-user review (`team/specs/new-user-review.md`) and backlog T8–T17. Merged by the chief.
- T19: `team/specs/beta-metrics.md` (funnel, event gaps, admin Funnel card spec, targets for the first 20 users); backlog T19–T24 added. Docs only.

- T25: `team/specs/beta-feedback.md` (day-3/day-7 micro-survey, weekly review ritual); backlog T25–T30 added. Docs only.

- T40: `team/specs/pro.md` (Pro matrix refined, entitlement contract, grandfathering, conversion moments M1–M8, KPIs, payments/legal items, launch checklist); backlog T40–T50 added. Docs only.

- Launch audit: `team/specs/launch-audit.md` (walked the app as a new user in the mock at 390×844; 14 findings ranked by "would a stranger pay ₪19.90"); top 10 as T51–T60 in the backlog. Docs only.

- BIZ1 (rewritten for the CEO): one-page plain-Hebrew summary on top (one sentence, monthly cost, income scenarios, break-even, 3-month actions, 5 decisions with recommendations), details below; updated for 6.35.0 food-photo AI (3/day free, 30 Pro, about 1 cent each).
- BIZ1 (first version): `team/specs/business-plan.md` (Hebrew, for the CEO): revenue model, costs at 100/1,000/10,000, 3 scenarios, break-even, 12-month plan, risks, weekly KPIs, top-5 CEO decisions; model in `team/specs/business-plan-model.py`.

## In progress
- Nothing.

## Requests to other agents
- content: T53 (data-safety wording).
- frontend: T52, T55, T56, T57, T58 (launch audit), T43, T45, T46 (Pro), T27, T28 (survey), T20 (client events, use `questStatus`), T23 (Funnel card), plus T8–T12, T14.
- backend: T54, T60 (launch audit), T41, T42, T44, T47 (Pro), T26 (survey server), T21 (anonymous landing counters), T22 (`adminFunnel`), T13.
- qa: T51, T59 (launch audit), T48, T29, T24, T17.

## Notes for the chief
- BIZ1 rewrite: with food-photo AI at about 1 cent and free users analysing 8 meals a month (assumption), AI becomes the main cost: about 185 NIS/month at 1,000 registered and 1,850 at 10,000. Base-case break-even moves from about 1,350 to about 5,400 registered (about 2,000 if a photo costs 0.3 cent or the free allowance halves). My token arithmetic suggests below 1 cent per photo; real spend in the admin screen should decide. Recommended: raise MONTHLY_AI_BUDGET now (default $5 is used up near 100 users) and lower the free photo allowance until measured.
- BIZ1: all numbers are estimates and are marked so; no market data. Findings worth your attention: (1) at 10,000 registered the base case profits only about ₪2,000/month and ₪10,000/month needs about 870 payers (~32,000 registered); (2) `DEFAULT_AI_BUDGET` is $5/month, which the assistant would exhaust at about 1,000 registered; (3) the food-photo AI is not in the 6.32.0 code I read, so its cost is an assumption; (4) diamond packs have no prices in code, so they are excluded from break-even; (5) competitor analysis was not done (decision 5 in the plan).
- Launch audit headline: a stranger cannot pay yet (no price, no Pro page, no checkout; T41–T50 are all todo) and the landing FAQ at `landingView.ts:236` still says "אין מנוי ואין תשלום". Settings tells signed-in users their data is stored "only on this device", which is wrong. Both need fixing before Pro goes live (T56, T52).
- Not walked: Pro page (absent), day-3 survey live (needs 3-day-old account; T59), Progress tab, real e-mail codes, GPS. Official team posts show "1–3 min ago" in the mock; please check real timestamps in production (A13).
- T40 collisions I resolved by default (spec §1): (1) existing users currently have 20 AI messages/day, so "free = 5/day" would take something away; I made accounts created before launch `legacy` and keep 20/day, trackers and items forever, with the 30 days of Pro as an extra gift; new accounts get 5. (2) Free users with more than 2 trackers keep them. (3) Founding price counts the first 100 paid subscribers, not trials.
- Blockers outside code: payment provider/merchant account, tax invoices, and legal review of terms, cancellation and refund wording (spec §7). Nothing should be chargeable before those exist; T44 is flag-gated.
- `CHAT_GLOBAL_DAILY_LIMIT` is 150/day for everybody today; Pro at 60/day per user needs it per tier or higher, and the AI cost per message must be checked against the ₪19.90 / ₪9.90 prices.
- T25 decisions I made by default (change if you disagree): answers are linked to the user id and visible to the admin only; no email per answer (mail quota); reply thread only if the user ticks "contact me"; survey offered only to users active on 2+ days; no coins for answering (avoids biased scores). Spec section 3 lists the two open questions.
- Correction to T13: the server already has a `questStatus` action (`server.js:1295`) returning `paid` and `open`, but the client quest card ignores it and uses `localStorage`. I changed T13 to the rule change only and moved the client switch to T20.
- Landing visits and sign-up attempts are not measurable today because `track()` needs a signed-in user. T21 proposes a counter with no user id, no IP, no cookie; this is a privacy decision for you (spec section 5).
- Day-3 / day-7 return is computed from Analytics presence (no login history exists). First-mark time is approximated by `Weeks.updated`.
- T22 needs a way to flag admin/test accounts so they don't skew the 20-user cohort; I left the mechanism to backend.
- Merged `claude/personal-discipline-pwa-13qhdk` into `team/pm` first (no conflicts).
