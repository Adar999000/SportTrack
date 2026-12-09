/**
 * Minimal i18n: Hebrew text is the key, English comes from the dictionary.
 * The language is read synchronously at startup (localStorage). The English dictionary (~300 kB) is loaded by
 * src/boot.ts only when the language is English, before the app modules run, so module-level labels are
 * already translated; switching language reloads the page.
 */
import { FEM } from './i18n-fem';
import type { Lang } from './types';

const LS_KEY = 'mishmaat-lang';

/** English strings, set once by src/boot.ts (empty for Hebrew and in the service worker). */
let EN: Record<string, string> = {};
export function setEnglish(dict: Record<string, string>): void { EN = dict; }

function readLang(): Lang {
  try {
    return localStorage.getItem(LS_KEY) === 'en' ? 'en' : 'he';
  } catch {
    return 'he';
  }
}

export const lang: Lang = readLang();
export const isRTL = lang === 'he';

export function setLang(l: Lang): void {
  try {
    localStorage.setItem(LS_KEY, l);
  } catch {
    /* ignore */
  }
  location.reload();
}

/** The page's social tags in Hebrew (from index.html), kept so switching back restores them. */
let heSocial: { title: string; desc: string; ogTitle: string; ogDesc: string; ogImage: string; ogLocale: string } | null = null;
const socialEl = (sel: string) => document.querySelector<HTMLMetaElement>(sel);
/** Share previews read the page without running JS, so the English tags are also swapped here at run time. */
function applySocialLang(en: boolean): void {
  const meta = {
    title: document.title,
    desc: socialEl('meta[name="description"]')?.content ?? '',
    ogTitle: socialEl('meta[property="og:title"]')?.content ?? '',
    ogDesc: socialEl('meta[property="og:description"]')?.content ?? '',
    ogImage: socialEl('meta[property="og:image"]')?.content ?? '',
    ogLocale: socialEl('meta[property="og:locale"]')?.content ?? '',
  };
  if (!heSocial) heSocial = meta;
  const set = (sel: string, value: string) => { const el = socialEl(sel); if (el && value) el.content = value; };
  if (en) {
    document.title = 'Konjo · Habits, workouts, calories and weight with friends';
    set('meta[name="description"]', 'Konjo: a free app for habits, meals, workouts and weight with friends. One-tap marking, GPS runs, challenges and leagues.');
    set('meta[property="og:title"]', 'Konjo · Your habits. Your friends push you.');
    set('meta[property="og:description"]', 'Meals, workouts and weight in one tap. GPS runs, stories, challenges and leagues with friends. Free, works offline.');
    set('meta[property="og:image"]', new URL('og-en.jpg', document.baseURI).href);
    set('meta[property="og:image:alt"]', 'Konjo: Today screen and a workout story');
    set('meta[property="og:locale"]', 'en_US');
  } else {
    const h = heSocial;
    document.title = h.title;
    set('meta[name="description"]', h.desc);
    set('meta[property="og:title"]', h.ogTitle);
    set('meta[property="og:description"]', h.ogDesc);
    set('meta[property="og:image"]', h.ogImage);
    set('meta[property="og:image:alt"]', 'Konjo: מסך היום וסטורי של אימון');
    set('meta[property="og:locale"]', h.ogLocale);
  }
}

export function applyDocumentLang(): void {
  document.documentElement.lang = lang;
  document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
  applySocialLang(lang === 'en');
}

/** t('נשמרו {n} שבועות', { n: 5 }) */
let gender: 'male' | 'female' | '' = '';
/** Set from the signed-in user's profile; Hebrew strings then address them as a man or a woman. */
export function setGender(g: 'male' | 'female' | '' | undefined): void { gender = g || ''; }
/** "סמן/י", "את/ה", "קרוב/ה" → the form that fits (left as is when no gender is set). */
export function genderize(s: string): string {
  if (!gender || !s.includes('/')) return s;
  return s.replace(/(^|[^\u0590-\u05FF])את\/ה(?![\u0590-\u05FF])/g, (_, p) => p + (gender === 'female' ? 'את' : 'אתה'))
    .replace(/([\u0590-\u05FF]+)\/(ה|י|ית|ות)(?![\u0590-\u05FF])/g, (_, w, suf) => (gender === 'female' ? w.replace(/[ךםןףץ]$/, (c: string) => 'כמנפצ'['ךםןףץ'.indexOf(c)]) + suf : w));
}
export function t(he: string, vars?: Record<string, string | number>): string {
  let s = lang === 'en' ? EN[he] ?? he : genderize(gender === 'female' ? FEM[he] ?? he : he);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Translate messages that come back from the server (Hebrew), keeping unknown ones. */
export function tServer(msg: string): string {
  if (lang === 'he') return msg;
  if (EN[msg]) return EN[msg];
  const m = /^הגעת למגבלת ההודעות היומית לבוט \((\d+)\)/.exec(msg);
  if (m) return `You reached the assistant's daily limit (${m[1]}). Try again tomorrow or buy messages with coins.`;
  if (msg.startsWith('יותר מדי ניסיונות כניסה')) return 'Too many sign-in attempts. Try again in 15 minutes, or reset your password.';
  if (msg.startsWith('הסיסמה צריכה להיות לפחות')) return 'The password must be at least 8 characters';
  if (msg.startsWith('הסיסמה קלה מדי')) return 'That password is too easy to guess. Choose another one.';
  if (msg.startsWith('שגיאה מ-OpenAI')) return 'OpenAI error: ' + msg.split(':').slice(1).join(':').trim();
  return msg;
}

/** Tagged template: tr`נשמרו ${n} שבועות` looks up "נשמרו {0} שבועות". */
export function tr(strings: TemplateStringsArray, ...vals: unknown[]): string {
  let key = strings[0];
  const vars: Record<string, string> = {};
  vals.forEach((v, i) => {
    key += `{${i}}` + strings[i + 1];
    vars[i] = String(v);
  });
  return t(key, vars);
}
