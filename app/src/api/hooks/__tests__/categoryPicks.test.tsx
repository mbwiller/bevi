import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '@/api/client';
import { useSetCategoryPicks } from '@/api/hooks/profile';
import { keys } from '@/api/keys';
import { controls } from '@/testing/fakeApi';

let client: QueryClient;
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  await api.signIn({ username: 'tester', password: 'tester-pass-1' });
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  client.setQueryData(keys.recommendations(20), { items: [] });
  client.setQueryData(keys.recommendations(20, 'coffee'), { items: [] });
  client.setQueryData(keys.bevs.detail('a'), { predictedScore: 7 });
  client.setQueryData(keys.categoryPicks(), []);
});
afterEach(() => client.clear());

it('refreshes recommendations and predicted scores after saving new picks', async () => {
  const { result } = await renderHook(() => useSetCategoryPicks(), { wrapper: Wrapper });
  await act(async () => { await result.current.mutateAsync(['coffee', 'tea']); });
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(client.getQueryData(keys.categoryPicks())).toEqual(await api.profile.getCategoryPicks());
  expect(client.getQueryState(keys.recommendations(20))?.isInvalidated).toBe(true);
  expect(client.getQueryState(keys.recommendations(20, 'coffee'))?.isInvalidated).toBe(true);
  expect(client.getQueryState(keys.bevs.detail('a'))?.isInvalidated).toBe(true);
});

it('leaves picks and score queries intact when saving fails', async () => {
  controls.failNext('network', 'profile.setCategoryPicks');
  const { result } = await renderHook(() => useSetCategoryPicks(), { wrapper: Wrapper });
  await act(async () => { await result.current.mutateAsync(['coffee']).catch(() => undefined); });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(client.getQueryData(keys.categoryPicks())).toEqual([]);
  expect(client.getQueryState(keys.recommendations(20))?.isInvalidated).toBe(false);
  expect(client.getQueryState(keys.recommendations(20, 'coffee'))?.isInvalidated).toBe(false);
  expect(client.getQueryState(keys.bevs.detail('a'))?.isInvalidated).toBe(false);
});
