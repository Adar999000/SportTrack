# Handoff: growth

## Done
- SPORTS-FEED research: `team/specs/sports-feed-sources.md`. Compared open sports APIs (openfootball/football.json public domain; Football-Data.org with required attribution phrase and 10 calls/minute; OpenLigaDB under ODbL; TheSportsDB, terms not verified; API-Sports 100/day for football). Image rules: Wikimedia Commons per-file licenses with credit line; Unsplash requires API hotlinking and credit. Rules for the feed: external items are labeled, nothing is invented, no fake traffic.
- Challenges and chat UX: `team/specs/challenges-chat-assistant-ux.md`. Challenges as games (score board, photos inside the challenge, milestones), WhatsApp-style chat with a visibly different assistant, and assistant suggestions that act only after a tap (no writes, no money, no messages to others without the user). Implementation split by owner (frontend, backend).
- SEO-SHARE (task from the CEO, via chief): `index.html` title, description, og:description, og:locale:alternate, Organization and FAQPage JSON-LD (FAQ items are generated from the visible landing FAQ, Pro-only items excluded). `public/robots.txt`, `public/sitemap.xml` (requested anchors listed; Google treats fragments as the same URL). `scripts/team-cards/og.cjs` now writes `public/og.jpg` (he) and `public/og-en.jpg` (en). `src/i18n.ts` `applyDocumentLang` swaps title, description, og:title, og:description, og:image and og:locale to English and restores Hebrew.
- `team/specs/landing-copy-v3.md`: 4 landing copy proposals with exact before/after text (not applied; chief applies). The landing already says "שוקלים ביום ובקצב שבחרתם", so that proposal was dropped.
- `team/specs/first-30-users.md`: plan for the CEO, with copy-ready texts for WhatsApp, group, Instagram, Facebook, LinkedIn, a day-2 follow-up and a feedback request, plus a 14-day schedule and admin checks. The CEO publishes; nothing was sent.
- T50 Pro copy: `team/specs/pro-landing-copy.md`. Pricing section (he/en), founding announcement (shown only with a real server count), a table of 6 places that say "free" or "no payment" with exact replacement text for `PRO_ENABLED`, and the official team post for Pro in feminine forms. Every quoted current text was checked against the source with an exact match.
- T36 growth to 100: `team/specs/growth-100.md` (Hebrew). Three waves (20 personal circle, 50 friends via the personal invite code, 30 from communities) with who/where/when/target; ready-to-send messages (WhatsApp male and female forms, group, Instagram post and story, Facebook post, reminder for sign-ups with no marks, feedback request); a day-one script with what exists vs what is proposed; a daily tracking table on `adminFunnel` fields; in-product ideas T37–T41.
- Backlog: added T37–T41 with acceptance criteria to `team/backlog.md` (chief asked for it; pm owns that file, so the chief should check the placement).
- T26 retention copy: `team/specs/retention-copy.md`. Seven messages (day 1 evening, day 2 morning, day 3 inactive, day 7 recap, streak saved, friend joined, come back after 5 days), each with trigger from existing data, text, button label, and channel. FAQ checks: "no purchase with money" true to code (Spotify Premium is external, noted); "no friends needed" true to the first-week quest.
- Findings for the chief: (1) there is no switch to turn off assistant notes (`nudges.ts`); only the peek bubbles have one; (2) day 7 recap is tied to Saturday in `nudges.ts`; (3) no email/push exists for lapsed users, so messages 1.3 and 1.7 only show when the app is opened.
- T15 landing v2: `team/specs/landing-v2.md` (text only). Contains: section order (steps directly under hero, 4 core features first, other 6 features in a collapsed "עוד תכונות"), replacement hero lead (he + en), 4 core feature texts, "דוגמה / Example" label for the mock and a generic name in place of "עומר", and 3 FAQ answers (price, need friends?, missed a day?).
- Merged `claude/personal-discipline-pwa-13qhdk` into `team/growth` first (fast-forward-style merge, no conflicts).
- Claims checked against code: "30 שניות" (tour.ts), V/X/- cycle (model.ts), 24h stories and no-map route (storiesView.ts), offline outbox (outbox.ts), no payment code (grep), invite code 50 coins (authView.ts).
- T7 launch kit: `docs/growth.md` (Hebrew). Contains:
  - 10 invite messages with the link: 5 WhatsApp, 3 Instagram story captions, 2 SMS. All measured under 280 characters (Python `len`).
  - SEO: 15 candidate Hebrew phrases (marked as candidates, not measured volumes), proposed `<title>` (45 chars) and meta description (122 chars).
  - Google Search Console steps for the owner: URL-prefix property (DNS verification is not possible on `github.io`), verification by HTML tag / HTML file, sitemap, URL inspection.
  - "First 20 users" plan: who to invite and in what order, questions after 3 and 7 days, which Admin → analytics numbers to watch, and what the analytics card cannot show yet (cohorts, D3/D7).
  - 4 landing copy proposals (below).

## In progress
- Nothing. Waiting for the chief to apply T15 (landing-v2) and to assign the next task.

## Landing copy proposals (chief applies; text copied exactly from `src/ui/landingView.ts`)
Each new Hebrew string needs an English entry in `src/i18n-en.ts`, or `node scripts/i18n-keys.mjs --missing` fails.

1. FAQ "כמה זה עולה?" (`faq(...)`), answer:
   - before: `t('האפליקציה חינמית.')`
   - after: `t('חינם. בלי מנוי ובלי כרטיס אשראי להרשמה.')`
   - Owner must confirm there is no subscription and no card needed before this ships.
2. Hero lead (`h('p', { class: 'lead' }, ...)`), last sentence:
   - before: `עוזר AI שמכיר את הנתונים שלכם עוזר לראות מה באמת עובד.`
   - after: `העוזר עונה רק מהנתונים שלכם, ולא נותן ייעוץ רפואי.`
   - Matches the existing FAQ "מה העוזר יודע ומה לא?".
3. Hero points (`h('li', null, '✓ ', t('נגיש'))`):
   - before: `t('נגיש')`
   - after: `t('בלי הורדה מחנות')`
   - Describes the install-from-browser flow the page already explains.
4. Final CTA heading (`h('h2', null, t('מתחילים את השבוע הראשון'))`):
   - before: `t('מתחילים את השבוע הראשון')`
   - after: `t('מתחילים היום, בחינם')`

## Requests to other agents
- chief: place the Search Console verification tag in `index.html` `<head>` when the owner sends the token (a verification token is not a secret).
- chief or frontend: replace the meta description in `index.html:9` with the proposed one in `docs/growth.md` section 2.2, and the `<title>` in `index.html:8` if the owner agrees.
- chief: decide whether to add `public/sitemap.xml` (one URL: `https://adar999000.github.io/SportTrack/`) and `public/robots.txt` (with a `Sitemap:` line). No agent owns `public/` for these today.
- backend or chief (optional): a cohort view or weekly retention in the admin analytics would make the first-20 plan measurable. Not required for the launch.

## Notes for the chief
- Owner confirmed: everything is free for users, except that coins and diamonds exist. Code check: coins and diamonds are only earned (actions, levels) and spent in the app. No path buys them with money. The landing FAQ "אין תשלום בכסף" is therefore true today. If coins or diamonds are ever sold for money, that line, `legalPages.ts` (beta section) and `pro-landing-copy.md` §3 row 1 must change first. Please record the decision in `team/decisions.md`.
- SPORTS-FEED: UI implementation is frontend's area (`src/ui/*`, `styles.css`) and the assistant tools are backend's (`apps-script`). Growth wrote the specs only. Please assign.
- SPORTS-FEED: Football-Data.org token must be an environment variable on the server, not in the repo. The terms also require the exact attribution phrase on the page.
- SPORTS-FEED: TheSportsDB and API-Sports terms are not verified. Do not add those sources before reading the official terms.
- Landing FAQ (`landingView.ts` ~line 328) now has two "כמה זה עולה?" entries and Pro-only entries (Paddle, cancellation). They are hidden unless Pro is on. Please check that the JSON-LD FAQPage matches what is shown when Pro is on (it excludes Pro items today).
- `landing-copy-v3.md` 1.5: the "lost over 30 kg" claim in the origin paragraph needs the owner's explicit confirmation.
- `sitemap.xml` lists fragment URLs as requested. Google does not index fragments as separate pages; consider listing only the root.
- Pro copy: the founding price is "locked as long as the subscription is active" (pm's `pro.md` §2). The CEO wrote "locked for the first 100". This needs one decision before publishing.
- Pro copy: prices are VAT-included (pm rule). The accountant must confirm this before publishing.
- Pro copy: the 30-day gift in the team post needs the server to set `grantEndsAt` for existing users first.
- Pro (T36 addendum, `team/specs/growth-100.md` section 7): הצעה בלבד. אין בקוד תשלום או מנוי. לפני ההשקה צריך להחליף את "חינם" בדף הנחיתה ואת התשובה "אין תשלום בכסף" ב-`landing-v2.md` ו-`retention-copy.md`.
- Pro: 30 ימי Pro למשתמשים קיימים דורשים תאריך תפוגה בשרת. זו בקשה ל-backend.
- Pro: מחיר המייסדים (100 מנויים משלמים) דורש ספירה מהשרת. בלי ספירה לא מציגים מונה.
- T36: `landing:view` / `landing:signup-open` counters are only useful once they are sent from the landing code. The beta-metrics spec says they are not sent yet (T41).
- T36: the day-3 invite prompt (T38) and the day-3 survey (T27) must not land on the same day (T40).
- T15 FAQ answer 1 ("חינם, אין רכישה בכסף") is true to the code today; confirm with the owner before publishing.
- T15 FAQ answer 2 ("לא צריך חברים") assumes the first-week quest does not need a post or a friend. Verify in the quest code (T8/T13 area) before applying.
- Hero lead keeps "30 שניות ביום" because the app's own tour says it. It is a promise, not a measurement.
- No numbers, reviews or users were invented anywhere in the kit. The SEO phrases are candidates; check real volumes in Search Console after 2-3 weeks.
- The Admin analytics card says "האנליטיקס יופעל אחרי עדכון קוד השרת" when the server action is missing. Check it works before the first-20 invites.
