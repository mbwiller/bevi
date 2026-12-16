import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { api } from '@/api/client';
import { ResultRow } from '@/features/search/BevRows';
import { controls } from '@/testing/fakeApi';

import { BevRow } from '../BevRow';
import { CompareCard } from '../CompareCard';
import { FeedPost } from '../FeedPost';

// Observe the URL handed to the native image while retaining the real image-selection
// and tile components. The source image is intentionally hidden from screen readers.
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return { Image: ({ source, ...props }: { source?: { uri?: string } }) => React.createElement(View, { ...props, testID: source?.uri }) };
});

let client: QueryClient;
function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs('tester');
});
afterEach(() => client.clear());

it.each(['feed', 'search', 'row', 'compare'] as const)('%s uses the completed icon even with a processing photo', async (surface) => {
  const created = await api.bevs.create({ name: 'Icon everywhere', brand: 'Icon Co', categoryId: 'soda', priceTier: 2, priceEstimated: false });
  controls.setIconStatus(created.id, 'completed');
  const bev = { ...await api.bevs.get(created.id), photoUrl: 'https://example.test/photo.jpg', photoStatus: 'processing' as const };
  const element = surface === 'feed' ? <FeedPost bev={bev} />
    : surface === 'search' ? <ResultRow bev={bev} onOpen={() => {}} onRank={() => {}} />
    : surface === 'row' ? <BevRow bev={bev} showImage />
    : <CompareCard bev={bev} />;
  await render(element, { wrapper: Wrapper });
  expect(screen.getByTestId(bev.iconUrl!, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId(bev.photoUrl, { includeHiddenElements: true })).toBeNull();
  expect(screen.queryByTestId('shimmer', { includeHiddenElements: true })).toBeNull();
  if (surface === 'feed') {
    // At 40pt the icon's wordmark is too small to read; the brand remains on the meta line.
    expect(screen.getAllByText('Icon Co', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByLabelText('Icon everywhere icon').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: 40, height: 40 })]),
    );
  }
});

it.each(['pending', 'processing', 'failed'] as const)('%s keeps the existing photo in the shared image path', async (status) => {
  const created = await api.bevs.create({ name: 'Waiting image', categoryId: 'soda', priceTier: 2, priceEstimated: false });
  controls.setIconStatus(created.id, status);
  const bev = { ...await api.bevs.get(created.id), photoUrl: 'https://example.test/waiting.jpg' };
  await render(<BevRow bev={bev} showImage />);
  expect(bev.iconUrl).toBeNull();
  expect(screen.getByTestId(bev.photoUrl, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('shimmer', { includeHiddenElements: true })).toBeNull();
});
