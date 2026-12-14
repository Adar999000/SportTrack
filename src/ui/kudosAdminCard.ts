/** Admin: kudos ("פירגון") totals: this month and all time, counts only (adminKudos). */
import { t, tr } from '../i18n';
import { call } from '../api';
import { h } from './dom';

interface KudosAdmin {
  allowance: number;
  total: { coins: number; gifts: number; givers: number; receivers: number };
  month: { month: string; coins: number; gifts: number; givers: number; receivers: number; avgPerGiver: number };
  months: { month: string; coins: number; gifts: number }[];
}

export function kudosAdminCard(): HTMLElement {
  const body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, t('טוען…')));
  call<KudosAdmin>('adminKudos').then((k) => {
    const tile = (label: string, v: number | string) => h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, String(v)));
    body.replaceChildren(
      h('h3', { class: 'section-title' }, tr`החודש (${k.month.month})`),
      h('div', { class: 'tiles' }, tile(t('מטבעות'), k.month.coins), tile(t('פירגונים'), k.month.gifts), tile(t('נותנים'), k.month.givers),
        tile(t('מקבלים'), k.month.receivers), tile(t('ממוצע לנותן'), k.month.avgPerGiver)),
      h('h3', { class: 'section-title' }, t('מאז ההתחלה')),
      h('div', { class: 'tiles' }, tile(t('מטבעות'), k.total.coins), tile(t('פירגונים'), k.total.gifts), tile(t('נותנים'), k.total.givers), tile(t('מקבלים'), k.total.receivers)),
      k.months.length ? h('div', { class: 'table-scroll', tabindex: 0, role: 'region', 'aria-label': t('לפי חודש') },
        h('table', { class: 'data-table' },
          h('thead', null, h('tr', null, [t('חודש'), t('מטבעות'), t('פירגונים')].map((c) => h('th', { scope: 'col' }, c)))),
          h('tbody', null, k.months.map((m) => h('tr', null, h('th', { scope: 'row' }, m.month), h('td', null, String(m.coins)), h('td', null, String(m.gifts)))))))
        : h('p', { class: 'muted' }, t('עוד אין פירגונים.')),
      h('p', { class: 'hint' }, tr`כל משתמש יכול לתת עד ${k.allowance} מטבעות בחודש לחברים. רק מספרים, בלי שמות.`));
  }).catch((e) => body.replaceChildren(h('p', { class: 'form-error' }, /לא מוכרת|Unknown action/.test(e.message) ? t('יופיע אחרי עדכון קוד השרת.') : e.message)));
  return h('section', { class: 'card' }, h('h2', { class: 'card-title' }, t('פירגונים')), body);
}
