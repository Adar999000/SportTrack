import { icon } from './icons';
/** "פרגן": give a friend coins from the monthly kudos allowance (10 / 20 / 50 or any amount up to what is left). */
import { t, tr } from '../i18n';
import { track } from '../analytics';
import { giveKudos, kudosState, myFriends, takeNewKudos, type Friend } from '../kudos';
import { avatar } from './avatar';
import { partnerButton } from './partnerCard';
import { h, openSheet, toast } from './dom';

export function openKudos(friend: Friend, onDone?: () => void): void {
  const body = h('div', { class: 'stack kudos-sheet' }, h('p', { class: 'muted' }, t('טוען…')));
  const close = openSheet(tr`פרגון ל${friend.name}`, body);
  kudosState().then((st) => {
    if (!st.canGive) { body.replaceChildren(h('p', { class: 'hint' }, t(st.reason))); return; }
    if (st.left <= 0) { body.replaceChildren(h('p', { class: 'hint' }, t('מכסת הפירגון של החודש נגמרה. היא מתחדשת ב-1 לחודש'))); return; }
    let amount = Math.min(10, st.left);
    const left = h('p', { class: 'kudos-left', 'aria-live': 'polite' }, tr`נשארו לך ${st.left} מתוך ${st.allowance} החודש`);
    const custom = h('input', { class: 'input', type: 'number', inputmode: 'numeric', min: 1, max: st.left, step: 1, id: 'kudos-amount', 'aria-label': t('סכום חופשי'), placeholder: t('סכום חופשי') }) as HTMLInputElement;
    const presets = h('div', { class: 'seg kudos-presets', role: 'group', 'aria-label': t('כמה מטבעות') },
      ...[10, 20, 50].map((n) => h('button', {
        type: 'button', disabled: n > st.left, 'aria-pressed': String(n === amount),
        onclick: (e: Event) => { amount = n; custom.value = ''; presets.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); },
      }, String(n))));
    custom.addEventListener('input', () => {
      const v = Math.floor(Number(custom.value));
      if (v > 0) { amount = Math.min(v, st.left); presets.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); }
    });
    const send = h('button', { class: 'btn btn-primary', type: 'submit' }, t('פרגן'));
    body.replaceChildren(h('form', { class: 'stack', onsubmit: async (e: Event) => {
      e.preventDefault();
      if (!(amount >= 1 && amount <= st.left)) { toast(t('סכום לא תקין')); return; }
      send.setAttribute('disabled', '');
      try {
        const r = await giveKudos(friend.userId, amount);
        track('kudos:give');
        close();
        toast(tr`פירגנת ל${friend.name} ${r.amount} מטבעות. נשארו לך ${r.left} החודש`);
        onDone?.();
      } catch (ex: any) { toast(t(ex.message)); send.removeAttribute('disabled'); }
    } },
      h('div', { class: 'kudos-who' }, avatar(friend.name, friend.photoId, 40), h('strong', null, friend.name)),
      h('p', { class: 'hint' }, t('המטבעות יוצאים ממכסת הפירגון החודשית שלך, לא מהיתרה שלך.')),
      presets, custom, left, send));
  }).catch((e) => body.replaceChildren(h('p', { class: 'form-error' }, t(e.message))));
}

/** A "פרגן" button shown only when `userId` is one of my friends. */
export function kudosButton(friend: Friend, cls = 'btn btn-sm kudos-btn'): HTMLElement {
  const b = h('button', { class: cls, type: 'button', hidden: true, onclick: () => openKudos(friend), 'aria-label': tr`פרגן ל${friend.name}` }, icon('gift', 16), ' ', t('פרגן'));
  myFriends().then((list) => { b.hidden = !list.some((f) => f.userId === friend.userId); });
  return b;
}

/** A friend's mini profile with the kudos button. */
export function openFriend(friend: Friend): void {
  openSheet(friend.name, h('div', { class: 'stack friend-profile' },
    h('div', { class: 'kudos-who' }, avatar(friend.name, friend.photoId, 64), h('strong', null, friend.name)),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => openKudos(friend) }, icon('gift', 16), ' ', t('פרגן')),
    partnerButton(friend.userId, friend.name),
    h('p', { class: 'hint' }, t('שותפי אחריות רואים רק אם השני סימן היום, ויכולים לשלוח תזכורת עדינה פעם ביום. רק באישור של שניכם, ואפשר לבטל בכל רגע.'))));
}

/** "My friends" card: each friend with a kudos button; tap a name for the mini profile. */
export function friendsCard(): HTMLElement {
  const list = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, t('טוען חברים…')));
  const allowance = h('p', { class: 'hint' });
  myFriends().then((friends) => {
    list.replaceChildren(...(friends.length ? friends.map((f) => h('div', { class: 'friend-row' },
      h('button', { class: 'friend-open', type: 'button', onclick: () => openFriend(f) }, avatar(f.name, f.photoId, 36), h('span', null, f.name)),
      h('button', { class: 'btn btn-sm kudos-btn', type: 'button', onclick: () => openKudos(f, refresh), 'aria-label': tr`פרגן ל${f.name}` }, icon('gift', 16), ' ', t('פרגן'))))
      : [h('p', { class: 'hint' }, t('עוד אין לך חברים באפליקציה. הזמינו חבר עם הקישור למעלה.'))]));
  });
  const refresh = () => kudosState().then((st) => { allowance.textContent = tr`פירגון: נשארו לך ${st.left} מתוך ${st.allowance} מטבעות החודש. מתחדש ב-1 לחודש.`; }).catch(() => {});
  refresh();
  return h('section', { class: 'card stack friends-card' }, h('h2', { class: 'card-title' }, t('החברים שלי')), allowance, list);
}

/** Shows "X פירגן/ה לך Y מטבעות" for kudos that arrived since the last look. */
export async function showNewKudos(): Promise<void> {
  const fresh = await takeNewKudos();
  fresh.slice(0, 3).forEach((k, i) => setTimeout(() => toast(tr`${k.name} פירגן/ה לך ${k.amount} מטבעות`), i * 2800));
}
