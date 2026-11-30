/**
 * Strava OAuth redirect target (GET ?code&state or ?error&state). Shows a small Hebrew page and a link back to the app.
 * Deploy: supabase functions deploy strava-callback --no-verify-jwt
 */
import { readState, stravaConnect } from '../_shared/strava.ts';

const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
function page(title: string, text: string) {
  const app = (Deno.env.get('APP_URL') || 'https://adar999000.github.io/SportTrack/') + '#workout';
  const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>משמעת אישית</title>' +
    '<body dir="rtl" style="font-family:system-ui,sans-serif;background:#f3f2ec;color:#121410;display:grid;place-items:center;min-height:90vh;margin:0">' +
    '<div style="background:#fff;padding:28px;border-radius:14px;max-width:340px;text-align:center;border-top:6px solid #c6f432"><h1 style="margin:0 0 8px">' + esc(title) + '</h1><p>' + esc(text) + '</p>' +
    '<a href="' + esc(app) + '" style="display:inline-block;margin-top:8px;background:#14160f;color:#c6f432;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:800">חזרה לאפליקציה</a></div></body>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

Deno.serve(async (request) => {
  const p = new URL(request.url).searchParams;
  const uid = await readState(p.get('state') || '');
  if (!uid) return page('החיבור נכשל', 'הקישור פג תוקף. נסו שוב מתוך האפליקציה.');
  if (p.get('error')) return page('החיבור בוטל', 'לא אישרתם גישה ל-Strava.');
  try {
    const [title, text] = await stravaConnect(uid, p.get('code') || '');
    return page(title, text);
  } catch (e) {
    console.error(e);
    return page('החיבור נכשל', 'משהו השתבש. נסו שוב מתוך האפליקציה.');
  }
});
