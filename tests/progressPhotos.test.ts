import { beforeEach, describe, expect, it, vi } from 'vitest';

const kv = new Map<string, unknown>();
vi.mock('../src/db', () => ({ kvGet: async (k: string) => kv.get(k), kvSet: async (k: string, v: unknown) => { kv.set(k, v); } }));
import { addPhoto, deletePhoto, getPhoto, listPhotos } from '../src/progressPhotos';

beforeEach(() => kv.clear());
const IMG = 'data:image/jpeg;base64,AAAA';

describe('progress photos (device only)', () => {
  it('adds, lists by date and reads back a photo', async () => {
    const b = await addPhoto('2026-12-10', IMG + 'b');
    const a = await addPhoto('2026-11-01', IMG + 'a');
    expect((await listPhotos()).map((p) => p.date)).toEqual(['2026-11-01', '2026-12-10']);
    expect(await getPhoto(a.id)).toBe(IMG + 'a');
    expect(await getPhoto(b.id)).toBe(IMG + 'b');
  });

  it('deletes one photo and leaves the rest', async () => {
    const a = await addPhoto('2026-11-01', IMG + 'a');
    const b = await addPhoto('2026-12-10', IMG + 'b');
    await deletePhoto(a.id);
    expect((await listPhotos()).map((p) => p.id)).toEqual([b.id]);
    expect(await getPhoto(a.id)).toBeNull();
  });

  it('rejects bad dates and non-images, and only ever uses the local store', async () => {
    await expect(addPhoto('10/12/2026', IMG)).rejects.toThrow();
    await expect(addPhoto('2026-12-10', 'http://x/y.png')).rejects.toThrow();
    expect(await listPhotos()).toEqual([]);
  });
});
