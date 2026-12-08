/** Meetups I'm going to, kept on the device for reminders (read by the peek bar, written by the feed). */
import { currentUser } from './session';

export const REMIND_KEY = () => 'meetups:' + (currentUser()?.userId ?? '');
export function myMeetups(): { id: string; title: string; when: string; location: string }[] {
  try { return JSON.parse(localStorage.getItem(REMIND_KEY()) || '[]'); } catch { return []; }
}
