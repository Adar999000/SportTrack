/** "Our story": the founder's story (no name) and what the name Konjo means. */
import { h } from './dom';
import { logo } from './icons';
import { t } from '../i18n';
import { quotes } from './landingView';

export function renderStory(root: HTMLElement, signedIn: boolean): void {
  const p = (s: string) => h('p', null, t(s));
  root.replaceChildren(h('article', { class: 'card legal story-page' },
    h('a', { class: 'link-btn', href: '#about' }, t('חזרה')),
    h('p', { class: 'eyebrow story-eyebrow' }, logo(22), ' Konjo'),
    h('h1', null, t('הסיפור שלנו')),
    p('Konjo לא התחילה כמיזם. היא התחילה בתקופה הכי קשה בחיים שלי.'),
    p('עברתי משבר גדול. אחריו התחלתי להתאמן, בלי ניסיון ובלי תוכנית מסודרת. לא היה קסם: היו ימים טובים והיו ימים פחות.'),
    p('מה שהחזיק אותי היה דבר פשוט: טבלה שבועית שמילאתי ביד, ארוחות, אימונים ומשקל. כל V קטן היה הוכחה לעצמי שאני ממשיך.'),
    p('הצעדים הקטנים הצטברו. התחזקתי, צמחתי, וירדתי יותר מ-30 קילו. אבל השינוי הגדול באמת היה בראש: הבנתי שמשמעת היא לא כוח רצון של רגע, אלא הרגל שבונים יום אחרי יום.'),
    p('רציתי שגם אחרים יוכלו לקחת מזה השראה, ושיהיה להם קל יותר ממה שהיה לי. לכן בניתי את Konjo: פלטפורמה אחת שמשלבת את מה שמתאמנים צריכים, גם מי שמתחיל עכשיו וגם מי שמתאמן שנים.'),
    h('ul', { class: 'story-list' },
      ...['מעקב יומי פשוט בהקשה: ארוחות, אימון ומשקל', 'ספירת קלוריות בצילום, בברקוד או בכתיבה', 'יומן אימוני כוח עם שיאים אישיים', 'אימוני ריצה ורכיבה עם GPS', 'מאמן AI שמכיר אותך ודוחף קדימה', 'חברים, אתגרים וקהילה שמחזיקים אותך במסלול'].map((s) => h('li', null, t(s)))),
    p('אם אתה עכשיו בנקודה קשה, אני יודע איך זה מרגיש. לא צריך שבוע מושלם. צריך יום אחד, ואחריו עוד אחד.'),
    h('p', { class: 'story-sign' }, t('המייסד של Konjo')),
    h('section', { class: 'story-name' },
      h('h2', null, t('מה זה Konjo?')),
      p('Konjo (根性, נהגה "קון-ג\'ו") היא מילה יפנית שפירושה כוח רצון, אומץ ונחישות: היכולת להמשיך גם כשקשה, גם אחרי נפילה.'),
      p('בחרנו בה כי זה בדיוק מה שהאפליקציה נועדה לבנות: לא מוטיבציה של יום אחד, אלא הכוח להמשיך.')),
    h('p', { class: 'muted' }, t('רוצים לשתף את הסיפור שלכם? נשמח לשמוע: '), h('a', { href: 'mailto:konjo.support@gmail.com', dir: 'ltr' }, 'konjo.support@gmail.com')),
    quotes(),
    signedIn ? '' : h('div', { class: 'hero-cta story-cta' }, h('a', { class: 'btn btn-primary btn-lg', href: '#signup' }, t('להתחיל עכשיו, בחינם'))),
  ));
}
