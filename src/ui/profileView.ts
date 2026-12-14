import { daysLeft, entitlements, isPro, planKind, proOn } from '../plan';
import { proBadge } from './upsell';
import { track } from '../analytics';
import { mascot } from './mascot';
import { goalChips } from './goalChips';
import { applyGoals } from '../goalEffects';
import { genderPicker } from './genderPicker';
import { t, tr } from '../i18n';
import { call, type User } from '../api';
import { daysBetween, formatShort, sundayOf, todayISO } from '../dates';
import { fileToDataUrl, pickImage } from '../image';
import { currentUser, endSession, isAdmin, rememberPhoto, replaceToken, setUser } from '../session';
import { weightPoints, weightSummary, countWorkouts, round1 } from '../stats';
import { allWeeks, editWeek, replaceAll } from '../store';
import { avatar } from './avatar';
import { confirmButton, fmtKg, h, openSheet, toast } from './dom';
import { HASH, navigate } from './router';
import { menuItem } from './weekView';
import { verifyCard } from './verifyCard';
import { openAssistant } from './floatingChat';
import { openAccessibility } from './a11yWidget';
import { getRewards, levelLabel } from '../rewards';
import { icon } from './icons';
import { openProgressTab } from './statsView';
import { wrappedOpen } from '../wrapped';

function age(birth?: string): number | null {
  if (!birth) return null;
  return Math.floor(daysBetween(birth, todayISO()) / 365.25);
}

/** First-time setup: gender, goals and an optional current weight; everything else is in Profile edit. */
function renderOnboarding(root: HTMLElement): void {
  const u = currentUser()!;
  const p = u.profile ?? {};
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const chips = goalChips(p.goals ?? []);
  const gender = genderPicker(p.gender ?? '');
  const weightErr = h('p', { class: 'field-error', id: 'ob-weight-err', hidden: true });
  const weight = h('input', { id: 'ob-weight', class: 'input input-weight', type: 'number', inputmode: 'decimal', step: '0.1', min: 20, max: 400, 'aria-describedby': 'ob-weight-hint ob-weight-err' }) as HTMLInputElement;
  const save = h('button', { class: 'btn btn-primary', type: 'submit' }, t('שמור והמשך'));
  const skip = h('button', { class: 'btn', type: 'button' }, t('דלג'));

  const finish = async (data: Record<string, unknown>, how: 'done' | 'skip') => {
    err.hidden = true;
    save.disabled = skip.disabled = true;
    try {
      const res = await call<{ user: User }>('updateProfile', { profile: { ...data, completed: true } });
      await setUser(res.user);
      track(how === 'done' ? 'onboarding:done' : 'onboarding:skip');
      navigate(HASH.week());
    } catch (ex: any) {
      err.textContent = ex.message;
      err.hidden = false;
      save.disabled = skip.disabled = false;
    }
  };

  const form = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'field' }, h('span', { class: 'label' }, t('איך לפנות אליך?')), gender.el),
    h('div', { class: 'field' }, h('span', { class: 'label' }, t('מה המטרות שלך? אפשר לבחור כמה')), chips.el),
    h('div', { class: 'field' },
      h('label', { for: 'ob-weight' }, t('משקל נוכחי (ק"ג, לא חובה)')), weight,
      h('small', { class: 'hint', id: 'ob-weight-hint' }, t('נכנס כשקילה של השבוע')), weightErr),
    err,
    h('div', { class: 'row-btns two' }, save, skip),
  );
  weight.addEventListener('input', () => { weightErr.hidden = true; weight.removeAttribute('aria-invalid'); });
  skip.addEventListener('click', () => finish({}, 'skip'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = weight.value.trim();
    const kg = raw ? parseFloat(raw.replace(',', '.')) : NaN;
    if (raw && !(kg >= 20 && kg <= 400)) {
      weightErr.textContent = t('משקל בין 20 ל-400 ק"ג');
      weightErr.hidden = false; weight.setAttribute('aria-invalid', 'true'); weight.focus();
      return;
    }
    if (raw) {
      const sunday = sundayOf(todayISO());
      editWeek(sunday, (w) => { w.startWeight = Math.round(kg * 100) / 100; });
      track('mark:weight');
    }
    const goals = chips.value();
    applyGoals(goals);
    finish({ gender: gender.value(), goals }, 'done');
  });

  root.replaceChildren(
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, p.gender === 'female' ? tr`ברוכה הבאה, ${u.name}` : tr`ברוך הבא, ${u.name}`),
      h('p', { class: 'muted' }, t('שתי שאלות קצרות, ואפשר גם לדלג. את שאר הפרטים משלימים בפרופיל מתי שרוצים.')),
      form,
    ),
  );
}

/** First-time setup (onboarding) and later edits of name, photo and personal details. */
/** A labelled group of menu rows on the "אני" tab. */
function menuGroup(id: string, title: string, ...items: (HTMLElement | false | '')[]): HTMLElement {
  return h('section', { class: 'card menu-group', 'aria-labelledby': id },
    h('h2', { class: 'menu-group-title', id }, title),
    h('div', { class: 'menu-list' }, items));
}

/** One line about the plan for the "התוכנית שלי" row. */
function planLine(): string {
  const e = entitlements();
  const kind = planKind(e);
  const left = daysLeft(e);
  if (kind === 'trial') return t('ניסיון Pro: נשארו {days} ימים', { days: left ?? 0 });
  if (kind === 'gift') return tr`Pro במתנה: נשארו ${left ?? 0} ימים`;
  if (kind === 'pro') return e?.cancelAt ? tr`בוטל, פעיל עד ${formatShort(String(e.cancelAt).slice(0, 10))}` : t('Konjo Pro · המנוי פעיל');
  return t('חינם · מה כלול ב-Pro');
}

export function renderProfileForm(root: HTMLElement, onboarding: boolean): void {
  if (onboarding) return renderOnboarding(root);
  const u = currentUser()!;
  const p = u.profile ?? {};
  let photo: string | null | undefined; // undefined = unchanged, null = removed
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const preview = h('div', { class: 'avatar-edit' }, avatar(u.name, u.photoId, 96));

  const field = (id: string, label: string, attrs: Record<string, any>, hint?: string) =>
    h('div', { class: 'field' }, h('label', { for: id }, label), h('input', { id, class: 'input', ...attrs }), hint && h('small', { class: 'hint' }, hint));

  const gender = genderPicker(p.gender ?? '');
  const form = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'field' }, h('span', { class: 'label' }, t('איך לפנות אליך?')), gender.el),
    h('div', { class: 'avatar-row' },
      preview,
      h('div', { class: 'stack' },
        h('button', {
          class: 'btn', type: 'button', onclick: async () => {
            const f = await pickImage();
            if (!f) return;
            try {
              photo = await fileToDataUrl(f, 640);
              preview.replaceChildren(h('span', { class: 'avatar', style: { width: '96px', height: '96px' } }, h('img', { src: photo, alt: '' })));
            } catch (e: any) { toast(e.message); }
          },
        }, t('בחר תמונה')),
        (u.photoId || photo) && h('button', { class: 'link-btn', type: 'button', onclick: () => { photo = null; preview.replaceChildren(avatar(u.name, null, 96)); } }, t('הסר תמונה')),
      ),
    ),
    field('pf-name', t('שם'), { type: 'text', value: u.name, required: true, autocomplete: 'name' }),
    field('pf-birth', t('תאריך לידה'), { type: 'date', value: p.birthDate ?? '' }),
    field('pf-height', t('גובה (ס"מ)'), { type: 'number', inputmode: 'numeric', min: 100, max: 250, value: p.heightCm ?? '' }),
    field('pf-goalw', t('משקל יעד (ק"ג)'), { type: 'number', inputmode: 'decimal', step: '0.1', min: 30, max: 300, value: p.goalWeight ?? '' }),
    h('div', { class: 'field' },
      h('label', { for: 'pf-goal' }, t('המטרה שלי')),
      h('textarea', { id: 'pf-goal', class: 'input', rows: 3, placeholder: t('למשל: לרדת ל-90 ק"ג ולהתאמן 3 פעמים בשבוע') }, p.goal ?? ''),
    ),
    err,
    h('button', { class: 'btn btn-primary', type: 'submit' }, t('שמור')),
    h('button', { class: 'btn', type: 'button', onclick: () => navigate(HASH.profile) }, t('ביטול')),
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = (id: string) => (form.querySelector('#' + id) as HTMLInputElement).value.trim();
    const num = (id: string) => (v(id) ? Number(v(id).replace(',', '.')) : undefined);
    if (!v('pf-name')) {
      err.textContent = t('נא למלא שם');
      err.hidden = false;
      return;
    }
    const btn = form.querySelector('button[type=submit]') as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = t('שומר…');
    try {
      const res = await call<{ user: User }>('updateProfile', {
        name: v('pf-name'),
        profile: { birthDate: v('pf-birth') || undefined, heightCm: num('pf-height'), goalWeight: num('pf-goalw'), goal: v('pf-goal') || undefined, gender: gender.value(), completed: true },
        ...(photo !== undefined ? { photo } : {}),
      });
      if (photo && res.user.photoId) rememberPhoto(res.user.photoId, photo);
      await setUser(res.user);
      toast(t('הפרופיל נשמר'));
      navigate(HASH.profile);
    } catch (ex: any) {
      err.textContent = ex.message;
      err.hidden = false;
      btn.disabled = false;
      btn.textContent = t('שמור');
    }
  });

  root.replaceChildren(
    h('section', { class: 'card' },
      h('h2', { class: 'card-title' }, t('עריכת פרופיל')),
      form,
    ),
  );
}

function twoFactorSheet() {
  const u = currentUser()!;
  const on = !!u.twoFactor;
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const pass = h('input', { id: 'tf-pass', class: 'input', type: 'password', autocomplete: 'current-password' });
  const body = h('div', { class: 'stack' },
    h('p', null, on
      ? t('אימות דו-שלבי פעיל: בכל כניסה נשלח אליך קוד במייל, בנוסף לסיסמה.')
      : t('בכל כניסה, בנוסף לסיסמה, יישלח אליך קוד חד-פעמי במייל. כך גם מי שיודע את הסיסמה לא ייכנס בלי גישה למייל שלך.')),
    h('div', { class: 'field' }, h('label', { for: 'tf-pass' }, t('הסיסמה שלך, לאישור')), pass),
    err,
    h('button', {
      class: on ? 'btn btn-danger' : 'btn btn-primary', type: 'button', onclick: async () => {
        try {
          const r = await call<{ user: User }>('setTwoFactor', { enabled: !on, password: pass.value });
          await setUser(r.user);
          close();
          toast(on ? t('אימות דו-שלבי כבוי') : t('אימות דו-שלבי הופעל'));
        } catch (e: any) { err.textContent = e.message; err.hidden = false; }
      },
    }, on ? t('כיבוי אימות דו-שלבי') : t('הפעלת אימות דו-שלבי')),
  );
  const close = openSheet(t('אימות דו-שלבי'), body);
}

export function deleteAccountSheet() {
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const pass = h('input', { id: 'del-pass', class: 'input', type: 'password', autocomplete: 'current-password' });
  const confirmWord = t('מחיקה');
  const typed = h('input', { id: 'del-confirm', class: 'input', type: 'text', autocomplete: 'off' });
  const body = h('div', { class: 'stack' },
    h('p', null, t('מחיקת החשבון תמחק לצמיתות את כל הנתונים שלך: השבועות, התמונות, המטבעות והפניות. אי אפשר לשחזר אותם.')),
    h('p', { class: 'hint' }, t('כדאי לייצא גיבוי קודם (הגדרות ← ייצוא JSON).')),
    h('div', { class: 'field' }, h('label', { for: 'del-pass' }, t('הסיסמה שלך')), pass),
    h('div', { class: 'field' }, h('label', { for: 'del-confirm' }, t('להקליד "{w}" לאישור', { w: confirmWord })), typed),
    err,
    h('button', {
      class: 'btn btn-danger', type: 'button', onclick: async () => {
        if (typed.value.trim() !== confirmWord) { err.textContent = t('להקליד "{w}" לאישור', { w: confirmWord }); err.hidden = false; return; }
        try {
          await call('deleteAccount', { password: pass.value });
          replaceAll([]);
          close();
          await endSession();
          toast(t('החשבון נמחק'));
        } catch (e: any) { err.textContent = e.message; err.hidden = false; }
      },
    }, t('מחיקת החשבון לצמיתות')),
  );
  const close = openSheet(t('מחיקת חשבון'), body);
}

function changePasswordSheet() {
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const oldP = h('input', { id: 'pw-old', class: 'input', type: 'password', autocomplete: 'current-password' });
  const newP = h('input', { id: 'pw-new', class: 'input', type: 'password', autocomplete: 'new-password', minlength: 8 });
  const body = h('div', { class: 'stack' },
    h('div', { class: 'field' }, h('label', { for: 'pw-old' }, t('סיסמה נוכחית')), oldP),
    h('div', { class: 'field' }, h('label', { for: 'pw-new' }, t('סיסמה חדשה (8 תווים לפחות)')), newP),
    err,
    h('button', {
      class: 'btn btn-primary', type: 'button', onclick: async () => {
        try {
          await call('changePassword', { oldPassword: oldP.value, newPassword: newP.value });
          close();
          toast('הסיסמה שונתה');
        } catch (e: any) {
          err.textContent = e.message;
          err.hidden = false;
        }
      },
    }, t('שנה סיסמה')),
  );
  const close = openSheet('שינוי סיסמה', body);
}

export function renderProfile(root: HTMLElement): void {
  const u = currentUser()!;
  const p = u.profile ?? {};
  const weeks = allWeeks();
  const ws = weightSummary(weightPoints(weeks));
  const a = age(p.birthDate);
  const bmi = ws && p.heightCm ? round1(ws.current.weight / (p.heightCm / 100) ** 2) : null;
  const toGoal = ws && p.goalWeight ? round1(ws.current.weight - p.goalWeight) : null;

  const detail = (label: string, value: string | null) =>
    value ? h('div', { class: 'detail' }, h('span', { class: 'muted' }, label), h('span', null, value)) : '';

  const r = getRewards();
  const go = (hash: string) => () => navigate(hash);
  root.replaceChildren(
    h('section', { class: 'card profile-head' },
      h('span', { class: 'avatar-wrap' }, avatar(u.name, u.photoId, 72, r?.frame ?? ''), isPro() ? proBadge('on-avatar', planKind() === 'gift') : ''),
      h('div', { class: 'profile-id' },
        h('h2', null, u.name),
        r ? h('div', { class: 'muted small' }, tr`רמה ${r.level.n} · ${levelLabel(r.level.name)}`) : h('div', { class: 'muted', dir: 'ltr' }, u.email),
      ),
      h('button', { class: 'btn', onclick: go(HASH.profileEdit) }, t('עריכה')),
    ),
    !p.birthDate && !p.heightCm && !p.goalWeight && !ws
      ? h('section', { class: 'card empty-state profile-empty' }, h('span', { class: 'empty-ico', 'aria-hidden': 'true' }, icon('profile', 34)),
          h('h2', { class: 'empty-title' }, t('עוד כמה פרטים, והאפליקציה תתאים את עצמה')),
          h('p', { class: 'muted' }, t('גובה, תאריך לידה ומשקל יעד: שלוש שאלות קצרות, כולן לא חובה.')),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: go(HASH.profileEdit) }, icon('edit', 18), ' ', t('להשלים את הפרופיל')))
      : '',
    verifyCard({ onVerified: () => navigate(HASH.profile) }),
    // "התוכנית שלי" first once Pro exists, then four labelled groups (T57); DOM order = visual order
    proOn() ? h('section', { class: 'card menu-list menu-plan' }, menuItem('crown', t('התוכנית שלי'), planLine(), go(HASH.pro))) : '',
    menuGroup('mg-community', t('קהילה וחנות'),
      menuItem('feed', t('קהילה ואתגרים'), t('פיד, אתגרים עם חברים ותחרויות'), go(HASH.feed)),
      menuItem('coin', t('מטבעות וחנות'), t('אתגרים אישיים, רמות וחנות'), go(HASH.rewards)),
      menuItem('mail', t('הזמנת חברים'), t('קישור אישי, ומטבעות לשניכם'), go(HASH.share))),
    menuGroup('mg-tools', t('הכלים שלי'),
      menuItem('week', t('תוכניות אימון'), t('5 ק"מ ב-8 שבועות, כוח בבית ועוד'), go(HASH.plans)),
      menuItem('star', t('המטרות שלי'), t('מה חשוב לך, והאפליקציה מתאימה את עצמה'), go(HASH.goals)),
      menuItem('image', t('המסע שלי'), t('תמונות לפני ואחרי, מדידות גוף ועוד'), () => { openProgressTab('photos'); navigate(HASH.stats); }),
      wrappedOpen(new Date(), isAdmin()) ? menuItem('trophy', t('השנה שלי'), t('סיכום שנתי מהמספרים האמיתיים שלך'), () => { openProgressTab('wrapped'); navigate(HASH.stats); }) : '',
      menuItem(mascot(34, 'mi-mascot'), t('עוזר AI'), t('שאלות על הנתונים שלך'), go(HASH.chat)),
      menuItem('music', t('מוזיקה'), t('Spotify ו-Apple Music לאימונים'), go(HASH.music))),
    menuGroup('mg-help', t('עזרה'),
      menuItem('info', t('מצאתי באג / יש לי רעיון'), t('אנחנו בבטא: כל הערה עוזרת ומגיעה ישר למנהל'), () => openAssistant('support')),
      menuItem('access', t('נגישות'), t('גודל טקסט, ניגודיות, עצירת אנימציות'), () => openAccessibility()),
      menuItem('info', t('על האפליקציה'), t('דף ההסבר, לשתף עם מי שעוד לא מכיר'), go('#about'))),
    menuGroup('mg-settings', t('הגדרות'),
      menuItem('settings', t('הגדרות'), t('תצוגה, תזכורות, ייבוא וגיבוי'), go(HASH.settings)),
      isAdmin() && menuItem('admin', t('ניהול'), t('משתמשים, אנליטיקס ופניות'), go(HASH.admin))),
    h('details', { class: 'card fold' },
      h('summary', null, t('הפרטים שלי')),
      h('div', { class: 'details' },
        detail(t('גיל'), a !== null ? String(a) : null),
        detail(t('גובה'), p.heightCm ? tr`${p.heightCm} ס"מ` : null),
        detail(t('משקל יעד'), p.goalWeight ? tr`${p.goalWeight} ק"ג` : null),
        detail(t('BMI נוכחי'), bmi !== null ? bmi.toFixed(1) : null),
        detail(t('עד היעד'), toGoal !== null ? (toGoal > 0 ? tr`${toGoal.toFixed(1)} ק"ג` : t('הושג')) : null),
        detail(t('שבועות במעקב'), String(weeks.length)),
        detail(t('סה"כ אימונים'), String(countWorkouts(weeks))),
        detail(t('משקל נוכחי'), ws ? `${fmtKg(ws.current.weight)} (${formatShort(ws.current.date)})` : null),
      ),
      p.goal && h('p', { class: 'goal' }, h('span', { class: 'muted' }, t('המטרה שלי: ')), p.goal),
    ),
    h('details', { class: 'card fold' },
      h('summary', null, t('חשבון ואבטחה')),
      h('div', { class: 'stack' },
        h('div', { class: 'muted small', dir: 'ltr' }, u.email),
        h('button', { class: 'btn', onclick: twoFactorSheet }, (currentUser()?.twoFactor ? [icon('lock', 18), ' ', t('אימות דו-שלבי: פעיל')] : t('אימות דו-שלבי: כבוי'))),
        h('button', { class: 'btn', onclick: changePasswordSheet }, t('שינוי סיסמה')),
        confirmButton(t('התנתקות מכל המכשירים'), t('הקש שוב: כל המכשירים האחרים ינותקו'), async () => {
          try { const r2 = await call<{ token: string }>('logoutAll'); await replaceToken(r2.token); toast(t('כל המכשירים האחרים נותקו')); } catch (e: any) { toast(e.message); }
        }, 'btn'),
        h('button', { class: 'link-btn danger-link', type: 'button', onclick: deleteAccountSheet }, t('מחיקת החשבון')),
      ),
    ),
    confirmButton(t('התנתקות'), t('הקש שוב להתנתקות'), () => endSession(), 'btn btn-danger'),
  );
}
