/** Accountability partner ("שותף אחריות"): server actions partnerState / partnerRequest / partnerRespond / partnerEnd / partnerNudge. */
import { call, hasBackend } from './api';
import { currentUser } from './session';

export interface PartnerState {
  status: 'none' | 'out' | 'in' | 'active';
  partner: { userId: string; name: string; photoId: string | null } | null;
  /** Only while active: did the partner mark anything today? */
  markedToday: boolean | null;
  /** I already sent today's gentle reminder. */
  nudgedToday: boolean;
  newNudges: { name: string; at: string }[];
}

export const partnerState = (markSeen = false) => call<PartnerState>('partnerState', markSeen ? { markSeen: true } : {});
export const partnerRequest = (to: string) => call<PartnerState>('partnerRequest', { to });
export const partnerRespond = (accept: boolean) => call<PartnerState>('partnerRespond', { accept });
export const partnerEnd = () => call<PartnerState>('partnerEnd');
export const partnerNudge = () => call<{ ok: true }>('partnerNudge');

let lastLook = 0;
/** Reminders from my partner since the last look, marked seen (at most every 2 minutes). */
export async function takeNudges(): Promise<{ name: string; at: string }[]> {
  if (!currentUser() || !hasBackend() || Date.now() - lastLook < 120_000) return [];
  lastLook = Date.now();
  try { return (await partnerState(true)).newNudges; } catch { return []; }
}
