/**
 * Owner launch checklist (T68): green / red checks from adminSettings (+ stravaStatus). Booleans only: no key or
 * id value ever reaches the client. Items the server doesn't report yet are "unknown", not red.
 */
import { t, tr } from './i18n';

export type CheckState = 'ok' | 'bad' | 'warn' | 'unknown';
export interface Check { id: string; label: string; state: CheckState; detail: string; fix?: string }

export interface ReadinessInput {
  now: number;
  subscriptions?: { enabled?: boolean };
  ai?: { spend: number; budget: number };
  mail?: { left: number; reserve: number; skippedToday?: number };
  launch?: { on: boolean; since?: string | null };
  config?: { spotifyClientId?: string };
  backups?: { at: string }[];
  /** Requested from backend: booleans for secrets and ids. */
  readiness?: { openaiKey?: boolean; paddleKey?: boolean; paddleEnv?: string; prices?: { monthly?: boolean; yearly?: boolean; founding?: boolean } };
  strava?: { configured?: boolean } | null;
}

const fmtDate = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const usd = (n: number) => '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2));

export function readinessChecks(s: ReadinessInput): Check[] {
  const out: Check[] = [];
  const r = s.readiness;
  const unknown = (id: string, label: string): Check => ({ id, label, state: 'unknown', detail: t('השרת עוד לא מדווח על זה') });

  // Pro
  out.push(s.subscriptions?.enabled
    ? { id: 'pro', label: t('מנויי Pro פעילים'), state: 'ok', detail: t('PRO_ENABLED פעיל') }
    : { id: 'pro', label: t('מנויי Pro פעילים'), state: 'bad', detail: t('כבוי: אין מנויים ואין הצעות'), fix: t('Script properties: PRO_ENABLED = 1, רק אחרי שמפתחות Paddle ומזהי המחיר מוגדרים.') });

  // Paddle key
  if (!r || r.paddleKey === undefined) out.push(unknown('paddle', t('מפתח Paddle')));
  else if (!r.paddleKey) out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'bad', detail: t('חסר'), fix: t('Script properties: PADDLE_API_KEY (מ-Paddle ← Developer tools ← Authentication).') });
  else if (r.paddleEnv === 'live') out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'ok', detail: t('מוגדר, סביבה: live') });
  else out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'warn', detail: t('מוגדר, סביבה: sandbox (בדיקות)'), fix: t('Script properties: PADDLE_ENV = live כשמוכנים לחיוב אמיתי.') });

  // price ids
  if (!r?.prices) out.push(unknown('prices', t('מזהי מחיר ב-Paddle')));
  else {
    const miss = (['monthly', 'yearly', 'founding'] as const).filter((k) => !r.prices![k]);
    out.push(miss.length
      ? { id: 'prices', label: t('מזהי מחיר ב-Paddle'), state: 'bad', detail: tr`חסרים: ${miss.join(', ')}`, fix: t('Script properties: PADDLE_PRICE_MONTHLY, PADDLE_PRICE_YEARLY, PADDLE_PRICE_FOUNDING (מזהי pri_ מ-Paddle).') }
      : { id: 'prices', label: t('מזהי מחיר ב-Paddle'), state: 'ok', detail: t('חודשי, שנתי ומייסדים מוגדרים') });
  }

  // OpenAI
  if (!r || r.openaiKey === undefined) out.push(unknown('openai', t('מפתח OpenAI')));
  else out.push(r.openaiKey
    ? { id: 'openai', label: t('מפתח OpenAI'), state: 'ok', detail: t('מוגדר') }
    : { id: 'openai', label: t('מפתח OpenAI'), state: 'bad', detail: t('חסר: העוזר והתוכנית השבועית לא יעבדו'), fix: t('Script properties: OPENAI_API_KEY.') });

  // AI budget
  if (!s.ai) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'unknown', detail: '' });
  else {
    const pct = s.ai.budget > 0 ? Math.round((s.ai.spend / s.ai.budget) * 100) : 100;
    const detail = tr`נוצלו ${usd(s.ai.spend)} מתוך ${usd(s.ai.budget)} החודש (${pct}%)`;
    if (s.ai.budget <= 0) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'bad', detail: t('אין תקרה: העוזר עצור'), fix: t('בכרטיס ההגדרות: "תקרה חודשית בדולרים", או Script properties: MONTHLY_AI_BUDGET.') });
    else if (pct >= 100) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'bad', detail, fix: t('להעלות את התקרה בכרטיס ההגדרות (MONTHLY_AI_BUDGET).') });
    else if (pct >= 80) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'warn', detail, fix: t('קרוב לתקרה: לשקול להעלות אותה לפני ההשקה.') });
    else out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'ok', detail });
  }

  // mail
  if (!s.mail || s.mail.left < 0) out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: 'unknown', detail: t('לא ידוע') });
  else if (s.mail.left <= s.mail.reserve) out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: 'bad', detail: tr`נשארו ${s.mail.left} (שמורים ${s.mail.reserve} לקודים)`, fix: t('להפעיל את "מצב השקה" כדי לחסוך מיילי אימות. המכסה מתחדשת מחר.') });
  else out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: s.mail.left <= s.mail.reserve * 2 ? 'warn' : 'ok', detail: tr`נשארו ${s.mail.left} מיילים היום` });

  // launch mode
  out.push(s.launch?.on
    ? { id: 'launch', label: t('מצב השקה'), state: 'ok', detail: s.launch.since ? tr`פעיל מאז ${fmtDate(s.launch.since)}` : t('פעיל') }
    : { id: 'launch', label: t('מצב השקה'), state: 'warn', detail: t('כבוי'), fix: t('ביום ההשקה: "מצב השקה" בכרטיס ההגדרות (LAUNCH_MODE).') });

  // Strava, Spotify
  if (s.strava == null) out.push({ id: 'strava', label: 'Strava', state: 'unknown', detail: t('לא ידוע') });
  else out.push(s.strava.configured
    ? { id: 'strava', label: 'Strava', state: 'ok', detail: t('מוגדר') }
    : { id: 'strava', label: 'Strava', state: 'warn', detail: t('לא מוגדר: ייבוא מ-Strava כבוי'), fix: t('Script properties: STRAVA_CLIENT_ID ו-STRAVA_CLIENT_SECRET.') });
  out.push(s.config?.spotifyClientId
    ? { id: 'spotify', label: 'Spotify', state: 'ok', detail: t('מוגדר') }
    : { id: 'spotify', label: 'Spotify', state: 'warn', detail: t('לא מוגדר: רק נגן מוטמע'), fix: t('בכרטיס ההגדרות: "Client ID של אפליקציית Spotify".') });

  // backup
  const last = (s.backups ?? []).map((b) => Date.parse(b.at)).filter(Number.isFinite).sort((a, b) => b - a)[0];
  const backupFix = t('"גיבוי עכשיו" בכרטיס ההגדרות, ולבדוק שהטריגר היומי פעיל.');
  if (!last) out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'bad', detail: t('אין גיבויים'), fix: backupFix });
  else if (s.now - last > 2 * 864e5) out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'bad', detail: tr`לפני ${Math.floor((s.now - last) / 864e5)} ימים`, fix: backupFix });
  else out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'ok', detail: fmtDate(new Date(last).toISOString()) });

  return out;
}

/** Counts for the card header. */
export const readinessSummary = (c: Check[]) => ({ ok: c.filter((x) => x.state === 'ok').length, bad: c.filter((x) => x.state === 'bad').length, total: c.length });
