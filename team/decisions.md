# Decisions

- 2026-11-27 Backend stays on Google Apps Script for the beta; Supabase migration is prepared now and switched on before a wide launch (docs/SCALING.md).
- 2026-11-27 No fake users or fake activity, ever. Team posts are official and labeled.
- 2026-11-27 Hebrew first, RTL, WCAG AA, offline-first. Every UI string translated; feminine/masculine wording through `src/i18n-fem.ts` and "/" forms.
- 2026-11-27 Only the chief merges into the release branch and publishes.

## 2026-12-08 · Kudos ("פירגון") economy (decided by the VP on the CEO's instruction)
- Every user gets a monthly kudos allowance of 100 (separate from coins; not spendable in the store; resets on the 1st, no rollover).
- One kudos costs 10 from the allowance. Limits: up to 3 kudos a day, 1 per friend per day; sender must have a verified e-mail and an account at least 3 days old.
- The receiver gets no coins and no level points (avoids farming). They get a notification, a "kudos received" counter on the profile, and milestone cosmetics at 10 / 50 / 100 kudos received (a badge, then a frame).
- High fives / likes stay free and earn nothing.
- Coins can never be bought with money or transferred between users.
- Build after the current round (backend: ledger + limits; frontend: button on posts/profile + counter).

## 2026-12-08 · Deferred until the CEO provides inputs
- Sports competitions feed: needs a Football-Data.org token (server secret). Only real, labelled external data; no filler.
- Social posting agent / Meta ads: needs the brand accounts, an approver and a token/ad budget. Human approval per post; no auto comments/DMs; lawyer review before any Meta pixel.
