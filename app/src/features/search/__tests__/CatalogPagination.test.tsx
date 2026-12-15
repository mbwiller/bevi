import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, type BevSearchResult, type ProfileRow } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls } from '@/testing/fakeApi';
import { SearchPanel } from '../SearchPanel';
import { setUsageCapture } from '@/features/usage/events';

const mockPush = jest.fn();
let mockListProps: Record<string, any> = {};
// Render the list's data in order so controls beyond the native test viewport
// can be pressed. SearchScreen.test.tsx also exercises the real FlashList.
jest.mock('@shopify/flash-list', () => {
  const React = jest.requireActual('react');
  return { FlashList: function TestList(props: any) {
    mockListProps = props;
    return React.createElement(React.Fragment, null, props.data.map((item: unknown, index: number) =>
      React.createElement(React.Fragment, { key: props.keyExtractor(item) }, props.renderItem({ item, index }))));
  } };
});
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

let client: QueryClient;
let rows: BevSearchResult[];
let people: ProfileRow[];
beforeEach(async () => {
  await AsyncStorage.clear();
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  client.setQueryData(keys.me(), await api.profile.getMe());
  const base = (await api.bevs.search({ q: 'soda', limit: 1 })).items[0]!;
  rows = Array.from({ length: 61 }, (_, i) => ({ ...base, id: `paging-${i}`, name: `Paging ${i}`, isRanked: false, inWantToTry: false }));
  people = (await api.profile.searchUsers({ q: '', limit: 6 })).items.filter(p => p.id !== 'user-tester');
  jest.spyOn(api.profile, 'searchUsers').mockResolvedValue({ items: [], nextCursor: null });
});
afterEach(async () => {
  setUsageCapture(null);
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
  mockPush.mockClear();
});

function panel(q: string, query = q) {
  return <QueryClientProvider client={client}><SearchPanel q={q} query={query} /></QueryClientProvider>;
}
function page(offset = 0) {
  return { items: rows.slice(offset, offset + 25), nextCursor: offset + 25 < rows.length ? String(offset + 25) : null };
}
const offered = () => screen.queryAllByLabelText(/^Rank Paging /);

it('measures a completed visible query once without query text, pagination or refetch inflation', async () => {
  const emit = jest.fn(); setUsageCapture(() => emit);
  jest.spyOn(api.bevs, 'search').mockImplementation(async p => page(Number(p.cursor ?? 0)));
  const view = await render(<QueryClientProvider client={client}><SearchPanel q="private search" query="private search" visible={false} /></QueryClientProvider>);
  await screen.findByLabelText('Load more Bevs');
  expect(emit).not.toHaveBeenCalled();
  await view.rerender(<QueryClientProvider client={client}><SearchPanel q="private search" query="private search" visible /></QueryClientProvider>);
  await waitFor(() => expect(emit).toHaveBeenCalledWith('search', { source: 'catalog', resultCount: 25 }, undefined));
  await fireEvent.press(screen.getByLabelText('Load more Bevs'));
  await waitFor(() => expect(offered()).toHaveLength(50));
  await act(async () => { await client.invalidateQueries({ queryKey: keys.bevs.catalog('private search') }); });
  expect(emit.mock.calls.filter(([name]) => name === 'search')).toHaveLength(1);
  expect(JSON.stringify(emit.mock.calls)).not.toContain('private search');
});

it('loads 25/25/11 Bevs independently of People, then removes each ended control without any detail reads', async () => {
  const read = jest.spyOn(api.bevs, 'search').mockImplementation(async p => page(Number(p.cursor ?? 0)));
  const detail = jest.spyOn(api.bevs, 'get');
  const states = jest.spyOn(api.bevs, 'getViewerStates');
  const peopleRead = jest.spyOn(api.profile, 'searchUsers').mockImplementation(async p => ({
    items: p.cursor ? people.slice(2) : people.slice(0, 2), nextCursor: p.cursor ? null : 'people-next',
  }));
  await render(panel('paging'));
  await screen.findByLabelText('Load more Bevs');
  expect(offered()).toHaveLength(25);
  expect(screen.getByLabelText('Load more People')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Load more Bevs'));
  await waitFor(() => expect(offered()).toHaveLength(50));
  expect(peopleRead).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByLabelText('Load more Bevs'));
  await waitFor(() => expect(offered()).toHaveLength(61));
  expect(screen.queryByLabelText('Load more Bevs')).toBeNull();
  expect(read.mock.calls.map(([p]) => p.cursor)).toEqual([undefined, '25', '50']);
  await fireEvent.press(screen.getByLabelText('Load more People'));
  await waitFor(() => expect(screen.queryByLabelText('Load more People')).toBeNull());
  expect(peopleRead).toHaveBeenCalledTimes(2);
  expect(read).toHaveBeenCalledTimes(3);
  expect(detail).not.toHaveBeenCalled();
  expect(states).not.toHaveBeenCalled();
});

it('keeps earlier Bevs after a next-page error and retries that same cursor', async () => {
  let shouldFail = true;
  const read = jest.spyOn(api.bevs, 'search').mockImplementation(async p => {
    if (p.cursor && shouldFail) { shouldFail = false; throw new ApiError('network', 'Offline'); }
    return page(Number(p.cursor ?? 0));
  });
  await render(panel('paging'));
  await fireEvent.press(await screen.findByLabelText('Load more Bevs'));
  expect(await screen.findByText("Couldn't load more Bevs")).toBeTruthy();
  expect(offered()).toHaveLength(25);
  await fireEvent.press(screen.getByLabelText('Retry Bevs'));
  await waitFor(() => expect(offered()).toHaveLength(50));
  expect(read.mock.calls.map(([p]) => p.cursor)).toEqual([undefined, '25', '25']);
  expect(screen.queryByText("Couldn't load more Bevs")).toBeNull();
});

it('keeps People after their next page fails, with an independent retry', async () => {
  jest.spyOn(api.bevs, 'search').mockResolvedValue({ items: [rows[0]!], nextCursor: null });
  const read = jest.spyOn(api.profile, 'searchUsers')
    .mockResolvedValueOnce({ items: people.slice(0, 1), nextCursor: 'people-next' })
    .mockRejectedValueOnce(new ApiError('network', 'Offline'))
    .mockResolvedValueOnce({ items: people.slice(1, 2), nextCursor: null });
  await render(panel('paging'));
  await fireEvent.press(await screen.findByLabelText('Load more People'));
  await screen.findByLabelText('Retry People');
  expect(screen.getByText(people[0]!.displayName)).toBeTruthy();
  expect(offered()).toHaveLength(1);
  await fireEvent.press(screen.getByLabelText('Retry People'));
  await screen.findByText(people[1]!.displayName);
  expect(read.mock.calls.map(([p]) => p.cursor)).toEqual([undefined, 'people-next', 'people-next']);
});

it('cancels a pending page on new text and never appends its late answer to the new query', async () => {
  let release!: (value: ReturnType<typeof page>) => void;
  const delayed = new Promise<ReturnType<typeof page>>(resolve => { release = resolve; });
  const read = jest.spyOn(api.bevs, 'search').mockImplementation(async p => {
    if (p.q === 'coffee') return { items: [{ ...rows[0]!, id: 'coffee', name: 'New coffee' }], nextCursor: null };
    return p.cursor ? delayed : page();
  });
  const view = await render(panel('paging'));
  await fireEvent.press(await screen.findByLabelText('Load more Bevs'));
  await screen.findByLabelText('Loading more Bevs');
  await fireEvent.press(screen.getByLabelText('Loading more Bevs'));
  expect(read).toHaveBeenCalledTimes(2);
  const pendingSignal = read.mock.calls[1]![0].signal!;
  // The raw input changes before debounce: keep the prior rows and cancel stale work.
  await view.rerender(panel('coffee', 'paging'));
  expect(offered()).toHaveLength(25);
  expect(pendingSignal.aborted).toBe(true);
  await view.rerender(panel('coffee'));
  await screen.findByText('New coffee');
  await act(async () => release(page(25)));
  expect(offered()).toHaveLength(0);
  expect(screen.getByText('New coffee')).toBeTruthy();
});

it('deduplicates live-page overlap and pull-to-refresh restarts at the first page', async () => {
  const read = jest.spyOn(api.bevs, 'search').mockImplementation(async p => p.cursor
    ? { items: [rows[24]!, ...rows.slice(25, 49)], nextCursor: null } : page());
  await render(panel('paging'));
  await fireEvent.press(await screen.findByLabelText('Load more Bevs'));
  await waitFor(() => expect(offered()).toHaveLength(49));
  expect(screen.getAllByRole('button', { name: 'Paging 24' })).toHaveLength(1);
  await act(async () => mockListProps.onRefresh());
  await waitFor(() => expect(offered()).toHaveLength(25));
  expect(read.mock.calls.map(([p]) => p.cursor)).toEqual([undefined, '25', undefined]);
});

it('@handle search never searches Bevs, including while paging People', async () => {
  const read = jest.spyOn(api.bevs, 'search');
  jest.spyOn(api.profile, 'searchUsers').mockImplementation(async p => ({ items: people.slice(0, 1), nextCursor: p.cursor ? null : 'next' }));
  await render(panel('@friend'));
  await fireEvent.press(await screen.findByLabelText('Load more People'));
  await waitFor(() => expect(screen.queryByLabelText('Load more People')).toBeNull());
  expect(screen.queryByText('Bevs')).toBeNull();
  expect(read).not.toHaveBeenCalled();
});

it('reads Popular flags once in a batch, shows errors without losing drinks, and retries', async () => {
  const popular = rows.slice(0, 10);
  jest.spyOn(api.leaderboard, 'bevs').mockResolvedValue({ items: popular.map(({ isRanked, inWantToTry, ...bev }, i) => ({
    bev, rank: i + 1, bayesScore: 8, ratingCount: 40, myScore: null,
  })), nextCursor: null });
  const detail = jest.spyOn(api.bevs, 'get');
  const states = jest.spyOn(api.bevs, 'getViewerStates')
    .mockRejectedValueOnce(new ApiError('network', 'Offline'))
    .mockResolvedValue(popular.map(b => ({ bevId: b.id, isRanked: false, inWantToTry: b.id === popular[0]!.id })));
  await render(panel(''));
  await screen.findByLabelText('Retry saved state');
  expect(offered()).toHaveLength(10);
  expect(screen.queryAllByLabelText(/Save[d]? to Want to Try/)).toHaveLength(0);
  await fireEvent.press(screen.getByLabelText('Retry saved state'));
  await screen.findByLabelText('Saved to Want to Try');
  expect(screen.getAllByLabelText(/Save[d]? to Want to Try/)).toHaveLength(10);
  expect(states).toHaveBeenCalledTimes(2); // one initial batch, one retry
  expect(states.mock.calls[0]![0]).toEqual(popular.map(b => b.id).sort());
  expect(detail).not.toHaveBeenCalled();
});

it('legacy unknown state never looks unsaved and keeps the safe search-entry route', async () => {
  const readState = api.bevs.getViewerStates;
  api.bevs.getViewerStates = undefined;
  try {
    const bev = { ...rows[0]!, isRanked: undefined, inWantToTry: undefined };
    jest.spyOn(api.bevs, 'search').mockResolvedValue({ items: [bev], nextCursor: null });
    const detail = jest.spyOn(api.bevs, 'get');
    await render(panel('paging'));
    await fireEvent.press(await screen.findByRole('button', { name: bev.name }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/rank/[bevId]', params: { bevId: bev.id, entry: 'search' } });
    expect(screen.queryAllByLabelText(/Save[d]? to Want to Try/)).toHaveLength(0);
    expect(detail).not.toHaveBeenCalled();
  } finally { api.bevs.getViewerStates = readState; }
});

it('keeps previous results while a new debounced query is pending', async () => {
  let release!: (value: ReturnType<typeof page>) => void;
  const delayed = new Promise<ReturnType<typeof page>>(resolve => { release = resolve; });
  jest.spyOn(api.bevs, 'search').mockImplementation(async p => p.q === 'coffee' ? delayed : page());
  const view = await render(panel('paging'));
  await screen.findByLabelText('Load more Bevs');
  await view.rerender(panel('coffee', 'paging'));
  expect(offered()).toHaveLength(25);
  expect(screen.getByLabelText('Load more Bevs')).toBeDisabled();
  await view.rerender(panel('coffee'));
  expect(offered()).toHaveLength(25);
  // The placeholder rows remain, but the new query has no page cursor yet.
  expect(screen.queryByLabelText('Load more Bevs')).toBeNull();
  await act(async () => release({ items: [], nextCursor: null }));
  await waitFor(() => expect(offered()).toHaveLength(0));
});
