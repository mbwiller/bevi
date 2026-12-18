import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { api } from '@/api/client';
import { FeedScreen } from '@/features/feed/FeedScreen';
import { StarterSummary } from '@/features/onboarding/starter/StarterSummary';
import { controls, ME } from '@/testing/fakeApi';

interface List {
  testID?: string;
  data: Array<{ kind: string }>;
  maintainVisibleContentPosition?: { disabled: boolean };
  ListHeaderComponent?: ReactNode;
}
const mockLists = new Map<string, List>();

// React Native's test renderer has no viewport. Verify which list will anchor
// its first item when the asynchronous recommendations appear above it.
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: List) => {
    if (props.testID) mockLists.set(props.testID, props);
    return props.ListHeaderComponent ?? null;
  },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), setParams: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ addListener: () => () => {}, isFocused: () => true }),
  useIsFocused: () => true,
}));

let client: QueryClient;
beforeEach(() => {
  controls.resetToFixtures();
  controls.setLatency(0);
  controls.signInAs(ME.handle);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});

afterEach(async () => {
  await cleanup();
  client.clear();
  mockLists.clear();
  jest.restoreAllMocks();
});

it('keeps the summary visible when late picks are inserted above the rankings', async () => {
  const rankings = (await api.rankings.listMine()).items;
  const recs = await api.recs.getRecommendations({ limit: 20 });
  let release!: () => void;
  jest.spyOn(api.recs, 'getRecommendations').mockImplementation(
    () =>
      new Promise((resolve) => {
        release = () => resolve(recs);
      }),
  );
  await render(
    <QueryClientProvider client={client}>
      <StarterSummary rankings={rankings} finishing={false} onFinish={jest.fn()} onRankMore={jest.fn()} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(release).toBeDefined());
  const summary = () => mockLists.get('starter-summary')!;
  expect(summary().data[0]?.kind).toBe('ranked');
  release();
  await waitFor(() => expect(summary().data[0]?.kind).toBe('pick'));
  expect(summary().maintainVisibleContentPosition).toEqual({ disabled: true });
  await waitFor(() => expect(client.isFetching()).toBe(0));
});

it('only changes anchoring on the first feed, preserving normal scrolling for established accounts', async () => {
  const renderFeed = async () => {
    await render(
      <QueryClientProvider client={client}>
        <FeedScreen />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(client.isFetching()).toBe(0));
  };
  const feed = () => mockLists.get('feed-list')!;
  await renderFeed();
  await waitFor(() => expect(feed().data[0]?.kind).toBe('post'));
  expect(feed().maintainVisibleContentPosition).toBeUndefined();
  await cleanup();
  client.clear();
  controls.emptyUser();
  await renderFeed();
  await waitFor(() => expect(feed().data[0]?.kind).toBe('pick'));
  expect(feed().maintainVisibleContentPosition).toEqual({ disabled: true });
});
