import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { AppState } from 'react-native';

import { api } from '@/api/client';
import { preferences, type NearbyMode, type NearbyPreferences } from './preferences';
import { pushAvailable } from '../push/availability';
import { getPushPermission, showNearbyReminder } from '../push/push';
import {
  availableForReminder,
  dayStamp,
  daytime,
  drinkSpots,
  inactiveSinceMidnight,
  NEARBY_METRES,
  regions,
  rounded,
  savedSpots,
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
let pendingOwner: string | undefined;
let refreshId = 0;
let writes = Promise.resolve();

// Serialize only device writes, never a permission prompt or network request.
// An opt-out can invalidate an in-flight lookup immediately.
function updateDevice<T>(operation: () => Promise<T>) {
  const result = writes.then(operation);
  writes = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function read() {
  return preferences(await AsyncStorage.getItem(OWNER));
}

async function sameAccount(owner: string) {
  return (await api.getSession())?.userId === owner;
}

async function stillEnabled(pref: NearbyPreferences, version: number) {
  const stored = await read();
  return (
    generation === version && stored?.owner === pref.owner && stored.generic === pref.generic && stored.saved === pref.saved
  );
}

async function supportsSaved() {
  return !!api.venues.nearbySaved && (await api.meta.getAppConfig()).venueHighlightsEnabled === true;
}

async function allowed(ask = false) {
  if (!pushAvailable() || (await getPushPermission()) !== 'granted') return false;
  let foreground = await Location.getForegroundPermissionsAsync();
  if (ask && foreground.status === 'undetermined') foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted || foreground.ios?.accuracy !== 'full') return false;
  let background = await Location.getBackgroundPermissionsAsync();
  if (ask && !background.granted && background.canAskAgain) background = await Location.requestBackgroundPermissionsAsync();
  return background.granted && (await Location.hasServicesEnabledAsync());
}

function recent(timestamp: number) {
  return Math.abs(Date.now() - timestamp) <= FIX_MAX_AGE;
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
    if (!fix || !recent(fix.timestamp)) return null;
    const { latitude: lat, longitude: lng, accuracy, speed } = fix.coords;
    const here = { lat, lng };
    if (!validPoint(here) || accuracy === null || !Number.isFinite(accuracy) || !(accuracy >= 0 && accuracy <= 100))
      return null;
    return { here, timestamp: fix.timestamp, movingFast: (speed ?? 0) > 5 };
  } finally {
    clearTimeout(timer);
  }
}

async function directory(
  pref: NearbyPreferences,
  current: () => boolean,
  options: { forMonitoring: boolean; savedReady?: boolean },
) {
  const savedEnabled = pref.saved && (options.savedReady || (await supportsSaved()));
  if ((!pref.generic && !savedEnabled) || !current()) return null;
  const fix = await freshFix();
  if (!fix || !current() || !(await sameAccount(pref.owner)) || !(await allowed()) || !current()) return null;
  const near = rounded(fix.here);
  const [matches, saved] = await Promise.all([
    pref.generic ? api.venues.search({ query: '', near, limit: 20 }) : [],
    !savedEnabled
      ? []
      : options.forMonitoring
        ? api.venues.nearbySaved!(near, { forMonitoring: true })
        : api.venues.nearbySaved!(near),
  ]);
  // A slow directory response must not start monitoring after consent changes.
  // Check outside updateDevice so opting out never waits for a network read.
  if (!current() || !recent(fix.timestamp)) return null;
  if (
    options.forMonitoring &&
    (!(await sameAccount(pref.owner)) || !(await allowed()) || (await api.notifications.getSettings()).paused || !current())
  )
    return null;
  // Give the limited region slots to saved menus first. regions() groups
  // duplicate branches and adjacent places, including across the two lists.
  const preferred = savedSpots(fix.here, saved).map(({ venue, distanceMeters }) => ({
    venue,
    metres: distanceMeters,
    saved: true,
  }));
  const general = drinkSpots(fix.here, matches).map((spot) => ({ ...spot, saved: false }));
  return { ...fix, spots: [...preferred, ...general] };
}

/** A deep link can never ask for permission or substitute consent for the other kind. */
async function openReminder(mode: NearbyMode, owner?: string) {
  const version = generation;
  const pref = await read();
  if (!pref?.[mode] || (owner && pref.owner !== owner) || !(await allowed()) || !(await sameAccount(pref.owner)))
    return null;
  if ((await api.notifications.getSettings()).paused || (mode === 'saved' && !(await supportsSaved()))) return null;
  if (!(await stillEnabled(pref, version))) return null;
  const fix = await freshFix();
  if (!fix || !(await sameAccount(pref.owner)) || !(await allowed()) || !(await stillEnabled(pref, version))) return null;
  return recent(fix.timestamp) ? { here: fix.here, timestamp: fix.timestamp, pref, version } : null;
}

export async function reminderPosition() {
  try {
    return (await openReminder('generic'))?.here ?? null;
  } catch {
    return null;
  }
}

/** Re-read current matches on tap. Never trust an earlier notification, a
 * supplied venue ID, or the first page of a generic directory search. */
export async function savedReminder(owner: string) {
  const request = await openReminder('saved', owner);
  if (!request) return null;
  const { here, pref, version } = request;
  const rows = await api.venues.nearbySaved!(rounded(here));
  if (
    !(await sameAccount(owner)) ||
    !(await allowed()) ||
    (await api.notifications.getSettings()).paused ||
    !(await stillEnabled(pref, version)) ||
    !recent(request.timestamp)
  )
    return null;
  const now = new Date();
  return { here, matches: savedSpots(here, rows, NEARBY_METRES).filter(({ venue }) => availableForReminder(venue, now)) };
}

async function stopMonitoring() {
  lastRefresh = 0;
  if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
}

async function monitor(result: NonNullable<Awaited<ReturnType<typeof directory>>>, version: number) {
  if (generation !== version || !recent(result.timestamp)) return false;
  await Location.startGeofencingAsync(TASK, regions(result.here, result.spots));
  if (generation !== version) {
    await stopMonitoring();
    return false;
  }
  lastRefresh = Date.now();
  return true;
}

export async function nearbyState(userId: string, mode: NearbyMode = 'generic'): Promise<NearbyState> {
  try {
    const pref = await read();
    if (pref?.owner !== userId || !pref[mode]) return 'off';
    return (await allowed()) ? 'on' : 'permission';
  } catch {
    return 'unavailable';
  }
}

/** Called only by the explicit switch, after the phone already allows notifications. */
export async function enableNearby(userId: string, mode: NearbyMode = 'generic'): Promise<NearbyState> {
  const version = ++generation;
  pendingOwner = userId;
  const current = () => generation === version;
  try {
    const existing = await read();
    if (!(await sameAccount(userId)) || (await api.notifications.getSettings()).paused || !current()) return 'off';
    if (mode === 'saved' && !(await supportsSaved())) return 'unavailable';
    if (!current()) return 'off';
    if (!(await allowed(true))) return 'permission';
    if (!current() || !(await sameAccount(userId))) return 'off';
    const pref: NearbyPreferences = {
      owner: userId,
      generic: mode === 'generic' || (existing?.owner === userId && existing.generic),
      saved: mode === 'saved' || (existing?.owner === userId && existing.saved),
    };
    const result = await directory(pref, current, { forMonitoring: true, savedReady: mode === 'saved' });
    if (!result) return current() ? 'unavailable' : 'off';
    return await updateDevice(async (): Promise<NearbyState> => {
      if (!(await monitor(result, version))) return current() ? 'unavailable' : 'off';
      if (!current()) return 'off';
      try {
        await AsyncStorage.setItem(OWNER, JSON.stringify({ v: 1, ...pref }));
      } catch (error) {
        await stopMonitoring();
        throw error;
      }
      return current() ? 'on' : 'off';
    });
  } catch {
    // A failed second opt-in never revokes the other switch.
    lastRefresh = 0;
    return 'unavailable';
  } finally {
    if (current()) pendingOwner = undefined;
  }
}

export async function disableNearby(mode?: NearbyMode, owner?: string): Promise<NearbyState> {
  const version = ++generation;
  pendingOwner = undefined;
  try {
    const remaining = await updateDevice(async () => {
      const pref = mode ? await read() : null;
      if (owner && pref?.owner !== owner) return false;
      if (pref && mode) pref[mode] = false;
      const keep = pref?.generic || pref?.saved;
      try {
        if (keep) await AsyncStorage.setItem(OWNER, JSON.stringify({ v: 1, ...pref }));
        else await AsyncStorage.removeItem(OWNER);
      } finally {
        await stopMonitoring();
      }
      return keep;
    });
    if (remaining && generation === version) await refreshNearby(false);
    return 'off';
  } catch {
    return 'unavailable';
  }
}

/** Invalidate in-flight work even if sign-out lands in the middle of a permission prompt. */
export async function nearbySession(userId?: string) {
  if (!pushAvailable()) return;
  if (!userId || (pendingOwner && pendingOwner !== userId)) {
    await disableNearby();
    return;
  }
  const version = generation;
  const pref = await read().catch(() => null);
  if (pref && pref.owner !== userId && version === generation) await disableNearby();
}

/** Refresh on foreground, after a relevant save, and when Pause all changes.
 * Keep consent separate from Pause all. */
export async function refreshNearby(paused?: boolean) {
  return refreshRegions(paused, false);
}

export async function refreshSavedNearby() {
  return refreshRegions(undefined, true);
}

async function refreshRegions(paused: boolean | undefined, savedChanged: boolean) {
  if (!pushAvailable()) return;
  if (paused) {
    generation++;
    pendingOwner = undefined;
  }
  const version = generation;
  try {
    const pref = await read();
    if (!pref || version !== generation || (savedChanged && !pref.saved) || pendingOwner) return;
    if (paused || !(await allowed())) {
      return await updateDevice(async () => {
        if (version === generation) await stopMonitoring();
      });
    }
    if (paused === undefined && !savedChanged && Date.now() - lastRefresh < REFRESH_INTERVAL) return;
    if (!(await sameAccount(pref.owner)) || !(await stillEnabled(pref, version))) return;
    const attempt = ++refreshId;
    const current = () => version === generation && attempt === refreshId;
    const stopped = (await api.notifications.getSettings()).paused;
    if (!current()) return;
    const result = stopped ? null : await directory(pref, current, { forMonitoring: true });
    if (!current() || !(await sameAccount(pref.owner))) return;
    await updateDevice(async () => {
      if (!(await stillEnabled(pref, version)) || !current()) return;
      if (result) await monitor(result, version);
      else if (stopped || !pref.generic) await stopMonitoring();
    });
  } catch {
    // Temporary failure. Retry on the next foreground, never prompt here.
  }
}

/** One anonymous day stamp on this phone. A successful log still counts if later deleted. */
export async function quietNearbyToday() {
  if (!pushAvailable()) return;
  try {
    if (await read()) await AsyncStorage.setItem(QUIET_DAY, dayStamp(new Date()));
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

/** Both kinds and all overlapping regions share one local day reservation. */
export async function onNearbyRegion(leftArea: boolean) {
  if (checking || pendingOwner || !pushAvailable() || AppState.currentState === 'active') return;
  const version = generation;
  const now = new Date();
  if (!daytime(now)) return;
  const day = today(now);
  const stamp = dayStamp(now);
  checking = true;
  try {
    const pref = await read();
    if (!pref || (await AsyncStorage.getItem(QUIET_DAY)) === stamp || !(await allowed())) return;
    if (!(await sameAccount(pref.owner)) || (await api.notifications.getSettings()).paused) return;
    if (!(await inactive(pref.owner, day)) || !(await stillEnabled(pref, version))) return;
    const attempt = refreshId;
    const current = () => generation === version && attempt === refreshId;
    const result = await directory(pref, current, { forMonitoring: leftArea });
    if (!result || !current() || !(await stillEnabled(pref, version))) return;
    if (leftArea)
      await updateDevice(async () => {
        if (current()) await monitor(result, version);
      });
    if (result.movingFast) return;
    const at = new Date();
    const nearby = result.spots.filter((spot) => spot.metres <= NEARBY_METRES && availableForReminder(spot.venue, at));
    const hasSaved = nearby.some((spot) => spot.saved);
    if (!nearby.length || (!hasSaved && !pref.generic)) return;
    if (!(await sameAccount(pref.owner)) || !(await allowed()) || (await api.notifications.getSettings()).paused) return;
    if (
      !(await stillEnabled(pref, version)) ||
      (await AsyncStorage.getItem(QUIET_DAY)) === stamp ||
      AppState.currentState !== 'background'
    )
      return;
    const end = new Date();
    if (!current() || !daytime(end) || today(end) !== day || !recent(result.timestamp)) return;
    // Reserve before delivery. A failed storage write must never allow repeated alerts.
    await AsyncStorage.setItem(QUIET_DAY, stamp);
    if (current() && AppState.currentState === 'background') await showNearbyReminder(nearby.length > 1, hasSaved);
  } catch {
    // No alert on missing permissions, offline, unverifiable activity or failed storage.
  } finally {
    checking = false;
  }
}
