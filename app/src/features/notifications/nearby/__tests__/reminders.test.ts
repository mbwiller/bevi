import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';
import type { FeedItem, RankedBev } from '@bevi/shared';

import { api } from '@/api/client';
import { controls, ME, FRIEND, userIdFor } from '@/testing/fakeApi';
import { fakePhone } from '@/testing/push';
import {
  disableNearby,
  enableNearby,
  nearbySession,
  nearbyState,
  quietNearbyToday,
  refreshNearby,
  reminderPosition,
  TASK,
} from '../reminders';
import { AREA, SPOT, daytime, dayStamp, regions, today, drinkSpots } from '../rules';
import '../task';

jest.mock('../../push/availability', () => ({ pushAvailable: () => true }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  GeofencingEventType: { Enter: 1, Exit: 2 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getBackgroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  startGeofencingAsync: jest.fn(),
  hasStartedGeofencingAsync: jest.fn(),
  stopGeofencingAsync: jest.fn(),
}));

const [taskName, execute] = jest.mocked(TaskManager.defineTask).mock.calls[0]!;
const enter = () => event(SPOT + 'venue-1', 1);
async function event(identifier: string, eventType: number, appState: 'active' | 'background' = 'background') {
  await execute({
    data: { eventType, region: { identifier } },
    error: null,
    executionInfo: { eventId: '1', taskName, appState },
  });
}

const id = userIdFor(ME.handle);
const loc = jest.mocked(Location);
const here = { lat: 40.77622, lng: -73.94954 };
const noon = new Date(2026, 11, 16, 12);
const before = new Date(today(noon) - 1).toISOString();
const fix = (extra = {}, age = 0) =>
  ({
    coords: { latitude: here.lat, longitude: here.lng, accuracy: 12, speed: 1, ...extra },
    timestamp: Date.now() - age,
  }) as Location.LocationObject;
const grant = {
  status: 'granted',
  granted: true,
  canAskAgain: true,
  ios: { accuracy: 'full' },
} as Location.LocationPermissionResponse;
const ask = { status: 'undetermined', granted: false, canAskAgain: true } as Location.LocationPermissionResponse;
const previous = AppState.currentState;

beforeEach(async () => {
  jest.useFakeTimers({ now: noon, doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'queueMicrotask'] });
  jest.clearAllMocks();
  AppState.currentState = 'background';
  controls.setLatency(0);
  controls.resetToFixtures();
  controls.signInAs(ME.handle);
  await AsyncStorage.clear();
  fakePhone({ permission: 'granted' });
  jest.spyOn(Notifications, 'scheduleNotificationAsync');
  jest.spyOn(api.feed, 'listUser').mockResolvedValue({ items: [{ createdAt: before } as FeedItem], nextCursor: null });
  jest.spyOn(api.rankings, 'listMine').mockResolvedValue({ items: [{ createdAt: before } as RankedBev], nextCursor: null });
  loc.getForegroundPermissionsAsync.mockResolvedValue(grant);
  loc.getBackgroundPermissionsAsync.mockResolvedValue(grant);
  loc.hasServicesEnabledAsync.mockResolvedValue(true);
  loc.getCurrentPositionAsync.mockImplementation(async () => fix());
  loc.hasStartedGeofencingAsync.mockResolvedValue(true);
});
afterEach(() => {
  AppState.currentState = previous;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('defines a background task, but does no location work without separate consent', async () => {
  expect(taskName).toBe(TASK);
  expect(await nearbyState(id)).toBe('off');
  await refreshNearby();
  await enter();
  expect(await reminderPosition()).toBeNull();
  expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(loc.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('asks incrementally, fails closed on denial and never prompts from the background', async () => {
  loc.getForegroundPermissionsAsync.mockResolvedValue(ask);
  loc.requestForegroundPermissionsAsync.mockResolvedValue(grant);
  loc.getBackgroundPermissionsAsync.mockResolvedValue(ask);
  loc.requestBackgroundPermissionsAsync.mockResolvedValue(ask);
  expect(await enableNearby(id)).toBe('permission');
  await enter();
  expect(loc.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(loc.requestBackgroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(loc.startGeofencingAsync).not.toHaveBeenCalled();
  expect(await nearbyState(id)).toBe('off');
});

it('uses the real directory and rounds before search, with no raw fix in device preferences', async () => {
  const search = jest.spyOn(api.venues, 'search');
  expect(await enableNearby(id)).toBe('on');
  expect(search).toHaveBeenCalledWith({ query: '', near: { lat: 40.776, lng: -73.95 }, limit: 20 });
  const [name, watched = []] = loc.startGeofencingAsync.mock.calls[0]!;
  expect(name).toBe(TASK);
  expect(watched[0]).toMatchObject({ identifier: AREA, latitude: 40.78, longitude: -73.95, notifyOnExit: true });
  expect(watched[1]).toMatchObject({ identifier: SPOT + 'venue-1', notifyOnExit: false });
  expect(JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))).not.toContain('40.776');
  expect(await reminderPosition()).toEqual(here);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('reserves one of the 20 regions for changing area, groups neighbours and excludes alcohol and distant or invalid places', async () => {
  const [cafe] = await api.venues.search({ query: '', near: here });
  const point = cafe!.venue;
  const rows = Array.from({ length: 30 }, (_, i) => ({
    ...cafe!,
    venue: { ...point, id: String(i), lat: point.lat + 0.002 * (i % 6), lng: point.lng + 0.002 * Math.floor(i / 6) },
  }));
  const spots = drinkSpots(here, [
    ...rows,
    rows[0]!,
    ...(['liquor', 'bar', 'other'] as const).map((placeType) => ({ ...cafe!, venue: { ...point, placeType } })),
    { ...cafe!, venue: { ...point, lat: NaN } },
    { ...cafe!, venue: { ...point, lat: 41 } },
  ]);
  expect(spots).toHaveLength(31);
  const watched = regions(here, spots);
  expect(watched).toHaveLength(20);
  expect(new Set(watched.map((r) => r.identifier)).size).toBe(20);
});

it('ignores startup, the wrong direction and unknown regions, and rearms on a neighbourhood exit', async () => {
  await enableNearby(id);
  await event(SPOT + 'venue-1', 1, 'active');
  await event(SPOT + 'venue-1', 2);
  await event(AREA, 1);
  await event('unrelated', 1);
  expect(api.feed.listUser).not.toHaveBeenCalled();
  await event(AREA, 2);
  expect(loc.startGeofencingAsync).toHaveBeenCalledTimes(2);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
});

it('delivers once across overlapping entries and toggle cycles, then allows the next local day', async () => {
  await enableNearby(id);
  await Promise.all([enter(), enter(), enter()]);
  await disableNearby();
  await enableNearby(id);
  await enter();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
    trigger: null,
    content: {
      title: 'Feeling thirsty?',
      body: expect.stringContaining('near you'),
      data: { url: '/map?nearby=1' },
      sound: false,
    },
  });
  jest.setSystemTime(new Date(2026, 11, 17, 10));
  await enter();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
});

it('checks local wall time from 10 am up to 7 pm', async () => {
  expect(dayStamp(new Date(2026, 11, 16, 23, 59))).toBe('2026-12-16');
  expect(dayStamp(new Date(2026, 11, 17))).toBe('2026-12-17');
  expect(daytime(new Date(2026, 11, 16, 9, 59))).toBe(false);
  expect(daytime(new Date(2026, 11, 16, 10))).toBe(true);
  expect(daytime(new Date(2026, 11, 16, 18, 59))).toBe(true);
  await enableNearby(id);
  jest.setSystemTime(new Date(2026, 11, 16, 19));
  await enter();
  expect(api.feed.listUser).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it.each([
  'ranking',
  'tasting',
  'local log',
  'unreadable activity',
  'invalid date',
  'pause',
  'revoked notifications',
  'revoked location',
  'account switch',
])('stays quiet before a location lookup for %s', async (cause) => {
  await enableNearby(id);
  const createdAt = new Date(today(noon)).toISOString();
  if (cause === 'ranking')
    jest.mocked(api.rankings.listMine).mockResolvedValue({ items: [{ createdAt } as RankedBev], nextCursor: null });
  if (cause === 'tasting')
    jest.mocked(api.feed.listUser).mockResolvedValue({
      items: [{ createdAt, tasting: { kind: 'occasion', occurredAt: before } } as FeedItem],
      nextCursor: null,
    });
  if (cause === 'local log') await quietNearbyToday();
  if (cause === 'unreadable activity') jest.mocked(api.feed.listUser).mockRejectedValue(new Error('offline'));
  if (cause === 'invalid date')
    jest.mocked(api.feed.listUser).mockResolvedValue({ items: [{ createdAt: 'bad' } as FeedItem], nextCursor: null });
  if (cause === 'pause')
    await api.notifications.updateSettings({ ...(await api.notifications.getSettings()), paused: true });
  if (cause === 'revoked notifications') fakePhone({ permission: 'denied' });
  if (cause === 'revoked location') loc.getBackgroundPermissionsAsync.mockResolvedValue(ask);
  if (cause === 'account switch') controls.signInAs(FRIEND.handle);
  await enter();
  expect(loc.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it.each(['bad accuracy', 'fast travel', 'no venues', 'stale fix', 'lookup failure', 'reservation failure'])(
  'does not notify with %s',
  async (cause) => {
    await enableNearby(id);
    if (cause === 'bad accuracy') loc.getCurrentPositionAsync.mockResolvedValueOnce(fix({ accuracy: 2000 }));
    if (cause === 'fast travel') loc.getCurrentPositionAsync.mockResolvedValueOnce(fix({ speed: 10 }));
    if (cause === 'stale fix') loc.getCurrentPositionAsync.mockResolvedValueOnce(fix({}, 61000));
    if (cause === 'no venues') jest.spyOn(api.venues, 'search').mockResolvedValue([]);
    if (cause === 'lookup failure') jest.spyOn(api.venues, 'search').mockRejectedValue(new Error('offline'));
    if (cause === 'reservation failure') jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('no storage'));
    await enter();
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  },
);

it('cancels a check if the person opts out while the directory read is in flight', async () => {
  await enableNearby(id);
  const search = api.venues.search.bind(api.venues);
  jest.spyOn(api.venues, 'search').mockImplementationOnce(async (input) => {
    await disableNearby();
    return search(input);
  });
  await enter();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(loc.stopGeofencingAsync).toHaveBeenCalledWith(TASK);
});

it('stops while paused and forgets the opt-in on sign-out or account change', async () => {
  await enableNearby(id);
  await refreshNearby(true);
  expect(loc.stopGeofencingAsync).toHaveBeenCalledWith(TASK);
  await refreshNearby(false);
  expect(loc.startGeofencingAsync).toHaveBeenCalledTimes(2);
  await nearbySession(userIdFor(FRIEND.handle));
  expect(await nearbyState(id)).toBe('off');
  await enableNearby(id);
  await nearbySession();
  expect(await nearbyState(id)).toBe('off');
  expect(loc.stopGeofencingAsync).toHaveBeenCalledTimes(3);
});
