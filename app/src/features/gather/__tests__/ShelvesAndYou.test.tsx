import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { api } from '@/api/client';
import Lists from '@/app/(tabs)/lists/index';
import Profile from '@/app/(tabs)/profile/index';
import { NamedListsScreen } from '@/features/lists/NamedListsScreen';
import { UsualsScreen } from '@/features/tastings/UsualsScreen';
import { formatScore } from '@/lib/format';
import { controls, MINOR } from '@/testing/fakeApi';
import { AppearanceProvider } from '@/theme';
import { shelfCategory } from '../shelfModel';

jest.setTimeout(90_000);
let client: QueryClient;

function Layout() {
  return <AppearanceProvider><QueryClientProvider client={client}><Slot /></QueryClientProvider></AppearanceProvider>;
}
function Stub() { return null; }
async function start(initialUrl = '/lists') {
  const result = renderRouter({
    _layout: Layout, 'lists/index': Lists, 'profile/index': Profile, 'lists/named': NamedListsScreen,
    'lists/usuals': UsualsScreen,
    'list/[id]': Stub, 'bev/[id]': Stub, 'rank/[bevId]': Stub, 'add/index': Stub, settings: Stub,
  }, { initialUrl });
  await result;
  return () => result.getPathnameWithParams();
}
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } },
  });
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

const button = (name: string | RegExp) => screen.findByRole('button', { name }, { timeout: 8000 });

it('opens private usuals only on request and quick logs the chosen order without changing a ranking', async () => {
  const [ranked] = (await api.rankings.listMine()).items;
  const order = { sweetness: 0, ice: 'none' as const };
  await api.usuals!.save({ bevId: ranked!.bevId, order });
  const fetch = jest.spyOn(api.usuals!, 'list');
  const log = jest.spyOn(api.tastings!, 'log');
  const path = await start();
  const usuals = await button('My usuals');
  expect(fetch).not.toHaveBeenCalled();
  expect(screen.queryByText(/0% sweet/)).toBeNull();
  await fireEvent.press(usuals);
  await waitFor(() => expect(path()).toBe('/lists/usuals'));
  const label = ranked!.bev.name + ', 0% sweet · No ice';
  await fireEvent.press(await screen.findByLabelText('Log again, ' + label + ', post with your current score'));
  await screen.findByText('Logged with your current score');
  expect(log).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith({ bevId: ranked!.bevId, order, requestId: expect.any(String) });
  expect((await api.rankings.listMine()).items[0]).toEqual(ranked);
  await fireEvent.press(await screen.findByLabelText('Undo log for ' + label));
  await screen.findByLabelText('Log again, ' + label + ', post with your current score');
  expect((await api.tastings!.list(ranked!.bevId)).items.some((p) => p.kind === 'occasion')).toBe(false);
});

it('retains discovery without requesting private orders on a backend without drink customization', async () => {
  controls.setAppConfig({ drinkOrdersEnabled: false, tasteFeedbackEnabled: false });
  const fetch = jest.spyOn(api.usuals!, 'list');
  const path = await start();
  await button('Open Soda shelf');
  expect(screen.queryByLabelText('My usuals')).toBeNull();
  await fireEvent.press(await button('For you'));
  await waitFor(() => expect(path()).toContain('tab=recommended'));
  expect(fetch).not.toHaveBeenCalled();
});

it('opens a category shelf and carries the same real scores to You and Bev detail', async () => {
  const soda = (await api.rankings.listMine()).items.filter((r) => shelfCategory(r.bev.categoryId, true) === 'soda');
  const path = await start();
  await fireEvent.press(await button('Open Soda shelf'));
  await fireEvent.press(await button('See rankings in You'));
  await waitFor(() => expect(path()).toContain('shelf=soda'));
  expect(await button('Filter rankings, Soda')).toBeTruthy();
  const first = soda[0]!;
  const second = soda[1] ?? first;
  const secondLabel = `Rank ${soda.indexOf(second) + 1}, ${second.bev.name}, ${formatScore(second.score)} out of 10`;
  await fireEvent.press(await button(secondLabel));
  const openLabel = `Open ${second.bev.name}, your score ${formatScore(second.score)}`;
  expect(await button(openLabel)).toBeTruthy();
  await fireEvent.press(await button(`Select Rank 1, ${first.bev.name}, ${formatScore(first.score)} out of 10`));
  await fireEvent.press(await button(`Open ${first.bev.name}, your score ${formatScore(first.score)}`));
  await waitFor(() => expect(path()).toBe('/bev/' + first.bev.id));
});

it('fetches only an opened custom shelf, links to the existing private editor and preserves saved state', async () => {
  const mine = api.lists!;
  const list = await mine.create('Late afternoon');
  await mine.addBev(list.id, 'diet-coke');
  await mine.create('Travel');
  const details = jest.spyOn(mine, 'get');
  const path = await start();
  const open = await button('Open Late afternoon shelf, private');
  expect(details).not.toHaveBeenCalled();
  await fireEvent.press(open);
  expect(await button('Edit shelf')).toBeTruthy();
  expect(details).toHaveBeenCalledTimes(1);
  expect(details).toHaveBeenCalledWith(list.id);
  await fireEvent.press(await button('Edit shelf'));
  await waitFor(() => expect(path()).toBe('/list/' + list.id));
  expect((await mine.listMine()).find((l) => l.id === list.id)?.shared).toBe(false);
});

it('does not fetch a stranger’s list from a crafted shelf link', async () => {
  const lookup = jest.spyOn(api.lists!, 'get');
  await start('/lists?shelf=list-unknown');
  expect(await screen.findByText('Shelf unavailable')).toBeTruthy();
  expect(lookup).not.toHaveBeenCalled();
});

it('hides Alcohol for a restricted account, preserves Want to Try and opens the list creator', async () => {
  controls.signInAs(MINOR.handle);
  const path = await start();
  await button('Open Café shelf');
  expect(screen.queryByText('Alcohol')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Want to Try' }));
  expect(await screen.findByPlaceholderText('Search name, brand or flavor')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'My shelves' }));
  await fireEvent.press(await button('New shelf'));
  await waitFor(() => expect(path()).toBe('/lists/named'));
  expect(await button('Create list')).toBeTruthy();
});

it('lets a new user rank a Bev, while keeping posts, profile actions and settings reachable', async () => {
  controls.emptyUser();
  const path = await start('/profile');
  expect(await button('Rank a Bev')).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'My posts' }));
  expect(await screen.findByText('Your rankings will show up here')).toBeTruthy();
  await fireEvent.press(await button(/Profile and stats/));
  expect(await button('Edit profile')).toBeTruthy();
  expect(await button('Share profile')).toBeTruthy();
  await fireEvent.press(await button('Back'));
  await fireEvent.press(await button('Settings'));
  await waitFor(() => expect(path()).toBe('/settings'));
});

it('marks incomplete shelves and lets the user load another page of drinks', async () => {
  controls.emptyUser();
  const first = (await api.bevs.search({ q: 'coke', limit: 1 })).items[0]!;
  const get = jest.spyOn(api.wantToTry, 'list')
    .mockResolvedValueOnce({ items: [], nextCursor: 'page-two' })
    .mockResolvedValueOnce({ items: [{ bev: first, savedAt: '2026-06-01T00:00:00Z', via: null }], nextCursor: null });
  await start();
  expect((await screen.findAllByText('More pages')).length).toBeGreaterThan(0);
  expect(screen.queryByText('Start your shelves')).toBeNull();
  await fireEvent.press(await button('Load more drinks'));
  expect(await button(`Open ${first.name}, Saved`)).toBeTruthy();
  expect(get.mock.calls[1]?.[0]?.cursor).toBe('page-two');
  expect(screen.queryByText('More pages')).toBeNull();
});

it('loads past a partial page before declaring a shelf empty and preserves zero as a score', async () => {
  const rows = (await api.rankings.listMine()).items;
  const first = rows[0]!;
  const coffee = { ...first, score: 0, bev: { ...first.bev, id: 'zero', name: 'Zero', categoryId: 'coffee' as const } };
  const get = jest.spyOn(api.rankings, 'listMine')
    .mockResolvedValueOnce({ items: [{ ...first, bev: { ...first.bev, categoryId: 'juice' } }], nextCursor: 'page-two' })
    .mockResolvedValueOnce({ items: [coffee], nextCursor: null });
  await start('/profile?tab=rankings&shelf=cafe');
  expect(await screen.findByText('No matches in the rankings loaded so far.')).toBeTruthy();
  expect(screen.queryByText('No scores yet')).toBeNull();
  await fireEvent.press(await button('Load more rankings'));
  expect(await button('Open Zero, your score 0.0')).toBeTruthy();
  expect(get.mock.calls[1]?.[0]?.page?.cursor).toBe('page-two');
});
