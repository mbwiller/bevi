import { ApiError } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { BevdPlaceSheet } from '@/features/places/BevdPlaceSheet';
import { controls, ME } from '@/testing/fakeApi';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
configure({ asyncUtilTimeout: 5000 });
let qc: QueryClient;
beforeEach(() => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
});
afterEach(async () => {
  await qc.cancelQueries();
  qc.clear();
  jest.restoreAllMocks();
});

async function open(id = 'venue-1') {
  const detail = await api.venues.get(id);
  await render(
    <QueryClientProvider client={qc}>
      <BevdPlaceSheet
        venueId={id}
        scope="all"
        seed={{ venue: detail.venue, distanceMeters: null }}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
  return detail;
}

it('shows provenance and reports one exact menu item without editing the listing', async () => {
  const submit = jest.spyOn(api.discovery!, 'suggest');
  const detail = await open();
  const bev = detail.bevs[0]!;
  await screen.findAllByText('Branch menu · Date unknown');
  await fireEvent.press(await screen.findByText('Suggest a correction'));
  await fireEvent.press(await screen.findByText('A drink is no longer offered'));
  await fireEvent.press(await screen.findByRole('button', { name: bev.name }));
  await screen.findByText('No longer on the menu?');
  expect(submit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText('Sent for review');
  expect(submit).toHaveBeenCalledWith({ kind: 'not_listed', venueId: detail.venue.id, bevId: bev.id });
  expect((await api.venues.get('venue-1')).bevs.map((b) => b.id)).toContain(bev.id);
  await fireEvent.press(screen.getByText('Done'));
  await screen.findByText('Suggest a correction');
});

it('searches for an unlisted item and can back out without submitting', async () => {
  const submit = jest.spyOn(api.discovery!, 'suggest');
  const { bevs } = await open();
  await screen.findAllByText('Branch menu · Date unknown');
  const candidate = (await api.bevs.search({ q: 'Diet Coke' })).items[0]!;
  jest.spyOn(api.bevs, 'search').mockResolvedValue({ items: [bevs[0]!, candidate], nextCursor: null });
  await fireEvent.press(screen.getByText('Suggest a correction'));
  await fireEvent.press(await screen.findByText('A drink is missing'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Search a drink, brand or flavor'), 'cola');
  await fireEvent.press(await screen.findByRole('button', { name: candidate.name }));
  await screen.findByText('Offered at this branch?');
  await fireEvent.press(screen.getByText('Go back'));
  expect(submit).not.toHaveBeenCalled();
  await fireEvent.changeText(await screen.findByPlaceholderText('Search a drink, brand or flavor'), 'cola');
  await screen.findByRole('button', { name: candidate.name });
  expect(screen.queryByRole('button', { name: bevs[0]!.name })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: candidate.name }));
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText('Sent for review');
  expect(submit).toHaveBeenCalledWith({ kind: 'on_menu', venueId: 'venue-1', bevId: candidate.id });
});

it('uses a structured website report, with a visible failure and explicit retry', async () => {
  const submit = jest
    .spyOn(api.discovery!, 'suggest')
    .mockRejectedValueOnce(new ApiError('unsupported', 'not installed'));
  await open();
  await fireEvent.press(await screen.findByText('Suggest a correction'));
  await fireEvent.press(await screen.findByText('Website is wrong or broken'));
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText(/Catalog review isn’t available yet/);
  expect(screen.queryByText('Sent for review')).toBeNull();
  expect(submit).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText('Sent for review');
  expect(submit).toHaveBeenLastCalledWith({ kind: 'wrong_link', venueId: 'venue-1' });
});

it('a branch without a URL can be reported as closed and a rate limit is never success', async () => {
  const submit = jest.spyOn(api.discovery!, 'suggest').mockRejectedValue(new ApiError('rate_limited', 'limit'));
  await open('venue-2');
  await fireEvent.press(await screen.findByText('Suggest a correction'));
  await screen.findByText('This place closed');
  expect(screen.queryByText('Website is wrong or broken')).toBeNull();
  await fireEvent.press(screen.getByText('This place closed'));
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText(/suggestion limit/);
  expect(submit).toHaveBeenCalledWith({ kind: 'closed', venueId: 'venue-2' });
  expect(screen.queryByText('Sent for review')).toBeNull();
});

it('cannot send a pending report under another account', async () => {
  const submit = jest.spyOn(api.discovery!, 'suggest');
  await open();
  await fireEvent.press(await screen.findByText('Suggest a correction'));
  await fireEvent.press(await screen.findByText('This place closed'));
  jest.spyOn(api, 'getSession').mockResolvedValue(null);
  await fireEvent.press(screen.getByText('Send for review'));
  await screen.findByText(/Check your account/);
  expect(screen.queryByText('Sent for review')).toBeNull();
  expect(submit).not.toHaveBeenCalled();
});

it('disables the final button and waits for the write to finish', async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const submit = jest.spyOn(api.discovery!, 'suggest').mockReturnValue(pending);
  await open();
  await fireEvent.press(await screen.findByText('Suggest a correction'));
  await fireEvent.press(await screen.findByText('This place closed'));
  await fireEvent.press(screen.getByText('Send for review'));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  const button = await screen.findByRole('button', { name: 'Send for review', disabled: true });
  await fireEvent.press(button);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Sent for review')).toBeNull();
  await act(async () => finish());
  await screen.findByText('Sent for review');
});

it('optional evidence failure preserves drink actions, with no suggestion control on a legacy backend', async () => {
  controls.setAppConfig({ catalogSuggestionsEnabled: false });
  jest.spyOn(api.discovery!, 'menu').mockRejectedValue(new Error('missing'));
  const { bevs } = await open('venue-3');
  await screen.findByRole('button', { name: bevs[0]!.name });
  expect(screen.queryByText('Suggest a correction')).toBeNull();
  expect(screen.queryByText(/Branch menu/)).toBeNull();
});
