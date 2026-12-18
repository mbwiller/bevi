import { MAX_USUALS } from '@bevi/shared';
import { FakeApi } from '../FakeApi';
import { ME, FRIEND } from '../people';
import { STORAGE_KEY, type FakeDb, type StorageLike } from '../db';
function storage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}
function setup(s: StorageLike | null = null) {
  const api = new FakeApi({ storage: s, latency: 0 });
  api.signInAs(ME.handle);
  return api;
}

it('deduplicates exact variations across restarts, isolates owners and cascades on account deletion', async () => {
  const s = storage();
  const api = setup(s);
  const rank = (await api.rankings.listMine()).items[0]!;
  const bevId = rank.bevId;
  const original = await api.tastings.list(bevId);
  const order = { milk: 'Oat milk', sweetness: 0 };
  const first = await api.usuals.save({ bevId, order });
  order.sweetness = 100;
  expect(await api.usuals.save({ bevId, order: { sweetness: 0, milk: 'Oat milk' } })).toEqual(first);
  const another = await api.usuals.save({ bevId, order });
  expect(await api.tastings.list(bevId)).toEqual(original);
  const reopened = setup(s);
  expect(await reopened.usuals.list()).toEqual([another, first]);
  reopened.signInAs(FRIEND.handle);
  expect(await reopened.usuals.list()).toEqual([]);
  await expect(reopened.usuals.remove(first)).rejects.toMatchObject({ code: 'not_found' });
  await expect(reopened.usuals.save({ bevId, order: {}, replace: first })).rejects.toMatchObject({ code: 'not_found' });
  reopened.signInAs(ME.handle);
  await reopened.deleteAccount();
  expect((JSON.parse(s.getItem(STORAGE_KEY)!) as FakeDb).usuals).toEqual([]);
});
it('edit retries are idempotent and stale or duplicate changes cannot overwrite another order', async () => {
  const api = setup();
  const bevId = (await api.rankings.listMine()).items[0]!.bevId;
  const plain = await api.usuals.save({ bevId, order: {} });
  const oat = await api.usuals.save({ bevId, order: { milk: 'Oat' } });
  const input = { bevId, order: { milk: 'Soy' }, replace: oat };
  const soy = await api.usuals.save(input);
  expect(soy).toMatchObject({ id: oat.id, revision: 2 });
  expect(await api.usuals.save(input)).toEqual(soy);
  await expect(api.usuals.save({ ...input, order: { milk: 'Coconut' } })).rejects.toMatchObject({ code: 'conflict' });
  await expect(api.usuals.save({ ...input, order: {}, replace: soy })).rejects.toMatchObject({ code: 'conflict' });
  await expect(api.usuals.remove(oat)).rejects.toMatchObject({ code: 'conflict' });
  expect(await api.usuals.list()).toEqual([soy, plain]);
  await api.rankings.removeRanking(bevId);
  expect((await api.usuals.list()).map((u) => u.score)).toEqual([null, null]);
  await expect(api.usuals.save({ bevId, order: {} })).rejects.toMatchObject({ code: 'not_found' });
  await api.usuals.remove(soy);
  expect(await api.usuals.list()).toEqual([{ ...plain, score: null }]);
});
it('enforces 30 different orders but allows a duplicate save at capacity and hides disabled reads', async () => {
  const api = setup();
  const bevId = (await api.rankings.listMine()).items[0]!.bevId;
  for (let sweetness = 0; sweetness < MAX_USUALS; sweetness++) await api.usuals.save({ bevId, order: { sweetness } });
  await api.usuals.save({ bevId, order: { sweetness: 0 } });
  await expect(api.usuals.save({ bevId, order: {} })).rejects.toMatchObject({
    code: 'validation',
    detail: { field: 'usuals', reason: 'full' },
  });
  await expect(api.usuals.save({ bevId, order: { sweetness: 101 } })).rejects.toMatchObject({
    code: 'validation',
    detail: { field: 'order' },
  });
  expect(await api.usuals.list()).toHaveLength(MAX_USUALS);
  api.setAppConfig({ drinkOrdersEnabled: false });
  expect(await api.usuals.list()).toEqual([]);
  await expect(api.usuals.save({ bevId, order: {} })).rejects.toMatchObject({ code: 'unsupported' });
});
