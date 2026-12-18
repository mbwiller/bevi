import { FakeApi } from '../FakeApi';
import { ME, MINOR } from '../people';

const near = { lat: 40.77389, lng: -73.95989 };
const make = () => new FakeApi({ storage: null, latency: 0, now: () => new Date('2026-10-11T16:00:00Z') });

it('matches one exact visible menu per drink, with the real saved, hidden and ranked state', async () => {
  const api = make();
  await expect(api.discovery.nearby(near, [])).rejects.toMatchObject({ code: 'unauthorized' });
  await api.signIn({ username: ME.handle, password: ME.password });
  api.emptyUser();
  const results = await api.discovery.nearby(near, ['missing']);
  expect(results.length).toBeGreaterThan(1);
  expect(new Set(results.map((i) => i.bevId)).size).toBe(results.length);
  for (const row of results) {
    expect(row.distanceMeters).toBeLessThanOrEqual(2000);
    expect((await api.discovery.menu(row.venue.id)).map((m) => m.bevId)).toContain(row.bevId);
  }
  const id = results[1]!.bevId;
  await api.wantToTry.add(id);
  expect((await api.discovery.nearby(near, []))[0]).toMatchObject({ bevId: id, saved: true });
  await api.recs.dismiss!(id);
  expect((await api.discovery.nearby(near, [id])).some((r) => r.bevId === id)).toBe(false);
  await api.recs.restore!(id);
  await api.rankings.submitRanking({
    bevId: id,
    bucket: 'LOVED',
    insertIndex: 0,
    expectedBucketSize: 0,
    comparisons: [],
  });
  expect((await api.discovery.nearby(near, [id])).some((r) => r.bevId === id)).toBe(false);
});
it('follows the age gate and rollout switches and accepts cancellation', async () => {
  const api = make();
  api.signInAs(MINOR.handle);
  expect(await api.discovery.menu('venue-6')).toEqual([]);
  expect(await api.discovery.menu('venue-5')).toEqual([]);
  const controller = new AbortController();
  controller.abort();
  await expect(api.discovery.nearby(near, [], controller.signal)).rejects.toMatchObject({ code: 'network' });
  api.setAppConfig({ localPicksEnabled: false });
  expect(await api.discovery.nearby(near, [])).toEqual([]);
  expect(await api.discovery.menu('venue-2')).toEqual([]);
});
