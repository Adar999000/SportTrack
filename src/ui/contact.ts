/** Small legal bits used outside the legal pages (consent gate, floating chat), kept apart so those pages can load lazily. */
import { call } from '../api';
import { h, toast } from './dom';
import { t } from '../i18n';
import { SUPPORT_EMAIL } from '../brand';

/** Must match TERMS_VERSION on the server; a new version asks every user to accept again. */
export const TERMS_VERSION = '2026-12-01';

/** "e-mail: konjo.support@gmail.com" as a line with a mailto link. */
export function mailLine(): HTMLElement {
  return h('p', { class: 'mail-line' }, t('מייל: '), h('a', { href: 'mailto:' + SUPPORT_EMAIL, dir: 'ltr' }, SUPPORT_EMAIL));
}

export function contactForm(topic: string): HTMLElement {
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const f = (id: string, label: string, attrs: Record<string, any>) => h('div', { class: 'field' }, h('label', { for: id }, label), h(attrs.rows ? 'textarea' : 'input', { id, class: 'input', ...attrs }));
  const form = h('form', { class: 'stack', novalidate: true },
    f('pc-name', t('שם'), { type: 'text', autocomplete: 'name', required: true }),
    f('pc-email', t('אימייל לחזרה'), { type: 'email', autocomplete: 'email', dir: 'ltr', required: true }),
    f('pc-text', t('תיאור הבעיה או הבקשה'), { rows: 4, required: true }),
    err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('שליחה')),
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const v = (id: string) => (form.querySelector('#' + id) as HTMLInputElement).value.trim();
    try {
      await call('publicContact', { topic, name: v('pc-name'), email: v('pc-email'), text: v('pc-text') });
      form.replaceChildren(h('p', { role: 'status' }, t('הפנייה התקבלה. נחזור אליך במייל בהקדם.')));
      toast(t('הפנייה נשלחה'));
    } catch (ex: any) { err.textContent = ex.message; err.hidden = false; }
  });
  return form;
}
