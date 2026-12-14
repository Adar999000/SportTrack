/**
 * Kudos ("פירגון"): every month you may give friends up to 100 coins from an allowance (your own coins are never used).
 * Server actions: giveKudos {to, amount}, kudosState {markSeen?}. Also: shareReward (+5 once a day for sharing).
 */
import { call, hasBackend } from './api';
import { currentUser } from './session';

export interface KudosGiftView { userId: string; name: string; amount: number; at: string }
export interface KudosState {
  allowance: number; month: string; given: number; left: number; canGive: boolean; reason: string; receivedTotal: number;
  recentGiven: KudosGiftView[]; recentReceived: KudosGiftView[]; newReceived: KudosGiftView[];
}
export interface Friend { userId: string; name: string; photoId: string | null }

export const kudosState = (markSeen = false) => call<KudosState>('kudosState', markSeen ? { markSeen: true } : {});
export const giveKudos = (to: string, amount: number) => call<{ ok: true; to: string; amount: number; left: number; allowance: number }>('giveKudos', { to, amount });

let friendsCache: { owner: string; at: number; list: Promise<Friend[]> } | null = null;
/** The signed-in user's friends (cached for 5 minutes). */
export function myFriends(): Promise<Friend[]> {
  const owner = currentUser()?.userId ?? '';
  if (!owner || !hasBackend()) return Promise.resolve([]);
  if (!friendsCache || friendsCache.owner !== owner || Date.now() - friendsCache.at > 300_000) {
    const list = call<{ friends: Friend[] }>('friends').then((r) => r.friends ?? []).catch(() => []);
    friendsCache = { owner, at: Date.now(), list };
  }
  return friendsCache.list;
}

/** +5 coins once a day for sharing; resolves to the coins awarded now (0 if already today or offline). */
export async function rewardShare(): Promise<number> {
  if (!currentUser() || !hasBackend()) return 0;
  try { return (await call<{ awarded: number }>('shareReward')).awarded || 0; } catch { return 0; }
}

let lastInbox = 0;
/** New kudos since the last look, marked seen on the server (at most once every 2 minutes). */
export async function takeNewKudos(): Promise<KudosGiftView[]> {
  if (!currentUser() || !hasBackend() || Date.now() - lastInbox < 120_000) return [];
  lastInbox = Date.now();
  try { return (await kudosState(true)).newReceived; } catch { return []; }
}
