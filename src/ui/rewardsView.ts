import { localExtraBadges, EXTRA_BADGES } from '../badgesExtra';
import { kudosState } from '../kudos';
import { levelBadge } from './levelBadge';
import { isPro, proOn } from '../plan';
import { openProPage, proBadge, promptShown } from './upsell';
import { formatShort } from '../dates';
import { currentUser } from '../session';
import { BADGES, getRewards, leaderboard, levelLabel, refreshRewards, rewardsError, spend, wearFrame, type Leader, type Rewards } from '../rewards';
import { avatar } from './avatar';
import { confirmButton, countUp, h, toast } from './dom';
import { aiMark, icon } from './icons';
import { HASH, navigate } from './router';
import { t, tr } from '../i18n';
import { ACCENTS, BG_THEMES, FRAMES, SKINS } from '../types';
import { allWeeks, getSettings, updateSettings } from '../store';
import { burst } from './confetti';
import { openShareAchievement } from './shareCard';
import { track } from '../analytics';
import { ACCESSORIES, MASCOTS, currentOutfit, mascot } from './mascot';

const coin = () => h('span', { class: 'coin', 'aria-hidden': 'true' });
const fmt = (n: number) => n.toLocaleString('en-US');
const price = (n: number) => h('span', { class: 'price' }, coin(), fmt(n));
const pct = (a: number, b: number) => Math.max(0, Math.min(100, Math.round((a / b) * 100)));

const EARN_RULES: [string, string][] = [
  ['יום מלא בטבלה', '5'],
  ['אימון (פעם ביום)', '10'],
  ['שקילה שבועית', '5'],
  ['אתגר יומי: 3 ארוחות בריאות', '15'],
  ['7 ימים רצופים עם צהריים V', '20'],
  ['אתגר שבועי: 3 אימונים', '30'],
  ['4 שבועות רצופים עם 3+ אימונים', '50'],
  ['אתגר חודשי: 12 אימונים', '100'],
  ['אתגר חודשי: 80% ארוחות בריאות', '100'],
  ['אתגר שנתי: 150 אימונים', '500'],
  ['כל ק"ג בדרך למשקל היעד (עד אחד בשבוע)', '20'],
  ['הגעה למשקל היעד', '200'],
  ['שמירה על המשקל אחרי היעד (לשבוע)', '10'],
  ['הצטרפת עם קוד הזמנה', '50'],
  ['חבר נרשם בקוד שלך · משלים שבוע ראשון', '50 + 50'],
];

/** Numbers count up the first time the page opens. */
let counted = false;
const num = (n: number) => (counted ? fmt(n) : countUp(h('span'), n));

const gem = () => h('span', { class: 'gem-ico', 'aria-hidden': 'true' });

/** What earns what, written out (coins for logging and actions, diamonds for levels, points for the level). */
function earnGuide(r: Rewards): HTMLElement {
  const row = (what: string, much: string) => h('li', null, h('span', null, what), h('b', null, much));
  return h('details', { class: 'card earn-guide' },
    h('summary', { class: 'card-title' }, icon('info', 18), ' ', t('מה מביא מטבעות, יהלומים ורמה')),
    h('h3', null, coin(), ' ', t('מטבעות: על תיעוד ופעולות')),
    h('ul', { class: 'earn-list' },
      row(t('יום מלא בטבלה'), '+5'), row(t('אימון'), '+10'), row(t('3 ארוחות בריאות ביום'), '+15'), row(t('שקילה שבועית'), '+5'),
      row(t('3 אימונים בשבוע'), '+30'), row(t('7 ימים רצופים עם צהריים בריא'), '+20'), row(t('4 שבועות רצופים עם 3+ אימונים'), '+50'),
      row(t('12 אימונים בחודש / 80% ארוחות בריאות בחודש'), '+100'), row(t('150 אימונים בשנה'), '+500'),
      row(t('כל ק"ג בדרך ליעד / הגעה ליעד'), '+20 / +200'),
      row(t('הזמנת חבר: אחרי שהחבר אימת מייל והשלים יום מלא'), '+50'), row(t('החבר שהזמנת השלים שבוע ראשון'), '+50'),
      row(t('שיתוף (פעם ביום)'), '+5'),
      row(t('ניצחון באתגר עם חברים'), t('לפי האתגר')),
      row(t('פירגון מחבר'), t('כמה שפירגנו לך'))),
    h('p', { class: 'hint' }, t('פירגון: כל חודש יש לך מכסה של 100 מטבעות לתת לחברים (במסך הזמנת חברים, בפיד או בפרופיל של חבר). המכסה מתחדשת ב-1 לחודש ולא נצברת, והיתרה שלך לא יורדת. מטבעות פירגון לא נספרים לרמה.')),
    h('p', { class: 'hint' }, t('מטבעות קונים בחנות: צבעים, רקעים, מסגרות, אפקטים, דמויות והודעות לעוזר.')),
    h('h3', null, gem(), ' ', t('יהלומים: על עליית רמה ואתגרים')),
    h('ul', { class: 'earn-list' }, row(t('עלייה לרמה n'), tr`+n (לרמה הבאה: +${r.diamonds?.nextLevelGives ?? 2})`),
      row(t('אתגר חודשי שהושלם (פעם בחודש)'), '+1'), row(t('אתגר שנתי שהושלם'), '+3')),
    h('p', { class: 'hint' }, t('ביהלומים קונים פריטי פרימיום (מסומנים ביהלום). לא קונים בהם הישגים או הקלות.')),
    h('h3', null, icon('star', 16), ' ', t('רמה: רק מפעילות אמיתית')),
    h('ul', { class: 'earn-list' }, row(t('ארוחה בריאה'), '+1'), row(t('יום מלא'), '+6'), row(t('אימון'), '+10'), row(t('שקילה שבועית'), '+4')),
    h('p', { class: 'hint' }, t('מטבעות, יהלומים, קניות והזמנות לא משפיעים על הרמה.')));
}

function levelCard(r: Rewards): HTMLElement {
  const pts = r.xp ?? r.lifetime;
  const toNext = r.level.to - pts;
  const next = r.levels?.find((l) => l.n === r.level.n + 1);
  return h('section', { class: 'card level-card' },
    h('div', { class: 'level-top' },
      levelBadge(r.level.n, 'lg'),
      h('div', { class: 'level-num', 'aria-label': tr`רמה ${r.level.n}` }, h('small', null, t('רמה')), h('b', null, String(r.level.n))),
      h('div', null,
        h('p', { class: 'level-name' }, levelLabel(r.level.name)),
        h('div', { class: 'muted small' }, tr`עוד ${fmt(toNext)} נקודות פעילות לרמה הבאה`),
      ),
    ),
    h('div', { class: 'bar', role: 'progressbar', 'aria-label': t('התקדמות לרמה הבאה'), 'aria-valuenow': pct(pts - r.level.from, r.level.to - r.level.from), 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('span', { style: { width: pct(pts - r.level.from, r.level.to - r.level.from) + '%' } })),
    h('p', { class: 'hint' }, t('הרמה עולה רק מפעילות אמיתית: ארוחה בריאה 1, יום מלא 6, אימון 10, שקילה שבועית 4. מטבעות וקניות לא משפיעים על הרמה.')),
    next?.perks.length ? h('p', { class: 'hint' }, t('ברמה הבאה: '), next.perks.map((p) => t(p)).join(' · ')) : '',
    h('div', { class: 'tiles' },
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, t('יתרה')), h('div', { class: 'balance' }, coin(), num(r.balance))),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, t('יהלומים')), h('div', { class: 'balance' }, gem(), num(r.diamonds?.balance ?? 0))),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, t('השבוע')), h('div', { class: 'tile-value' }, '+' + fmt(r.week))),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, t('החודש')), h('div', { class: 'tile-value' }, '+' + fmt(r.month))),
      h('div', { class: 'tile' }, h('div', { class: 'tile-label' }, t('נקודות פעילות')), h('div', { class: 'tile-value' }, num(pts))),
    ),
    r.fullHistory === false && hasHistoryBeforeJoining() ? h('p', { class: 'hint' }, t('השבועות שמילאת לפני ההרשמה נספרים כבונוס פתיחה, עד 500 מטבעות.')) : '',
  );
}

/** Weeks dated before the account was created (imported or pre-account data). */
function hasHistoryBeforeJoining(): boolean {
  const created = String(currentUser()?.createdAt ?? '').slice(0, 10);
  return !!created && allWeeks().some((w) => w.sundayDate < created);
}

function challengesCard(r: Rewards): HTMLElement {
  const label = { day: 'יומי', week: 'שבועי', month: 'חודשי', year: 'שנתי' } as const;
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('אתגרים')),
    ...r.challenges.map((c) => {
      const needMore = c.minCells !== undefined && (c.cells ?? 0) < c.minCells;
      const done = c.progress >= c.target && !needMore;
      return h('div', { class: 'challenge' + (done ? ' done' : '') },
        h('div', { class: 'challenge-head' },
          h('span', null, h('span', { class: 'badge' }, t(label[c.period])), ' ', t(c.title)),
          price(c.reward),
        ),
        h('div', { class: 'bar', role: 'progressbar', 'aria-label': t(c.title), 'aria-valuenow': pct(c.progress, c.target), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span', { style: { width: pct(c.progress, c.target) + '%' } })),
        h('div', { class: 'muted small' }, done ? t('הושלם')
          : `${c.progress}${c.unit ?? ''} / ${c.target}${c.unit ?? ''}` + (needMore ? ' · ' + tr`נספר אחרי ${c.minCells} ארוחות מסומנות (עכשיו ${c.cells ?? 0})` : '')),
      );
    }),
    !r.hasGoal && h('p', { class: 'hint' }, t('כדי לצבור מטבעות על משקל, צריך להגדיר משקל יעד בפרופיל.')),
  );
}


type Cat = 'all' | 'useful' | 'skin' | 'mascot' | 'acc' | 'color' | 'bg' | 'frame' | 'effect' | 'levels';
let shopCat: Cat = 'all';
let shopOnlyAffordable = false;
/** Open the store on a category (e.g. from Settings → "more characters"). */
export function openStoreAt(cat: string): void { shopCat = cat as Cat; scrollToStore = true; }
let scrollToStore = false;
const NEW_ITEMS = new Set(['skin']);
const POPULAR = new Set(['mascot:tiger', 'mascot:dragon', 'acc:galaxy', 'acc:rainbow', 'frame:fire', 'bg:midnight', 'color:indigo', 'effect:confetti']);

/** Try a color or background for a few seconds before buying. */
function tryOn(kind: 'color' | 'bg' | 'skin', id: string): void {
  const root = document.documentElement;
  const key = kind === 'color' ? 'accent' : kind;
  const before = root.dataset[key];
  root.dataset[key] = id;
  track('store:try');
  toast(t('תצוגה מקדימה ל-6 שניות'));
  setTimeout(() => { if (root.dataset[key] === id) { if (before === undefined) delete root.dataset[key]; else root.dataset[key] = before; } }, 6000);
}

function shopCard(r: Rewards, redraw: () => void): HTMLElement {
  const buy = async (fn: () => Promise<void>) => { try { await fn(); track('store:buy'); toast(t('נקנה!')); burst(true); redraw(); } catch (e: any) { toast(e.message); } };
  const catalog = r.catalog ?? [];
  const item = (kind: string, id: string) => catalog.find((c) => c.kind === kind && c.id === id);
  const s = getSettings();

  interface Product { /** included in Pro: shows a Pro badge that opens #pro */ pro?: boolean; cat: Cat; key: string; name: string; desc?: string; preview: HTMLElement; price: number; base?: number; owned?: boolean; using?: boolean; action: HTMLElement; try?: () => void; minLevel?: number; locked?: boolean }
  const products: Product[] = [];
  const priceTag = (cost: number, base?: number) => cost === 0 ? h('span', { class: 'tag tag-free' }, t('חינם ברמה שלך'))
    : h('span', { class: 'price-row' }, price(cost), base && base > cost ? h('s', { class: 'muted small' }, fmt(base)) : '');
  const lacking = (cost: number) => Math.max(0, cost - r.balance);
  const buyBtn = (cost: number, fn: () => Promise<void>) => lacking(cost)
    ? h('button', { class: 'btn btn-buy', type: 'button', disabled: true }, tr`חסרים ${fmt(lacking(cost))}`)
    : confirmButton(t('קנה'), t('הקש שוב לאישור'), () => buy(fn), 'btn btn-buy');

  // useful items
  products.push(
    { cat: 'useful', key: 'chat10', name: t('10 הודעות לבוט'), desc: tr`מעבר למגבלה היומית · יש לך ${r.chatCredits}`, price: r.costs.chat10, preview: h('span', { class: 'shop-emoji' }, aiMark(40)),
      action: buyBtn(r.costs.chat10, () => spend('chat10')) },
  );
  const cosmetic = (cat: Cat, kind: 'color' | 'bg' | 'frame' | 'effect' | 'mascot' | 'acc' | 'skin', id: string, name: string, preview: HTMLElement, using: boolean, use: () => void | Promise<void>, tryFn?: () => void) => {
    const c0 = item(kind, id);
    if (!c0) return;
    // characters and assistant accessories ("auras") are all unlocked while Pro (pro.md §1)
    const proMascot = (kind === 'mascot' || kind === 'acc') && proOn();
    const c = proMascot && isPro() ? { ...c0, owned: true, locked: false } : c0;
    const removable = using && kind !== 'color' && kind !== 'mascot';
    const action = c.locked
      ? h('button', { class: 'btn btn-buy', type: 'button', disabled: true }, icon('lock', 16), ' ', tr`נפתח ברמה ${c.minLevel}`)
      : c.owned
      ? h('button', { class: using ? 'btn btn-using' : 'btn btn-use', type: 'button', disabled: using && !removable, 'aria-pressed': using ? 'true' : undefined,
          onclick: async () => { try { await use(); toast(removable ? t('הוסר') : t('הופעל')); redraw(); } catch (e: any) { toast(e.message); } } },
          removable ? t('בשימוש · הסר') : using ? '✓ ' + t('בשימוש') : t('הפעל'))
      : c.diamonds
      ? h('button', { class: 'btn btn-buy btn-dia', type: 'button', disabled: (r.diamonds?.balance ?? 0) < c.diamonds,
          onclick: async () => { try { await spend('diamond', { kind, id }); track('store:buy-diamond'); toast(t('נקנה!')); burst(true); redraw(); } catch (e: any) { toast(e.message); } } },
          gem(), ' ', String(c.diamonds))
      : proMascot
      ? h('div', { class: 'stack pro-or' }, buyBtn(c.price, () => spend('cosmetic', { kind, id })),
          h('button', { class: 'link-btn pro-or-link', type: 'button', onclick: openProPage }, icon('crown', 14), ' ', kind === 'acc' ? t('או כל הסטייל ב-Pro') : t('או כל הדמויות ב-Pro')))
      : buyBtn(c.price, () => spend('cosmetic', { kind, id }));
    products.push({ cat, key: `${kind}:${id}`, name, preview, price: c.price, base: c.base, owned: c.owned, using, action, try: c.owned ? undefined : tryFn, minLevel: c.minLevel, locked: c.locked, pro: proMascot && !c.owned });
  };
  SKINS.forEach((k) => {
    const [bgc, a, sig] = k.preview;
    const prev = h('span', { class: 'skin-preview', style: { background: bgc } }, h('i', { class: 'sp-a', style: { background: a } }), h('i', { class: 'sp-b', style: { background: sig } }), h('i', { class: 'sp-c', style: { background: a, opacity: '.35' } }));
    const using = s.skin === k.id;
    cosmetic('skin', 'skin', k.id, t(k.name), prev, using, () => updateSettings({ skin: using ? '' : k.id }), () => tryOn('skin', k.id));
  });
  // free characters (the lion is the default) are in the store too, so you can always go back to them
  MASCOTS.filter((m) => m.free).forEach((m) => {
    const using = (s.mascot ?? 'lion') === m.id;
    products.push({ cat: 'mascot', key: 'mascot:' + m.id, name: t(m.name), desc: m.id === 'lion' ? t('ברירת המחדל · חינם') : t('חינם'), preview: mascot(64, '', m.id, currentOutfit()), price: 0, owned: true, using,
      action: h('button', { class: using ? 'btn btn-using' : 'btn btn-use', type: 'button', disabled: using, 'aria-pressed': using ? 'true' : undefined,
        onclick: () => { updateSettings({ mascot: m.id }); toast(t('הופעל')); redraw(); } }, using ? '✓ ' + t('בשימוש') : t('הפעל')) });
  });
  MASCOTS.filter((m) => !m.free).forEach((m) => cosmetic('mascot', 'mascot', m.id, t(m.name), mascot(64, '', m.id, currentOutfit()), (s.mascot ?? 'lion') === m.id, () => updateSettings({ mascot: m.id })));
  ACCESSORIES.forEach((a) => {
    const on = currentOutfit()[a.slot] === a.id;
    cosmetic('acc', 'acc', a.id, t(a.name), mascot(64, '', s.mascot ?? 'lion', { ...currentOutfit(), [a.slot]: a.id }), on,
      () => updateSettings({ mascotOutfit: { ...(s.mascotOutfit ?? {}), [a.slot]: on ? '' : a.id } }));
  });
  ACCENTS.filter((a) => a.premium).forEach((a) => cosmetic('color', 'color', a.id, t(a.name), h('span', { class: 'swatch-preview', style: { background: a.swatch } }), s.accent === a.id, () => updateSettings({ accent: a.id }), () => tryOn('color', a.id)));
  BG_THEMES.forEach((b) => cosmetic('bg', 'bg', b.id, t(b.name), h('span', { class: `bg-preview bgp-${b.id}`, style: { background: b.swatch } }), s.bgTheme === b.id, () => updateSettings({ bgTheme: s.bgTheme === b.id ? '' : b.id }), () => tryOn('bg', b.id)));
  FRAMES.forEach((f) => cosmetic('frame', 'frame', f.id, t(f.name), avatar(currentUser()?.name ?? '?', currentUser()?.photoId, 52, f.id), r.frame === f.id, () => wearFrame(r.frame === f.id ? '' : f.id)));
  ([['confetti', 'קונפטי חגיגי', '🎉'], ['stars', 'גשם כוכבים', '🌟'], ['fireworks', 'זיקוקים', '🎆']] as const).forEach(([id, name, ic]) => {
    const using = !!s.effects && (s.effectKind ?? 'confetti') === id;
    cosmetic('effect', 'effect', id, t(name), h('span', { class: 'shop-emoji' }, ic), using,
      () => updateSettings(using ? { effects: false } : { effects: true, effectKind: id }), () => burst(true, id));
  });

  const CATS: [Cat, string, string][] = [['all', 'bag', 'הכל'], ['skin', 'palette', 'סקינים'], ['levels', 'lock', 'לפי רמה'], ['useful', 'star', 'שימושי'], ['mascot', 'smile', 'דמויות'], ['acc', 'sparkle', 'סטייל לעוזר'], ['color', 'palette', 'צבעים'], ['bg', 'image', 'רקעים'], ['frame', 'ring', 'מסגרות'], ['effect', 'sparkle', 'אפקטים']];
  const grid = h('div', { class: 'shop' });
  const tabs = h('div', { class: 'shop-tabs', role: 'group', 'aria-label': t('קטגוריות') });
  const affordable = h('input', { type: 'checkbox', id: 'shop-afford', checked: shopOnlyAffordable }) as HTMLInputElement;
  const draw = () => {
    [tabs, more].forEach((el) => el.querySelectorAll<HTMLElement>('button[data-cat]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === shopCat))));
    const list = products
      .filter((p) => (shopCat === 'all' || p.cat === shopCat || (shopCat === 'levels' && (p.minLevel ?? 0) > 0)) && (!shopOnlyAffordable || p.owned || (!p.locked && p.price <= r.balance)))
      .sort((a, b) => (shopCat === 'levels' ? (a.minLevel ?? 0) - (b.minLevel ?? 0) || a.price - b.price : 0));
    grid.replaceChildren(...(list.length ? list.map((p) => h('div', { class: 'shop-item' + (p.owned ? ' owned' : '') + (p.using ? ' using' : '') + (p.locked ? ' locked-item' : '') },
      h('div', { class: 'shop-art' }, p.preview,
        p.pro ? h('a', { class: 'ribbon pro-ribbon', href: '#pro', 'aria-label': tr`${p.name}: כלול ב-Pro, לפרטים`, onclick: () => promptShown('M6') }, proBadge()) :
        p.locked ? h('span', { class: 'ribbon lvl' }, icon('lock', 12), ' ', tr`רמה ${p.minLevel}`) : !p.owned && (p.minLevel ?? 0) > 0 ? h('span', { class: 'ribbon lvl-open' }, tr`רמה ${p.minLevel}`) :
        !p.owned && NEW_ITEMS.has(p.cat) ? h('span', { class: 'ribbon' }, t('חדש')) : !p.owned && POPULAR.has(p.key) ? h('span', { class: 'ribbon hot' }, icon('flame', 12), ' ', t('פופולרי')) : '',
        p.owned ? h('span', { class: 'owned-tag' }, '✓ ' + t('שלך')) : ''),
      h('strong', null, p.name),
      p.desc ? h('span', { class: 'muted small' }, p.desc) : '',
      p.owned ? '' : priceTag(p.price, p.base),
      p.locked ? h('span', { class: 'muted small' }, tr`עוד ${Math.max(0, (r.levels?.find((l) => l.n === p.minLevel)?.from ?? 0) - (r.xp ?? r.lifetime)).toLocaleString('en-US')} נקודות לרמה ${p.minLevel}`) : '',
      h('div', { class: 'shop-btns' }, p.action, p.try ? h('button', { class: 'btn btn-try', type: 'button', onclick: p.try }, icon('eye', 18), ' ', t('נסה')) : ''),
    )) : [h('p', { class: 'muted' }, t('אין פריטים כאן כרגע.'))]));
  };
  // four tabs at first (T58); the other categories open with "עוד"
  const PRIMARY: Cat[] = ['all', 'mascot', 'skin', 'useful'];
  const more = h('div', { class: 'shop-tabs shop-tabs-more', id: 'shop-more', role: 'group', 'aria-label': t('עוד קטגוריות'), hidden: PRIMARY.includes(shopCat) });
  CATS.forEach(([c, ic, name]) => {
    if (c !== 'all' && c !== 'levels' && !products.some((p) => p.cat === c)) return;
    if (c === 'levels' && !products.some((p) => (p.minLevel ?? 0) > 0)) return;
    const b = h('button', { type: 'button', 'aria-pressed': String(c === shopCat), onclick: () => { shopCat = c; draw(); } }, icon(ic, 16), ' ', t(name));
    b.dataset.cat = c;
    (PRIMARY.includes(c) ? tabs : more).append(b);
  });
  if (more.childElementCount) {
    const toggle = h('button', { class: 'shop-more-btn', type: 'button', 'aria-expanded': String(!more.hidden), 'aria-controls': 'shop-more' }, t('עוד'));
    toggle.addEventListener('click', () => { more.hidden = !more.hidden; toggle.setAttribute('aria-expanded', String(!more.hidden)); });
    tabs.append(toggle);
  }
  affordable.addEventListener('change', () => { shopOnlyAffordable = affordable.checked; draw(); });
  draw();
  if (scrollToStore) { scrollToStore = false; setTimeout(() => tabs.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); }
  const ownedCount = products.filter((p) => p.owned).length;
  return h('section', { class: 'card store' },
    h('div', { class: 'store-hero' },
      h('div', null, h('h2', null, t('החנות')), h('p', null, t('משדרגים את האפליקציה ואת העוזר עם המטבעות שצברת.'))),
      h('div', { class: 'store-wallet' }, h('span', { class: 'muted small' }, t('היתרה שלך')), h('b', null, coin(), fmt(r.balance)),
        r.perks?.discount ? h('span', { class: 'tag tag-sale' }, tr`${r.perks.discount}% הנחה`) : ''),
    ),
    tabs,
    more,
    h('div', { class: 'shop-filter' }, h('label', { for: 'shop-afford' }, affordable, ' ', t('רק מה שאפשר לקנות עכשיו')), h('span', { class: 'muted small' }, tr`${ownedCount} פריטים שלך`)),
    grid,
    (r.frozenDays.length || r.frozenWeeks.length) ? h('p', { class: 'hint' },
      t('מוקפאים: '), [...r.frozenDays.map(formatShort), ...r.frozenWeeks.map((w) => tr`שבוע ${formatShort(w)}`)].join(', ')) : '',
  );
}

/** Display name of a store item (for the levels table). */
function itemName(kind: string, id: string): string {
  const list: Record<string, { id: string; name: string }[]> = {
    mascot: MASCOTS, acc: ACCESSORIES, color: ACCENTS, bg: BG_THEMES, frame: FRAMES, skin: SKINS,
    effect: [{ id: 'confetti', name: 'קונפטי חגיגי' }, { id: 'stars', name: 'גשם כוכבים' }, { id: 'fireworks', name: 'זיקוקים' }],
  };
  const n = list[kind]?.find((x) => x.id === id)?.name;
  return n ? t(n) : id;
}

function levelsCard(r: Rewards): HTMLElement {
  const opens = (n: number) => (r.catalog ?? []).filter((c) => c.minLevel === n).map((c) => itemName(c.kind, c.id));
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('רמות והטבות')),
    h('p', { class: 'hint' }, t('הרמה עולה רק מפעילות אמיתית: ארוחות, ימים מלאים, אימונים ושקילות. מטבעות וקניות לא משפיעים עליה. כל רמה פותחת הטבות, וההטבות מצטברות.')),
    h('ol', { class: 'levels-list' }, (r.levels ?? []).map((l) => h('li', { class: l.n === r.level.n ? 'is-current' : l.n < r.level.n ? 'is-done' : '' },
      levelBadge(l.n), h('b', { class: 'lv-n' }, String(l.n)),
      h('span', { class: 'lv-main' }, h('strong', null, t(l.name)), h('span', { class: 'muted small' }, tr`מ-${fmt(l.from)} נקודות`)),
      h('span', { class: 'lv-perks small' }, l.perks.length ? l.perks.map((p) => t(p)).join(' · ') : (opens(l.n).length ? '' : '—'),
        opens(l.n).length ? h('span', { class: 'lv-opens' }, icon('unlock', 14), ' ', t('נפתחים בחנות: '), opens(l.n).join(', ')) : ''),
    ))),
    h('p', { class: 'hint' }, t('אחרי רמה 15 מקבלים כוכב על כל 10,000 נקודות נוספות.')),
  );
}

function scoringCard(): HTMLElement {
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('איך צוברים ומה זה נותן')),
    h('div', { class: 'earn-list' }, EARN_RULES.map(([a, b]) => h('div', { class: 'earn-row' }, h('span', null, t(a)), h('span', { class: 'price' }, coin(), b)))),
    h('h3', { class: 'section-title' }, t('מה ההשלכות')),
    h('ul', { class: 'implications' },
      h('li', null, h('strong', null, t('מטבעות')), ' – ', t('המטבע של החנות: הודעות לעוזר, צבעים, רקעים, מסגרות ואפקטים. היתרה יורדת כשקונים, והרמה לא.')),
      h('li', null, h('strong', null, t('רמה')), ' – ', t('רק מפעילות אמיתית: ארוחות, ימים מלאים, אימונים ושקילות. כל עלייה נותנת יהלומים, וגם הודעות נוספות לעוזר, פריטים בחינם והנחות בחנות.')),
      h('li', null, h('strong', null, t('רצפים')), ' – ', t('ימים או שבועות ברצף נותנים בונוס. יום או שבוע מוקפא לא שובר רצף.')),
      h('li', null, h('strong', null, t('דירוג')), ' – ', t('לפי מטבעות שנצברו השבוע, החודש או בכל הזמנים. מוצגים שם, תמונה, רמה ומסגרת בלבד.')),
      h('li', null, h('strong', null, t('הוגנות')), ' – ', t('המטבעות מחושבים בשרת מתוך הנתונים עצמם, כך שאי אפשר להוסיף אותם ידנית.')),
    ),
  );
}

function badgesCard(r: Rewards): HTMLElement {
  // server badges + the ones computed on this device (strength, water, food, kudos); kudos given come from the server
  const extra = localExtraBadges(0);
  const counts: Record<string, number> = { ...r.badges, ...extra };
  const grid = h('div', { class: 'badges' });
  const draw = () => grid.replaceChildren(...Object.entries({ ...BADGES, ...EXTRA_BADGES }).map(([id, b]) => {
    const n = counts[id] ?? 0;
    return h('div', { class: 'badge-tile' + (n ? '' : ' locked'), title: t(b.name) },
      h('span', { 'aria-hidden': 'true' }, b.icon), h('span', null, t(b.name)), n > 1 ? h('span', { class: 'muted' }, `×${n}`) : '');
  }));
  draw();
  kudosState().then((st) => { if (st.recentGiven.length || st.given > 0) { counts.kudos1 = 1; draw(); } }).catch(() => {});
  return h('section', { class: 'card' }, h('h2', { class: 'card-title' }, t('תגים')), grid);
}

function leaderboardCard(): HTMLElement {
  const list = h('div', null, h('p', { class: 'muted' }, t('טוען…')));
  let period: 'week' | 'month' | 'all' = 'week';
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('תקופה') });
  const load = async () => {
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === period)));
    try {
      const leaders = await leaderboard(period);
      const k = period === 'all' ? 'lifetime' : period;
      const me = currentUser()?.userId;
      const medal = ['🥇', '🥈', '🥉'];
      list.replaceChildren(...leaders.slice(0, 20).map((l: Leader, i) =>
        h('div', { class: 'leader' + (l.userId === me ? ' me' : '') },
          h('span', { class: 'rank' }, medal[i] ?? String(i + 1)),
          avatar(l.name, l.photoId, 38, l.frame ?? ''), levelBadge(l.level, 'sm'),
          h('span', { class: 'who' }, h('strong', null, l.name), h('span', { class: 'muted small' }, tr`רמה ${l.level} · ${levelLabel(l.levelName)}`)),
          price(l[k as 'week' | 'month' | 'lifetime']),
        )));
    } catch (e: any) { list.replaceChildren(h('p', { class: 'form-error' }, e.message)); }
  };
  ([['week', 'השבוע'], ['month', 'החודש'], ['all', 'כל הזמנים']] as const).forEach(([p, label]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(p === period), onclick: () => { period = p; load(); } }, t(label));
    b.dataset.p = p;
    seg.append(b);
  });
  load();
  return h('section', { class: 'card stack' }, h('div', { class: 'chat-head' }, h('h2', { class: 'card-title' }, t('טבלת דירוג')), seg), list);
}

function historyCard(r: Rewards): HTMLElement {
  return h('section', { class: 'card' },
    h('h2', { class: 'card-title' }, t('פעולות אחרונות')),
    r.items.length
      ? h('div', { class: 'earn-list' }, r.items.slice(0, 25).map((x) =>
          h('div', { class: 'earn-row' }, h('span', null, t(x.label.replace(/: .*$/, '')) + (x.label.includes(': ') ? ': ' + x.label.split(': ').slice(1).join(': ') : ''), ' ', h('span', { class: 'muted small' }, formatShort(x.date))),
            h('span', { class: x.amount >= 0 ? 'plus' : 'minus' }, (x.amount >= 0 ? '+' : '') + fmt(x.amount)))))
      : h('p', { class: 'muted' }, t('עוד אין פעולות. כל סימון בטבלה מתחיל לצבור.')),
  );
}

export function renderRewards(root: HTMLElement): void {
  counted = false;
  const draw = (rw: Rewards | null) => {
    if (!rw) {
      const err = rewardsError();
      const notDeployed = /לא מוכרת|Unknown action|נדרשת התחברות|Sign-in required/.test(err);
      root.replaceChildren(h('section', { class: 'card stack' },
        err ? h('p', null, notDeployed ? t('המטבעות, הדירוג והאתגרים עוד לא הופעלו בשרת. הם יופיעו כאן אחרי שמנהל האפליקציה יעדכן את קוד השרת.') : err)
          : h('p', { class: 'muted' }, t('טוען…')),
        err && h('button', { class: 'btn', type: 'button', onclick: () => refreshRewards().then(() => draw(getRewards())) }, t('נסה שוב')),
      ));
      return;
    }
    root.replaceChildren(
      levelCard(rw),
      earnGuide(rw),
      (counted = true, ''),
      h('div', { class: 'row-btns two' },
        h('button', { class: 'btn btn-primary', onclick: () => navigate(HASH.share) }, t('הזמן חברים וצבור מטבעות')),
        h('button', { class: 'btn', onclick: () => openShareAchievement() }, t('שתף הישג'))),
      challengesCard(rw),
      shopCard(rw, () => draw(getRewards())),
      levelsCard(rw),
      scoringCard(),
      badgesCard(rw),
      leaderboardCard(),
      historyCard(rw),
    );
  };
  draw(getRewards());
  refreshRewards().then(() => { if (location.hash === HASH.rewards) draw(getRewards()); });
}
