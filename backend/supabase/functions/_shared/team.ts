/**
 * Official team posts (ensureTeamPosts in server.js): three welcome posts and an image series once, then the content
 * calendar (one TEAM_DRIP post every DRIP_EVERY). Each step is claimed through a counter so two feeds loading at the
 * same moment can't post twice. A migrated project starts with TEAM_SEEDED / TEAM_SEEDED2 / TEAM_DRIP_N set by the export.
 */
import { admin, bump, getSetting, must, setSetting, shortId } from './ctx.ts';
import { DRIP_EVERY, TEAM_DRIP, TEAM_IMAGE_POSTS, TEAM_WELCOME_POSTS } from './logic.ts';

/** True for exactly one caller per key. */
async function claim(key: string): Promise<boolean> {
  try { await bump('team-' + key, 1, 365 * 864e2, 'taken'); return true; } catch { return false; }
}

const teamRow = (text: string, at: number, image?: string) =>
  ({ id: shortId(10), author_id: null, team: true, at: new Date(at).toISOString(), visibility: 'all', kind: 'text', text, data: image ? { image: 'team/' + image + '.webp' } : null, status: 'ok' });

export async function ensureTeamPosts() {
  const now = Date.now();
  if (!(await getSetting<string>('TEAM_SEEDED2', '')) && (await claim('seed2'))) {
    await setSetting('TEAM_SEEDED2', '1');
    must(await admin().from('posts').insert(TEAM_IMAGE_POSTS.map((x, i) => teamRow(x[1], now - (TEAM_IMAGE_POSTS.length - i) * 60000, x[0]))), 'team');
  }
  const n = Number(await getSetting<string>('TEAM_DRIP_N', '0')) || 0;
  const last = Number(await getSetting<string>('TEAM_DRIP_LAST', '0')) || 0;
  if (n < TEAM_DRIP.length && now - last >= DRIP_EVERY && (await claim('drip-' + n))) {
    await setSetting('TEAM_DRIP_N', String(n + 1));
    await setSetting('TEAM_DRIP_LAST', String(now));
    must(await admin().from('posts').insert(teamRow(TEAM_DRIP[n][1], now, TEAM_DRIP[n][0])), 'team');
  }
  if (!(await getSetting<string>('TEAM_SEEDED', '')) && (await claim('seed1'))) {
    await setSetting('TEAM_SEEDED', '1');
    must(await admin().from('posts').insert(TEAM_WELCOME_POSTS.map((t, i) => teamRow(t, now - (TEAM_WELCOME_POSTS.length - i) * 60000))), 'team');
  }
}
