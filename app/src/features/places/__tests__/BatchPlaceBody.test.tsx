import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { useBevdMap, useUnplacedRankings } from '@/api/hooks';
import { ME, controls } from '@/testing/fakeApi';

import { BATCH_UNDO_MS } from '../BatchPlaceBody';
import { BATCH_TAG, PICKER_PLACEHOLDER, SAVE, UNDO, batchPartial, batchSuccess, batchUndoPartial, tagBevLabel } from '../copy';
import { PlaceBevsSheet } from '../PlaceBevsSheet';

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(30000);
let client: QueryClient;
function Wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});
afterEach(async () => {
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
});

const mine = async () => (await api.rankings.listMine({ sort: 'recent', page: { limit: 50 } })).items;

async function openBatch() {
  const venue = (await api.venues.search({ query: 'yorkville' }))[0]!.venue;
  await render(<PlaceBevsSheet open onClose={jest.fn()} />, { wrapper: Wrapper });
  await fireEvent.press(await screen.findByRole('button', { name: BATCH_TAG }));
  await fireEvent.changeText(screen.getByPlaceholderText(PICKER_PLACEHOLDER), 'yorkville');
  await fireEvent.press(await screen.findByRole('button', { name: new RegExp(`^${venue.name}`) }));
  return venue;
}

it('lists only unplaced Bevs newest first; saving three and Undo refresh the map and unplaced query', async () => {
  const rows = await mine();
  const venue = (await api.venues.search({ query: 'yorkville' }))[0]!.venue;
  const existing = rows[3]!;
  await api.rankings.setVenue(existing.bevId, venue.id);
  const writes = jest.spyOn(api.rankings, 'setVenue');
  const queries = await renderHook(() => ({ map: useBevdMap('mine'), unplaced: useUnplacedRankings() }), { wrapper: Wrapper });
  await openBatch();
  expect(screen.queryByRole('checkbox', { name: tagBevLabel(existing.bev.name) })).toBeNull();
  expect(screen.getAllByRole('checkbox').map((r) => r.props.accessibilityLabel)).toEqual(
    rows.filter((r) => r.bevId !== existing.bevId).map((r) => tagBevLabel(r.bev.name)),
  );
  const selected = rows.slice(0, 3);
  for (const row of selected) await fireEvent.press(screen.getByRole('checkbox', { name: tagBevLabel(row.bev.name) }));
  await fireEvent.press(screen.getByRole('button', { name: SAVE }));
  expect(await screen.findByText(batchSuccess(3, venue.name))).toBeTruthy();
  await waitFor(() => expect(queries.result.current.map.data?.[0]?.bevCount).toBe(4));
  expect(queries.result.current.unplaced.data?.length).toBe(rows.length - 4);
  expect((await mine()).filter((r) => selected.some((s) => s.bevId === r.bevId)).every((r) => r.venue?.id === venue.id)).toBe(true);

  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await waitFor(() => expect(queries.result.current.map.data?.[0]?.bevCount).toBe(1));
  expect(queries.result.current.unplaced.data?.length).toBe(rows.length - 1);
  expect(writes.mock.calls.filter(([, venueId]) => venueId === null).map(([id]) => id)).toEqual(selected.map((r) => r.bevId));
  expect((await mine()).find((r) => r.bevId === existing.bevId)?.venue?.id).toBe(venue.id);
});

it('keeps successful tags and failed selections, then retries only failures', async () => {
  const selected = (await mine()).slice(0, 3);
  const venue = await openBatch();
  const writes = jest.spyOn(api.rankings, 'setVenue');
  for (const row of selected) await fireEvent.press(screen.getByRole('checkbox', { name: tagBevLabel(row.bev.name) }));
  controls.failNext('network', 'rankings.setVenue');
  await fireEvent.press(screen.getByRole('button', { name: SAVE }));
  expect(await screen.findByText(batchPartial(2, 3))).toBeTruthy();
  expect(screen.getByRole('checkbox', { name: tagBevLabel(selected[0]!.bev.name) }).props.accessibilityState.checked).toBe(true);
  expect(screen.queryByRole('checkbox', { name: tagBevLabel(selected[1]!.bev.name) })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: SAVE }));
  expect(await screen.findByText(batchSuccess(1, venue.name))).toBeTruthy();
  expect(writes.mock.calls.map(([id]) => id)).toEqual([...selected.map((r) => r.bevId), selected[0]!.bevId]);
  expect((await mine()).filter((r) => selected.some((s) => s.bevId === r.bevId)).every((r) => r.venue?.id === venue.id)).toBe(true);
});

it('Undo touches only confirmed saves and retains a failed undo for retry', async () => {
  const selected = (await mine()).slice(0, 3);
  await openBatch();
  const writes = jest.spyOn(api.rankings, 'setVenue');
  for (const row of selected) await fireEvent.press(screen.getByRole('checkbox', { name: tagBevLabel(row.bev.name) }));
  controls.failNext('network', 'rankings.setVenue');
  await fireEvent.press(screen.getByRole('button', { name: SAVE }));
  await screen.findByText(batchPartial(2, 3));
  controls.failNext('network', 'rankings.setVenue');
  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  expect(await screen.findByText(batchUndoPartial(1, 2))).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: UNDO }));
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(writes.mock.calls.filter(([, venueId]) => venueId === null).map(([id]) => id)).toEqual([
    selected[1]!.bevId, selected[2]!.bevId, selected[1]!.bevId,
  ]);
  expect((await mine()).filter((r) => selected.some((s) => s.bevId === r.bevId)).every((r) => r.venue === null)).toBe(true);
  expect(screen.getByRole('checkbox', { name: tagBevLabel(selected[0]!.bev.name) }).props.accessibilityState.checked).toBe(true);
});

it('expires the Undo banner after six seconds', async () => {
  const row = (await mine())[0]!;
  const venue = await openBatch();
  const timers = jest.spyOn(global, 'setTimeout');
  await fireEvent.press(screen.getByRole('checkbox', { name: tagBevLabel(row.bev.name) }));
  await fireEvent.press(screen.getByRole('button', { name: SAVE }));
  await screen.findByText(batchSuccess(1, venue.name));
  const timer = timers.mock.calls.find(([, ms]) => ms === BATCH_UNDO_MS);
  expect(timer).toBeDefined();
  expect(BATCH_UNDO_MS).toBe(6000);
  await act(async () => { (timer![0] as () => void)(); });
  expect(screen.queryByRole('button', { name: UNDO })).toBeNull();
  expect(screen.queryByText(batchSuccess(1, venue.name))).toBeNull();
  expect((await mine()).find((r) => r.bevId === row.bevId)?.venue?.id).toBe(venue.id);
});
