import { FakeApi } from '../FakeApi';
import { ME, MINOR } from '../people';
import { STORAGE_KEY, type FakeDb, type StorageLike } from '../db';

function storage(): StorageLike {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); }, removeItem: (key) => { data.delete(key); } };
}
const input = { name: 'Manual barcode fixture', categoryId: 'soda' as const, priceTier: 1 as const, priceEstimated: false, barcode: '123456789012' };
async function make(s: StorageLike | null = null) {
  const api = new FakeApi({ storage: s, latency: 0 });
  await api.signIn({ username: ME.handle, password: ME.password });
  return api;
}
it('retains a manual barcode, resolves both scanner forms and prevents a duplicate after relaunch', async () => {
  const s = storage(); const api = await make(s);
  const bev = await api.bevs.create(input);
  const later = await make(s);
  expect((await later.bevs.lookupBarcode!('0123456789012')).map((b) => b.id)).toEqual([bev.id]);
  await expect(later.bevs.create({ ...input, name: 'Another name' })).rejects.toMatchObject({ code: 'conflict' });
});
it('follows a merge and filters hidden catalog entries', async () => {
  const s = storage(); const api = await make(s); const bev = await api.bevs.create(input);
  const db = JSON.parse(s.getItem(STORAGE_KEY)!) as FakeDb;
  const old = db.bevs.find((b) => b.id === bev.id)!; old.status = 'merged'; old.mergedInto = 'diet-coke';
  s.setItem(STORAGE_KEY, JSON.stringify(db));
  expect((await (await make(s)).bevs.lookupBarcode!(input.barcode)).map((b) => b.id)).toEqual(['diet-coke']);
  db.bevs.find((b) => b.id === 'diet-coke')!.status = 'hidden';
  s.setItem(STORAGE_KEY, JSON.stringify(db));
  expect(await (await make(s)).bevs.lookupBarcode!(input.barcode)).toEqual([]);
});
it('does not reveal age-restricted or another user’s pending-photo drink', async () => {
  const api = await make(); await api.bevs.create(input);
  await api.bevs.create({ ...input, name: 'Barcode beer fixture', categoryId: 'beer', barcode: '223456789012' });
  api.signInAs(MINOR.handle);
  expect(await api.bevs.lookupBarcode!('223456789012')).toEqual([]);
  expect(await api.bevs.lookupBarcode!(input.barcode)).toEqual([]);
});
