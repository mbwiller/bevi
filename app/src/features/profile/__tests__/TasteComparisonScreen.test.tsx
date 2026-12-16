import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { ApiError, type TasteComparisonItem } from '@bevi/shared';
import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls, FRIEND, userIdFor } from '@/testing/fakeApi';
import { TasteComparisonScreen } from '../TasteComparisonScreen';
let qc: QueryClient;
function Layout() { return <QueryClientProvider client={qc}><Slot /></QueryClientProvider>; }
const Stub = () => null;
async function start() {
  const result = renderRouter({ _layout: Layout, 'user/[id]/compare': TasteComparisonScreen, 'bev/[id]': Stub, add: Stub },
    { initialUrl: `/user/${userIdFor(FRIEND.handle)}/compare` });
  await result; return { path: () => result.getPathnameWithParams() };
}
beforeEach(() => {
  controls.setLatency(0); controls.resetToFixtures(); controls.signInAs('tester');
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
});
afterEach(() => { qc.clear(); jest.restoreAllMocks(); });
async function item(kind: TasteComparisonItem['kind'] = 'shared_favourite'): Promise<TasteComparisonItem> {
  const bev = (await api.rankings.listMine()).items[0]!.bev;
  return { bev, mine: { bucket: 'LOVED', score: 8.2 }, theirs: { bucket: 'LOVED', score: 8.2 }, kind };
}
it('shows actual common scores and the full support count, then opens drink detail', async () => {
  const row = await item(); const read = jest.spyOn(api.stats, 'compareTastes').mockResolvedValue({ items: [row], overlap: 12, nextCursor: null });
  const route = await start();
  expect(await screen.findByText('You both ranked 12 Bevs')).toBeTruthy();
  expect(screen.getByText('Shared favourites')).toBeTruthy();
  expect(screen.getByText('You 8.2 · Them 8.2')).toBeTruthy();
  expect(read).toHaveBeenCalledWith(userIdFor(FRIEND.handle), { cursor: undefined });
  await fireEvent.press(screen.getByRole('button', { name: row.bev.name }));
  await waitFor(() => expect(route.path()).toContain('/bev/'));
});
it('states limited evidence without inventing a percentage', async () => {
  const row = await item('other');
  jest.spyOn(api.stats, 'compareTastes').mockResolvedValue({ items: [row], overlap: 1, nextCursor: null });
  await start();
  expect(await screen.findByText('This uses 1 common ranking. Rank more of the same Bevs for a fuller comparison.')).toBeTruthy();
  expect(screen.queryByText(/%/)).toBeNull();
});
it('distinguishes unavailable comparisons from having no shared rankings', async () => {
  controls.failNext('unsupported', 'stats.compareTastes');
  await start();
  expect(await screen.findByText('Not available yet')).toBeTruthy();
  expect(screen.queryByText('No shared rankings yet')).toBeNull();
});

it('offers a useful empty state and retries a failed comparison', async () => {
  jest.spyOn(api.stats, 'compareTastes').mockRejectedValueOnce(new ApiError('network','Offline')).mockResolvedValue({ items: [], overlap: 0, nextCursor: null });
  await start();
  await fireEvent.press(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No shared rankings yet')).toBeTruthy();
});
it('hides previously cached comparison data if a profile becomes inaccessible', async () => {
  const row = await item(); const read = jest.spyOn(api.stats, 'compareTastes').mockResolvedValue({ items: [row], overlap: 3, nextCursor: null });
  await start(); await screen.findByRole('button', { name: row.bev.name });
  read.mockRejectedValue(new ApiError('not_found','Unavailable'));
  await act(async () => { await qc.invalidateQueries({ queryKey: keys.stats.comparison(userIdFor(FRIEND.handle)) }); });
  await waitFor(() => expect(screen.queryByRole('button', { name: row.bev.name })).toBeNull());
});
