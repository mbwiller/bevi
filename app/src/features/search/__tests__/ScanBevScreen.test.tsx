import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { ApiError, type BevSummary } from '@bevi/shared';
import { api } from '@/api/client';
import { controls } from '@/testing/fakeApi';
import { ScanBevScreen } from '../ScanBevScreen';

jest.mock('@/features/create-bev/BarcodeCamera', () => {
  const React = require('react');
  const { Pressable, Text } = require('react-native');
  function BarcodeCamera({
    onBarcode,
    onError,
  }: {
    onBarcode: (s: string) => void;
    onError: (s: string) => void;
  }) {
    return (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Camera denied"
          onPress={() => onError('Upload a photo')}
        >
          <Text>Denied</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mock camera scan"
          onPress={() => onBarcode('0123456789012')}
        >
          <Text>Camera</Text>
        </Pressable>
      </>
    );
  }
  return { BarcodeCamera };
});
const Stub = () => null;
let client: QueryClient;
async function start() {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  function Layout() {
    return (
      <QueryClientProvider client={client}>
        <Slot />
      </QueryClientProvider>
    );
  }
  const result = renderRouter(
    {
      _layout: Layout,
      index: Stub,
      'add/scan': ScanBevScreen,
      'add/new': Stub,
      'bev/[id]': Stub,
      'rank/[bevId]': Stub,
      add: Stub,
    },
    { initialUrl: '/add/scan' },
  );
  await result;
  return { path: () => result.getPathnameWithParams(), params: () => result.getSearchParams() };
}
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});
afterEach(() => {
  client?.clear();
  jest.restoreAllMocks();
});
async function unranked(): Promise<BevSummary> {
  const mine = new Set((await api.rankings.listMine()).items.map((r) => r.bevId));
  return (await api.bevs.getStarterCandidates()).find((b) => !mine.has(b.id))!;
}
it('opens ranking for a catalog match and normalizes the native scan', async () => {
  const bev = await unranked();
  const lookup = jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([bev]);
  const provider = jest.spyOn(api.nutrition!, 'lookupProduct');
  const route = await start();
  await fireEvent.press(screen.getByRole('button', { name: 'Mock camera scan' }));
  await waitFor(() => expect(route.path()).toContain('/rank/'));
  expect(route.params().bevId).toBe(bev.id);
  expect(lookup).toHaveBeenCalledWith('123456789012', expect.anything());
  expect(provider).not.toHaveBeenCalled();
});
it('opens detail for an already-ranked match', async () => {
  const bev = (await api.rankings.listMine()).items[0]!.bev;
  jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([bev]);
  const route = await start();
  await fireEvent.press(screen.getByRole('button', { name: 'Mock camera scan' }));
  await waitFor(() => expect(route.path()).toContain('/bev/'));
  expect(route.params().id).toBe(bev.id);
});
it('offers creation for no match, carrying the code without requiring outside metadata', async () => {
  jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([]);
  const route = await start();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '87654321');
  await fireEvent.press(screen.getByRole('button', { name: 'Find Bev' }));
  expect(await screen.findByText('No Bev found for this barcode')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add a new Bev' }));
  await waitFor(() => expect(route.path()).toContain('/add/new'));
  expect(route.params().barcode).toBe('87654321');
});
it('shows ambiguous catalog identities and opens the chosen one', async () => {
  const a = await unranked();
  const b = (await api.rankings.listMine()).items[0]!.bev;
  jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([a, b]);
  const route = await start();
  await fireEvent.press(screen.getByRole('button', { name: 'Mock camera scan' }));
  await screen.findByText('Choose your Bev');
  await fireEvent.press(screen.getByRole('button', { name: b.name }));
  await waitFor(() => expect(route.path()).toContain('/bev/'));
  expect(route.params().id).toBe(b.id);
});
it('rejects unsupported manual codes and permits retry after a network failure', async () => {
  const lookup = jest
    .spyOn(api.bevs, 'lookupBarcode')
    .mockRejectedValueOnce(new ApiError('network', 'Offline'))
    .mockResolvedValue([]);
  await start();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '123');
  await fireEvent.press(screen.getByRole('button', { name: 'Find Bev' }));
  expect(lookup).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '87654321');
  await fireEvent.press(screen.getByRole('button', { name: 'Find Bev' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No Bev found for this barcode')).toBeTruthy();
  expect(lookup).toHaveBeenCalledTimes(2);
});
it('aborts an outstanding lookup and ignores its result after cancellation', async () => {
  let resolve!: (bevs: BevSummary[]) => void;
  const lookup = jest.spyOn(api.bevs, 'lookupBarcode').mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  await start();
  await fireEvent.press(screen.getByRole('button', { name: 'Mock camera scan' }));
  const signal = lookup.mock.calls[0]![1]!;
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(signal.aborted).toBe(true);
  await act(async () => resolve([]));
  expect(screen.queryByText('No Bev found for this barcode')).toBeNull();
});

it('sends a verified package suggestion only after confirmation, then opens the existing drink', async () => {
  const drink = await unranked();
  const submit = jest.spyOn(api.discovery!, 'suggest');
  const external = jest.spyOn(api.nutrition!, 'lookupProduct');
  jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([]);
  const route = await start();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '0036000291452');
  await fireEvent.press(screen.getByText('Find Bev'));
  await fireEvent.press(await screen.findByText('Match an existing drink'));
  await fireEvent.changeText(
    await screen.findByPlaceholderText('Search a drink, brand or flavor'),
    drink.name,
  );
  await fireEvent.press(await screen.findByRole('button', { name: drink.name }));
  await screen.findByText('Barcode 036000291452');
  expect(submit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText('Sent for review');
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith({ kind: 'barcode', barcode: '036000291452', bevId: drink.id });
  expect(external).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Open this drink'));
  await waitFor(() => expect(route.params().bevId).toBe(drink.id));
  expect(route.path()).toContain('/rank/');
});

it('offers only available camera fallbacks and clears the message after manual entry', async () => {
  jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([]);
  await start();
  await fireEvent.press(screen.getByLabelText('Camera denied'));
  await screen.findByText(/Camera unavailable/);
  expect(screen.queryByText('Upload a photo')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '036000291452');
  await fireEvent.press(screen.getByText('Find Bev'));
  await screen.findByText('Match an existing drink');
  expect(screen.queryByText(/Camera unavailable/)).toBeNull();
  expect(screen.queryByText('Find Bev')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Barcode'), '87654321');
  expect(screen.queryByText('Match an existing drink')).toBeNull();
  expect(screen.getByText('Find Bev')).toBeTruthy();
});

it.each([
  ['87654321', true],
  ['036000291452', false],
] as const)(
  'keeps the existing path for bad check digits and disabled rollout (%s, %s)',
  async (code, enabled) => {
    controls.setAppConfig({ catalogSuggestionsEnabled: enabled });
    jest.spyOn(api.bevs, 'lookupBarcode').mockResolvedValue([]);
    await start();
    await fireEvent.changeText(screen.getByLabelText('Barcode'), code);
    await fireEvent.press(screen.getByText('Find Bev'));
    await screen.findByText('Add a new Bev');
    expect(screen.queryByText('Match an existing drink')).toBeNull();
  },
);
