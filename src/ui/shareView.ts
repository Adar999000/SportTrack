import { track } from '../analytics';
import { brandIcon } from './brandIcons';
import { icon } from './icons';
import { myInvite } from '../rewards';
import { currentUser } from '../session';
import { h, toast } from './dom';
import { rewardShare } from '../kudos';
import { friendsCard } from './kudosSheet';
import { t, tr } from '../i18n';

const SITE = 'https://adar999000.github.io/SportTrack/';

/** Invite friends with a personal link (the invite code is inside it). */
export function renderShare(root: HTMLElement): void {
  const box = h('div', { class: 'stack' }, h('p', { class: 'muted' }, t('טוען…')));
  root.replaceChildren(
    h('section', { class: 'card stack' },
      h('h2', { class: 'card-title' }, t('הזמנת חברים')),
      h('p', null, t('שלח לחברים את הקישור או הקוד האישי שלך. חבר שנרשם איתו מקבל 50 מטבעות. אתה מקבל 50 אחרי שהוא מאמת את המייל ומשלים יום מלא, ועוד 50 כשהוא משלים שבוע ראשון. מטבעות על הזמנות ניתנים עד 5 חברים, ועל שיתוף מקבלים 5 מטבעות פעם ביום.')),
      box,
    ),
    friendsCard(),
  );
  const shared = () => { track('invite:share'); void rewardShare().then((n) => { if (n) toast(tr`+${n} מטבעות על השיתוף`); }); };
  myInvite().then((inv) => {
    const link = `${SITE}#join-${inv.code}`;
    const name = currentUser()?.name ?? '';
    const text = tr`${name} מזמין אותך ל-Konjo: מעקב שבועי פשוט אחר אימונים, ארוחות ומשקל. ההרשמה בקישור:`;
    const msg = `${text} ${link}`;
    const enc = encodeURIComponent;
    const input = h('input', { class: 'input', readonly: true, value: link, 'aria-label': t('הקישור שלך'), id: 'invite-link' });
    const copy = async () => {
      shared();
      try { await navigator.clipboard.writeText(link); toast(t('הקישור הועתק')); } catch { input.select(); }
    };
    const a = (label: string, href: string, glyph: Node) =>
      h('a', { class: 'share-btn', href, target: '_blank', rel: 'noopener', onclick: shared, 'aria-label': tr`שתף ב-${label}` }, h('span', { class: 'share-ico' }, glyph), h('span', { class: 'share-name' }, label));
    box.replaceChildren(
      h('div', { class: 'invite-link' }, input, h('button', { class: 'btn', type: 'button', onclick: copy }, t('העתק'))),
      h('p', null, t('הקוד שלך: '), h('b', { dir: 'ltr', class: 'code-inline' }, inv.code)),
      h('p', { class: 'hint' }, tr`הצטרפו עם הקוד שלך: ${inv.used} · קיבלת מטבעות על ${inv.rewarded} מתוך ${inv.cap}`),
      'share' in navigator
        ? h('button', { class: 'btn btn-primary', type: 'button', onclick: () => navigator.share({ title: 'Konjo', text, url: link }).then(shared).catch(() => {}) }, t('שתף…'))
        : '',
      h('div', { class: 'share-grid' },
        a('WhatsApp', `https://wa.me/?text=${enc(msg)}`, brandIcon('whatsapp')),
        a('Telegram', `https://t.me/share/url?url=${enc(link)}&text=${enc(text)}`, brandIcon('telegram')),
        a('Facebook', `https://www.facebook.com/sharer/sharer.php?u=${enc(link)}`, brandIcon('facebook')),
        a('Messenger', `fb-messenger://share/?link=${enc(link)}`, brandIcon('messenger')),
        a('X', `https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(link)}`, brandIcon('x')),
        a('Gmail', `https://mail.google.com/mail/?view=cm&su=${enc(t('הזמנה ל-Konjo'))}&body=${enc(msg)}`, brandIcon('gmail')),
        a(t('מייל'), `mailto:?subject=${enc(t('הזמנה ל-Konjo'))}&body=${enc(msg)}`, icon('mail', 22)),
        a('SMS', `sms:?&body=${enc(msg)}`, brandIcon('sms')),
      ),
    );
  }).catch((e) => box.replaceChildren(h('p', { class: 'form-error' }, e.message)));
}
