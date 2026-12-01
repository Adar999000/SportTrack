/**
 * Strava (smart watches): connect, import recent activities, disconnect. Ported from server.js.
 * Env: STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET (secrets), STRAVA_STATE_SECRET (optional; the service key is used otherwise),
 * APP_URL (where the callback page sends people back). Strava's "Authorization Callback Domain" = the project's domain;
 * redirect = <SUPABASE_URL>/functions/v1/strava-callback (deploy that function with --no-verify-jwt).
 * Tokens live in the server-only table strava_tokens.
 */
import { admin, audit, env, fail, type Me, must, type Req } from './ctx.ts';
import { safeEqual, stravaActivities } from './logic.ts';

export const stravaConfigured = () => !!(env('STRAVA_CLIENT_ID') && env('STRAVA_CLIENT_SECRET'));
const redirectUri = () => env('SUPABASE_URL').replace(/\/$/, '') + '/functions/v1/strava-callback';
const stateSecret = () => env('STRAVA_STATE_SECRET') || env('SUPABASE_SERVICE_ROLE_KEY');

async function hmac(text: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(stateSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('strava.' + text)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Signed, short-lived state so the callback knows which user connected. */
export async function stravaState(uid: string) { const p = uid + '.' + (Date.now() + 15 * 60000); return p + '.' + (await hmac(p)); }
export async function readState(state: string): Promise<string | null> {
  const parts = String(state).split('.');
  if (parts.length !== 3) return null;
  const p = parts[0] + '.' + parts[1];
  return safeEqual(await hmac(p), parts[2]) && Number(parts[1]) > Date.now() ? parts[0] : null;
}

export async function stravaStatus(me: Me) {
  const t = must(await admin().from('strava_tokens').select('athlete').eq('user_id', me.id).maybeSingle(), 'strava') as { athlete: string } | null;
  return { configured: stravaConfigured(), connected: !!t, athlete: t?.athlete || '' };
}

export async function stravaAuthUrl(me: Me) {
  if (!stravaConfigured()) fail('החיבור ל-Strava עוד לא הוגדר על ידי מנהל האפליקציה');
  return {
    url: 'https://www.strava.com/oauth/authorize?client_id=' + encodeURIComponent(env('STRAVA_CLIENT_ID')) +
      '&response_type=code&approval_prompt=auto&scope=read,activity:read_all&redirect_uri=' + encodeURIComponent(redirectUri()) +
      '&state=' + encodeURIComponent(await stravaState(me.id)),
  };
}

async function tokenCall(body: Record<string, string>) {
  const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', body: new URLSearchParams({ client_id: env('STRAVA_CLIENT_ID'), client_secret: env('STRAVA_CLIENT_SECRET'), ...body }) });
  return { ok: r.ok, out: await r.json().catch(() => ({})) };
}

/** Exchange the code from the callback and store the tokens. Returns the page title + text to show. */
export async function stravaConnect(uid: string, code: string): Promise<[string, string]> {
  const p = must(await admin().from('profiles').select('id').eq('id', uid).maybeSingle(), 'profile');
  if (!p) return ['החיבור נכשל', 'המשתמש לא נמצא.'];
  const { ok, out } = await tokenCall({ code, grant_type: 'authorization_code' });
  if (!ok || !out.refresh_token) return ['החיבור נכשל', 'Strava לא אישר את החיבור. נסו שוב.'];
  const athlete = ((out.athlete && out.athlete.firstname) || '') + ' ' + ((out.athlete && out.athlete.lastname) || '');
  must(await admin().from('strava_tokens').upsert({ user_id: uid, access: out.access_token, refresh: out.refresh_token, expires: Number(out.expires_at) || 0, athlete }), 'strava');
  await audit(uid, 'strava_connected', '');
  return ['Strava חובר! ⌚', 'האימונים מהשעון יופיעו באפליקציה תחת "אימונים מתועדים".'];
}

async function accessToken(me: Me): Promise<string> {
  const t = must(await admin().from('strava_tokens').select('*').eq('user_id', me.id).maybeSingle(), 'strava') as { access: string; refresh: string; expires: number } | null;
  if (!t) fail('Strava לא מחובר');
  if (Number(t!.expires) * 1000 > Date.now() + 60000) return t!.access;
  const { ok, out } = await tokenCall({ grant_type: 'refresh_token', refresh_token: t!.refresh });
  if (!ok || !out.access_token) fail('החיבור ל-Strava פג. צריך להתחבר מחדש');
  await admin().from('strava_tokens').update({ access: out.access_token, refresh: out.refresh_token || t!.refresh, expires: Number(out.expires_at) || 0 }).eq('user_id', me.id);
  return out.access_token;
}

export async function stravaImport(me: Me, req: Req) {
  const token = await accessToken(me);
  const after = Number(req.after) || 0;
  const r = await fetch('https://www.strava.com/api/v3/athlete/activities?per_page=50' + (after ? '&after=' + Math.floor(after / 1000) : ''), { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) fail('לא הצלחתי להביא אימונים מ-Strava (' + r.status + ')');
  return { activities: stravaActivities(await r.json().catch(() => [])) };
}

export async function stravaDisconnect(me: Me) {
  await admin().from('strava_tokens').delete().eq('user_id', me.id);
  return { ok: true };
}
