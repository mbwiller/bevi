import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '@/api/client';
import { useRecommendations, useRefreshRecommendations } from '@/api/hooks';
import { keys } from '@/api/keys';
import { controls } from '@/testing/fakeApi';

let client: QueryClient;
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  controls.setLatency(0); controls.resetToFixtures(); controls.signInAs('tester');
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
});
afterEach(() => { client.clear(); jest.restoreAllMocks(); });

it('uses a separate cache for each category and list length', async () => {
  const read = jest.spyOn(api.recs, 'getRecommendations');
  const hook = await renderHook(({ categoryId, limit }: { categoryId: 'coffee' | 'tea'; limit: number }) => useRecommendations(limit, categoryId),
    { wrapper: Wrapper, initialProps: { categoryId: 'coffee', limit: 5 } });
  await waitFor(() => expect(hook.result.current.isSuccess).toBe(true));
  const coffee = hook.result.current.data;
  expect(coffee!.items).toHaveLength(5);
  expect(coffee!.items.every(r => r.bev.categoryId === 'coffee')).toBe(true);
  await hook.rerender({ categoryId: 'tea', limit: 5 });
  await waitFor(() => expect(hook.result.current.data?.items.every(r => r.bev.categoryId === 'tea')).toBe(true));
  expect(hook.result.current.data!.items).toHaveLength(5);
  await hook.rerender({ categoryId: 'coffee', limit: 5 });
  expect(hook.result.current.data).toBe(coffee);
  expect(read).toHaveBeenCalledTimes(2);
  await hook.rerender({ categoryId: 'coffee', limit: 1 });
  await waitFor(() => expect(hook.result.current.data?.items).toHaveLength(1));
  expect(read).toHaveBeenLastCalledWith({ limit: 1, categoryId: 'coffee' });
  expect(client.getQueryData(keys.recommendations(5, 'coffee'))).toBe(coffee);
});

it('refresh invalidates all category caches through their shared prefix', async () => {
  for (const category of [undefined, 'coffee', 'tea'] as const) client.setQueryData(keys.recommendations(20, category), { items: [] });
  const hook = await renderHook(() => useRefreshRecommendations(), { wrapper: Wrapper });
  await act(() => hook.result.current.mutateAsync());
  for (const category of [undefined, 'coffee', 'tea'] as const) expect(client.getQueryState(keys.recommendations(20, category))?.isInvalidated).toBe(true);
});
