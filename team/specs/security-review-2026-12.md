# Security review, December 2026

Scope: `apps-script/server.js` (live server) and the Supabase port in `backend/supabase/functions/` (`api/index.ts`, `_shared/*`).
All checks were done against the code and the mock server (`tests/gas/mock.mjs`). Nothing touched the real server or real data.
Tests: `tests/improvements-2026-12.test.ts`, plus the existing suites.

## 1. Every private action needs a signed-in user

**Checked.** In `route()`, the only actions before `auth(req.token)` are:
- register, login, login2fa
- publicContact, siteConfig, publicChat, status
- requestReset, confirmReset
- landing, paddleWebhook
- clientError (optional token)

Every other action is in the switch after `auth()`.

In the port, the `PUBLIC` map holds the same set. Every `PRIVATE` handler gets `me` from `authenticate(jwt)`.

**Result:** OK, no change. The new `shareReward` is private in both ports.

## 2. Admin actions call `requireAdmin`

**Checked** every `admin*` case and the other admin-only cases (listUsers, user summaries, settings, analytics, funnel, errors, broadcast, site config, launch mode, test accounts) in both ports.

`targetId()` only allows acting on another user after `requireAdmin`.

**Result:** OK, no change.

## 3. Public actions return no personal data

| Action | Finding | Fix |
|---|---|---|
| `status` | Returned `mailAlias` with the raw `MAIL_ALIAS_ERR` text. That text comes from a Gmail exception and can contain an email address. | **Fixed.** `status` now returns only `'ok'` or `'no'`. Admins see the details as `mailStatus.aliasError` in adminSettings, with emails and tokens redacted. The port has `aliasError: null` for parity. |
| `siteConfig` | Returns the accessibility coordinator's name, phone and email. | **Intentional.** The accessibility statement must publish this by law, and the admin enters it in site settings. No user data. |
| `publicChat` | No user data in the prompt (APP_GUIDE + FAQ only). | OK. |
| `publicContact` | Stores the message and mails admins. Returns only `{ok}`. | OK. |
| `landing` | Anonymous counters only. | OK. |
| `requestReset` | Always answers `{ok:true}`, so it doesn't reveal which addresses exist. | OK. |

## 4. Rate limits on register, login, reset and publicChat

**register:**
- `REG_PER_HOUR` (default 300) for everyone.
- Same in the port.
- OK.

**login:**
- 5 failed tries per email lock the account for 15 minutes (`login_locked`).
- Same in the port.
- OK.
- **Known trade-off:** someone who knows an address can keep that user locked out. Accepted: the lock is short, and an IP-based limit isn't possible in Apps Script.

**requestReset:**
- Had only a 1-minute gap per address.
- Reset mail is *critical*, so it skips the mail reserve. An attacker could drain the daily quota (100 on a free account) and block other users' resets and verification codes.
- **Fixed:** at most 5 per day per address and 200 per hour for everyone. Requests over a cap still answer `{ok:true}`, so they don't reveal anything, and are logged as `reset_capped`.
- Ported to `auth.ts` with the same counters.

**publicChat:**
- 200 per day for everyone, plus 15 per day per client id.
- The client id is chosen by the browser and can be faked. The global cap still bounds the cost.
- Accepted, no change.

**clientError:** already capped at 500 per hour.

**New: server-error log:** capped at 200 per hour.

## 5. Input length limits

**Checked:**
- names: 60
- post and comment text
- chat history: 12 messages × 1200 characters
- publicChat: 500 characters
- weeks: 400 per call, 20 KB each
- docs: 300 per call
- photos: 3 MB
- client errors: clipped per field
- contact form
- tracker definitions

**Found:** passwords had no maximum length. Each password is hashed with 5000 SHA-256 rounds, so a multi-megabyte password on login or register costs a lot of CPU time.

**Fixed:**
- Passwords are limited to `MAX_PASSWORD = 200` characters.
- `passwordProblem` rejects longer ones with the message "הסיסמה ארוכה מדי (עד 200 תווים)". An English translation is added at the end of `src/i18n-en.ts`.
- `checkPassword` returns early, without hashing, when the input is over 200 characters.
- Same rule in `logic.ts`.

## 6. No emails or tokens in responses or logs

**Found:**
- `audit('', 'login_locked', email)` stored the full address in the Audit sheet.
- `clientError` removed emails but kept everything else, so a stack trace or message could carry a session token (`id.expiry.version.signature`), an API key, or `token=...` from a URL.

**Fixed:**
- **New `redact()`** in `server.js` and `logic.ts`. It replaces:
  - emails with `[email]`
  - session tokens with `[token]`
  - `sk-…`/`pk_…`-style keys with `[secret]`
  - `token=` / `password:` / `authorization=` values with `[hidden]`
- `redact()` is applied in four places:
  - every `audit()` detail
  - every stored client-error field
  - the new server-error log
  - `aliasError`
- `login_locked` now stores a masked address (`d***@x.com`).

**Checked:** API responses never include `pass`/`salt`/token versions. `publicUser` and `listUserRow` leave them out, and listUsers was already limited to statistics. `Logger.log` calls only log exceptions.

## 7. Related change: server errors are recorded

Before this change, unexpected exceptions were returned to the client and then lost.

Now `doPost` logs exceptions to the Errors sheet when they aren't a Hebrew rule message (meaning they are real code bugs). Each row has:
- screen `server:<action>`
- the error message and stack, redacted
- no request body

The port logs to the `errors` table in the same way.

These rows feed the admin errors screen and the new daily digest.

## Not changed (noted)

- The CORS allow-list and Paddle signature check were reviewed and are fine.
- Strava tokens are stored server-side only.
- `siteConfig` publishes the accessibility contact on purpose (see §3).
