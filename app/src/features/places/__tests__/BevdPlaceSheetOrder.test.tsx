import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { api } from '@/api/client';
import { controls, ME } from '@/testing/fakeApi';
import { BevdPlaceSheet } from '../BevdPlaceSheet';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

interface ListProps {
  data: Array<{ kind: string; bev?: { id: string } }>;
  maintainVisibleContentPosition?: { disabled?: boolean };
  ListHeaderComponent: ReactNode;
}
let mockList: ListProps;

jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: ListProps) => {
    mockList = props;
    return props.ListHeaderComponent;
  },
}));

it('keeps hours and the address at the top when a late match moves a drink up the menu', async () => {
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const { venue, bevs } = await api.venues.get('venue-1');
  const drink = bevs.at(-1)!;
  const sheet = (personalized: boolean) => (
    <QueryClientProvider client={client}>
      <BevdPlaceSheet
        scope="all"
        venueId={venue.id}
        seed={{
          venue,
          distanceMeters: 10,
          highlight: personalized
            ? {
                venueId: venue.id,
                savedCount: 1,
                saved: [{ bevId: drink.id, name: drink.name, brand: drink.brand }],
                friendCount: 0,
                friendFavorite: null,
                prediction: null,
              }
            : undefined,
        }}
        onClose={() => {}}
      />
    </QueryClientProvider>
  );
  const first = () => mockList.data.find((row) => row.kind === 'catalog')?.bev?.id;
  try {
    const view = await render(sheet(false));
    await waitFor(() => expect(first()).toBe(bevs[0]!.id));
    expect(first()).not.toBe(drink.id);
    await view.rerender(sheet(true));
    await waitFor(() => expect(first()).toBe(drink.id));
    expect(mockList.maintainVisibleContentPosition).toEqual({ disabled: true });
    await waitFor(() => expect(client.isFetching()).toBe(0));
  } finally {
    await cleanup();
    client.clear();
  }
});
