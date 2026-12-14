/**
 * "Before and after" progress photos. Everything stays on this device (IndexedDB through db.ts): nothing is uploaded,
 * synced or exported, and the screen says so. Take a photo or pick one, compare two dates with a slider, delete any.
 */
import { t, tr } from '../i18n';
import { formatShort, todayISO } from '../dates';
import { addPhoto, deletePhoto, getPhoto, listPhotos, type ProgressPhoto } from '../progressPhotos';
import { fileToDataUrl, pickImage } from '../image';
import { confirmButton, h, toast } from './dom';
import { icon } from './icons';

/** Opens the camera (or the gallery) and resolves with the picked file. */
function takePhoto(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*', capture: 'user', style: { display: 'none' } }) as HTMLInputElement;
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

export function progressPhotosPanel(): HTMLElement {
  const root = h('div', { class: 'stack pp' });
  let photos: ProgressPhoto[] = [];
  const cache = new Map<string, string>();
  const date = h('input', { class: 'input', id: 'pp-date', type: 'date', value: todayISO(), max: todayISO(), 'aria-label': t('תאריך התמונה') }) as HTMLInputElement;
  let before = '', after = '';

  const img = (p: ProgressPhoto, cls = '') => {
    const el = h('img', { class: cls, alt: tr`תמונת התקדמות מ-${formatShort(p.date)}`, loading: 'lazy' }) as HTMLImageElement;
    const hit = cache.get(p.id);
    if (hit) el.src = hit;
    else getPhoto(p.id).then((u) => { if (u) { cache.set(p.id, u); el.src = u; } }).catch(() => {});
    return el;
  };

  const add = async (file: File | null) => {
    if (!file) return;
    try {
      const url = await fileToDataUrl(file, 1080, 0.8);
      await addPhoto(date.value || todayISO(), url);
      toast(t('התמונה נשמרה במכשיר'));
      await load();
    } catch (e: any) { toast(e?.message ? String(e.message) : t('לא הצלחנו לשמור את התמונה')); }
  };

  const draw = () => {
    const opts = (sel: string) => photos.map((p) => h('option', { value: p.id, selected: p.id === sel }, formatShort(p.date)));
    const hasTwo = photos.length >= 2;
    if (hasTwo) { before = photos.some((p) => p.id === before) ? before : photos[0].id; after = photos.some((p) => p.id === after) ? after : photos[photos.length - 1].id; }
    const byId = (id: string) => photos.find((p) => p.id === id)!;

    let compare: HTMLElement | '' = '';
    if (hasTwo) {
      const stage = h('div', { class: 'pp-stage', dir: 'ltr' });
      const range = h('input', { type: 'range', class: 'pp-range', min: 0, max: 100, value: 50, 'aria-label': t('מחוון השוואה בין לפני לאחרי') }) as HTMLInputElement;
      const cut = () => stage.style.setProperty('--cut', range.value + '%');
      const bSel = h('select', { class: 'input', id: 'pp-before', 'aria-label': t('לפני') }, ...opts(before)) as HTMLSelectElement;
      const aSel = h('select', { class: 'input', id: 'pp-after', 'aria-label': t('אחרי') }, ...opts(after)) as HTMLSelectElement;
      const fill = () => stage.replaceChildren(
        img(byId(after), 'pp-bottom'), img(byId(before), 'pp-top'), h('span', { class: 'pp-handle', 'aria-hidden': 'true' }),
        h('span', { class: 'pp-tag pp-tag-l' }, t('לפני')), h('span', { class: 'pp-tag pp-tag-r' }, t('אחרי')));
      bSel.addEventListener('change', () => { before = bSel.value; fill(); });
      aSel.addEventListener('change', () => { after = aSel.value; fill(); });
      range.addEventListener('input', cut);
      fill(); cut();
      compare = h('section', { class: 'card stack pp-compare', 'aria-labelledby': 'pp-cmp-h' },
        h('h2', { class: 'card-title', id: 'pp-cmp-h' }, t('השוואה לפני ואחרי')),
        h('div', { class: 'pp-pick' },
          h('label', { class: 'field' }, h('span', { class: 'label' }, t('לפני')), bSel),
          h('label', { class: 'field' }, h('span', { class: 'label' }, t('אחרי')), aSel)),
        stage, range,
        h('p', { class: 'hint' }, t('גוררים את המחוון כדי לעבור בין שתי התמונות.')));
    }

    const grid = photos.length
      ? h('ul', { class: 'pp-grid plain-list' }, [...photos].reverse().map((p) => h('li', { class: 'pp-item' },
          img(p, 'pp-thumb'),
          h('div', { class: 'pp-meta' }, h('span', null, formatShort(p.date)),
            confirmButton(t('מחיקה'), t('הקש שוב למחיקה'), async () => { await deletePhoto(p.id); cache.delete(p.id); toast(t('התמונה נמחקה')); await load(); }, 'btn pp-del')))))
      : h('div', { class: 'empty-state pp-empty' }, h('span', { class: 'empty-ico', 'aria-hidden': 'true' }, icon('camera', 34)),
          h('p', { class: 'muted' }, t('עוד אין תמונות. מצלמים את הראשונה, ובעוד כמה שבועות משווים.')),
          h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => add(await takePhoto()) }, icon('camera', 18), ' ', t('לצלם את התמונה הראשונה')));

    root.replaceChildren(
      h('section', { class: 'card pp-private' },
        h('h2', { class: 'card-title' }, icon('lock', 18), ' ', t('פרטי לגמרי')),
        h('p', null, t('התמונות נשמרות רק במכשיר הזה. הן לא נשלחות לשרת, לא מסונכרנות ולא מופיעות בגיבוי. מי שמוחק את נתוני האתר או עובר למכשיר אחר, מאבד אותן.'))),
      h('section', { class: 'card stack pp-add' },
        h('h2', { class: 'card-title' }, t('תמונה חדשה')),
        h('label', { class: 'field', for: 'pp-date' }, h('span', { class: 'label' }, t('תאריך')), date),
        h('div', { class: 'btn-grid' },
          h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => add(await takePhoto()) }, icon('camera', 18), ' ', t('צילום')),
          h('button', { class: 'btn', type: 'button', onclick: async () => add(await pickImage()) }, icon('image', 18), ' ', t('מהגלריה')))),
      compare,
      h('section', { class: 'card stack pp-list' }, h('h2', { class: 'card-title' }, t('התמונות שלי')), grid));
  };

  const load = async () => { try { photos = await listPhotos(); } catch { photos = []; } draw(); };
  void load();
  return root;
}
