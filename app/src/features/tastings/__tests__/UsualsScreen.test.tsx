import type { RankedBev, Usual } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls, ME, FRIEND } from '@/testing/fakeApi';
import { UsualsScreen } from '../UsualsScreen';
import { TastingScreen } from '../TastingScreen';
import { QuickLogRail } from '../QuickLogRail';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: mockPush }) }));
let client: QueryClient;
let ranked: RankedBev;
const order = { milk: 'Oat milk', sweetness: 50, ice: 'light' as const };
const line = 'Oat milk · 50% sweet · Light ice';
const label = () => ranked.bev.name + ', ' + line;
const logLabel = () => 'Log again, ' + label() + ', post with your current score';
beforeEach(async () => {
  controls.resetToFixtures();
  controls.setLatency(0);
  controls.signInAs(ME.handle);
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
  await waitFor(() => expect(client.isFetching() + client.isMutating()).toBe(0));
  client.clear();
  jest.restoreAllMocks();
});
const save = () => api.usuals!.save({ bevId: ranked.bevId, order });
const press = async (label: string) => fireEvent.press(await screen.findByLabelText(label));
const mount = (node: React.ReactNode) => render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
const compose = (u: Usual) =>
  mount(<TastingScreen startLogging bevId={ranked.bevId} usualId={u.id} revision={String(u.revision)} />);

it('leads with saved orders on Add and logs one exact variation with a shared undo across screens', async () => {
  const first = await save();
  await api.usuals!.save({ bevId: ranked.bevId, order: { milk: 'Soy milk' } });
  const log = jest.spyOn(api.tastings!, 'log');
  const view = await mount(<QuickLogRail ownerId={ranked.userId} canSeeAlcohol />);
  await press(logLabel());
  await screen.findByText('Logged with your current score');
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0]![0]).toEqual({ bevId: first.bevId, order, requestId: expect.any(String) });
  expect(screen.getByLabelText('Log again, ' + ranked.bev.name + ', Soy milk, post with your current score')).toBeTruthy();
  await press('My usuals');
  expect(mockPush).toHaveBeenCalledWith('/lists/usuals');
  await view.unmount();
  await mount(<UsualsScreen />);
  await press('Undo log for ' + label());
  await screen.findByLabelText(logLabel());
  expect(await api.usuals!.list()).toHaveLength(2);
  expect((await api.tastings!.list(ranked.bevId)).items.some((p) => p.kind === 'occasion')).toBe(false);
});

it('passes only identifiers and pre-fills a single post without changing the private order', async () => {
  const u = await save();
  const view = await mount(<UsualsScreen />);
  await press('Customize ' + label() + ' for this post');
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/tastings/[bevId]',
    params: { bevId: u.bevId, mode: 'log', usual: u.id, revision: '1' },
  });
  await view.unmount();
  const log = jest.spyOn(api.tastings!, 'log');
  await compose(u);
  await screen.findByText(line);
  expect(log).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Caption').props.value).toBe('');
  await press('Edit drink options');
  await press('Sweetness, 0%');
  await press('Apply options');
  await press('Save tasting');
  await screen.findByLabelText('Log tasting');
  expect(log.mock.calls[0]![0]).toMatchObject({
    order: { ...order, sweetness: 0 },
    venueId: null,
    photoAssetIds: [],
    note: '',
  });
  expect(await api.usuals!.list()).toEqual([u]);
});

it('supports editing and intentional removal without deleting any post or ranking', async () => {
  const u = await save();
  const past = await api.tastings!.log({ bevId: u.bevId, requestId: 'saved-earlier-order', order });
  await mount(<UsualsScreen />);
  await press('Manage usual, ' + label());
  await press('Edit usual, ' + label());
  await press('Milk, Almond milk');
  await press('Update usual');
  const edited = ranked.bev.name + ', Almond milk · 50% sweet · Light ice';
  await screen.findByLabelText('Edit usual, ' + edited);
  expect((await api.usuals!.list())[0]).toMatchObject({ revision: 2, id: u.id, order: { ...order, milk: 'Almond milk' } });
  await press('Remove usual, ' + edited);
  await press('Keep usual');
  await press('Remove usual, ' + edited);
  await press('Confirm removal');
  await screen.findByText('Save your go-to order');
  expect((await api.feed.getPost(past.id)).tasting?.order).toEqual(order);
  expect((await api.bevs.get(u.bevId)).myRanking?.score).toBe(ranked.score);
});

it('shows conflicts, refreshes the list and never overwrites an edit from another device', async () => {
  const u = await save();
  await mount(<UsualsScreen />);
  await press('Manage usual, ' + label());
  await press('Edit usual, ' + label());
  await press('Size, Small');
  const next = await api.usuals!.save({ bevId: u.bevId, replace: u, order: { size: 'Large' } });
  await press('Update usual');
  await screen.findByText(/This usual changed/);
  await press('Cancel');
  await screen.findByLabelText('Edit usual, ' + ranked.bev.name + ', Large');
  expect(await api.usuals!.list()).toEqual([next]);
});

it.each(['foreign', 'changed', 'removed', 'unranked', 'wrong drink', 'disabled'] as const)(
  'a %s link never opens a blank post by mistake',
  async (reason) => {
    const u = await save();
    const log = jest.spyOn(api.tastings!, 'log');
    client.setQueryData(keys.usuals.mine(ranked.userId), [u]);
    if (reason === 'foreign') {
      controls.signInAs(FRIEND.handle);
      client.setQueryData(keys.me(), await api.profile.getMe());
    }
    if (reason === 'changed') await api.usuals!.save({ bevId: u.bevId, replace: u, order: {} });
    if (reason === 'removed') await api.usuals!.remove(u);
    if (reason === 'unranked') await api.rankings.removeRanking(u.bevId);
    if (reason === 'wrong drink') ranked = { ...ranked, bevId: 'different' };
    if (reason === 'disabled') client.setQueryData(keys.appConfig(), { drinkOrdersEnabled: false });
    await compose(u);
    await screen.findByText('This usual is unavailable');
    expect(screen.queryByText(line)).toBeNull();
    expect(screen.queryByLabelText('Save tasting')).toBeNull();
    expect(log).not.toHaveBeenCalled();
  },
);

it('saves from a composer privately before posting, and removes the log action after unranking', async () => {
  const log = jest.spyOn(api.tastings!, 'log');
  const view = await mount(<TastingScreen startLogging bevId={ranked.bevId} />);
  await press('Customize drink');
  await press('Ice, No ice');
  await press('Apply options');
  await press('Save as usual, No ice');
  await screen.findByText('Saved in My usuals');
  expect(log).not.toHaveBeenCalled();
  await view.unmount();
  await api.rankings.removeRanking(ranked.bevId);
  await mount(<UsualsScreen />);
  await screen.findByLabelText('Rank ' + ranked.bev.name + ' again');
  expect(screen.queryByText('Log again')).toBeNull();
  expect(screen.queryByText('Edit usual')).toBeNull();
});

it('does not leak usuals on an account switch or ask the old backend for them', async () => {
  await save();
  const list = jest.spyOn(api.usuals!, 'list');
  client.setQueryData(keys.appConfig(), { drinkOrdersEnabled: false });
  await mount(<UsualsScreen />);
  await screen.findByText('Not available yet');
  expect(list).not.toHaveBeenCalled();
  await act(async () => {
    client.setQueryData(keys.appConfig(), { drinkOrdersEnabled: true });
  });
  await screen.findByText(line);
  controls.signInAs(FRIEND.handle);
  await act(async () => {
    client.setQueryData(keys.me(), await api.profile.getMe());
  });
  await screen.findByText('Save your go-to order');
  expect(screen.queryByText(line)).toBeNull();
});
