/**
 * First visit (and after the terms change): the user ticks and accepts the terms before using the app.
 * The server keeps a record of every acceptance (date, version, items, device) in the "Consents" sheet.
 */
import { call, type User } from '../api';
import { currentUser, setUser } from '../session';
import { t } from '../i18n';
import { h } from './dom';
import { TERMS_VERSION } from './legalPages';

/** True when the server asks for a terms version the user has not accepted yet. */
export function needsConsent(u: User | null = currentUser()): boolean {
  return !!u?.termsCurrent && u.termsVersion !== u.termsCurrent;
}

export function renderConsentGate(root: HTMLElement): void {
  const updated = !!currentUser()?.termsVersion;
  const box = (id: string, ...label: (string | Node)[]) => {
    const input = h('input', { type: 'checkbox', id: 'cg-' + id, 'data-item': id }) as HTMLInputElement;
    return h('label', { class: 'consent' }, input, h('span', null, ...label));
  };
  const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const btn = h('button', { class: 'btn btn-primary', type: 'submit' }, t('אני מאשר/ת וממשיך/ה')) as HTMLButtonElement;
  const form = h('form', { class: 'stack consent-gate', novalidate: true },
    box('terms', t('קראתי ואני מסכים/ה ל'), link('#terms', t('תנאי השימוש והתקנון')), '.'),
    box('privacy', t('קראתי ואני מסכים/ה ל'), link('#privacy', t('מדיניות הפרטיות')), '.'),
    box('health', t('ידוע לי שהאפליקציה אינה ייעוץ רפואי או מקצועי, שההמלצות, התכניות והערכות הקלוריות הן כלליות ועלולות לטעות, ושפעילות גופנית היא באחריותי בלבד. המפעיל אינו אחראי לפציעה או לנזק.')),
    box('age', t('אני בן/בת 16 ומעלה, או משתמש/ת באישור ובליווי הורה.')),
    err, btn,
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boxes = Array.from(form.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
    const missing = boxes.find((b) => !b.checked);
    if (missing) { err.textContent = t('כדי להמשיך צריך לסמן את כל האישורים'); err.hidden = false; missing.focus(); return; }
    err.hidden = true;
    btn.disabled = true;
    try {
      const { user } = await call<{ user: User }>('acceptTerms', { version: TERMS_VERSION, items: boxes.map((b) => b.dataset.item), ua: navigator.userAgent });
      document.body.classList.remove('consent-open');
      await setUser(user);
    } catch (ex: any) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
  });
  document.body.classList.add('consent-open');
  const off = () => { if (!document.querySelector('.consent-gate')) { document.body.classList.remove('consent-open'); removeEventListener('hashchange', off); } };
  addEventListener('hashchange', off);
  root.replaceChildren(h('section', { class: 'card legal consent-card', 'aria-labelledby': 'cg-title' },
    h('h1', { id: 'cg-title' }, updated ? t('עדכנו את תנאי השימוש') : t('לפני שמתחילים')),
    h('p', null, updated ? t('כדי להמשיך, קראו ואשרו את הנוסח המעודכן. האישור נשמר אצלנו עם התאריך.') : t('כמה אישורים קצרים, פעם אחת בלבד. האישור נשמר אצלנו עם התאריך.')),
    form,
  ));
}
