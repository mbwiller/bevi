import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { AppState } from 'react-native';

import { api } from '@/api/client';
import { pushAvailable } from '../push/availability';
import { getPushPermission, showNearbyReminder } from '../push/push';
import {
  dayStamp,
  daytime,
  drinkSpots,
  inactiveSinceMidnight,
  NEARBY_METRES,
  regions,
  rounded,
  today,
  validPoint,
} from './rules';

export const TASK = 'bevi.nearby-drinks';
const OWNER = TASK + '.owner';
const QUIET_DAY = TASK + '.quiet-day';
const FIX_MAX_AGE = 60_000;
const REFRESH_INTERVAL = 15 * 60_000;

export type NearbyState = 'off' | 'on' | 'permission' | 'unavailable';
let generation = 0;
let lastRefresh = 0;
let checking = false;

async function allowed(ask = false) {
  if (!pushAvailable() || (await getPushPermission()) !== 'granted') return false;
  let foreground = await Location.getForegroundPermissionsAsync();
  if (ask && foreground.status === 'undetermined') foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted || foreground.ios?.accuracy === 'reduced') return false;
  let background = await Location.getBackgroundPermissionsAsync();
  if (ask && !background.granted && background.canAskAgain) background = await Location.requestBackgroundPermissionsAsync();
  return background.granted && (await Location.hasServicesEnabledAsync());
}

/** No prompts here, no old fallback fix, and never a continuous location subscription. */
async function freshFix() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 7000);
      }),
    ]);
    if (!fix || !(Math.abs(Date.now() - fix.timestamp) <= FIX_MAX_AGE)) return null;
    const { latitude: lat, longitude: lng, accuracy, speed } = fix.coords;
    const here = { lat, lng };
    if (!validPoint(here) || accuracy === null || !(accuracy >= 0 && accuracy <= 100)) return null;
    return { here, timestamp: fix.timestamp, movingFast: (speed ?? 0) > 5 };
  } finally {
    clearTimeout(timer);
  }
}

async function directory(current: () => boolean) {
  const fix = await freshFix();
  if (!fix || !current()) return null;
  const matches = await api.venues.search({ query: '', near: rounded(fix.here), limit: 20 });
  return { ...fix, spots: drinkSpots(fix.here, matches) };
}

/** Even a forged deep link cannot ask for permission or locate an opted-out account. */
export async function reminderPosition() {
  const version = generation;
  try {
    const owner = await AsyncStorage.getItem(OWNER);
    if (!owner || !(await allowed()) || (await api.getSession())?.userId !== owner) return null;
    if ((await api.notifications.getSettings()).paused || version !== generation) return null;
    const fix = await freshFix();
    return fix && (await stillEnabled(owner, version)) ? fix.here : null;
  } catch {
    return null;
  }
}

async function stopMonitoring() {
  lastRefresh = 0;
  if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
}

async function stillEnabled(owner: string, version: number) {
  return (await AsyncStorage.getItem(OWNER)) === owner && generation === version;
}

async function monitor(result: NonNullable<Awaited<ReturnType<typeof directory>>>, version: number) {
  if (generation !== version) return;
  await Location.startGeofencingAsync(TASK, regions(result.here, result.spots));
  if (generation !== version) return stopMonitoring();
  lastRefresh = Date.now();
}

export async function nearbyState(userId: string): Promise<NearbyState> {
  try {
    if ((await AsyncStorage.getItem(OWNER)) !== userId) return 'off';
    return (await allowed()) ? 'on' : 'permission';
  } catch {
    return 'unavailable';
  }
}

/** Called only by the explicit switch, after the phone already allows notifications. */
export async function enableNearby(userId: string): Promise<NearbyState> {
  const version = ++generation;
  try {
    if (!(await allowed(true))) return 'permission';
    if ((await api.getSession())?.userId !== userId || (await api.notifications.getSettings()).paused) return 'off';
    if (generation !== version) return 'off';
    const result = await directory(() => generation === version);
    if (!result || (await api.getSession())?.userId !== userId || generation !== version) return 'unavailable';
    await monitor(result, version);
    if (generation !== version) return 'off';
    await AsyncStorage.setItem(OWNER, userId);
    return 'on';
  } catch {
    if (generation === version) await disableNearby();
    return 'unavailable';
  }
}

export async function disableNearby(): Promise<NearbyState> {
  generation++;
  try {
    await AsyncStorage.removeItem(OWNER);
    await stopMonitoring();
    return 'off';
  } catch {
    await stopMonitoring().catch(() => undefined);
    return 'unavailable';
  }
}

/** Invalidate in-flight work even if sign-out lands in the middle of a permission prompt. */
export async function nearbySession(userId?: string) {
  if (!pushAvailable()) return;
  if (!userId) generation++;
  const owner = await AsyncStorage.getItem(OWNER).catch(() => null);
  if (owner && owner !== userId) await disableNearby();
}

/** Refresh on foreground and when Pause all changes. Keep consent separate from Pause all. */
export async function refreshNearby(paused?: boolean) {
  if (!pushAvailable()) return;
  if (paused) generation++;
  const version = generation;
  try {
    const owner = await AsyncStorage.getItem(OWNER);
    if (!owner || version !== generation) return;
    if (paused || !(await allowed())) return await stopMonitoring();
    if (paused === undefined && Date.now() - lastRefresh < REFRESH_INTERVAL) return;
    if ((await api.getSession())?.userId !== owner) return;
    if ((await api.notifications.getSettings()).paused) return await stopMonitoring();
    if (!(await stillEnabled(owner, version))) return;
    const result = await directory(() => generation === version);
    if (result && (await stillEnabled(owner, version))) await monitor(result, version);
  } catch {
    // Temporary failure. Retry on the next foreground, never prompt here.
  }
}

/** One anonymous day stamp on this phone. A successful log still counts if later deleted. */
export async function quietNearbyToday() {
  if (!pushAvailable()) return;
  try {
    if (await AsyncStorage.getItem(OWNER)) await AsyncStorage.setItem(QUIET_DAY, dayStamp(new Date()));
  } catch {
    // The background check also reads the latest activity from Bevi.
  }
}

async function inactive(owner: string, day: number) {
  // The user's post history includes tastings. Rankings cover a deleted post
  // whose ranking remains. Use creation time, never a score re-spacing date.
  const [posts, rankings] = await Promise.all([
    api.feed.listUser(owner, { limit: 1 }),
    api.rankings.listMine({ sort: 'recent', page: { limit: 1 } }),
  ]);
  return inactiveSinceMidnight(posts.items[0], day) && inactiveSinceMidnight(rankings.items[0], day);
}

/** Several overlapping regions can enter together. Only one check can reserve today's alert. */
export async function onNearbyRegion(leftArea: boolean) {
  if (checking || !pushAvailable() || AppState.currentState === 'active') return;
  const version = generation;
  const now = new Date();
  if (!daytime(now)) return;
  const day = today(now);
  const stamp = dayStamp(now);
  checking = true;
  try {
    const owner = await AsyncStorage.getItem(OWNER);
    if (!owner || (await AsyncStorage.getItem(QUIET_DAY)) === stamp || !(await allowed())) return;
    if ((await api.getSession())?.userId !== owner || (await api.notifications.getSettings()).paused) return;
    if (!(await inactive(owner, day)) || !(await stillEnabled(owner, version))) return;
    const result = await directory(() => generation === version);
    if (!result || !(await stillEnabled(owner, version))) return;
    if (leftArea) await monitor(result, version);
    const nearby = result.spots.filter((spot) => spot.metres <= NEARBY_METRES);
    if (!nearby.length || result.movingFast) return;
    if ((await api.getSession())?.userId !== owner || !(await allowed()) || !(await stillEnabled(owner, version))) return;
    if ((await AsyncStorage.getItem(QUIET_DAY)) === stamp || AppState.currentState !== 'background') return;
    const end = new Date();
    if (!daytime(end) || today(end) !== day || end.getTime() - result.timestamp > FIX_MAX_AGE) return;
    // Reserve before delivery. A failed storage write must never allow repeated alerts.
    await AsyncStorage.setItem(QUIET_DAY, stamp);
    if (version === generation && AppState.currentState === 'background') await showNearbyReminder(nearby.length > 1);
  } catch {
    // No alert on missing permissions, offline, unverifiable activity or failed storage.
  } finally {
    checking = false;
  }
}
