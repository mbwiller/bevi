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
  refreshSavedNearby,
  reminderPosition,
  savedReminder,
  TASK,
} from '../reminders';
import { AREA, SPOT, daytime, dayStamp, regions, today, drinkSpots, savedSpots } from '../rules';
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
  jest.setSystemTime(new Date(2026, 11, 17, 12));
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

async function nearbyMenu() {
  const { venue, bevs } = await api.venues.get('venue-1');
  const { id: bevId, name, brand } = bevs[0]!;
  return { venue, saved: [{ bevId, name, brand }], savedCount: 1, distanceMeters: 0 };
}

it('preserves the old switch without inferring saved consent or accepting damaged storage', async () => {
  const lookup = jest.spyOn(api.venues, 'nearbySaved');
  await AsyncStorage.setItem(TASK + '.owner', id);
  expect(await nearbyState(id)).toBe('on');
  expect(await nearbyState(id, 'saved')).toBe('off');
  expect(await savedReminder(id)).toBeNull();
  await refreshSavedNearby();
  expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  await enter();
  expect(lookup).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      content: expect.objectContaining({ data: { url: '/map?nearby=1' } }),
    }),
  );
  for (const raw of [
    '{',
    JSON.stringify({ v: 2, owner: id, generic: true, saved: true }),
    JSON.stringify({ v: 1, owner: id, generic: false, saved: 'true' }),
  ]) {
    await AsyncStorage.setItem(TASK + '.owner', raw);
    expect(await nearbyState(id, 'saved')).toBe('off');
    expect(await nearbyState(id)).toBe('off');
    expect(await savedReminder(id)).toBeNull();
  }
});

it('can use saved menus alone, with a rounded center and a generic lock screen', async () => {
  const match = await nearbyMenu();
  const lookup = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([match]);
  const search = jest.spyOn(api.venues, 'search');
  expect(await enableNearby(id, 'saved')).toBe('on');
  expect(await nearbyState(id)).toBe('off');
  expect(await nearbyState(id, 'saved')).toBe('on');
  expect(await reminderPosition()).toBeNull();
  expect(lookup).toHaveBeenCalledWith({ lat: 40.776, lng: -73.95 }, { forMonitoring: true });
  expect(loc.startGeofencingAsync.mock.calls[0]![1]![1]!.identifier).toBe(SPOT + 'venue-1');
  await Promise.all([enter(), enter()]);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith({
    trigger: null,
    content: {
      title: 'Feeling thirsty?',
      body: expect.stringMatching(/Want to Try/),
      data: { url: '/map?nearby=saved' },
      sound: false,
    },
  });
  const note = JSON.stringify(jest.mocked(Notifications.scheduleNotificationAsync).mock.calls);
  const local = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
  for (const secret of [
    here.lat.toString(),
    here.lng.toString(),
    match.venue.name,
    match.venue.id,
    match.saved[0]!.bevId,
    match.saved[0]!.name,
  ]) {
    expect(note).not.toContain(secret);
    expect(local).not.toContain(secret);
  }
  expect(note).not.toContain(id);
  expect((await savedReminder(id))?.matches).toHaveLength(1);
  lookup.mockResolvedValue([]);
  expect((await savedReminder(id))?.matches).toEqual([]);
  expect(search).not.toHaveBeenCalled();
});

it('recomputes eligibility at exact phone distance without trusting the server distance or malformed menus', async () => {
  const row = await nearbyMenu();
  const point = (metres: number) => ({ ...row, venue: { ...row.venue, lng: here.lng, lat: here.lat + metres / 111195 } });
  const matches = savedSpots(
    here,
    [
      point(301),
      point(299),
      point(2500),
      { ...row, savedCount: 0 },
      { ...row, saved: [] },
      { ...row, venue: { ...row.venue, placeType: 'bar' } },
      { ...row, venue: { ...row.venue, lat: NaN } },
    ],
    300,
  );
  expect(matches).toHaveLength(1);
  expect(matches[0]!.distanceMeters).toBeCloseTo(299, 1);
});

it('gives the saved menu a region and one shared alert ahead of closer generic spots, then turns off just that switch', async () => {
  const row = await nearbyMenu();
  const preferred = { ...row, venue: { ...row.venue, id: 'saved-branch', lat: here.lat + 0.0019 } };
  const saved = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([preferred]);
  expect(await enableNearby(id)).toBe('on');
  expect(await enableNearby(id, 'saved')).toBe('on');
  expect(loc.startGeofencingAsync.mock.calls.at(-1)![1]![1]!.identifier).toEqual(SPOT + 'saved-branch');
  await enter();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      content: expect.objectContaining({ data: { url: '/map?nearby=saved' } }),
    }),
  );
  saved.mockClear();
  expect(await disableNearby('saved', id)).toBe('off');
  expect(await nearbyState(id)).toBe('on');
  expect(await nearbyState(id, 'saved')).toBe('off');
  expect(await savedReminder(id)).toBeNull();
  await enter();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  jest.setSystemTime(new Date(2026, 11, 17, 12));
  await enter();
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
  expect(saved).not.toHaveBeenCalled();
});

it('keeps saved-only active after disabling general reminders, even if the first search was empty', async () => {
  const row = await nearbyMenu();
  const saved = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([]);
  await enableNearby(id, 'saved');
  await enableNearby(id);
  await disableNearby('generic', id);
  expect(await nearbyState(id, 'saved')).toBe('on');
  expect(await reminderPosition()).toBeNull();
  expect(loc.startGeofencingAsync.mock.calls.at(-1)![1]).toHaveLength(1);
  await enter();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  saved.mockResolvedValue([row]);
  await refreshSavedNearby();
  expect(loc.startGeofencingAsync.mock.calls.at(-1)![1]![1]!.identifier).toBe(SPOT + row.venue.id);
  saved.mockResolvedValue([]);
  await enter();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await disableNearby('saved', id);
  expect(await AsyncStorage.getItem(TASK + '.owner')).toBeNull();
  expect(loc.stopGeofencingAsync).toHaveBeenLastCalledWith(TASK);
});

it.each([
  'unsupported',
  'read failure',
  'session change',
  'opt out',
  'paused while looking up',
  'no saved drink',
  'logged while looking up',
])('never substitutes a generic alert for a saved-only subscription on %s', async (cause) => {
  const row = await nearbyMenu();
  const saved = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([row]);
  const generic = jest.spyOn(api.venues, 'search');
  await enableNearby(id, 'saved');
  saved.mockClear();
  if (cause === 'unsupported') controls.setAppConfig({ venueHighlightsEnabled: false });
  saved.mockImplementationOnce(async () => {
    if (cause === 'read failure') throw new Error('offline');
    if (cause === 'session change') controls.signInAs(FRIEND.handle);
    if (cause === 'opt out') await disableNearby('saved', id);
    if (cause === 'paused while looking up')
      await api.notifications.updateSettings({ ...(await api.notifications.getSettings()), paused: true });
    if (cause === 'logged while looking up') await quietNearbyToday();
    return cause === 'no saved drink' ? [] : [row];
  });
  await enter();
  if (cause === 'unsupported') {
    expect(saved).not.toHaveBeenCalled();
    expect(loc.getCurrentPositionAsync).toHaveBeenCalledTimes(1);
  }
  expect(generic).not.toHaveBeenCalled();
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('fails closed before requesting location on an unsupported backend and keeps the existing preference on failure', async () => {
  controls.setAppConfig({ venueHighlightsEnabled: false });
  expect(await enableNearby(id, 'saved')).toBe('unavailable');
  expect(loc.getForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  await enableNearby(id);
  controls.setAppConfig({ venueHighlightsEnabled: true });
  jest.spyOn(api.venues, 'nearbySaved').mockRejectedValueOnce(new Error('offline'));
  expect(await enableNearby(id, 'saved')).toBe('unavailable');
  expect(await nearbyState(id)).toBe('on');
  expect(await nearbyState(id, 'saved')).toBe('off');
});

it('signing out during permission setup cannot commit the late opt-in', async () => {
  loc.getBackgroundPermissionsAsync.mockResolvedValueOnce(ask);
  loc.requestBackgroundPermissionsAsync.mockImplementationOnce(async () => {
    await nearbySession();
    return grant;
  });
  expect(await enableNearby(id, 'saved')).toBe('off');
  expect(await nearbyState(id, 'saved')).toBe('off');
  expect(loc.startGeofencingAsync).not.toHaveBeenCalled();
});

it('rechecks account and permission on tap and discards a response after opt-out', async () => {
  const row = await nearbyMenu();
  const saved = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([row]);
  await enableNearby(id, 'saved');
  expect(await savedReminder(userIdFor(FRIEND.handle))).toBeNull();
  loc.getBackgroundPermissionsAsync.mockResolvedValueOnce(ask);
  expect(await savedReminder(id)).toBeNull();
  expect(loc.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  expect(saved).toHaveBeenCalledTimes(1);
  saved.mockImplementationOnce(async () => {
    await disableNearby();
    return [row];
  });
  expect(await savedReminder(id)).toBeNull();
});

it('requires confirmed Precise Location before registering or looking up saved menus', async () => {
  const lookup = jest.spyOn(api.venues, 'nearbySaved');
  for (const ios of [undefined, { scope: 'always' as const, accuracy: 'reduced' as const }]) {
    loc.getForegroundPermissionsAsync.mockResolvedValue({ ...grant, ios });
    expect(await enableNearby(id, 'saved')).toBe('permission');
  }
  expect(loc.getCurrentPositionAsync).not.toHaveBeenCalled();
  expect(loc.startGeofencingAsync).not.toHaveBeenCalled();
  expect(lookup).not.toHaveBeenCalled();
});

it.each(['delay', 'permission change', 'pause'])('does not rearm saved regions after a mid-lookup %s', async (change) => {
  const row = await nearbyMenu();
  const lookup = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([row]);
  await enableNearby(id, 'saved');
  expect(loc.startGeofencingAsync).toHaveBeenCalledTimes(1);
  lookup.mockImplementationOnce(async () => {
    if (change === 'delay') jest.setSystemTime(Date.now() + 61_000);
    if (change === 'permission change') loc.getBackgroundPermissionsAsync.mockResolvedValue(ask);
    if (change === 'pause')
      await api.notifications.updateSettings({ ...(await api.notifications.getSettings()), paused: true });
    return [row];
  });
  await event(AREA, 2);
  expect(lookup).toHaveBeenCalledTimes(2);
  expect(loc.startGeofencingAsync).toHaveBeenCalledTimes(1);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('rejects a slow saved menu response on setup and on tap when the fix has expired', async () => {
  const row = await nearbyMenu();
  const slow = async () => {
    jest.setSystemTime(Date.now() + 61_000);
    return [row];
  };
  const lookup = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([row]).mockImplementationOnce(slow);
  expect(await enableNearby(id, 'saved')).toBe('unavailable');
  expect(loc.startGeofencingAsync).not.toHaveBeenCalled();
  expect(await nearbyState(id, 'saved')).toBe('off');
  expect(await enableNearby(id, 'saved')).toBe('on');
  lookup.mockImplementationOnce(slow);
  expect(await savedReminder(id)).toBeNull();
});

it('arms a closed café, checks again on arrival and delivers only when the menu is available', async () => {
  const row = await nearbyMenu();
  const closed = { ...row, venue: { ...row.venue, hoursKnown: true, hoursOsm: 'Mo-Su 00:00-01:00' } };
  const open = { ...row, venue: { ...row.venue, hoursKnown: true, hoursOsm: 'Mo-Su 00:00-24:00' } };
  const lookup = jest.spyOn(api.venues, 'nearbySaved').mockResolvedValue([closed]);
  const near = { lat: 40.776, lng: -73.95 };
  expect(await enableNearby(id, 'saved')).toBe('on');
  expect(lookup).toHaveBeenLastCalledWith(near, { forMonitoring: true });
  expect(loc.startGeofencingAsync.mock.calls.at(-1)![1]![1]!.identifier).toBe(SPOT + row.venue.id);
  await event(AREA, 2);
  expect(lookup).toHaveBeenLastCalledWith(near, { forMonitoring: true });
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await enter();
  expect(lookup).toHaveBeenLastCalledWith(near);
  expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect((await savedReminder(id))?.matches).toHaveLength(0);
  lookup.mockResolvedValue([open]);
  await enter();
  expect(lookup).toHaveBeenLastCalledWith(near);
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect((await savedReminder(id))?.matches).toHaveLength(1);
  expect(lookup).toHaveBeenLastCalledWith(near);
});
