import { ApiError, type BevSearchResult, type BevViewerState, type Page, type ProfileStats } from '@bevi/shared';
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls } from '@/testing/fakeApi';
import { useBevSearch, useBevViewerStates, useCatalogSearch } from '../bevs';
import { useAddWantToTry, useRemoveWantToTry } from '../lists';
import { clearUserQueries, flattenPages, invalidateAfterRankingChange, resetUserQueries } from '../util';

let client: QueryClient;
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});
afterEach(async () => {
  await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
});

it('keeps the nine-row duplicate picker, finite 25-row search and infinite catalog in different caches', async () => {
  const read = jest.spyOn(api.bevs, 'search');
  const hooks = await renderHook(() => ({
    picker: useBevSearch('soda', undefined, { limit: 9 }),
    finite: useBevSearch('soda'),
    catalog: useCatalogSearch('soda'),
  }), { wrapper: Wrapper });
  await waitFor(() => expect(hooks.result.current.catalog.isSuccess && hooks.result.current.picker.isSuccess && hooks.result.current.finite.isSuccess).toBe(true));
  expect(hooks.result.current.picker.data!.items).toHaveLength(9);
  expect(hooks.result.current.finite.data!.items).toHaveLength(25);
  expect(hooks.result.current.catalog.data!.pages[0]!.items).toHaveLength(25);
  expect(read).toHaveBeenCalledTimes(3);
  await act(() => hooks.result.current.catalog.fetchNextPage());
  await waitFor(() => expect(flattenPages(hooks.result.current.catalog.data)).toHaveLength(50));
  expect(hooks.result.current.picker.data!.items).toHaveLength(9);
  expect(hooks.result.current.finite.data!.items).toHaveLength(25);
});

async function seedCaches(saved = false) {
  const row = { ...(await api.bevs.search({ q: 'soda', limit: 1 })).items[0]!, inWantToTry: saved };
  const finite = keys.bevs.search('soda', undefined, 9);
  const catalog = keys.bevs.catalog('soda');
  const states = keys.bevs.viewerStates([row.id]);
  client.setQueryData(finite, { items: [row], nextCursor: 'more' });
  client.setQueryData(catalog, { pages: [{ items: [], nextCursor: 'later' }, { items: [row], nextCursor: null }], pageParams: [undefined, 'later'] });
  client.setQueryData(states, [{ bevId: row.id, isRanked: row.isRanked, inWantToTry: saved }]);
  client.setQueryData(keys.stats.mine(), { ...await api.stats.getMine(), wantToTryCount: 5 });
  const flags = () => [
    client.getQueryData<Page<BevSearchResult>>(finite)!.items[0]!.inWantToTry,
    client.getQueryData<InfiniteData<Page<BevSearchResult>>>(catalog)!.pages[1]!.items[0]!.inWantToTry,
    client.getQueryData<BevViewerState[]>(states)![0]!.inWantToTry,
  ];
  const count = () => client.getQueryData<ProfileStats>(keys.stats.mine())!.wantToTryCount;
  return { row, finite, catalog, states, flags, count };
}

it('optimistically updates all loaded search pages and batch flags, then rolls back a failed save without needing detail', async () => {
  const cache = await seedCaches();
  let reject!: (error: Error) => void;
  jest.spyOn(api.wantToTry, 'add').mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = await renderHook(() => useAddWantToTry(), { wrapper: Wrapper });
  await act(() => hook.result.current.mutate({ bevId: cache.row.id }));
  await waitFor(() => expect(cache.flags()).toEqual([true, true, true]));
  expect(cache.count()).toBe(6);
  expect(client.getQueryData(keys.bevs.detail(cache.row.id))).toBeUndefined();
  await act(async () => reject(new ApiError('network', 'Offline')));
  await waitFor(() => expect(hook.result.current.isError).toBe(true));
  expect(cache.flags()).toEqual([false, false, false]);
  expect(cache.count()).toBe(5);
  for (const key of [cache.finite, cache.catalog, cache.states]) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
});

it('success keeps the flags, repeated saves are idempotent for the count, and removal updates every cache', async () => {
  const cache = await seedCaches();
  jest.spyOn(api.wantToTry, 'add').mockResolvedValue();
  jest.spyOn(api.wantToTry, 'remove').mockResolvedValue();
  const hook = await renderHook(() => ({ add: useAddWantToTry(), remove: useRemoveWantToTry() }), { wrapper: Wrapper });
  await act(() => hook.result.current.add.mutateAsync({ bevId: cache.row.id }));
  expect(cache.flags()).toEqual([true, true, true]);
  expect(cache.count()).toBe(6);
  await act(() => hook.result.current.add.mutateAsync({ bevId: cache.row.id }));
  expect(cache.count()).toBe(6);
  await act(() => hook.result.current.remove.mutateAsync(cache.row.id));
  expect(cache.flags()).toEqual([false, false, false]);
  expect(cache.count()).toBe(5);
});

it('restores bookmarks and the saved-list row when removal fails', async () => {
  const cache = await seedCaches(true);
  const savedList = { items: [{ bev: cache.row, savedAt: '2026-12-08T00:00:00Z', via: null }], nextCursor: null };
  client.setQueryData(keys.wantToTry(), savedList);
  let reject!: (error: Error) => void;
  jest.spyOn(api.wantToTry, 'remove').mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = await renderHook(() => useRemoveWantToTry(), { wrapper: Wrapper });
  await act(() => hook.result.current.mutate(cache.row.id));
  await waitFor(() => expect(cache.flags()).toEqual([false, false, false]));
  expect(client.getQueryData(keys.wantToTry())).toMatchObject({ items: [] });
  expect(cache.count()).toBe(4);
  await act(async () => reject(new ApiError('network', 'Offline')));
  await waitFor(() => expect(hook.result.current.isError).toBe(true));
  expect(cache.flags()).toEqual([true, true, true]);
  expect(client.getQueryData(keys.wantToTry())).toEqual(savedList);
  expect(cache.count()).toBe(5);
});

it('cancels stale page reads before a bookmark mutation so a late response cannot undo it', async () => {
  const cache = await seedCaches();
  let signal!: AbortSignal;
  let release!: (value: Page<BevSearchResult>) => void;
  const pending = client.fetchQuery({ queryKey: cache.finite, staleTime: 0, queryFn: ctx => {
    signal = ctx.signal;
    return new Promise<Page<BevSearchResult>>(resolve => { release = resolve; });
  } }).catch(() => undefined);
  jest.spyOn(api.wantToTry, 'add').mockResolvedValue();
  const hook = await renderHook(() => useAddWantToTry(), { wrapper: Wrapper });
  await act(() => hook.result.current.mutateAsync({ bevId: cache.row.id }));
  expect(signal.aborted).toBe(true);
  release({ items: [cache.row], nextCursor: null });
  await pending;
  expect(cache.flags()).toEqual([true, true, true]);
});

it('ranking changes invalidate both search shapes and batch state, and sign-out removes all of them', async () => {
  const cache = await seedCaches();
  await invalidateAfterRankingChange(client);
  for (const key of [cache.finite, cache.catalog, cache.states]) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  clearUserQueries(client);
  for (const key of [cache.finite, cache.catalog, cache.states]) expect(client.getQueryData(key)).toBeUndefined();
});

it('an account switch refreshes catalog and batch flags for the new caller', async () => {
  const row = (await api.bevs.search({ q: 'soda', limit: 1 })).items[0]!;
  await api.wantToTry.add(row.id);
  const hook = await renderHook(() => ({ search: useCatalogSearch('soda'), state: useBevViewerStates([row.id]) }), { wrapper: Wrapper });
  await waitFor(() => expect(hook.result.current.state.data?.[0]?.inWantToTry).toBe(true));
  controls.signInAs('minor_user');
  await api.wantToTry.remove(row.id);
  await act(() => resetUserQueries(client));
  await waitFor(() => expect(hook.result.current.state.data?.[0]?.inWantToTry).toBe(false));
  expect(flattenPages(hook.result.current.search.data).find(b => b.id === row.id)?.inWantToTry).toBe(false);
});

it('a failed bookmark does not roll back a different Bev saved while it was pending', async () => {
  const cache = await seedCaches();
  const second = { ...cache.row, id: 'other-bev' };
  client.setQueryData(cache.finite, { items: [cache.row, second], nextCursor: null });
  let rejectFirst!: (error: Error) => void;
  let resolveSecond!: () => void;
  jest.spyOn(api.wantToTry, 'add').mockImplementation(id => id === cache.row.id
    ? new Promise((_resolve, reject) => { rejectFirst = reject; })
    : new Promise(resolve => { resolveSecond = resolve; }));
  const a = await renderHook(() => useAddWantToTry(), { wrapper: Wrapper });
  const b = await renderHook(() => useAddWantToTry(), { wrapper: Wrapper });
  await act(() => a.result.current.mutate({ bevId: cache.row.id }));
  await waitFor(() => expect(cache.count()).toBe(6));
  await act(() => b.result.current.mutate({ bevId: second.id }));
  await waitFor(() => expect(cache.count()).toBe(7));
  await act(async () => resolveSecond());
  await waitFor(() => expect(b.result.current.isSuccess).toBe(true));
  await act(async () => rejectFirst(new ApiError('network', 'Offline')));
  await waitFor(() => expect(a.result.current.isError).toBe(true));
  expect(client.getQueryData<Page<BevSearchResult>>(cache.finite)!.items.map(row => row.inWantToTry)).toEqual([false, true]);
  expect(cache.count()).toBe(6);
});

it('a late failed mutation cannot restore the previous account\'s cached flags', async () => {
  client.setQueryData(keys.session(), { userId: 'account-a', handle: 'a' });
  const cache = await seedCaches(true);
  let reject!: (error: Error) => void;
  jest.spyOn(api.wantToTry, 'remove').mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; }));
  const hook = await renderHook(() => useRemoveWantToTry(), { wrapper: Wrapper });
  await act(() => hook.result.current.mutate(cache.row.id));
  await waitFor(() => expect(cache.flags()).toEqual([false, false, false]));
  client.setQueryData(keys.session(), { userId: 'account-b', handle: 'b' });
  clearUserQueries(client);
  client.setQueryData(cache.finite, { items: [{ ...cache.row, inWantToTry: false }], nextCursor: null });
  await act(async () => reject(new ApiError('network', 'Offline')));
  await waitFor(() => expect(hook.result.current.isError).toBe(true));
  expect(client.getQueryData<Page<BevSearchResult>>(cache.finite)!.items[0]!.inWantToTry).toBe(false);
  expect(client.getQueryData(cache.catalog)).toBeUndefined();
  expect(client.getQueryData(cache.states)).toBeUndefined();
  expect(client.getQueryData(keys.stats.mine())).toBeUndefined();
});

it('deduplicates summary IDs and splits a larger legacy result set into bounded state requests', async () => {
  const ids = Array.from({ length: 75 }, (_, i) => `bev-${i}`);
  const read = jest.spyOn(api.bevs, 'getViewerStates').mockImplementation(async requested => requested.map(bevId => ({ bevId, isRanked: false, inWantToTry: false })));
  const hook = await renderHook(() => useBevViewerStates([...ids, ids[0]!]), { wrapper: Wrapper });
  await waitFor(() => expect(hook.result.current.data).toHaveLength(75));
  expect(read.mock.calls.map(([batch]) => batch.length)).toEqual([50, 25]);
  expect(read.mock.calls.every(([, signal]) => signal !== undefined)).toBe(true);
});
