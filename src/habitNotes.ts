/**
 * Proactive notes about the newer habits (plan, water, protein, accountability partner). At most ONE a day, shared by
 * the assistant notes (nudges.ts) and the mascot peek (peek.ts), each still under its own switch in Settings.
 */
import { currentUser } from './session';
import { todayISO } from './dates';
import { planWaterProtein } from './deviceContext';
import { tr } from './i18n';

export interface HabitInput {
  hour: number;
  name: string;
  plan?: { state: string; next?: string };
  water?: { glasses: number; goal: number };
  protein?: { g: number; goal: number };
  /** My accountability partner already marked today (and I haven't). */
  partnerMarked?: { name: string } | null;
}

/** The one note for now, or null. Order: today's plan workout, water, protein in the evening, the partner. */
export function habitNote(i: HabitInput): { key: string; text: string } | null {
  const n = i.name;
  if (i.plan?.state === 'due' && i.hour >= 7 && i.hour < 20) {
    return { key: 'plan', text: i.plan.next ? tr`היום ${i.plan.next} בתוכנית שלך, ${n}. אפשר לכתוב לי "תתחיל לי את אימון התוכנית".` : tr`היום יש אימון בתוכנית שלך, ${n}.` };
  }
  if (i.water && i.hour >= 13 && i.hour < 21 && i.water.glasses < i.water.goal * 0.5) {
    return { key: 'water', text: tr`שתית ${i.water.glasses} כוסות מתוך ${i.water.goal}. כוס מים עכשיו? אפשר לכתוב לי "תוסיף לי כוס מים".` };
  }
  if (i.protein && i.hour >= 18 && i.hour < 23 && i.protein.g > 0 && i.protein.g < i.protein.goal * 0.6) {
    return { key: 'protein', text: tr`חסרים לך עוד ${Math.round(i.protein.goal - i.protein.g)} גרם חלבון היום. ארוחת ערב עם חלבון תסגור את הפער.` };
  }
  if (i.partnerMarked && i.hour >= 12 && i.hour < 22) {
    return { key: 'partner', text: tr`השותף שלך ${i.partnerMarked.name} סימן/ה היום. תורך? 💪` };
  }
  return null;
}

const usedKey = () => 'habitnote:' + (currentUser()?.userId ?? '') + ':' + todayISO();
/** Was today's habit note already shown (by either the chat notes or the peek)? */
export function habitNoteUsed(): boolean { try { return !!localStorage.getItem(usedKey()); } catch { return true; } }
function markUsed(key: string) { try { localStorage.setItem(usedKey(), key); } catch { /* ignore */ } }

let partnerCache: { at: number; v: { name: string } | null } | null = null;
async function partnerMarkedToday(myMarked: boolean): Promise<{ name: string } | null> {
  if (myMarked) return null;
  if (partnerCache && Date.now() - partnerCache.at < 30 * 60_000) return partnerCache.v;
  try {
    const { partnerState } = await import('./partner');
    const st = await partnerState();
    partnerCache = { at: Date.now(), v: st.status === 'active' && st.markedToday && st.partner ? { name: st.partner.name } : null };
  } catch { partnerCache = { at: Date.now(), v: null }; }
  return partnerCache.v;
}

/**
 * Take today's habit note if one fits now (and none was shown today). `myMarkedToday` = I already marked something
 * today (then the partner note isn't needed). Returns the text and marks the day as used.
 */
export async function takeHabitNote(myMarkedToday: boolean, hour = new Date().getHours()): Promise<string | null> {
  const u = currentUser();
  if (!u || habitNoteUsed()) return null; // each caller checks its own switch (assistant notes / peeks)
  const dev = planWaterProtein();
  const note = habitNote({
    hour, name: u.name?.split(' ')[0] ?? '', plan: dev.plan, water: dev.water, protein: dev.protein,
    partnerMarked: hour >= 12 && hour < 22 ? await partnerMarkedToday(myMarkedToday) : null,
  });
  if (!note) return null;
  markUsed(note.key);
  return note.text;
}
