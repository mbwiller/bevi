import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls, FRIEND } from '@/testing/fakeApi';
import { TastingScreen } from '../TastingScreen';
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), canGoBack: () => true }) }));
let client: QueryClient;
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(async () => {
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  // Let FlashList's onLoad frame settle while its owner is mounted.
  await act(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  client.clear();
  jest.restoreAllMocks();
});
async function open(startLogging = false) {
  const [r] = (await api.rankings.listMine()).items;
  await render(
    <QueryClientProvider client={client}>
      <TastingScreen bevId={r!.bev.id} startLogging={startLogging} />
    </QueryClientProvider>,
  );
  return r!;
}
it('logs a separate caption, preserves the ranking and deletes only the selected post', async () => {
  const ranked = await open(true);
  const original = (await api.bevs.get(ranked.bev.id)).myRanking;
  await fireEvent.changeText(await screen.findByLabelText('Caption'), 'Another tasting');
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await screen.findByText('Another tasting');
  expect((await api.bevs.get(ranked.bev.id)).myRanking).toEqual(original);
  const post = (await api.tastings!.list(ranked.bev.id)).items.find((p) => p.note === 'Another tasting')!;
  await fireEvent.press(screen.getByLabelText(`Delete tasting ${post.id}`));
  await fireEvent.press(screen.getByLabelText('Confirm delete post'));
  await waitFor(() => expect(screen.queryByText('Another tasting')).toBeNull());
  expect((await api.bevs.get(ranked.bev.id)).myRanking).toEqual(original);
});
it('retries the same request after an uncertain write and never submits twice automatically', async () => {
  const log = jest.spyOn(api.tastings!, 'log');
  controls.failNext('network', 'tastings.log');
  await open(true);
  await fireEvent.changeText(await screen.findByLabelText('Caption'), 'Keep this');
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await fireEvent.press(await screen.findByLabelText('Retry'));
  await screen.findByText('Keep this');
  expect(log).toHaveBeenCalledTimes(2);
  expect(log.mock.calls[0]![0].requestId).toBe(log.mock.calls[1]![0].requestId);
});

it('uses only prior options, with an independent caption, place and photos and an immutable retry', async () => {
  const bevId = (await api.rankings.listMine()).items[0]!.bev.id;
  const venue = (await api.venues.search({ query: 'Lexington Deli' }))[0]!.venue;
  const photo = await api.media.upload({
    kind: 'bev-photo',
    file: new Uint8Array([255, 216, 255, 217]),
    mimeType: 'image/jpeg',
  });
  const order = { sweetness: 50, milk: 'Oat milk' };
  const first = await api.tastings!.log({
    bevId,
    order,
    requestId: 'existing-options',
    note: 'Original',
    venueId: venue.id,
    photoAssetIds: [photo.assetId],
  });
  await open();
  await fireEvent.press(await screen.findByLabelText('Use this order, Oat milk · 50% sweet'));
  expect(screen.getByLabelText('Caption').props.value).toBe('');
  expect(screen.getByLabelText('Add place')).toBeTruthy();
  expect(screen.queryByLabelText('Tasting photo 1')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Edit drink options'));
  await fireEvent.press(await screen.findByLabelText('Ice, Light ice'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  await fireEvent.changeText(screen.getByLabelText('Caption'), 'New');
  const log = jest.spyOn(api.tastings!, 'log');
  controls.failNext('network', 'tastings.log');
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await screen.findByLabelText('Retry');
  expect(screen.getByLabelText('Edit drink options')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('Retry'));
  await screen.findByText('New');
  expect(log.mock.calls[0]).toEqual(log.mock.calls[1]);
  expect(log.mock.calls[0]![0]).toMatchObject({
    order: { ...order, ice: 'light' },
    venueId: null,
    photoAssetIds: [],
    note: 'New',
  });
  expect((await api.feed.getPost(first.id)).tasting?.order).toEqual(order);
  expect(screen.getByText('Oat milk · 50% sweet · Light ice')).toBeTruthy();
});

it('lets users clear an unsupported preparation explicitly after a backend change', async () => {
  await open(true);
  await fireEvent.press(await screen.findByLabelText('Customize drink'));
  await fireEvent.press(await screen.findByLabelText('Sweetness, 0%'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  controls.setAppConfig({ drinkOrdersEnabled: false });
  const log = jest.spyOn(api.tastings!, 'log');
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await screen.findByText(/Drink options are unavailable/);
  await fireEvent.press(screen.getByLabelText('Edit drink options'));
  await fireEvent.press(await screen.findByLabelText('Clear all options'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await screen.findByLabelText('Log tasting');
  expect(log.mock.calls[1]![0].order).toBeUndefined();
});

it('leaves the plain composer available without the capability', async () => {
  controls.setAppConfig({ drinkOrdersEnabled: undefined });
  await open(true);
  await screen.findByLabelText('Caption');
  expect(screen.queryByLabelText('Customize drink')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await screen.findByLabelText('Log tasting');
});

it('refuses to submit another account’s unfinished preparation and clears it on a profile switch', async () => {
  await open(true);
  const log = jest.spyOn(api.tastings!, 'log');
  await fireEvent.press(await screen.findByLabelText('Customize drink'));
  await fireEvent.press(await screen.findByLabelText('Milk, Coconut milk'));
  await fireEvent.press(screen.getByLabelText('Apply options'));
  await fireEvent.changeText(screen.getByLabelText('Caption'), 'Previous account');
  expect(screen.getByLabelText('Edit drink options')).toBeTruthy();
  controls.signInAs(FRIEND.handle);
  await fireEvent.press(screen.getByLabelText('Save tasting'));
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(log).not.toHaveBeenCalled();
  await act(async () => {
    client.setQueryData(keys.me(), await api.profile.getMe());
  });
  await waitFor(() => expect(screen.queryAllByText('Coconut milk')).toHaveLength(0));
  expect(screen.queryByDisplayValue('Previous account')).toBeNull();
});
