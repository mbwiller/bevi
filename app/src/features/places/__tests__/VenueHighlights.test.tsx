import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react-native';
import { MAX_HIGHLIGHT_VENUES, type VenueHighlight, type VenueMatch } from '@bevi/shared';
import { api } from '@/api/client';
import { useAddWantToTry, useRemoveWantToTry } from '@/api/hooks';
import { useVenueHighlights, venueBatches } from '@/api/hooks/venueHighlights';
import { invalidateAfterRankingChange, resetSocialPlaces } from '@/api/hooks/util';
import { keys } from '@/api/keys';
import { ME, FRIEND, controls } from '@/testing/fakeApi';
import { badge, pinSummary, placePicks } from '../highlights';
import { usePinGroups } from '../usePinGroups';

const drink = { bevId: 'c', name: 'Iced latte', brand: 'Test' };
const pick: VenueHighlight = {
  venueId: 'v',
  prediction: { ...drink, score: 9.18, confidence: 0.5 },
  savedCount: 101,
  saved: [drink],
  friendCount: 2,
  friendFavorite: drink,
};
let client: QueryClient;
let owner: string;
beforeEach(async () => {
  controls.resetToFixtures();
  controls.setLatency(0);
  controls.signInAs(ME.handle);
  client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity, retry: false, staleTime: Infinity },
      mutations: { gcTime: Infinity, retry: false },
    },
  });
  const me = await api.profile.getMe();
  owner = me.id;
  client.setQueryData(keys.me(), me);
  client.setQueryData(keys.appConfig(), await api.meta.getAppConfig());
});
afterEach(async () => {
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  await cleanup();
  client.clear();
  jest.restoreAllMocks();
});
function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

it('labels the prediction as a specific drink, caps counts and combines repeated reasons', () => {
  expect(badge(pick)).toEqual({ score: '~9.2', saved: '99+', loved: '2' });
  expect(pinSummary(pick)).toBe('101 saved · 2 friends loved drinks here · You might rate Iced latte 9.2');
  expect(placePicks(pick)).toEqual([expect.objectContaining({ bevId: 'c', saved: true, loved: true, estimate: 9.18 })]);
  expect(badge({ ...pick, prediction: null, savedCount: 0, friendCount: 0 })).toBeNull();
});
it('batches, sorts, deduplicates and isolates failed batches with no per-marker requests or retry loop', async () => {
  const ids = Array.from({ length: MAX_HIGHLIGHT_VENUES * 2 + 1 }, (_, i) => 'v' + String(i).padStart(3, '0'));
  const read = jest.spyOn(api.venues, 'highlights').mockImplementation(async (batch) => {
    if (batch[0] === 'v100') throw new Error('Unavailable');
    return [{ ...pick, venueId: batch[0]! }, pick];
  });
  expect(venueBatches([...ids, ...ids]).map((batch) => batch.length)).toEqual([100, 100, 1]);
  const { result, rerender } = await renderHook((venues: string[]) => useVenueHighlights(owner, venues), {
    wrapper,
    initialProps: [...ids, ...ids],
  });
  await waitFor(() => expect(result.current.size).toBe(2));
  expect([...result.current.keys()]).toEqual(['v000', 'v200']);
  await rerender([...ids].reverse());
  expect(read).toHaveBeenCalledTimes(3);
  await rerender([]);
  expect(result.current.size).toBe(0);
});
it('fails quietly when disabled and never reuses a different account’s results', async () => {
  const read = jest.spyOn(api.venues, 'highlights').mockResolvedValueOnce([pick]).mockResolvedValue([]);
  client.setQueryData(keys.appConfig(), { venueHighlightsEnabled: false });
  const { result, rerender } = await renderHook((uid: string) => useVenueHighlights(uid, ['v']), {
    wrapper,
    initialProps: owner,
  });
  expect(read).not.toHaveBeenCalled();
  await act(async () => {
    client.setQueryData(keys.appConfig(), { venueHighlightsEnabled: true });
  });
  await waitFor(() => expect(result.current.has('v')).toBe(true));
  controls.signInAs(FRIEND.handle);
  await rerender((await api.profile.getMe()).id);
  expect(result.current.has('v')).toBe(false);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(result.current.has('v')).toBe(false);
});
it('clears prior results on social, ranking and Want to Try changes', async () => {
  const read = jest.spyOn(api.venues, 'highlights').mockResolvedValueOnce([pick]).mockResolvedValue([]);
  const { result } = await renderHook(
    () => ({ rows: useVenueHighlights(owner, ['v']), add: useAddWantToTry(), remove: useRemoveWantToTry() }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.rows.has('v')).toBe(true));
  await act(async () => resetSocialPlaces(client));
  await waitFor(() => expect(result.current.rows.has('v')).toBe(false));
  await act(async () => {
    await invalidateAfterRankingChange(client);
  });
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(read).toHaveBeenCalledTimes(3);
  let bevId = '';
  await act(async () => {
    bevId = (await api.venues.get('venue-1')).bevs[0]!.id;
    const prev = (await api.bevs.get(bevId)).myRanking;
    if (prev) await api.rankings.removeRanking(bevId);
    await result.current.add.mutateAsync({ bevId });
  });
  await waitFor(() => expect(read).toHaveBeenCalledTimes(4));
  await act(async () => {
    await result.current.remove.mutateAsync(bevId);
  });
  await waitFor(() => expect(read).toHaveBeenCalledTimes(5));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});
it('reports just visible singletons and the selected member of a cluster once per stable set', async () => {
  const [p] = await api.venues.search({ query: 'Yorkville Coffee' });
  const near = p!;
  const make = (id: string, lat = near.venue.lat): VenueMatch => ({ ...near, venue: { ...near.venue, id, lat } });
  const region = { latitude: near.venue.lat, longitude: near.venue.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 };
  const report = jest.fn();
  const { rerender } = await renderHook(
    (selected: string | null) => usePinGroups([make('a'), make('b'), make('far', 41.5)], region, 390, selected, report),
    { initialProps: null as string | null },
  );
  await waitFor(() => expect(report).toHaveBeenCalledWith([]));
  await rerender('a');
  await waitFor(() => expect(report).toHaveBeenLastCalledWith(['a', 'b']));
  await rerender('a');
  expect(report).toHaveBeenCalledTimes(2);
});

it('counts only followed Loved ratings at this branch, and hides blocked people', async () => {
  controls.signInAs(FRIEND.handle);
  const mine = (await api.rankings.listMine({ bucket: 'LOVED' })).items;
  expect(mine.length).toBeGreaterThan(1);
  const friend = (await api.profile.getMe()).id;
  for (const rank of mine.slice(0, 2)) await api.rankings.setVenue(rank.bevId, 'venue-2');
  controls.signInAs(ME.handle);
  const list = () => api.venues.highlights!(['venue-1', 'venue-2']);
  const rows = await list();
  expect(rows.find((row) => row.venueId === 'venue-1')?.friendCount ?? 0).toBe(0);
  expect(rows.find((row) => row.venueId === 'venue-2')?.friendCount).toBe(1);
  expect(mine.slice(0, 2).map((r) => r.bevId)).toContain(
    rows.find((row) => row.venueId === 'venue-2')?.friendFavorite?.bevId,
  );
  await api.blocks.block(friend);
  expect((await list()).some((r) => r.friendCount)).toBe(false);
});
it('only shows saved menu matches on listed branches and skips predictions below the ranking minimum', async () => {
  controls.emptyUser();
  await api.profile.updateMe({ onboarded: true });
  const drink = (await api.venues.get('venue-1')).bevs[0]!;
  await api.wantToTry.add(drink.id);
  const rows = await api.venues.highlights!(['venue-1', 'venue-2', 'venue-1']);
  expect(rows).toEqual([
    expect.objectContaining({
      venueId: 'venue-1',
      savedCount: 1,
      prediction: null,
      saved: [expect.objectContaining({ bevId: drink.id })],
    }),
  ]);
  await api.rankings.submitRanking({
    bevId: drink.id,
    bucket: 'LOVED',
    insertIndex: 0,
    expectedBucketSize: 0,
    comparisons: [],
  });
  expect(await api.venues.highlights!(['venue-1'])).toEqual([]);
});
