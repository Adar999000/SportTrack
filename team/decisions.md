# Decisions

- 2026-11-27 Backend stays on Google Apps Script for the beta; Supabase migration is prepared now and switched on before a wide launch (docs/SCALING.md).
- 2026-11-27 No fake users or fake activity, ever. Team posts are official and labeled.
- 2026-11-27 Hebrew first, RTL, WCAG AA, offline-first. Every UI string translated; feminine/masculine wording through `src/i18n-fem.ts` and "/" forms.
- 2026-11-27 Only the chief merges into the release branch and publishes.

## 2026-12-08 · Kudos ("פירגון") economy (CEO decision, replaces the VP draft)
- Kudos are real coins. Every user gets a monthly kudos allowance of 100 coins to give to friends. It renews on the 1st and does not accumulate (unused allowance is lost).
- A user can give up to 100 coins a month in total, to one friend or split between several (any amount from 1 to what is left).
- The receiver gets the coins into their normal balance (spendable in the store). The sender's own balance is never touched: kudos come only from the allowance.
- Coins still cannot be bought with money, and a user cannot transfer their own earned coins.
- Anti-abuse defaults (VP): only between friends; sender with a verified e-mail and an account at least 3 days old; kudos coins do not count toward the level (level = real activity only); ledger entry per gift; the admin sees kudos totals.
- Build after the current round (backend: allowance + ledger + limits; frontend: "פרגן" button on friends/posts/profile with an amount picker and the allowance left).

## 2026-12-08 · Deferred until the CEO provides inputs
- Sports competitions feed: needs a Football-Data.org token (server secret). Only real, labelled external data; no filler.
- Social posting agent / Meta ads: needs the brand accounts, an approver and a token/ad budget. Human approval per post; no auto comments/DMs; lawyer review before any Meta pixel.

## 2026-12-09 · Diamonds from challenges (VP, on the CEO's "decide yourself")
- A completed monthly challenge gives +1 diamond (at most once a month); a completed yearly challenge gives +3 diamonds. Coins for challenges stay as they are.
- Not retroactive. Separate ledger refs (e.g. dia:challenge:<period>). Diamonds still cannot be bought with money; no purchase path is built (the unused diamondsBought field stays unused).
- Build with the kudos task (backend).

## 2026-12-09 · Founding price (VP)
- The founding price is for the first 100 subscribers and stays locked as long as their subscription stays active (if they cancel and come back, the regular price applies). Pro remains off in the beta.

## 2026-12-09 · Note on kudos
- The CEO decision above ("Kudos are real coins", 100/month allowance to give) is binding. growth-decisions.md defaults for kudos are superseded.
