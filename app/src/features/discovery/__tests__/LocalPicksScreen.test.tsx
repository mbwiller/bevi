import type { LocalPick, RecommendationsResult } from '@bevi/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, configure, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { controls } from '@/testing/fakeApi';
import * as position from '@/features/places/position';
import { LocalPicksScreen } from '../LocalPicksScreen';
import { LocalPicksButton } from '../LocalPicksButton';
import { lateInDay, localRows, menuLine } from '../local';

const mockPush = jest.fn();
const mockRouter = { push: mockPush, canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useIsFocused: () => true }));
configure({ asyncUtilTimeout: 5000 });
const fix = { lat: 40.7738912, lng: -73.959868 };
const rounded = { lat: 40.774, lng: -73.96 };
let client: QueryClient;
let drink: LocalPick;
let location: jest.SpyInstance;
let nearby: jest.SpyInstance;

beforeEach(async () => {
  mockPush.mockClear();
  controls.resetToFixtures();
  controls.setLatency(0);
  controls.signInAs('tester');
  controls.emptyUser();
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  drink = (await api.discovery!.nearby(fix, [])).find((row) => row.venue.id === 'venue-2')!;
  location = jest.spyOn(position, 'currentPosition').mockResolvedValue({ kind: 'ok', position: fix });
  nearby = jest.spyOn(api.discovery!, 'nearby').mockResolvedValue([drink]);
});
afterEach(() => {
  client.clear();
  jest.restoreAllMocks();
});

async function open() {
  await render(
    <QueryClientProvider client={client}>
      <LocalPicksScreen />
    </QueryClientProvider>,
  );
}
async function locate() {
  await fireEvent.press(await screen.findByText('Use my location'));
}

it('requests once on a tap, rounds the point, keeps it out of query keys and links to the exact destination', async () => {
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await open();
  await screen.findByText('What should I drink?');
  expect(location).not.toHaveBeenCalled();
  expect(nearby).not.toHaveBeenCalled();
  await locate();
  await screen.findByText('Lexington Deli');
  expect(nearby).toHaveBeenCalledWith(rounded, [], expect.anything());
  expect(location).toHaveBeenCalledTimes(1);
  const keys = client
    .getQueryCache()
    .getAll()
    .map((q) => q.queryKey);
  expect(JSON.stringify(keys)).not.toMatch(/40\.77|-73\.9/);
  expect(screen.getByText(/Hours unknown/)).toBeTruthy();
  expect(screen.getByText('Branch menu · Date unknown')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Directions to Lexington Deli'));
  expect(link).toHaveBeenCalledWith('https://www.google.com/maps/dir/?api=1&destination=40.7738%2C-73.9598');
  await fireEvent.press(screen.getByLabelText('Details for Lexington Deli'));
  await screen.findByLabelText('Directions in Google Maps');
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(location).toHaveBeenCalledTimes(1);
});

it('loads a menu during a slow prediction and matches a late score without sending the location again', async () => {
  let finish!: (v: RecommendationsResult) => void;
  const pending = new Promise<RecommendationsResult>((resolve) => {
    finish = resolve;
  });
  jest.spyOn(api.recs, 'getRecommendations').mockReturnValue(pending);
  await open();
  await locate();
  await screen.findByText('Lexington Deli');
  expect(nearby).toHaveBeenCalledTimes(1);
  expect(nearby).toHaveBeenCalledWith(rounded, [], expect.anything());
  expect(screen.queryByLabelText('Predicted score 8.5')).toBeNull();
  await act(async () =>
    finish({
      generatedAt: '2026-12-18',
      basedOnCount: 12,
      rankingVersion: 'test',
      items: [
        {
          bev: drink.bev,
          reason: 'SIMILAR',
          isExploration: false,
          generatedAt: '2026-12-18',
          predictedScore: 8.5,
          confidence: 0.8,
        },
      ],
    }),
  );
  await screen.findByLabelText('Predicted score 8.5');
  expect(nearby).toHaveBeenCalledTimes(1);
  expect(location).toHaveBeenCalledTimes(1);
});

it('a refreshed listing cannot reopen an earlier selection', async () => {
  await open();
  await locate();
  await fireEvent.press(await screen.findByLabelText('Details for Lexington Deli'));
  await screen.findByLabelText('Directions in Google Maps');
  await waitFor(() => expect(client.isFetching()).toBe(0));
  nearby.mockResolvedValueOnce([]);
  await act(async () => {
    await client.invalidateQueries({ queryKey: keys.venues.highlightsAll });
  });
  await screen.findByText('No matching menus here');
  await waitFor(() => expect(screen.queryByLabelText('Directions in Google Maps')).toBeNull());
  await act(async () => {
    await client.invalidateQueries({ queryKey: keys.venues.highlightsAll });
  });
  await screen.findByLabelText('Details for Lexington Deli');
  expect(screen.queryByLabelText('Directions in Google Maps')).toBeNull();
});

it('denial still allows a place-based search and never sends the device position', async () => {
  location.mockResolvedValue({ kind: 'denied' });
  await open();
  await locate();
  await screen.findByText(/Location is off/);
  expect(nearby).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByPlaceholderText('Search a place or address'), 'Yorkville Coffee');
  await fireEvent.press(await screen.findByText('Yorkville Coffee Works'));
  await screen.findByText('Near Yorkville Coffee Works');
  await screen.findByLabelText('Directions to Lexington Deli');
  await waitFor(() =>
    expect(nearby).toHaveBeenCalledWith({ lat: 40.776, lng: -73.949 }, [], expect.anything()),
  );
  expect(location).toHaveBeenCalledTimes(1);
});

it('a late location cannot replace a selected place', async () => {
  let finish!: (v: position.PositionResult) => void;
  location.mockReturnValue(
    new Promise<position.PositionResult>((resolve) => {
      finish = resolve;
    }),
  );
  await open();
  await locate();
  await fireEvent.changeText(screen.getByPlaceholderText('Search a place or address'), 'Lexington');
  await fireEvent.press(await screen.findByText('Lexington Deli'));
  await screen.findByText('Near Lexington Deli');
  await screen.findByLabelText('Directions to Lexington Deli');
  await act(async () => finish({ kind: 'ok', position: fix }));
  expect(screen.queryByText('Near your location')).toBeNull();
  expect(screen.getByText('Near Lexington Deli')).toBeTruthy();
  expect(nearby).toHaveBeenCalledTimes(1);
});

it('does not prompt when rollout is off, even on a direct link', async () => {
  controls.setAppConfig({ localPicksEnabled: false });
  await render(
    <QueryClientProvider client={client}>
      <LocalPicksButton />
      <LocalPicksScreen />
    </QueryClientProvider>,
  );
  await screen.findByText('Nearby drinks aren’t available yet');
  expect(screen.queryByText('Find a drink nearby')).toBeNull();
  expect(location).not.toHaveBeenCalled();
  expect(nearby).not.toHaveBeenCalled();
});

it('keeps branch listings usable without predictions, handles link failure and filters by favorites', async () => {
  const saved = { ...drink, saved: true, friendLoves: 2, caffeine: 0, source: 'chain' };
  nearby.mockResolvedValue([saved]);
  jest.spyOn(api.recs, 'getRecommendations').mockRejectedValue(new Error('offline'));
  jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('unavailable'));
  await open();
  await locate();
  await screen.findByText(/2 friends loved it here/);
  expect(screen.getByText('Chain listing · Check this branch')).toBeTruthy();
  await fireEvent.press(screen.getByText('Friends loved'));
  await fireEvent.press(screen.getByText('Directions'));
  await screen.findByText(/Couldn’t open directions/);
  await fireEvent.press(screen.getByText('Change area'));
  await screen.findByText('Use my location');
  expect(screen.queryByText('Lexington Deli')).toBeNull();
});

it('can recover from an empty area and an empty filter without another permission request', async () => {
  nearby.mockResolvedValueOnce([]);
  await open();
  await locate();
  await fireEvent.press(await screen.findByText('Choose another place'));
  await locate();
  await screen.findByText('Lexington Deli');
  await fireEvent.press(screen.getByText('Friends loved'));
  await fireEvent.press(await screen.findByText('Show all drinks'));
  expect(screen.getByText('Lexington Deli')).toBeTruthy();
  expect(location).toHaveBeenCalledTimes(2);
});

it('keeps advice tied to the exact drink and original impression, with the age and radius gates intact', () => {
  const second = {
    ...drink,
    bevId: 'caffeinated',
    bev: { ...drink.bev, id: 'caffeinated' },
    caffeine: 2 as const,
  };
  const free = { ...drink, caffeine: 0 as const };
  const gated = { ...drink, bevId: 'beer', bev: { ...drink.bev, id: 'beer', categoryId: 'beer' as const } };
  const recs: RecommendationsResult = {
    generatedAt: '2026-12-18',
    basedOnCount: 12,
    rankingVersion: 'test',
    requestId: 'one',
    items: [gated, second].map((row) => ({
      bev: row.bev,
      reason: 'SIMILAR',
      isExploration: false,
      generatedAt: '2026-12-18',
      predictedScore: 6,
      confidence: 0.6,
    })),
  };
  const items = [gated, second, free, free];
  const daytime = localRows(items, recs, false, 'all', 10);
  expect(daytime).toHaveLength(2);
  expect(daytime[0]!.view).toEqual({ requestId: 'one', bevId: 'caffeinated', position: 1 });
  expect(daytime[1]!.prediction).toBeUndefined();
  expect(localRows(items, recs, false, 'all', 18)[0]!.item.id).toBe(free.bevId);
  expect(localRows([{ ...second, saved: true }, free], recs, false, 'all', 19)[0]!.saved).toBe(true);
  expect(localRows([second, { ...free, caffeine: null }], undefined, false, 'noCaffeine', 19)).toHaveLength(
    0,
  );
  expect(localRows([{ ...free, distanceMeters: 2001 }], undefined, true, 'all', 19)).toHaveLength(0);
  expect(
    localRows([{ ...free, venue: { ...free.venue, placeType: 'liquor' } }], undefined, false, 'all', 19),
  ).toHaveLength(0);
  expect(localRows(items, recs, false, 'saved', 19)).toHaveLength(0);
  expect(lateInDay(4)).toBe(true);
  expect(lateInDay(5)).toBe(false);
});

it('never upgrades an inferred, future or stale menu confirmation', () => {
  const now = Date.parse('2026-12-01T12:00Z');
  const line = (days: number) =>
    menuLine({ ...drink, verifiedAt: new Date(now - days * 86400000).toISOString() }, now);
  expect(line(-1)).toContain('Date unknown');
  expect(line(1)).toContain('1 day ago');
  expect(line(90)).toContain('90 days ago');
  expect(line(91)).toContain('Needs a recheck');
  expect(menuLine({ ...drink, source: 'chain', verifiedAt: new Date(now).toISOString() }, now)).toContain(
    'Check this branch',
  );
});
