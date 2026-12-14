import { HASH } from './router';
import { reactionFor } from '../chatReact';
import { aiLimitText, promptShown } from './upsell';
import { isPro, proOn } from '../plan';
import { call } from '../api';
import { kvGet, kvSet } from '../db';
import { applyActions, type AgentAction } from '../actions';
import { currentUser } from '../session';
import { h, toast } from './dom';
import { mascot } from './mascot';
import { icon } from './icons';
import { setMood } from './mascotMood';
import { NOTE_EVENT_NAME } from '../nudges';
import { track } from '../analytics';
import { lang, t, tr } from '../i18n';
import { formatShort } from '../dates';

interface Msg { role: 'user' | 'assistant'; content: string; done?: string[]; undo?: () => void; undone?: boolean; /** M2: the daily AI limit, with the Pro link */ pro?: boolean; /** the assistant's emoji reaction to a user message */ react?: string }
export type Scope = 'me' | 'all' | 'user' | 'guest';

const SUGGESTIONS: Record<Scope, string[]> = {
  me: ['מה המגמה שלי בחודש האחרון?', 'תסמן לי צהריים V היום', 'כמה מטבעות חסרים לי לרמה הבאה?', 'איך מוסיפים סוג אימון חדש?'],
  all: ['מי לא עדכן השבוע?', 'למי יש את הירידה הגדולה ביותר במשקל?', 'השווה בין המשתמשים באימונים בחודש האחרון'],
  user: ['סכם את החודש האחרון שלו', 'מה המגמה במשקל?', 'כמה אימונים בממוצע בשבוע?'],
  guest: ['כמה זה עולה?', 'איך נרשמים?', 'איך מתקינים בטלפון?', 'איך צוברים מטבעות?'],
};

function guestId(): string {
  try {
    let id = localStorage.getItem('mishmaat-guest');
    if (!id) { id = Math.random().toString(36).slice(2, 12); localStorage.setItem('mishmaat-guest', id); }
    return id;
  } catch { return 'anon'; }
}

const reducedMotion = () => document.documentElement.classList.contains('a11y-motion') || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A small burst of sparks from a bubble when the assistant did something for you. */
function burst(el: HTMLElement) {
  const box = h('span', { class: 'chat-burst', 'aria-hidden': 'true' });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, d = 26 + (i % 3) * 10;
    box.append(h('i', { style: `--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--d:${(i % 4) * 40}ms` }));
  }
  el.append(box);
  setTimeout(() => box.remove(), 900);
}

/** The assistant conversation (used as a page and in the floating widget). */
/**
 * Talk instead of typing: live speech-to-text into the input (Web Speech API).
 * The words appear while you speak; you can edit them before sending. Hidden where unsupported.
 */
function micButton(input: HTMLTextAreaElement): HTMLElement | null {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return null;
  let rec: any = null;
  let base = '';
  const btn = h('button', { class: 'btn mic-btn', type: 'button', 'aria-label': t('הקלטה קולית'), 'aria-pressed': 'false', title: t('דברו, והטקסט יופיע כאן') },
    h('span', { class: 'mic-dot', 'aria-hidden': 'true' }), h('span', { class: 'mic-label', 'aria-hidden': 'true' }, icon('mic', 20))) as HTMLButtonElement;
  const status = h('span', { class: 'sr-only', 'aria-live': 'polite' });
  const stop = () => { try { rec?.stop(); } catch { /* ignore */ } };
  const setOn = (on: boolean) => {
    btn.classList.toggle('recording', on);
    btn.setAttribute('aria-pressed', String(on));
    input.classList.toggle('dictating', on);
    input.placeholder = on ? t('מקשיב… דברו עכשיו') : t('כתוב שאלה או בקשה…');
    status.textContent = on ? t('ההקלטה התחילה') : t('ההקלטה נעצרה');
  };
  btn.addEventListener('click', () => {
    if (rec) { stop(); return; }
    rec = new SR();
    rec.lang = lang === 'en' ? 'en-US' : 'he-IL';
    rec.interimResults = true;
    rec.continuous = true;
    base = input.value ? input.value.trimEnd() + ' ' : '';
    rec.onresult = (e: any) => {
      let finalText = '', interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      input.value = base + finalText + interim;
      input.dispatchEvent(new Event('input'));
    };
    rec.onerror = (e: any) => { if (e.error === 'not-allowed') toast(t('צריך לאשר גישה למיקרופון')); else if (e.error !== 'aborted' && e.error !== 'no-speech') toast(t('ההקלטה נכשלה, אפשר לנסות שוב')); };
    rec.onend = () => { rec = null; setOn(false); input.focus(); };
    try { rec.start(); setOn(true); navigator.vibrate?.(10); } catch { rec = null; }
  });
  return h('span', { class: 'mic-wrap' }, btn, status);
}

export function chatPanel(scope: Scope, userId?: string): HTMLElement {
  const key = scope === 'guest' ? 'chat:guest' : `chat:${currentUser()?.userId}:${scope}:${userId ?? ''}`;
  let messages: Msg[] = [];
  const log = h('div', { class: 'chat-log', 'aria-live': 'polite' });
  const input = h('textarea', { id: 'chat-input-' + scope, class: 'input chat-input', rows: 1, placeholder: t('כתוב שאלה או בקשה…'), 'aria-label': t('שאלה לעוזר') });
  const send = h('button', { class: 'btn btn-primary send-btn', type: 'submit', 'aria-label': t('שלח') }, h('span', { class: 'send-ico', 'aria-hidden': 'true' }, icon('send', 18)), h('span', { class: 'send-label' }, t('שלח')));
  // bubbles already on screen don't animate again on redraw; the newest assistant reply types itself out
  let shown = 0;
  let typeNext = false;

  const bubble = (m: Msg, i: number) => {
    const text = h('span', { class: 'bubble-text' }, m.content);
    const b = h('div', { class: `bubble bubble-${m.role}${i < shown ? ' static' : ''}` }, m.role === 'assistant' ? h('span', { class: 'bubble-ai' }, mascot(26)) : '', text);
    if (m.done?.length) b.append(h('div', { class: 'done-list' + (i < shown ? '' : ' fresh') }, ...m.done.map((d) => h('div', null, h('span', { class: 'done-check', 'aria-hidden': 'true' }, '✓'), ' ', d))));
    if (m.undo && !m.undone) {
      b.append(h('button', { class: 'link-btn undo-btn', type: 'button', onclick: () => { m.undo!(); m.undone = true; toast(t('הפעולה בוטלה')); draw(); } }, t('ביטול הפעולה')));
    } else if (m.undone) b.append(h('div', { class: 'muted small' }, t('בוטל')));
    if (m.pro && proOn() && !isPro()) b.append(h('a', { class: 'link-btn pro-or-link', href: HASH.pro }, icon('crown', 14), ' ', t('לשדרוג ל-Pro')));
    if (m.react) { b.classList.add('has-react'); b.append(h('span', { class: 'bubble-react', role: 'img', 'aria-label': tr`העוזר הגיב ${m.react}` }, m.react)); }
    return b;
  };
  const draw = () => {
    const wasShown = shown;
    log.replaceChildren(
      ...(messages.length
        ? messages.map(bubble)
        : [h('div', { class: 'stack chat-empty' },
            h('div', { class: 'chat-hero' }, mascot(84, 'mascot-wave')),
            h('p', { class: 'chat-hello' }, scope === 'all' ? t('העוזר מכיר סיכומים סטטיסטיים על כל המשתמשים.')
              : scope === 'guest' ? t('שלום! אפשר לשאול כל שאלה על האפליקציה: הרשמה, התקנה, מטבעות, פרטיות ועוד.')
              : t('אפשר לשאול על הנתונים שלך, לבקש לסמן משהו בטבלה, או לפנות למנהל.')),
            h('div', { class: 'chips' }, SUGGESTIONS[scope].map((s) => h('button', { class: 'chip', type: 'button', onclick: () => ask(t(s)) }, t(s)))))]),
    );
    shown = messages.length;
    if (!messages.length) setTimeout(() => setMood(log.querySelector('.chat-hero'), 'happy', 2400), 350);
    log.scrollTop = log.scrollHeight;
    const last = messages[messages.length - 1];
    if (typeNext && last?.role === 'assistant' && messages.length > wasShown) typeOut(log.lastElementChild as HTMLElement);
    typeNext = false;
  };
  /** Reveal the reply word by word (about a second at most). Skipped for reduced motion. */
  const typeOut = (b: HTMLElement | null) => {
    const el = b?.querySelector<HTMLElement>('.bubble-text');
    if (!el || reducedMotion()) return;
    const full = el.textContent ?? '';
    const words = full.split(/(\s+)/);
    if (words.length < 3) return;
    const step = Math.max(1, Math.ceil(words.length / 45));
    let n = 0;
    log.setAttribute('aria-busy', 'true');
    b!.classList.add('typing-out');
    el.textContent = '';
    const tick = () => {
      n = Math.min(words.length, n + step);
      el.textContent = words.slice(0, n).join('');
      log.scrollTop = log.scrollHeight;
      if (n < words.length && el.isConnected) setTimeout(tick, 22);
      else { el.textContent = full; b!.classList.remove('typing-out'); log.removeAttribute('aria-busy'); }
    };
    tick();
  };

  async function ask(text: string) {
    text = text.trim();
    if (!text) return;
    const mine: Msg = { role: 'user', content: text };
    messages.push(mine);
    track('chat:' + scope);
    // like WhatsApp: a moment after "reading", the assistant reacts with an emoji (when one fits)
    const react = scope === 'all' || scope === 'user' ? null : reactionFor(text);
    if (react) setTimeout(() => {
      mine.react = react;
      const i = messages.indexOf(mine);
      const el = log.children[i] as HTMLElement | undefined;
      if (el && !el.querySelector('.bubble-react')) { el.classList.add('has-react'); el.append(h('span', { class: 'bubble-react pop', role: 'img', 'aria-label': tr`העוזר הגיב ${react}` }, react)); }
    }, 700);
    input.value = '';
    send.classList.remove('fly'); void send.offsetWidth; send.classList.add('fly');
    draw();
    const typing = h('div', { class: 'bubble bubble-assistant typing', 'aria-label': t('חושב…') }, h('span', { class: 'bubble-ai' }, mascot(26, 'mascot-think')), h('span', { class: 'dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
    log.append(typing);
    setMood(typing, 'think', 0);
    log.scrollTop = log.scrollHeight;
    send.disabled = true;
    try {
      const sent = lang === 'en'
        ? messages.map((m, i) => (i === messages.length - 1 ? { ...m, content: `(Answer in English.) ${m.content}` } : m))
        : messages;
      const plain = sent.map(({ role, content }) => ({ role, content }));
      const { reply, actions } = scope === 'guest'
        ? await call<{ reply: string; actions?: AgentAction[] }>('publicChat', { messages: plain, client: guestId() })
        : await call<{ reply: string; actions?: AgentAction[] }>('chat', { messages: plain, scope, userId,
          ...(scope === 'me' ? { device: await import('../deviceContext').then((m) => m.deviceContext()).catch(() => ({})) } : {}) });
      const msg: Msg = { role: 'assistant', content: reply };
      if (actions?.length) {
        const applied = applyActions(actions);
        if (applied.summary.length) {
          msg.done = applied.summary;
          msg.undo = applied.undo;
        }
      }
      messages.push(msg);
      kvSet(key, messages.slice(-40).map(({ undo: _u, ...rest }) => rest)).catch(() => {});
    } catch (e: any) {
      // M2 (spec pro.md §4): at the daily limit, the three options inline instead of the error. No popup.
      const limit = /מגבלת ההודעות היומית|daily limit/i.test(String(e.message)) ? aiLimitText() : null;
      messages.push(limit ? { role: 'assistant', content: limit, pro: true } : { role: 'assistant', content: `⚠ ${e.message}` });
      if (limit && proOn() && !isPro()) promptShown('M2');
    }
    send.disabled = false;
    typeNext = true;
    draw();
    const lastB = log.lastElementChild as HTMLElement | null;
    const lastM = messages[messages.length - 1];
    setMood(lastB, lastM?.done?.length ? 'celebrate' : lastM?.content.startsWith('⚠') ? 'sad' : 'happy', 2600);
    if (lastM?.done?.length && lastB && !reducedMotion()) burst(lastB);
  }

  const mic = micButton(input as HTMLTextAreaElement);
  const form = h('form', { class: 'chat-form' }, input, mic ?? '', send);
  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  let typingMood = 0;
  input.addEventListener('input', () => {
    if (Date.now() - typingMood < 4000) return;
    typingMood = Date.now();
    setMood(log.querySelector('.chat-hero') ?? (log.querySelector('.bubble-assistant:last-of-type') as HTMLElement | null), 'think', 1800);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); }
  });
  const reset = h('button', { class: 'link-btn', type: 'button', onclick: () => { messages = []; kvSet(key, []).catch(() => {}); draw(); } }, t('שיחה חדשה'));
  kvGet<Msg[]>(key).then((m) => { messages = m ?? []; shown = messages.length; draw(); }).catch(draw);
  const wrapRef = h('div', { class: 'chat-panel' });
  // notes the assistant starts on its own (see nudges.ts) land in the open conversation
  window.addEventListener(NOTE_EVENT_NAME, ((e: CustomEvent<{ key: string; text: string; handled: boolean }>) => {
    if (e.detail.key !== key) return;
    e.detail.handled = true;
    messages.push({ role: 'assistant', content: e.detail.text });
    kvSet(key, messages.slice(-40).map(({ undo: _u, ...rest }) => rest)).catch(() => {});
    typeNext = true;
    draw();
  }) as EventListener);
  draw();
  const wrap = wrapRef;
  wrap.append(log, form, h('div', { class: 'chat-foot' }, h('span', { class: 'hint' }, t('התשובות נוצרות על ידי AI ועלולות לטעות. זה לא ייעוץ רפואי.')), reset));
  return wrap;
}

interface SupportMsg { id: string; at: string; from: 'user' | 'admin'; subject: string; text: string; status: string }

/** The user's thread with the admin: send a request, read replies. */
export function supportPanel(onUnread?: (n: number) => void): HTMLElement {
  const list = h('div', { class: 'support-log' }, h('p', { class: 'muted' }, t('טוען…')));
  const subject = h('input', { id: 'support-subject', class: 'input', type: 'text', maxlength: 120, placeholder: t('נושא (לא חובה)'), 'aria-label': t('נושא') });
  const text = h('textarea', { id: 'support-text', class: 'input', rows: 3, maxlength: 2000, placeholder: t('מה תרצו לשאול או לדווח?'), 'aria-label': t('הפנייה') });
  const load = async () => {
    try {
      const r = await call<{ messages: SupportMsg[]; unread: number }>('myMessages');
      onUnread?.(0);
      list.replaceChildren(...(r.messages.length
        ? r.messages.map((m) => h('div', { class: `bubble bubble-${m.from === 'user' ? 'user' : 'assistant'} support-bubble` },
            m.subject && m.from === 'user' ? h('strong', null, m.subject, h('br')) : '',
            m.from === 'admin' ? h('strong', null, t('המנהל: ')) : '', m.text,
            h('div', { class: 'muted small' }, formatShort(String(m.at).slice(0, 10)))))
        : [h('p', { class: 'muted' }, t('עוד לא שלחת פניות. כאן אפשר לשאול את מנהל האפליקציה שאלה או לדווח על תקלה. התשובה תגיע לכאן ולמייל.'))]));
      list.scrollTop = list.scrollHeight;
    } catch (e: any) { list.replaceChildren(h('p', { class: 'form-error' }, e.message)); }
  };
  const form = h('form', { class: 'stack' }, subject, text, h('button', { class: 'btn btn-primary', type: 'submit' }, t('שליחה למנהל')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await call('contactAdmin', { subject: subject.value, text: text.value });
      subject.value = ''; text.value = '';
      toast(t('הפנייה נשלחה'));
      load();
    } catch (ex: any) { toast(ex.message); }
  });
  load();
  return h('div', { class: 'support-panel stack' }, list, form);
}
