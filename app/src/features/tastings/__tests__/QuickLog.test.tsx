import { ApiError, type RankedBev } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import AddBevTab from '@/app/(tabs)/add/index';
import { controls } from '@/testing/fakeApi';

import { QuickLog } from '../QuickLog';
import { QUICK_RECENT, QuickLogRail } from '../QuickLogRail';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true, setParams: jest.fn() }),
  useIsFocused: () => true,
}));

let client: QueryClient;
let ranked: RankedBev;
beforeEach(async () => {
  controls.resetToFixtures();
  controls.setLatency(0);
  controls.signInAs('tester');
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  client.setQueryData(keys.me(), await api.profile.getMe());
  client.setQueryData(keys.appConfig(), await api.meta.getAppConfig());
  ranked = (await api.rankings.listMine({ sort: 'recent' })).items[0]!;
  mockPush.mockClear();
});
afterEach(async () => {
  await waitFor(() => expect(client.isMutating() + client.isFetching()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
});
const logLabel = () => 'Log again, ' + ranked.bev.name + ', post with your current score';
const action = () => <QuickLog ownerId={ranked.userId} name={ranked.bev.name} bevId={ranked.bevId} />;
const mount = (node: React.ReactNode) => render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);

it('Add a Bev offers a recent ranking and one press makes a single post with no new comparisons, place, caption or photo', async () => {
  const before = (await api.tastings!.list(ranked.bevId)).items;
  const list = jest.spyOn(api.rankings, 'listMine');
  const rerank = jest.spyOn(api.rankings, 'rerankBev');
  const log = jest.spyOn(api.tastings!, 'log');
  await mount(<AddBevTab />);
  const button = await screen.findByLabelText(logLabel());
  expect(list).toHaveBeenCalledWith(
    expect.objectContaining({ sort: 'recent', page: expect.objectContaining({ limit: QUICK_RECENT.limit }) }),
  );
  await fireEvent.press(button);
  await screen.findByText('Logged with your current score');
  expect(log).toHaveBeenCalledTimes(1);
  expect(rerank).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
  const after = (await api.tastings!.list(ranked.bevId)).items;
  expect(after.length).toBe(before.length + 1);
  expect(after[0]).toMatchObject({ kind: 'occasion', score: ranked.score, note: null, venue: null, photoUrls: [] });
  expect((await api.feed.getPost(after[0]!.id)).tasting?.id).toBe(after[0]!.id);
  await fireEvent.press(screen.getByLabelText('View new post for ' + ranked.bev.name));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/post/[id]', params: { id: after[0]!.id } });
  await fireEvent.press(screen.getByLabelText('Undo log for ' + ranked.bev.name));
  await screen.findByLabelText(logLabel());
  expect((await api.tastings!.list(ranked.bevId)).items).toEqual(before);
  expect((await api.rankings.listMine({ sort: 'recent' })).items[0]).toEqual(ranked);
});

it('can add details before posting and leaves search usable when the backend predates tastings', async () => {
  const log = jest.spyOn(api.tastings!, 'log');
  await mount(<QuickLogRail ownerId={ranked.userId} canSeeAlcohol />);
  await fireEvent.press(await screen.findByLabelText('Add details for ' + ranked.bev.name));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/tastings/[bevId]', params: { bevId: ranked.bevId, mode: 'log' } });
  expect(log).not.toHaveBeenCalled();
  await act(async () => {
    client.setQueryData(keys.appConfig(), { rankingPhotosEnabled: false, drinkOrdersEnabled: false });
  });
  await waitFor(() => expect(screen.queryByText('Quick log')).toBeNull());
});

it('deduplicates two presses even from separate mounted controls', async () => {
  const log = jest.spyOn(api.tastings!, 'log');
  await mount(
    <>
      {action()}
      {action()}
    </>,
  );
  const [a, b] = screen.getAllByLabelText(logLabel());
  controls.setLatency(30);
  await fireEvent.press(a!);
  await fireEvent.press(b!);
  await waitFor(() => expect(screen.getAllByLabelText('Undo log for ' + ranked.bev.name)).toHaveLength(2));
  expect(log).toHaveBeenCalledTimes(1);
});

it('a lost response followed by retry after remount cannot create a second post', async () => {
  const original = api.tastings!.log;
  const log = jest.spyOn(api.tastings!, 'log').mockImplementationOnce(async (input) => {
    await original(input);
    throw new ApiError('network', 'Response lost');
  });
  const old = (await api.tastings!.list(ranked.bevId)).items;
  const view = await mount(action());
  await fireEvent.press(screen.getByLabelText(logLabel()));
  await screen.findByText('Retry');
  await view.unmount();
  await mount(action());
  await fireEvent.press(await screen.findByText('Retry'));
  await screen.findByText('Logged with your current score');
  expect(log.mock.calls[1]?.[0]).toEqual(log.mock.calls[0]?.[0]);
  expect((await api.tastings!.list(ranked.bevId)).items).toHaveLength(old.length + 1);
});

it('does not log against a changed session, even with a stale cached profile', async () => {
  const log = jest.spyOn(api.tastings!, 'log');
  await mount(action());
  jest.spyOn(api, 'getSession').mockResolvedValue({ userId: 'someone-else', handle: 'someone' });
  await fireEvent.press(screen.getByLabelText(logLabel()));
  await screen.findByText('Sign in again to pick up where you left off.');
  expect(log).not.toHaveBeenCalled();
});

it('an undo error can retry removing that same post', async () => {
  await mount(action());
  await fireEvent.press(screen.getByLabelText(logLabel()));
  const undo = await screen.findByLabelText('Undo log for ' + ranked.bev.name);
  const remove = jest.spyOn(api.tastings!, 'remove');
  controls.failNext('network', 'tastings.remove');
  await fireEvent.press(undo);
  await fireEvent.press(await screen.findByText('Retry undo'));
  await screen.findByLabelText(logLabel());
  expect(remove).toHaveBeenCalledTimes(2);
  expect(remove.mock.calls[0]).toEqual(remove.mock.calls[1]);
});
