# Handoff: backend

## Done
### Round 3 (2026-12-14): the assistant knows the new features, habit notes, water/plan actions (status: review)
- **Assistant context:**
  - Decision: the device sends `chat {device}`, a small summary computed by the app's own modules (`src/deviceContext.ts`). It holds the plan name, today's state, the next session and done/total; water glasses vs goal; protein grams vs goal; and the number of progress photos and body measurements (counts and last date only).
  - The server validates and formats it with `deviceLines()`, identical in `server.js` and `logic.ts` (tested). It keeps only known fields, numbers in range, and names clipped and stripped of quotes and new lines.
  - The partner line is built on the server: `partnerLineFor`, never more than "marked today or not".
  - Both go into the system prompt as a "היום:" block, only when there's something to say.
  - The app guide got ONE line (plans, rest timer, plate calculator, home/gym, water and protein, photos and measurements, kudos, partner, "השנה שלי").
  - The client loads the summary lazily (dynamic import), so the chat bundle doesn't grow.
- **Habit notes** (`src/habitNotes.ts`, used by `nudges.ts` and `peek.ts`):
  - At most ONE a day, shared by both: a localStorage marker per user per day.
  - Order: today's plan workout (07–20); water under half the goal (13–21); protein under 60% of the target after 18:00, only if food was logged that day; the partner marked today and I haven't (12–22, partner state cached 30 min).
  - Each surface keeps its own switch ("assistant notes" / "peeks"). In nudges it counts toward the 2-a-day cap.
- **Agent actions:** new tools `add_water {glasses 1–8}` and `start_plan_workout` in both ports.
  - `actions.ts` adds water today with undo.
  - Start plan: a run plan opens the GPS workout; a home or strength plan opens Today and scrolls to the plan card; with no plan it opens #plans.
  - "תוסיף חומוס לצהריים" was NOT built: there is no food database in the repo yet.
- Tests: `tests/assistant-round3.test.ts`.
- **Fix (high severity, test report): blocking a partner.**
  - `blockUser` now removes the partner link in both directions, whatever its status (active or pending), in both ports.
  - `partnerNudge` is refused while either side blocks.
  - `partnerState` and the assistant's partner line hide a link that's still there despite a block (data left from before the fix).
  - `partnerRequest` already refused across a block.
  - Tests: `tests/round-2026-12b.test.ts` ("accountability partner and blocking").

### Round 2026-12-12: admin view-as-user, ready-made challenges, accountability partner, badges, weekly backup (status: review)
- **Admin "view as a regular user"** (client only; the server is unchanged):
  - New `src/viewAs.ts` stores the mode in sessionStorage (`konjo.viewAsUser`).
  - `isAdmin()` in `session.ts` is now false in this mode. `isRealAdmin()` is new.
  - `entitlements()` in `plan.ts` drops Pro that comes only from the admin role (`asRegularUser`). Real trial, paid and gift plans stay.
  - A top bar "תצוגה כמשתמש רגיל · יציאה" mounts itself from `session.ts`. The button to turn it on is in the admin screen. Sign-out clears the mode.
  - Small edits outside my file list: `session.ts` (3 lines).
- **Ready-made group challenges:**
  - Five templates are defined on the server (`DUEL_TEMPLATES`): nosugar30, pushups100, steps10k, water8, strength3. `createDuel({template})` fills in the metric, days and title.
  - Decision: they use a new metric `checkin`. Sugar, push-ups, steps and water aren't data the server can score, so each member taps "עמדתי ביעד היום" once a day (`duelCheckin {id}`). The score is the number of days checked in, and prizes and settling work as before.
  - `duel.checkedToday` is a new field. Supabase: new column `duel_members.checkins date[]`. Client: a templates card and the check-in button in `duelsView.ts`.
- **Accountability partner:**
  - New actions `partnerState {markSeen}`, `partnerRequest {to}`, `partnerRespond {accept}`, `partnerEnd` and `partnerNudge`.
  - Only friends, and only with both sides' consent. A request from both sides at once becomes active. Either side can end it.
  - The partner sees only `markedToday` (whether anything was marked today), never the details.
  - One gentle reminder a day. It appears as an in-app toast from the existing once-a-minute check in `floatingChat`.
  - GAS stores this in `extra.partner`, `extra.nudges` and `extra.partnerNudgeDay`. Supabase has new tables `partner_links` and `partner_nudges` (a unique index on `(from_id, day)` enforces one reminder a day) and a column `profiles.nudges_seen_at`.
  - Client: `src/partner.ts` and `src/ui/partnerCard.ts` (a card on Today). The card is mounted with one line in `weekView.ts`, the frontend team's file. The request button is in the friend's mini profile.
- **New badges** (`src/badgesExtra.ts`, merged into the badge card in `rewardsView`):
  - First strength workout, 10 strength workouts, first personal record.
  - 7 days in a row hitting the water goal, 7 days in a row of food logging.
  - First kudos given.
  - Decision: computed on the device from synced docs. They carry no coins, and the server can't read the other teams' doc formats. The kudos badge comes from `kudosState`.
  - A record means beating an earlier best: the strength module's `prsIn` counts a first-ever session as a record, so I didn't use it.
- **Weekly backup:**
  - `backupNow` was a daily copy (14 kept) that runs only if its own trigger was installed by setup.
  - New `weeklyBackup()` runs from the hourly `autoUpdate`: once every 7 days (with an hour of slack), named "גיבוי שבועי Konjo <date>", keeping 8. Daily trimming now skips the weekly copies.
- **Supabase kudos race fixed:** new RPC `give_kudos` takes a per-sender advisory lock, checks the month's total and inserts in one transaction. Tested on a real Postgres 16 with 8 parallel gifts of 30: exactly 3 succeeded.
- Tests: `tests/round-2026-12b.test.ts`.

### Kudos ("פירגון") + challenge diamonds (status: review)
- Binding rules: `team/decisions.md` "Kudos" (100-coin monthly allowance to give; the receiver gets real coins; the sender's balance is untouched).
- **Server (both ports):**
  - `giveKudos {to, amount}` returns `{ok, to, amount, left, allowance}`.
  - `kudosState {markSeen?}` returns `{allowance, month, given, left, canGive, reason, receivedTotal, recentGiven[], recentReceived[], newReceived[]}`. Each list has up to 20 entries of `{userId, name, amount, at}`.
  - `adminKudos` returns counts only: total, this month (with average per giver), and the last 6 months.
  - Each gift is a Ledger row on the receiver: `kudos:<from>:<to>:<id>`, kind `kudos`, label "פירגון מ<name>".
  - Allowed only between friends (invite relationship) who haven't blocked each other. The sender needs a verified email and an account at least 3 days old (admins exempt). Amounts are whole numbers from 1 to what is left.
  - The month is the Israel calendar month, so the allowance renews on the 1st and never accumulates.
  - Decision: kudos coins are in `balance`, but not in `lifetime`, `week` or `month` (league/leaderboard can't be pumped by friends). They are also not in XP or level, which already came only from activity. New field `rewards.kudosReceived`.
  - "Last seen" marker: `extra.kudosSeenAt` in GAS; Supabase has a new column `profiles.kudos_seen_at` and an index on kudos ledger refs.
  - Known gap in Supabase (TODO in `kudos.ts`): two parallel gifts can both pass the allowance check.
- **Client:**
  - "החברים שלי" card on the invite screen (`src/ui/kudosSheet.ts`). A "פרגן" button sits on each friend; tapping a name opens a mini profile with the button. There was no friends list or friend profile screen before.
  - The "פרגן" button also appears on friends' posts in the feed (the friends list is cached for 5 minutes on the client; no feed change on the server).
  - Gift sheet: 10 / 20 / 50 or a custom amount, plus "נשארו לך X מתוך 100 החודש".
  - Receiving: once a minute, from the floating-chat refresh, `kudosState({markSeen})` shows a toast "X פירגן/ה לך Y מטבעות". At most every 2 minutes, at most 3 toasts.
  - Share buttons call `shareReward` and show "+5" once a day: the invite screen (copy, apps, share sheet), achievement share-outside and the duel invite.
  - The earn guide is updated for invite, share, kudos and diamonds. New admin card: `src/ui/kudosAdminCard.ts`.
- **Challenge diamonds** (`team/decisions.md`, 2026-12-09):
  - +1 diamond for a month in which a monthly challenge was reached (at most 1 a month, even with both challenges). +3 for the yearly challenge.
  - Ledger row `dia:challenge:<YYYY-MM | YYYY>` with amount 0 (not a coin item). Written by the `rewards` action (`payChallengeDiamonds`; Supabase `rewards()`).
  - Not retroactive: `DIA_CHALLENGE_SINCE` is set on the first rewards look after deploy. A month counts from the day its 12th workout happened, or from the month end (or today) for 80% meals. The year counts from the day of the 150th workout.
  - `diamonds` gains `fromLevels`, `fromChallenges` and `due`. No way to buy diamonds was added.
- Tests: `tests/kudos.test.ts` (allowance, monthly reset, friends only, blocks, verification and age, not counted in level or league, state, admin, parity, diamonds).

### Improvement round 2026-12 (status: review)
- **Security:** full write-up in `team/specs/security-review-2026-12.md`. Fixes, mirrored in Supabase:
  - `status` no longer returns the raw alias error.
  - Reset mail capped at 5 per day per address and 200 per hour overall, still answering `{ok}`.
  - Passwords limited to 200 characters (no hashing of huge input).
  - New `redact()` in `audit()`, client errors and server errors.
  - `login_locked` stores a masked address.
- **Error digest:** `autoUpdate` (the existing hourly trigger) calls `errorDigest()`.
  - At most one mail a day (property `ERROR_DIGEST_DAY`, marked before sending, so one try a day), and only if errors were logged in the last 24 hours.
  - Content: count (server vs app), top 5 messages, link to `APP_URL#admin`.
  - Sent with `safeMail(..., critical=false)`, so it never uses the reserve.
  - New: unexpected (non-Hebrew) exceptions in `doPost` are written to the Errors sheet as `server:<action>`, capped at 200 per hour, redacted, with no request data.
  - Supabase: `admin.errorDigest()` and the pure `logic.errorDigestFor` (parity-tested). The hourly job is a TODO in `schema.sql`.
- **Invite coins:** the sender gets +50 as a Ledger row `invite:<friendId>` once the friend has verified their email AND has a full day.
  - Checked after `verifyEmail` and after `putWeeks`, in either order.
  - Paid once per friend, and only for the first 5 friends (same cap as before).
  - The label stays "חבר הצטרף: <name>", so the `retention.ts` celebration still fires.
  - Decision: this *replaces* the old computed "+50 when a friend signs up", which fake accounts could farm.
  - Friends who joined before `REFERRAL_SINCE` keep the old computed coins, so no existing balance drops and nobody is paid twice. `REFERRAL_SINCE` is set on the first invited sign-up after deploy.
  - The "+50 after the friend's first full week" and the friend's own +50 for joining are unchanged.
- **`shareReward`** (private): returns `{ ok: true, awarded: 5|0, already: boolean, date: 'YYYY-MM-DD' }`.
  - Pays +5 once per Israel day, as Ledger row `share:<date>`, labelled "שיתוף האפליקציה".
  - In the coins list it shows as kind `bonus`; `invite:` rows show as `referral`.
- **Chat:**
  - The persona/rules part of the system prompt is about 24% shorter (1550 → about 1180 characters). All rules are kept, and the anti-injection sentence is word for word the same.
  - Default `CHAT_MAX_REPLY_TOKENS` lowered to 350 in both ports.
  - The visitor FAQ now explains the new invite rule.
- **Funnel:** no change needed. `adminFunnel` and `funnelCard` already show landing visits → signed up → first full day → returned on day 7 (7–9, only for people who signed up at least 8 days ago).
- Tests: `tests/improvements-2026-12.test.ts`.

### T69 — launch readiness payload (status: review)
- `adminSettings.readiness` = `{proEnabled, paddleApiKey, paddleEnv, priceMonthly, priceYearly, priceFounding, openaiKey, model,
  aiBudget, aiSpent, mailLeftToday, launchMode, stravaConfigured, spotifyConfigured, lastBackupAt, webhookLastSeenAt, webhookLastOkAt}`.
- Decision: "booleans only, never values" applied to secrets — keys, price ids and client ids are only set/not set. Non-secret facts
  are values so the checklist is useful: `paddleEnv` 'sandbox'|'live', `model` name, budget/spent numbers, mail left, ISO timestamps.
- Webhook: `webhookLastSeenAt` = last well-formed Paddle webhook that arrived; `webhookLastOkAt` (extra) = last one whose
  subscription our key could read back from Paddle — the second proves the key/environment are right.
- Supabase: same shape (`logic.readinessFor`); `lastBackupAt` comes from a `LAST_BACKUP_AT` setting only if the owner schedules an
  extra export (Supabase keeps its own daily backups), otherwise null. Tests: `tests/readiness.test.ts` (incl. no secret in the payload, parity).

### T67 — launch capacity (status: review)
- (a) Shared daily chat cap: `CHAT_GLOBAL_DAILY_LIMIT` if set, else budget ÷ cost of a typical message (2000 in / 300 out tokens at
  the model's price) ÷ 30, never below 1000 (at $5 and gpt-4.1-mini that's the floor; $100 → 2604). Pro users — and everyone while
  `PRO_ENABLED` is off ("legacy") — are not stopped by it; the monthly budget is still checked on every call.
- (b) `track` and the landing counters use `tryLock(0)` and answer `{ok, skipped: true}` when the lock is busy; user writes still
  wait (`withLock`). Supabase needs no change (atomic SQL, no global lock).
- (c) `LAUNCH_MODE` (Script property or admin `setSiteConfig {launchMode}`; sets `LAUNCH_SINCE`): accounts younger than 48 h can
  post without verifying and get no verification mail (`sendVerifyCode` → `{ok, launchMode: true}`); 2FA and reset codes unchanged;
  older accounts keep the usual rule. `adminSettings.launch = {on, since, graceHours}`.
- Tests: `tests/launch-capacity.test.ts` (+ parity). The mock gained `tryLock` and `setLockBusy()`. Mirrored in Supabase (chat cap, launch mode, admin).

### T66 — Pro analytics events + adminPro (status: review)
- `track`: `pro:*` names are an allow-list — `pro:view`, `pro:prompt-dismiss`, `pro:trial-start`, `pro:checkout-start`, `pro:paid`,
  `pro:cancel`, `pro:prompt:m1`…`m8`, and (added so the dismiss rate per moment is possible) `pro:prompt-dismiss:m1`…`m8`.
  `onboarding:done/skip`, `invite:share` pass under the general name rule as before.
- `adminPro {days: 7|30|90}` (admin, cached 10 min, counts only): activeUsers, proViewers/proViewRate, sawPromptOrPage,
  trialStarts/trialStartRate (among people who saw a prompt or the Pro page), checkoutStarts/Users, trialsEnded/Converted/trialToPaid
  (paid between trial start and 3 days after the 14-day end), paidNow/paidRate, mrr, foundingUsed/Seats, churn30d
  {payingAtStart, lost, rate}, cancels, prompts {shown, dismissed, dismissRate, byMoment m1..m8 {shown, users, dismissed,
  dismissRate, trials}, trialsWithoutPrompt}. Percentages are null under 5 in the denominator. Admin and test accounts excluded.
- Decisions: trials, payments, cancels and churn come from the server-written Subscriptions log (client `pro:paid` /
  `pro:trial-start` events are kept for the funnel but not trusted for money numbers); attribution = last moment shown on or
  before the trial-start day, same-day ties → the higher moment number (documented in code, tested).
- Tests: `tests/pro-analytics.test.ts` (+ parity with the Supabase port). Supabase: `billing.adminPro`, `logic.proKpisFor`, `trackAllowed`.

### T63 — Pro features on the server (status: review)
- `weeklyPlan {goal?, regenerate?}` (Pro): own prompt, `response_format: json_object`, 900 tokens; answer cleaned to
  `{week, habit, days[7] {date, workout, meal, tip}}` (server dates, ≤140 chars, empty workout → "מנוחה").
  Returns `{plan, cached, regenerationsLeft, reply}` (`reply` = text version, so the current client keeps working).
  Cached per user per plan week (`Users.extra.weeklyPlan`; Supabase `profiles.weekly_plan`); re-opening never calls the AI;
  `regenerate: true` up to 2 times a week. Decision: a plan asked for Mon–Sat is for the coming week, on Sunday for this week.
- `monthlyReport {month?}` (Pro when on): days, full days + %, meals by type (v/x/pct) and overall %, workouts (marked days),
  recorded workouts count/minutes/km (from the `wo:` docs, Israel dates), weight change + weigh-ins, best full-day streak,
  top weekday (most workouts, else most full days; 0 = Sunday), previous month + change. Future months fall back to this month.
- `advancedStats` (Pro when on): 12 weekly points oldest first `{weekStart, mealsPct, workouts, fullDays, weight, minutes, km}`.
- Tests: `tests/pro-features.test.ts` (behaviour + parity with the Supabase port). Supabase: `_shared/pro.ts`, rules in logic.ts,
  `openai()` takes JSON/token options, export copies `weeklyPlan`.

### T62 — Supabase port complete (status: review)
- Ported in 5 pushed chunks: support messages (+admin inbox), duels/group goals/challenge chat/settling, events (+admin),
  Strava (+ new `strava-callback` function), all admin screens (userSummary + admin chat views, moderation, invites, roles,
  history approval, audit, errors, analytics, site settings with a runtime AI budget), team posts (welcome, image series,
  content calendar; claimed once via counters). `NOT_PORTED` now holds only `backupNow` and `serverUpdate`.
- Parity tests: `tests/supabase-port.test.ts` (inbox, duels incl. coins/team goal/settling/validation, events, Strava mapping,
  userSummary, admin chat prompt, errors, analytics, site settings, team posts).
- Photos: new admin action `migratePhotos` in server.js copies Drive photos to Supabase Storage in resumable batches
  (needs `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` Script properties during the move only). Export script: `--team-drip-n`,
  and migrated projects are marked as already seeded.
- Docs: runbook steps + owner go-live checklist in `backend/supabase/migrate-from-sheets.md`; status + short checklist in `docs/SCALING.md`.
- Decisions: duels settle on read (as in Apps Script) and are safe to run twice; `deleteProperty` avoided (reset to '0').

### siteConfig pricing (status: review)
- `siteConfig` (public) now also returns `proEnabled` and `prices {monthly, yearly, founding (null when sold out), foundingLeft, currency}`;
  same in Supabase (`publicPricesFor` in logic.ts). Tests in `tests/subscriptions.test.ts` and `tests/supabase-subscriptions.test.ts`.

### T54 + T60 (status: review)
- **T54** `deleteAccount` first cancels a live Paddle subscription with `effective_from: immediately` (a GET confirms an
  already-canceled one); if Paddle can't confirm, nothing is deleted ("…ולכן החשבון לא נמחק"), so nobody is charged after deleting.
  Rows, posts, photos, survey answers are removed as before; the Subscriptions log keeps only the opaque user id (accounting; in
  Supabase `user_id` becomes null). A late Paddle webhook for a deleted user is ignored (`ok:false`); a second delete gets AUTH.
  New `cancelSubscription` (renewal off, Pro until period end, `plan.cancelAt`; webhooks keep `cancelAt` from Paddle's
  `scheduled_change`) and `exportData` (user + plan, plan history without refs, survey answers) for the export file.
- **T60** `adminSettings.mail` = `{left, quota, used, usedPct, reserve, skippedToday, warning (≥80% used), exhausted}`
  (`MAIL_DAILY_QUOTA`, `MAIL_RESERVE` properties override 100 / 20). Codes (verify, 2FA, reset) all go through `safeMail` as critical;
  when the quota is gone they answer "לא הצלחנו לשלוח את הקוד כרגע (מכסת המיילים היומית נגמרה). נסו שוב בעוד שעה." and the stored
  code is dropped so a retry isn't silently throttled. Ordinary mail stops at the reserve.
- Tests: `tests/account-lifecycle.test.ts` (mocked Paddle + the mock's new `setMailQuota(n)`); parity in `tests/supabase-subscriptions.test.ts`.
- Supabase: same behaviour (`billing.ts` cancelOnDelete/cancelSubscription/exportData, `ctx.mailStatus`, auth code messages),
  plus a partial `adminSettings` port (config, AI spend, mail, verifyPosting, subscriptions; no Drive backups).

### T41 — subscriptions on the server (status: review; SERVER_VERSION to be bumped by the chief on release)
- Off unless Script property `PRO_ENABLED = '1'`: until then `user.plan.enabled = false`, everyone is treated as Pro and today's limits apply.
- `Users.extra.plan = {tier, until, source, trialUsed, subscriptionId, status, priceId, priceKind, launchGranted, updatedAt}`.
  `user.plan` (entitlements) comes back in login/register/me and from the `plan` action: `{enabled, tier, pro, until, source, status,
  trialAvailable, limits: {chatDaily, trackers}, features: {weeklyPlan, gpsExport}, prices: {monthly, yearly, founding, foundingLeft, currency}}`.
- Actions: `startTrial` (14 days, once), `checkoutUrl {plan: monthly|yearly|founding}` (Paddle draft transaction, `custom_data.userId`,
  returns `checkout.url`), `weeklyPlan {goal?}` (Pro; one assistant message), `adminGrantPro {userId, days}` (0 = end),
  `adminSubscriptions`; `adminSettings.subscriptions` has counts + MRR (ILS). `Subscriptions` sheet = audit log.
- Webhook: Paddle posts to the web app URL; the server spots `event_type` + `data` (or `action: 'paddleWebhook'`), takes only the
  `sub_`/`txn_` id, fetches the subscription from the Paddle API with `PADDLE_API_KEY` and trusts only that (owner from its
  `custom_data.userId`, our prices only). Applying the same state twice changes and logs nothing. Hourly cap 600 calls.
- Limits when on: chat 5 free / 60 Pro (+ level bonus + credits; `CHAT_FREE_LIMIT`/`CHAT_PRO_LIMIT` override), custom trackers 2 on free
  (`putDocs` returns `refused` + reason; existing trackers keep syncing; deleting one frees a place), `weeklyPlan` Pro-only;
  GPS export is done on the device, so the server only sends `features.gpsExport` — the client must hide/lock the export button.
  Pro-only answers start with `PRO:`; `src/api.ts` turns them into `ProRequiredError` + a `need-pro` window event.
- Decisions: existing users = created before `PRO_LAUNCH` (set automatically the first time the server runs with PRO_ENABLED=1) get
  30 days once, lazily on their next request (also before a trial, so they keep the trial for later); past_due keeps Pro 3 days
  after the period end; canceled ends at Paddle's `canceled_at`; founding seats = first 100 distinct users with a founding
  activation in the log; admins always count as Pro; prices shown/MRR use ₪19.90 / ₪149 / ₪9.90 (the charge is Paddle's price).
- Tests: `tests/subscriptions.test.ts` (13, mocked Paddle API via the mock's new `fetchHandler`), `tests/api-transport.test.ts` (PRO:).
- Supabase mirror: `profiles.plan`, `subscriptions` log table (admin read, function writes), `_shared/billing.ts` with the same actions
  and rules (`logic.ts`: entitlementsFor, launchGiftPatch, trialPatch, grantPatch, subscriptionPatch, subscriptionStatsFor,
  trackerFilter, weeklyPlanPrompt), chat limit and putDocs tracker limit; the webhook there also checks `Paddle-Signature` when
  `PADDLE_WEBHOOK_SECRET` is set. Parity: `tests/supabase-subscriptions.test.ts`. Export script copies plans + Subscriptions tab.
- Owner setup (names only): Paddle account (sandbox first), three prices, Script properties `PADDLE_API_KEY`, `PADDLE_ENV`,
  `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_YEARLY`, `PADDLE_PRICE_FOUNDING`, a webhook destination = the web app URL with events
  subscription.activated/updated/canceled/past_due and transaction.completed, a default payment link (checkout page) in Paddle,
  then `PRO_ENABLED = '1'`. Caveat: Apps Script answers POSTs through a 302 redirect; if Paddle marks deliveries as failed it
  retries, which is harmless (idempotent), but check the first sandbox deliveries.

### Chat 6.14.0 mirrored in the Supabase port (status: review)
- `chat` and `publicChat` were not ported yet, so they are now (`_shared/chat.ts`): same system prompts (generated from server.js
  into `logic.ts`), 12-message history (1200 chars) / 6 for visitors (500), max_tokens 500, temperature 0.7, `gpt-4.1-mini`,
  `MODEL_PRICES` + monthly budget, daily limits + level chat bonus + chat credits, tools (actions returned to the app, contact_admin
  via createMessage). Not yet: the admin's statistical views (scope "all" / another user) — they need `userSummary`.
- `tests/supabase-chat.test.ts` compares the exact OpenAI request (system prompt incl. user context, history, model, tokens,
  temperature, tools), the budget cost and tool validation with Apps Script. If the prompt changes again, update both
  (or regenerate the `logic.ts` block from server.js); the test fails when they differ.

### listUsers testAccount (follow-up, status: review)
- `listUsers` (Apps Script) returns `testAccount` per user, so the admin switch shows the real state after a reload.
- Supabase: `listUsers` is now ported (`_shared/admin.ts`, rules in `logic.ts` `listUserRow`), with `testAccount`; removed from NOT_PORTED.
- Tests: `tests/metrics.test.ts` (flag on/off in listUsers), `tests/supabase-metrics.test.ts` (port rows deep-equal Apps Script). SERVER_VERSION kept 6.13.0.

### T31 — Supabase port kept complete (status: review)
- Ported to `backend/supabase`: `landing` (public), `adminFunnel` (cached 10 min in `settings`), `setTestAccount`, `surveyStatus`,
  `submitSurvey`, `dismissSurvey`, `adminFeedback`, plus `createMessage` (for the survey's reply thread). Quest `claimed`/`expiresAt`
  was already mirrored. Rules live in `_shared/logic.ts` (`funnelFor`, `surveyPick`, `checkSurveyAnswer`, `dismissPatch`, `feedbackSummary`).
- `schema.sql`: `profiles.test_account`, `profiles.survey` (not user-writable: column grants), `feedback` table (unique user+survey,
  FK to the reply message, cascade on account deletion, RLS: own rows + admins, writes only via the function),
  `bump_analytics()` atomic counter (used by `track` and `landing`), index on `analytics_users(user_id, day)`.
- Export script: `Feedback.csv` tab, `test_account`/`survey` from `extra`.
- Tests: `tests/supabase-metrics.test.ts` mirrors the GAS tests — the funnel deep-equals `adminFunnel` for 7/30/90 days on two days,
  survey choice matches `surveyStatus` at every step, stored dismiss state equals the server's, answer errors match, `feedbackSummary`
  deep-equals `adminFeedback` (incl. `messageId`). Also checked on local Postgres 16: schema re-run, feedback RLS, column grants,
  `bump_analytics`, and the export round-trip with a survey answer + reply thread + snooze + test flag. `deno check`/`lint` clean.

### Batch for server 6.10.0 (SERVER_VERSION bumped once): T22, T21, T13, T26 (status: review)
- **T22 `adminFunnel(days)`** (admin): spec §3 shape, counts only, cached 10 min per period+day. New admin action
  `setTestAccount(userId, on)` sets `extra.testAccount` (excluded like admins; clears today's funnel cache).
  Decisions: cohort = sign-up day (Israel calendar) in `[today-days, today]`; day-3 eligible at age ≥ 4, day-7 at age ≥ 8
  (window c+7..c+9); "first mark" = any V/X/- or text on a meal/sport cell, or a weight; median uses the earliest marked week's
  `updatedAt` (spec's approximation). All 5 QA tests in `tests/funnel.test.ts` run and pass; extras in `tests/metrics.test.ts`.
- **T21 `landing {event}`** (no sign-in): allow-list `landing:view`, `landing:cta`, `landing:signup-open`; one Analytics row per
  day+event with users `[]`; nothing else read or stored. Decision: Apps Script can't see IPs, so the "per source" limit is a
  global cap of 2000 per event per hour, and the client sends each name at most once per browser session (`trackLanding` in
  `src/analytics.ts`, called from `renderLanding` and `renderAuth('register')`).
- **T13**: `questStatus`/`claimQuest` return `claimed` (= paid) and `expiresAt` (sign-up + 14 days). The "-" rule already held in
  `done()`; now a shared `dayDone()` and a test lock it in. Pay-once and 14-day close tested. Supabase port mirrors the fields.
- **T26 survey** (spec `team/specs/beta-feedback.md`): `Feedback` sheet; `surveyStatus` → `{survey, snoozedUntil, answers}`;
  `submitSurvey {survey, score, text?, wantsReply?}`; `dismissSurvey {survey, forever?}`; `adminFeedback` (admin).
  Decisions: state in `Users.extra.survey` (any device); an expired d3 window also unblocks d7 (people who started late still get d7);
  the 24 h gap is measured from the d3 answer/dismiss time (the server can't see when a card was shown); answers are accepted
  from the opening day even after the window (offline queue); answers are linked to the user id (spec open question 1, default)
  and the "2 active days" rule is kept (open question 2, default); `createMessage` for reply requests keeps its usual single admin
  notice (spec 1.4 accepts it) — the answer itself never emails; the admin payload has first name, day of use, score, text, time,
  wantsReply, `messageId` of the reply thread when one was opened (support message id, not a user id), no user ids/emails; average only with 5+ answers. If the daily message limit blocks the thread, the answer is still saved. Account deletion removes answers; `answers` in `surveyStatus` is for the
  client export.

### T3 — Supabase migration prep (status: merged in 6.6.0)
- `backend/supabase/schema.sql`: every Sheet as a table (profiles, weeks, docs, posts + likes/comments/reports/story views/meetup RSVPs,
  duels + members, duel_chat, ledger, events, messages, errors, analytics, invites, audit) plus `counters`/`auth_codes`/`settings`
  in place of CacheService/Script properties. Indexes, `put_weeks`/`put_docs` (newer wins, one statement, no lock), RLS:
  own rows, feed all/friends, hidden posts, blocking both ways, story replies private, admins. Column grants stop users
  changing role/verified/coins. Re-runnable.
- `backend/supabase/functions/api`: one Edge Function with the same action names/answers as `server.js`.
  Ported: auth (register/login/2FA/refresh/reset/verify/profile/password/logout-all/delete), weeks/docs/photos,
  rewards/store/frame/leaderboard/league/quest/invite, feed/stories/posts/likes/comments/reports/meetups/blocking/friends,
  status/siteConfig/clientError/track/publicContact. Everything else is in `NOT_PORTED` (clear error, TODO).
  Rules in `_shared/logic.ts` are pure and checked against the Apps Script server.
- `src/api.ts`: `VITE_BACKEND=supabase` → `src/backend/supabase.ts` (bearer token, hidden refresh token, one retry
  after refresh). Default (no flag) is exactly the old request. `hasBackend()` follows the selected backend.
- `vite.config.ts`: CSP connect-src also gets `VITE_SUPABASE_URL`'s origin when set (no change otherwise).
- `backend/supabase/migrate-from-sheets.mjs` + `.md`: CSV per tab → auth users (Admin API, only with `--create-users`)
  + `data.sql`. Old passwords keep working (legacy hash checked once, then upgraded).
- Tests: `tests/api-transport.test.ts` (switch, headers, refresh, errors), `tests/supabase-logic.test.ts`
  (rewards deep-equal to Apps Script for an admin with goal/freezes/referral and a regular user; spend and post
  errors; league; story cleaning; legacy hashes). `npx tsc --noEmit && npx vitest run` → 123+ pass.
- Also verified locally (no accounts): schema + RLS on Postgres 16 with auth/storage stand-ins; export script
  round-trip into that DB; `deno check` + `deno lint` on the functions.

## What the owner must create (names only, no values here)
- A Supabase project (free tier, region eu-central / Frankfurt).
- A Resend account with the app's sending domain verified (SPF + DKIM).
- Edge Function secrets: `RESEND_API_KEY`, `MAIL_FROM`, `ALLOWED_ORIGINS`, optional `MAIL_DAILY_LIMIT`;
  later `OPENAI_API_KEY`, `OPENAI_MODEL`, `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`.
  (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` come with the project.)
- Build settings for a Supabase build (public, not secrets): `VITE_BACKEND=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- Full steps: `backend/supabase/migrate-from-sheets.md`.

## In progress / left
- Leaderboard is still computed for all users (cached 5 min) like today; for scale make it a table refreshed by a scheduled job.
- `getPhoto` still returns base64; switch to signed URLs with a small client change.

## Requests to other agents
- frontend (T67): admin toggle for `launchMode` (in site settings) showing `adminSettings.launch`; when `sendVerifyCode` answers `launchMode: true`, hide the verify prompt.
- frontend (T46/T47 events): send `pro:prompt:m<n>` when a prompt is shown and `pro:prompt-dismiss:m<n>` when it's dismissed (plain `pro:prompt-dismiss` still counts in the total).
- frontend (T63): render `weeklyPlan.plan` as 7 day cards + habit with a "build again" button (`regenerate`, show `regenerationsLeft`); monthly report screen from `monthlyReport.report`; trend charts from `advancedStats.weeks`.
- frontend (T54/T60): Settings export should add `call('exportData')`; a "cancel subscription" button (`cancelSubscription`, show `plan.cancelAt`); admin card for `adminSettings.mail` with the 80% warning.
- frontend (T41): show `user.plan`, a paywall on `need-pro` / `ProRequiredError`, trial + checkout buttons (`checkoutUrl` → open url), lock GPS export when `!plan.features.gpsExport`, show `putDocs.refused`.
- frontend (T27): include `surveyStatus().answers` in the JSON export (settings → ייצוא JSON) so users get their own answers.
- frontend/T23/T28: admin cards can call `adminFunnel` and `adminFeedback` (shapes above); `setTestAccount` needs a toggle in the users list.
- chief/frontend: `src/errorReport.ts` posts straight to `API_URL` (Apps Script). On a Supabase build it should go through
  `call('clientError', …)` or the Supabase URL. Not changed (outside my area).

## Notes for the chief
- Decisions taken by default: one `api` function (not one per action) to keep cold starts and the client contract simple;
  likes/comments/etc. as rows instead of JSON cells; 2FA keeps the new session server-side until the code is entered;
  "log out everywhere" revokes refresh tokens (access tokens expire within 1 h).
