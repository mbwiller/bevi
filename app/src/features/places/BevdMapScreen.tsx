import type { BevdScope, LatLng } from '@bevi/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBevdMap, useLocationSummary, useMe, usePost } from '@/api/hooks';
import { useVenueHighlights } from '@/api/hooks/venueHighlights';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { PRESSED } from '@/components/HitTarget';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { SearchBar } from '@/components/SearchBar';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Skeleton } from '@/components/Skeleton';
import { useDebouncedValue } from '@/features/add-bev/useDebouncedValue';
import { LocalPicksButton } from '@/features/discovery/LocalPicksButton';
import { DEFAULT_CENTER } from '@/features/map/mapOptions';
import { reminderPosition } from '@/features/notifications/nearby/reminders';
import { availableForReminder, isDrinkSpot, NEARBY_METRES, rounded } from '@/features/notifications/nearby/rules';
import { radius, size, spacing, type, useTheme } from '@/theme';

import { BevdCanvas } from './BevdCanvas';
import { BevdPlaceList } from './BevdPlaceList';
import { BevdPlaceSheet } from './BevdPlaceSheet';
import type { MapPlace } from './bevdCanvasTypes';
import {
  ADD_LOCATIONS,
  ADD_THEM,
  MAP_EMPTY_ACTION,
  MAP_EMPTY_BODY,
  MAP_EMPTY_FRIENDS,
  MAP_EMPTY_TITLE,
  MAP_TITLE,
  backfillLine,
} from './copy';
import { focusRegion, moved, regionFor, type MapRegion } from './mapCamera';
import { filterPlaces, matchingPost, metresFrom } from './mapPlaces';
import { PlaceBevsSheet } from './PlaceBevsSheet';
import { currentPosition } from './position';
import { useDiscoverPlaces } from './useDiscoverPlaces';
import { useNearbySaved } from './useNearbySaved';

const SCOPES = [
  { id: 'mine', label: 'You' },
  { id: 'friends', label: 'Friends' },
  { id: 'all', label: 'Discover' },
] as const;
const initialArea = focusRegion(DEFAULT_CENTER);

export function BevdMapScreen() {
  const { colors, elevation } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ venue?: string; scope?: string; post?: string; nearby?: string }>();
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [savedRequest, setSavedRequest] = useState<number | null>(null);
  const [scope, setScope] = useState<BevdScope>('mine');
  const [selection, setSelection] = useState<{ id: string; post?: string } | null>(null);
  const selected = selection?.id ?? null;
  const [adding, setAdding] = useState(false);
  const [list, setList] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [text, setText] = useState('');
  const debounced = useDebouncedValue(text.trim());
  const query = text.trim() ? debounced : '';
  const discover = scope === 'all';
  const [area, setArea] = useState(initialArea);
  const [restricted, setRestricted] = useState(false);
  const [camera, setCamera] = useState<MapRegion>();
  const [viewport, setViewport] = useState<MapRegion>();
  const [shownIds, setShownIds] = useState<string[]>([]);
  const [group, setGroup] = useState<string[] | null>(null);
  const [locating, setLocating] = useState(false);
  const [deviceLocation, setLocation] = useState<LatLng | null>(null);
  const [notice, setNotice] = useState('');
  const fix = useRef(0);
  const pins = useBevdMap(scope, !discover);
  const summary = useLocationSummary();
  const profile = useMe();
  const me = profile.data;
  const savedOnly = nearbyOnly && savedRequest !== null;
  const nearby = useNearbySaved(me?.id, savedOnly ? savedRequest : null);
  const location = savedOnly ? (nearby.result?.here ?? null) : deviceLocation;
  const post = usePost(selection?.post, { fresh: true });
  const original = matchingPost(post.fetchStatus !== 'idle' || post.error ? null : post.data, selected, scope, me?.id);
  // Locate, a reminder tap or Search this area can change the area sent to the API.
  // A pan updates the camera and local clusters without requesting another page.
  const waitingForLocation = nearbyOnly && !location;
  const places = useDiscoverPlaces(discover && !waitingForLocation && !savedOnly, query, area, restricted);
  const nudge = scope === 'mine' ? backfillLine(summary.data) : null;
  const fallback = useCallback(() => setUnavailable(true), []);
  const clear = useCallback(() => setSelection(null), []);

  const changeScope = useCallback((next: BevdScope) => {
    fix.current++;
    setNearbyOnly(false);
    setLocating(false);
    setNotice('');
    setText('');
    setRestricted(false);
    setCamera(undefined);
    setViewport(undefined);
    setGroup(null);
    setSelection(null);
    setScope(next);
  }, []);
  useEffect(
    () => () => {
      fix.current++;
    },
    [],
  );
  const wanted = typeof params.venue === 'string' ? params.venue : '';
  const postId = typeof params.post === 'string' ? params.post : undefined;
  const wantedScope = params.scope === 'friends' ? 'friends' : 'mine';
  useEffect(() => {
    if (!wanted) return;
    changeScope(wantedScope);
    setSelection({ id: wanted, post: postId });
    setList(false);
    router.setParams({ venue: undefined, scope: undefined, post: undefined });
  }, [wanted, wantedScope, postId, router, changeScope]);

  useEffect(() => {
    if ((params.nearby !== '1' && params.nearby !== 'saved') || wanted) return;
    router.setParams({ nearby: undefined });
    changeScope('all');
    setNearbyOnly(true);
    setLocation(null);
    setList(true);
    const request = ++fix.current;
    setSavedRequest(params.nearby === 'saved' ? request : null);
    if (params.nearby === 'saved') return;
    setLocating(true);
    void reminderPosition().then((here) => {
      if (request !== fix.current) return;
      setLocating(false);
      if (!here) {
        setNotice('Couldn’t check what’s nearby. Tap Use my location or search for a place.');
        return;
      }
      setLocation(here);
      setArea(focusRegion(rounded(here)));
      setRestricted(true);
    });
  }, [params.nearby, wanted, router, changeScope]);

  useEffect(() => {
    if (savedOnly && location) setArea(focusRegion(rounded(location)));
  }, [savedOnly, location]);

  const data = useMemo(() => {
    if (discover) {
      if (savedOnly) return nearby.result?.matches ?? [];
      if (nearbyOnly) {
        if (!location) return [];
        const now = new Date();
        return places.data.filter(
          (p) =>
            isDrinkSpot(p.venue) && metresFrom(location, p.venue) <= NEARBY_METRES && availableForReminder(p.venue, now),
        );
      }
      return places.data;
    }
    const rows = pins.isPlaceholderData ? [] : (pins.data ?? []);
    return query ? filterPlaces(rows, query) : rows;
  }, [discover, places.data, pins.data, pins.isPlaceholderData, query, location, nearbyOnly, savedOnly, nearby.result]);
  const seed = data.find((p) => p.venue.id === selected);
  const extra: MapPlace | null = original && !seed ? { venue: original.venue, source: 'post' } : null;
  const branches = extra ? [extra, ...data] : data;
  const showList = list || unavailable;
  const shown = new Set(showList ? (group ?? branches.map((p) => p.venue.id)) : shownIds);
  if (selected) shown.add(selected);
  // External links must resolve to a real, visible branch before requesting its details.
  const requested = branches.filter((p) => shown.has(p.venue.id)).map((p) => p.venue.id);
  const highlights = useVenueHighlights(me?.id, requested);
  // The saved lookup is fresher than a cached pin. It can stand on its own
  // when predictions are unavailable or a branch falls outside the usual page.
  if (savedOnly)
    for (const { venue, savedCount, saved } of nearby.result?.matches ?? []) {
      const row = highlights.get(venue.id);
      highlights.set(venue.id, {
        venueId: venue.id,
        friendCount: 0,
        friendFavorite: null,
        prediction: null,
        ...row,
        savedCount,
        saved,
      });
    }
  // The You tab must not show other people's orders.
  if (scope === 'mine')
    for (const [id, row] of highlights) {
      if (!row.prediction && !row.savedCount) highlights.delete(id);
      else if (row.friendCount) highlights.set(id, { ...row, friendCount: 0, friendFavorite: null });
    }
  const visible = branches.map((pin) => {
    const highlight = highlights.get(pin.venue.id);
    return highlight ? { ...pin, highlight } : pin;
  });
  const focus = seed?.venue ?? extra?.venue;
  const fit = useMemo(() => regionFor(data) ?? undefined, [data]);
  const selectionCamera = useMemo(() => (focus ? focusRegion(focus, true) : undefined), [focus]);
  const target = selectionCamera ?? camera ?? (discover && (!query || restricted) ? area : fit) ?? area;
  const loading = savedOnly
    ? !profile.error && nearby.loading
    : discover
      ? locating || places.loading
      : pins.isPending || pins.isPlaceholderData;
  const error = savedOnly
    ? (profile.error ?? nearby.error)
    : discover
      ? waitingForLocation
        ? null
        : places.error
      : pins.error;
  const retry = savedOnly
    ? profile.error
      ? () => void profile.refetch()
      : nearby.retry
    : discover
      ? places.retry
      : () => void pins.refetch();
  const message =
    savedOnly && !loading && !error && !location
      ? 'Couldn’t check nearby saved drinks. Check your reminder and location settings.'
      : notice;
  useEffect(() => {
    if (savedOnly && !loading && selected && !seed) clear();
  }, [savedOnly, loading, selected, seed, clear]);
  const showSearch = discover || !!pins.data?.length || !!text;
  const idle = !loading && !error && !data.length && !waitingForLocation;
  const searchHere = discover && !showList && viewport && moved(area, viewport) && !selection;
  const addThem = () => {
    clear();
    setAdding(true);
  };
  const locate = async () => {
    setNearbyOnly(false);
    const request = ++fix.current;
    setLocating(true);
    setNotice('');
    const result = await currentPosition();
    if (request !== fix.current) return;
    setLocating(false);
    if (result.kind !== 'ok') {
      setLocation(null);
      setNotice(
        result.kind === 'denied'
          ? 'Location is off. Search for a place or move the map.'
          : 'Couldn’t find your location. Try again.',
      );
      return;
    }
    const next = focusRegion(result.position);
    setLocation(result.position);
    setCamera(next);
    setGroup(null);
    if (discover) {
      setArea(next);
      setRestricted(true);
    }
  };
  const select = (id: string) => {
    Keyboard.dismiss();
    if (viewport && !showList) setCamera(viewport);
    setSelection({ id });
  };
  const zoomGroup = (ids: string[]) => {
    const members = data.filter((p) => ids.includes(p.venue.id));
    const next = regionFor(members);
    if (!next) return;
    const span = (viewport ?? target).longitudeDelta / 3;
    const same = members.every((p) => p.venue.lat === members[0]?.venue.lat && p.venue.lng === members[0]?.venue.lng);
    if (same || span < 0.0005) {
      setGroup(ids);
      setList(true);
      return;
    }
    setCamera({ ...next, latitudeDelta: span, longitudeDelta: span });
  };

  let body;
  if (!discover && loading && !extra)
    body = (
      <View style={styles.pad} testID="bevd-map-loading">
        <Skeleton variant="block" height={160} />
        <Skeleton variant="text" lines={3} />
      </View>
    );
  else if (error && !visible.length && !loading) body = <ErrorState error={error} onRetry={retry} />;
  else if (idle && !discover && !extra && !query)
    body = (
      <View style={styles.empty}>
        {scope === 'friends' ? (
          <EmptyState icon="map-pin" title={MAP_EMPTY_TITLE} body={MAP_EMPTY_FRIENDS} />
        ) : (
          <EmptyState
            icon="map-pin"
            title={MAP_EMPTY_TITLE}
            body={MAP_EMPTY_BODY}
            action={nudge ? ADD_LOCATIONS : MAP_EMPTY_ACTION}
            onAction={nudge ? addThem : () => router.push('/lists')}
          />
        )}
        <Button style={styles.discover} variant="ghost" onPress={() => changeScope('all')}>
          Discover places
        </Button>
      </View>
    );
  else if (showList)
    body = (
      <BevdPlaceList
        location={location}
        pins={group ? visible.filter((p) => group.includes(p.venue.id)) : visible}
        selectedId={selected}
        scope={scope}
        onSelect={select}
        note={
          savedOnly && visible.length
            ? 'Nearby menus with drinks on your Want to Try list. Availability can change.'
            : nearbyOnly && !savedOnly && location
              ? 'Nearby cafés and shops'
              : unavailable
                ? 'Map unavailable. Tap a place for details and directions.'
                : group
                  ? 'Places at this pin'
                  : undefined
        }
      />
    );
  else
    body = (
      <BevdCanvas
        pins={visible}
        scope={scope}
        selectedId={selected}
        onSelect={select}
        onClear={clear}
        camera={target}
        location={location}
        onMove={setViewport}
        onVisible={setShownIds}
        onGroup={zoomGroup}
        onUnavailable={fallback}
      />
    );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Header
        title={MAP_TITLE}
        actions={
          unavailable || !showSearch
            ? []
            : [
                {
                  icon: list ? 'map' : 'list',
                  label: list ? 'Show map' : 'Show place list',
                  onPress: () => {
                    Keyboard.dismiss();
                    setGroup(null);
                    if (!list && viewport) setCamera(viewport);
                    setList(!list);
                  },
                },
              ]
        }
      />
      <SegmentedTabs
        variant="underline-text"
        tabs={[...SCOPES]}
        value={scope}
        onChange={(id) => {
          Keyboard.dismiss();
          changeScope(id === 'all' ? 'all' : id === 'friends' ? 'friends' : 'mine');
        }}
      />
      {showSearch ? (
        <View style={styles.search}>
          <SearchBar
            style={styles.field}
            placeholder={discover ? 'Search name or address' : 'Search these places'}
            value={text}
            onChange={(value) => {
              fix.current++;
              setNearbyOnly(false);
              setLocating(false);
              setText(value.slice(0, 80));
              setGroup(null);
              setRestricted(false);
              setCamera(undefined);
              setNotice('');
            }}
            onSubmit={() => Keyboard.dismiss()}
          />
          {locating ? (
            <ActivityIndicator style={styles.locating} color={colors.primary} />
          ) : (
            <IconButton label="Use my location" icon="navigation" size={22} onPress={() => void locate()} />
          )}
        </View>
      ) : null}
      {discover && !selected && !nearbyOnly ? <LocalPicksButton /> : null}
      {nudge ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${nudge} ${ADD_THEM}`}
          onPress={addThem}
          style={({ pressed }) => [styles.nudge, { backgroundColor: colors.primaryTint }, pressed && PRESSED]}
          testID="bevd-map-nudge"
        >
          <Icon name="map-pin" size={16} strokeWidth={2} color={colors.primary} />
          <Text style={[type.body, styles.field, { color: colors.text }]} numberOfLines={2}>
            {nudge}
          </Text>
          <Text style={[type.body, styles.nudgeAction, { color: colors.primary }]}>{ADD_THEM}</Text>
        </Pressable>
      ) : null}
      {message ? (
        <Text accessibilityRole="alert" style={[type.body, styles.notice, { color: colors.text }]}>
          {message}
        </Text>
      ) : null}
      {savedOnly && message ? (
        <Button variant="ghost" onPress={nearby.retry}>
          Check again
        </Button>
      ) : null}
      {idle && (discover || query) && !extra ? (
        <Text accessibilityLiveRegion="polite" style={[type.body, styles.notice, { color: colors.textSecondary }]}>
          {savedOnly
            ? 'No drinks from your Want to Try list are listed nearby right now.'
            : discover
              ? showList
                ? 'No matches here. Search by name or use your location.'
                : 'No matches here. Move the map or try another search.'
              : 'No matching places.'}
        </Text>
      ) : null}
      {!showList && highlights.size > 0 ? (
        <View style={styles.legend}>
          {[...highlights.values()].some((h) => h.prediction) ? (
            <Text style={[type.caption, { color: colors.textSecondary }]}>~ Predicted drink score</Text>
          ) : null}
          {[...highlights.values()].some((h) => h.savedCount) ? (
            <View style={styles.key}>
              <Icon name="bookmark" size={14} color={colors.primary} />
              <Text style={[type.caption, { color: colors.textSecondary }]}>Saved</Text>
            </View>
          ) : null}
          {[...highlights.values()].some((h) => h.friendCount) ? (
            <View style={styles.key}>
              <Icon name="heart" size={14} color={colors.primary} />
              <Text style={[type.caption, { color: colors.textSecondary }]}>Friends</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.body}>
        {body}
        {searchHere ? (
          <Button
            style={[styles.here, { boxShadow: elevation.floating }]}
            icon="search"
            onPress={() => {
              setNearbyOnly(false);
              setArea(viewport);
              setCamera(viewport);
              setRestricted(true);
              setNotice('');
            }}
          >
            Search this area
          </Button>
        ) : null}
        {discover && loading ? <ActivityIndicator style={styles.loading} color={colors.primary} /> : null}
        {!showList && viewport && fit && moved(fit, viewport) && visible.length > 0 ? (
          <IconButton
            label="Fit places on map"
            icon="maximize-2"
            size={22}
            style={[styles.fit, { backgroundColor: colors.surface, boxShadow: elevation.floating }]}
            onPress={() => setCamera({ ...fit })}
          />
        ) : null}
      </View>
      <BevdPlaceSheet
        venueId={savedOnly && !seed ? null : selected}
        scope={scope}
        seed={selected ? visible.find((pin) => pin.venue.id === selected) : null}
        post={original?.post}
        resolvingPost={!!selection?.post && (post.isFetching || !me)}
        postError={post.error}
        retryPost={() => void post.refetch()}
        onClose={clear}
      />
      <PlaceBevsSheet open={adding} onClose={() => setAdding(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  pad: { padding: spacing.gutter, gap: spacing.lg },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xxl, paddingBottom: spacing.xxl },
  discover: { alignSelf: 'center', marginTop: spacing.lg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.gutter,
    paddingRight: spacing.sm,
    paddingVertical: spacing.xs,
  },
  field: { flex: 1, minWidth: 0 },
  locating: { width: size.target, height: size.target },
  here: { position: 'absolute', top: spacing.lg, alignSelf: 'center', borderRadius: radius.pill },
  fit: { position: 'absolute', top: spacing.md, right: spacing.md, borderRadius: radius.pill },
  notice: { textAlign: 'center', paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  loading: { position: 'absolute', top: spacing.lg, left: spacing.gutter },
  nudge: {
    minHeight: size.target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
  },
  nudgeAction: { fontWeight: '600' },
});
