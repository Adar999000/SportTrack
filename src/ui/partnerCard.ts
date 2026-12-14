import { icon } from './icons';
/**
 * "שותף אחריות" on the Today screen: whether my partner marked today and a gentle reminder (once a day), or a pending
 * request to accept. Hidden when there is no partner. Choosing a partner happens in a friend's profile (openFriend).
 */
import { t, tr } from '../i18n';
import { track } from '../analytics';
import { partnerEnd, partnerNudge, partnerRequest, partnerRespond, partnerState, takeNudges, type PartnerState } from '../partner';
import { avatar } from './avatar';
import { confirmButton, h, toast } from './dom';

export function partnerCard(): HTMLElement {
  const box = h('section', { class: 'card stack partner-card', hidden: true, 'aria-live': 'polite' });
  const draw = (st: PartnerState) => {
    if (st.status === 'none' || !st.partner) { box.hidden = true; box.replaceChildren(); return; }
    const p = st.partner;
    const who = h('div', { class: 'kudos-who' }, avatar(p.name, p.photoId, 40), h('strong', null, p.name));
    const end = confirmButton(st.status === 'active' ? t('הפסקת השותפות') : t('ביטול'), t('הקש שוב לאישור'), async () => {
      try { draw(await partnerEnd()); } catch (e: any) { toast(t(e.message)); }
    }, 'link-btn small');
    box.hidden = false;
    if (st.status === 'in') {
      box.replaceChildren(h('h2', { class: 'card-title' }, t('שותף אחריות')), who,
        h('p', null, tr`${p.name} מבקש/ת שתהיו שותפי אחריות: כל אחד רואה אם השני סימן היום, ואפשר לשלוח תזכורת עדינה פעם ביום.`),
        h('div', { class: 'partner-actions' },
          h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => { try { draw(await partnerRespond(true)); track('partner:accept'); } catch (e: any) { toast(t(e.message)); } } }, t('אישור')),
          h('button', { class: 'btn', type: 'button', onclick: async () => { try { draw(await partnerRespond(false)); } catch (e: any) { toast(t(e.message)); } } }, t('לא תודה'))));
      return;
    }
    if (st.status === 'out') {
      box.replaceChildren(h('h2', { class: 'card-title' }, t('שותף אחריות')), who, h('p', { class: 'hint' }, tr`מחכים לאישור של ${p.name}.`), end);
      return;
    }
    const nudge = h('button', { class: 'btn', type: 'button', disabled: st.nudgedToday || st.markedToday === true, onclick: async () => {
      try { await partnerNudge(); track('partner:nudge'); toast(tr`שלחנו ל${p.name} תזכורת עדינה`); draw({ ...st, nudgedToday: true }); } catch (e: any) { toast(t(e.message)); }
    } }, icon('bell', 16), ' ', t('תזכורת עדינה'));
    box.replaceChildren(h('h2', { class: 'card-title' }, t('שותף אחריות')), who,
      h('p', { class: 'partner-status' }, st.markedToday ? tr`✅ ${p.name} כבר סימן/ה היום` : tr`⏳ ${p.name} עוד לא סימן/ה היום`),
      st.markedToday ? '' : nudge,
      st.nudgedToday && !st.markedToday ? h('p', { class: 'hint' }, t('שלחת תזכורת היום. אפשר שוב מחר.')) : '',
      end);
  };
  partnerState().then(draw).catch(() => {});
  return box;
}

/** In a friend's profile: ask them to be my accountability partner. */
export function partnerButton(friendId: string, name: string): HTMLElement {
  return h('button', { class: 'btn', type: 'button', onclick: async () => {
    try {
      const st = await partnerRequest(friendId);
      track('partner:request');
      toast(st.status === 'active' ? tr`את/ה ו${name} שותפי אחריות מעכשיו` : tr`שלחנו ל${name} בקשה להיות שותף/ת אחריות`);
    } catch (e: any) { toast(t(e.message)); }
  } }, '🤝 ', t('הצעה להיות שותפי אחריות'));
}

/** Shows "X שלח/ה לך תזכורת עדינה" for reminders that arrived since the last look. */
export async function showNudges(): Promise<void> {
  const fresh = await takeNudges();
  if (fresh.length) toast(tr`${fresh[fresh.length - 1].name} שלח/ה לך תזכורת עדינה: עוד לא סימנת היום 💪`);
}
