/**
 * Owner launch checklist (T68): green / red checks from `adminSettings.readiness` (backend T69). Secrets arrive as
 * booleans only; no key or id value ever reaches the client.
 */
import { t, tr } from './i18n';

export type CheckState = 'ok' | 'bad' | 'warn' | 'unknown';
export interface Check { id: string; label: string; state: CheckState; detail: string; fix?: string }

/** `adminSettings.readiness` (apps-script/server.js readiness()). */
export interface Readiness {
  proEnabled: boolean;
  paddleApiKey: boolean; paddleEnv: 'sandbox' | 'live';
  priceMonthly: boolean; priceYearly: boolean; priceFounding: boolean;
  openaiKey: boolean; model: string;
  aiBudget: number; aiSpent: number;
  mailLeftToday: number;
  launchMode: boolean;
  stravaConfigured: boolean; spotifyConfigured: boolean;
  lastBackupAt: string | null;
  webhookLastSeenAt: string | null; webhookLastOkAt: string | null;
}
export interface ReadinessInput { now: number; readiness?: Readiness; mail?: { reserve: number }; launch?: { since?: string | null } }

const fmtDate = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const usd = (n: number) => '$' + (Number.isInteger(n) ? String(n) : n.toFixed(2));
const DAY = 864e5;

export function readinessChecks(s: ReadinessInput): Check[] {
  const r = s.readiness;
  if (!r) return [{ id: 'server', label: t('מוכנות להשקה'), state: 'unknown', detail: t('השרת עוד לא מדווח על זה') }];
  const out: Check[] = [];

  out.push(r.proEnabled
    ? { id: 'pro', label: t('מנויי Pro פעילים'), state: 'ok', detail: t('PRO_ENABLED פעיל') }
    : { id: 'pro', label: t('מנויי Pro פעילים'), state: 'bad', detail: t('כבוי: אין מנויים ואין הצעות'), fix: t('Script properties: PRO_ENABLED = 1, רק אחרי שמפתחות Paddle ומזהי המחיר מוגדרים.') });

  if (!r.paddleApiKey) out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'bad', detail: t('חסר'), fix: t('Script properties: PADDLE_API_KEY (מ-Paddle ← Developer tools ← Authentication).') });
  else if (r.paddleEnv === 'live') out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'ok', detail: t('מוגדר, סביבה: live') });
  else out.push({ id: 'paddle', label: t('מפתח Paddle'), state: 'warn', detail: t('מוגדר, סביבה: sandbox (בדיקות)'), fix: t('Script properties: PADDLE_ENV = live כשמוכנים לחיוב אמיתי.') });

  const miss = ([['monthly', r.priceMonthly], ['yearly', r.priceYearly], ['founding', r.priceFounding]] as const).filter(([, v]) => !v).map(([k]) => k);
  out.push(miss.length
    ? { id: 'prices', label: t('מזהי מחיר ב-Paddle'), state: 'bad', detail: tr`חסרים: ${miss.join(', ')}`, fix: t('Script properties: PADDLE_PRICE_MONTHLY, PADDLE_PRICE_YEARLY, PADDLE_PRICE_FOUNDING (מזהי pri_ מ-Paddle).') }
    : { id: 'prices', label: t('מזהי מחיר ב-Paddle'), state: 'ok', detail: t('חודשי, שנתי ומייסדים מוגדרים') });

  // webhook: Paddle must reach the server, and the server must verify it with the API
  const ok = r.webhookLastOkAt ? Date.parse(r.webhookLastOkAt) : 0;
  const seen = r.webhookLastSeenAt ? Date.parse(r.webhookLastSeenAt) : 0;
  const hookFix = t('ב-Paddle ← Developer tools ← Notifications: כתובת ה-webhook היא כתובת השרת (web app). ודאו ש-PADDLE_API_KEY שייך לאותה סביבה.');
  if (ok) out.push({ id: 'webhook', label: t('Webhook מ-Paddle'), state: 'ok', detail: tr`אומת לאחרונה ${fmtDate(r.webhookLastOkAt!)}` });
  else if (seen) out.push({ id: 'webhook', label: t('Webhook מ-Paddle'), state: 'bad', detail: tr`מגיע (${fmtDate(r.webhookLastSeenAt!)}) אבל עוד לא אומת מול Paddle`, fix: hookFix });
  else { const expect = r.proEnabled || r.paddleApiKey; out.push({ id: 'webhook', label: t('Webhook מ-Paddle'), state: expect ? 'warn' : 'unknown', detail: t('עוד לא הגיע webhook'), fix: expect ? hookFix : undefined }); }

  out.push(r.openaiKey
    ? { id: 'openai', label: t('מפתח OpenAI'), state: 'ok', detail: tr`מוגדר · מודל ${r.model}` }
    : { id: 'openai', label: t('מפתח OpenAI'), state: 'bad', detail: t('חסר: העוזר והתוכנית השבועית לא יעבדו'), fix: t('Script properties: OPENAI_API_KEY.') });

  const pct = r.aiBudget > 0 ? Math.round((r.aiSpent / r.aiBudget) * 100) : 100;
  const spent = tr`נוצלו ${usd(r.aiSpent)} מתוך ${usd(r.aiBudget)} החודש (${pct}%)`;
  if (r.aiBudget <= 0) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'bad', detail: t('אין תקרה: העוזר עצור'), fix: t('בכרטיס ההגדרות: "תקרה חודשית בדולרים", או Script properties: MONTHLY_AI_BUDGET.') });
  else if (pct >= 100) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'bad', detail: spent, fix: t('להעלות את התקרה בכרטיס ההגדרות (MONTHLY_AI_BUDGET).') });
  else if (pct >= 80) out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'warn', detail: spent, fix: t('קרוב לתקרה: לשקול להעלות אותה לפני ההשקה.') });
  else out.push({ id: 'budget', label: t('תקציב עוזר AI'), state: 'ok', detail: spent });

  const reserve = s.mail?.reserve ?? 20;
  if (r.mailLeftToday < 0) out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: 'unknown', detail: t('לא ידוע') });
  else if (r.mailLeftToday <= reserve) out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: 'bad', detail: tr`נשארו ${r.mailLeftToday} (שמורים ${reserve} לקודים)`, fix: t('להפעיל את "מצב השקה" כדי לחסוך מיילי אימות. המכסה מתחדשת מחר.') });
  else out.push({ id: 'mail', label: t('מכסת מיילים להיום'), state: r.mailLeftToday <= reserve * 2 ? 'warn' : 'ok', detail: tr`נשארו ${r.mailLeftToday} מיילים היום` });

  out.push(r.launchMode
    ? { id: 'launch', label: t('מצב השקה'), state: 'ok', detail: s.launch?.since ? tr`פעיל מאז ${fmtDate(s.launch.since)}` : t('פעיל') }
    : { id: 'launch', label: t('מצב השקה'), state: 'warn', detail: t('כבוי'), fix: t('ביום ההשקה: "מצב השקה" בכרטיס ההגדרות (LAUNCH_MODE).') });

  out.push(r.stravaConfigured
    ? { id: 'strava', label: 'Strava', state: 'ok', detail: t('מוגדר') }
    : { id: 'strava', label: 'Strava', state: 'warn', detail: t('לא מוגדר: ייבוא מ-Strava כבוי'), fix: t('Script properties: STRAVA_CLIENT_ID ו-STRAVA_CLIENT_SECRET.') });
  out.push(r.spotifyConfigured
    ? { id: 'spotify', label: 'Spotify', state: 'ok', detail: t('מוגדר') }
    : { id: 'spotify', label: 'Spotify', state: 'warn', detail: t('לא מוגדר: רק נגן מוטמע'), fix: t('בכרטיס ההגדרות: "Client ID של אפליקציית Spotify".') });

  const last = r.lastBackupAt ? Date.parse(r.lastBackupAt) : NaN;
  const backupFix = t('"גיבוי עכשיו" בכרטיס ההגדרות, ולבדוק שהטריגר היומי פעיל.');
  if (!Number.isFinite(last)) out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'bad', detail: t('אין גיבויים'), fix: backupFix });
  else if (s.now - last > 2 * DAY) out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'bad', detail: tr`לפני ${Math.floor((s.now - last) / DAY)} ימים`, fix: backupFix });
  else out.push({ id: 'backup', label: t('גיבוי אחרון'), state: 'ok', detail: fmtDate(r.lastBackupAt!) });

  return out;
}

/** Counts for the card header. */
export const readinessSummary = (c: Check[]) => ({ ok: c.filter((x) => x.state === 'ok').length, bad: c.filter((x) => x.state === 'bad').length, total: c.length });
