import { FakeApi } from '../FakeApi';
import { ME, MINOR } from '../people';
import { STORAGE_KEY, type FakeDb, type StorageLike } from '../db';

async function fixture() {
  const values = new Map<string, string>();
  const storage: StorageLike = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: key => { values.delete(key); },
  };
  const seed = new FakeApi({ storage, latency: 0 });
  seed.signInAs(ME.handle);
  const db = JSON.parse(storage.getItem(STORAGE_KEY)!) as FakeDb;
  db.dirty = true;
  const base = db.bevs[0]!;
  for (let i = 1; i <= 65; i++) db.bevs.push({
    ...base, id: `pagefixture-${i}`, name: `Pagefixture ${String(i).padStart(3, '0')}`,
    brand: null, flavor: null, aliases: [], categoryId: i === 65 ? 'beer' : 'soda',
    status: i === 62 ? 'hidden' : i === 63 ? 'merged' : i === 64 ? 'pending_photo' : 'active',
    mergedInto: i === 63 ? 'pagefixture-1' : undefined,
  });
  storage.setItem(STORAGE_KEY, JSON.stringify(db));
  const api = new FakeApi({ storage, latency: 0 });
  api.signInAs(ME.handle);
  return api;
}

it('traverses 61 eligible matches as 25/25/11, terminates exactly and returns viewer flags', async () => {
  const api = await fixture();
  const first = await api.bevs.search({ q: '  PAGEFIXTURE  ', categoryId: 'soda', limit: 25 });
  const second = await api.bevs.search({ q: 'pagefixture', categoryId: 'soda', limit: 25, cursor: first.nextCursor! });
  const third = await api.bevs.search({ q: 'pagefixture', categoryId: 'soda', limit: 25, cursor: second.nextCursor! });
  expect([first.items.length, second.items.length, third.items.length]).toEqual([25, 25, 11]);
  expect(third.nextCursor).toBeNull();
  const all = [...first.items, ...second.items, ...third.items];
  expect(all.map(b => b.id)).toEqual(Array.from({ length: 61 }, (_, i) => `pagefixture-${i + 1}`));
  expect(all.every(b => b.isRanked === false && b.inWantToTry === false)).toBe(true);
  expect((await api.bevs.search({ q: 'pagefixture', limit: 1000 })).items).toHaveLength(50);
  expect((await api.bevs.search({ q: 'pagefixture' })).items).toHaveLength(20);
  expect((await api.bevs.search({ q: 'pagefixture 001', limit: 1 })).nextCursor).toBeNull();
  expect(await api.bevs.search({ q: ' ' })).toEqual({ items: [], nextCursor: null });
});

it('rejects malformed, cross-query, cross-category and cross-size cursors', async () => {
  const api = await fixture();
  const page = await api.bevs.search({ q: 'pagefixture', limit: 25 });
  for (const params of [
    { q: 'pagefixture', limit: 25, cursor: 'broken' },
    { q: 'other', limit: 25, cursor: page.nextCursor! },
    { q: 'pagefixture', categoryId: 'soda' as const, limit: 25, cursor: page.nextCursor! },
    { q: 'pagefixture', limit: 24, cursor: page.nextCursor! },
  ]) await expect(api.bevs.search(params)).rejects.toMatchObject({ code: 'validation' });
  const token = JSON.parse(decodeURIComponent(page.nextCursor!.slice('catalog:'.length)));
  for (const change of [{ v: 2 }, { offset: -1 }, { offset: 1.5 }, { offset: 2 ** 32 }]) {
    const cursor = `catalog:${encodeURIComponent(JSON.stringify({ ...token, ...change }))}`;
    await expect(api.bevs.search({ q: 'pagefixture', limit: 25, cursor })).rejects.toMatchObject({ code: 'validation' });
  }
  await expect(api.bevs.search({ q: 'x'.repeat(201) })).rejects.toMatchObject({ code: 'validation' });
});

it('batch flags belong to the caller and omit ineligible, hidden, merged and unknown IDs', async () => {
  const api = await fixture();
  const bucket = await api.rankings.listBucket('FINE');
  await api.rankings.submitRanking({ bevId: 'pagefixture-1', bucket: 'FINE', insertIndex: 0, expectedBucketSize: bucket.length, comparisons: [] });
  await api.wantToTry.add('pagefixture-2');
  expect(await api.bevs.getViewerStates!(['pagefixture-1', 'pagefixture-2', 'pagefixture-1', 'pagefixture-62', 'pagefixture-63', 'pagefixture-64', 'unknown'])).toEqual([
    { bevId: 'pagefixture-1', isRanked: true, inWantToTry: false },
    { bevId: 'pagefixture-2', isRanked: false, inWantToTry: true },
  ]);
  expect((await api.bevs.search({ q: 'pagefixture 001' })).items[0]!.isRanked).toBe(true);
  expect((await api.bevs.search({ q: 'pagefixture 002' })).items[0]!.inWantToTry).toBe(true);
  expect(await api.bevs.getViewerStates!([])).toEqual([]);
  await expect(api.bevs.getViewerStates!(Array.from({ length: 51 }, (_, i) => `pagefixture-${i + 1}`))).rejects.toMatchObject({ code: 'validation' });
  api.signInAs(MINOR.handle);
  expect(await api.bevs.getViewerStates!(['pagefixture-1', 'pagefixture-65'])).toEqual([
    { bevId: 'pagefixture-1', isRanked: false, inWantToTry: false },
  ]);
  expect((await api.bevs.search({ q: 'pagefixture', categoryId: 'beer' })).items).toEqual([]);
  await api.signOut();
  await expect(api.bevs.search({ q: 'pagefixture' })).rejects.toMatchObject({ code: 'unauthorized' });
  await expect(api.bevs.getViewerStates!([])).rejects.toMatchObject({ code: 'unauthorized' });
});
