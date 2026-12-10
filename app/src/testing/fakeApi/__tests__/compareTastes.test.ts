import { FakeApi } from '../FakeApi';
import { ME, FRIEND, MINOR } from '../people';
import { userIdFor } from '../fixtures';
it('uses both users’ actual rankings, preserves scores and counts all common records outside a page', async () => {
  const api = new FakeApi({ storage: null, latency: 0 });
  api.signInAs(ME.handle);
  const mine = (await api.rankings.listMine()).items;
  const theirs = new Map((await api.rankings.listUser(userIdFor(FRIEND.handle), { limit: 50 })).items.map((r) => [r.bevId, r]));
  const expected = mine.filter((r) => theirs.has(r.bevId));
  const page = await api.stats.compareTastes!(userIdFor(FRIEND.handle), { limit: 1 });
  expect(page.overlap).toBe(expected.length);
  expect(page.items.length).toBe(Math.min(1, expected.length));
  for (const row of page.items) {
    const a = mine.find((r) => r.bevId === row.bev.id)!; const b = theirs.get(row.bev.id)!;
    expect(row.mine).toEqual({ bucket: a.bucket, score: a.score });
    expect(row.theirs).toEqual({ bucket: b.bucket, score: b.score });
  }
  expect((await api.rankings.listMine()).items).toEqual(mine);
});
it('does not compare across a block or expose alcohol to a minor', async () => {
  const api = new FakeApi({ storage: null, latency: 0 }); api.signInAs(MINOR.handle);
  const rows = (await api.stats.compareTastes!(userIdFor(ME.handle))).items;
  expect(rows.every((r) => !['beer','wine','spirits_cocktails','hard_seltzer','cider'].includes(r.bev.categoryId))).toBe(true);
  api.signInAs(ME.handle); await api.blocks.block(userIdFor(FRIEND.handle));
  await expect(api.stats.compareTastes!(userIdFor(FRIEND.handle))).rejects.toMatchObject({ code: 'not_found' });
});
