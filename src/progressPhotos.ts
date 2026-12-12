/**
 * Before/after progress photos. Private by design: the pictures live only in this device's IndexedDB (via db.ts)
 * and are never uploaded, synced or included in exports. An index key lists them, each picture has its own key.
 */
import { kvGet, kvSet } from './db';

export interface ProgressPhoto { id: string; date: string }
const INDEX = 'pp:index';
const KEY = (id: string) => 'pp:' + id;

export async function listPhotos(): Promise<ProgressPhoto[]> {
  const idx = (await kvGet<ProgressPhoto[]>(INDEX)) ?? [];
  return [...idx].sort((a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1));
}

export async function addPhoto(date: string, dataUrl: string): Promise<ProgressPhoto> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad date');
  if (!dataUrl.startsWith('data:image/')) throw new Error('not an image');
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await kvSet(KEY(id), dataUrl);
  const idx = (await kvGet<ProgressPhoto[]>(INDEX)) ?? [];
  idx.push({ id, date });
  await kvSet(INDEX, idx);
  return { id, date };
}

export const getPhoto = async (id: string): Promise<string | null> => (await kvGet<string>(KEY(id))) ?? null;

export async function deletePhoto(id: string): Promise<void> {
  await kvSet(KEY(id), null);
  const idx = (await kvGet<ProgressPhoto[]>(INDEX)) ?? [];
  await kvSet(INDEX, idx.filter((p) => p.id !== id));
}
