import { type LatLng, type LocalPick, type Venue } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { useAppConfig, useMe, useRecommendations, useVenueSearch } from '@/api/hooks';
import { keys } from '@/api/keys';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Pill } from '@/components/Pill';
import { SearchBar } from '@/components/SearchBar';
import { Skeleton } from '@/components/Skeleton';
import { useDebouncedValue } from '@/features/add-bev/useDebouncedValue';
import { OSM_ATTRIBUTION } from '@/features/map/attribution';
import { rounded } from '@/features/notifications/nearby/rules';
import { BevdPlaceSheet } from '@/features/places/BevdPlaceSheet';
import { distanceLabel, placeSubtitle } from '@/features/places/copy';
import { placeLinks } from '@/features/places/placeLinks';
import { PlaceRow } from '@/features/places/PlaceRow';
import { currentPosition } from '@/features/places/position';
import { OrderSuggestion } from '@/features/recommendations/OrderSuggestion';
import { useBack } from '@/lib/useBack';
import { openLabel } from '@/lib/venue';
import { radius, spacing, type, useTheme } from '@/theme';

import { FirstPick, PICK_VIEWABILITY, usePickViews } from './FirstPicks';
import { lateInDay, localRows, menuLine, type LocalFilter, type LocalRow } from './local';

interface Area {
  owner: string;
  point: LatLng;
  label: string;
  request: number;
}

const FILTERS: { id: LocalFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'saved', label: 'Want to Try' },
  { id: 'friends', label: 'Friends loved' },
  { id: 'noCaffeine', label: 'No caffeine' },
];

function ChooseArea({
  locate,
  choose,
  busy,
  notice,
  adult,
}: {
  locate: () => void;
  choose: (venue: Venue) => void;
  busy: boolean;
  notice: string;
  adult: boolean;
}) {
  const { colors } = useTheme();
  const [typed, setTyped] = useState('');
  const query = useDebouncedValue(typed.trim());
  const ready = !!query && query === typed.trim();
  const places = useVenueSearch(query, null, ready);
  const matches = (places.data ?? []).filter(
    ({ venue }) => adult || (venue.placeType !== 'liquor' && venue.placeType !== 'bar'),
  );
  return (
    <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
      <Text style={[type.displayDrop, { color: colors.text }]} accessibilityRole="header">
        What should I drink?
      </Text>
      <Text style={[type.bodyLarge, { color: colors.textSecondary }]}>
        Find your saved drinks, recommendations and friends’ favorites on nearby menus.
      </Text>
      <View style={[styles.panel, { backgroundColor: colors.input }]}>
        <Button block variant="primary" icon="navigation" loading={busy} onPress={locate}>
          Use my location
        </Button>
        <Text style={[type.body, { color: colors.textSecondary }]}>
          Bevi checks listings within about 1.2 miles using a rounded location. This won’t turn on reminders.
        </Text>
      </View>
      {notice ? (
        <Text role="alert" style={[type.body, { color: colors.text }]}>
          {notice}
        </Text>
      ) : null}
      <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
        Or choose a starting place
      </Text>
      <SearchBar variant="outlined" value={typed} onChange={setTyped} placeholder="Search a place or address" />
      {typed.trim() ? (
        !ready || places.isPending || places.isPlaceholderData ? (
          <Skeleton variant="text" lines={2} />
        ) : places.isError ? (
          <ErrorState error={places.error} onRetry={() => void places.refetch()} />
        ) : matches.length ? (
          matches
            .slice(0, 10)
            .map(({ venue }) => (
              <PlaceRow
                key={venue.id}
                name={venue.name}
                placeType={venue.placeType}
                subtitle={placeSubtitle(venue)}
                onPress={() => choose(venue)}
              />
            ))
        ) : (
          <Text style={[type.body, { color: colors.textSecondary }]}>No places found. Try another name.</Text>
        )
      ) : null}
    </ScrollView>
  );
}

function NearbyDrink({ row, details, orders }: { row: LocalRow; details: () => void; orders: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { listing, prediction } = row;
  const { venue, friendLoves, distanceMeters, openNow, caffeine } = listing;
  const [failed, setFailed] = useState<string>();
  const url = placeLinks(venue).directions;
  const signals = [
    listing.saved ? 'On your Want to Try' : '',
    friendLoves ? `${friendLoves} ${friendLoves === 1 ? 'friend' : 'friends'} loved it here` : '',
    caffeine === 0 ? 'Listed without caffeine' : '',
  ].filter(Boolean);
  return (
    <View style={[styles.card, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      <FirstPick
        row={row}
        onOpen={() => router.push({ pathname: '/bev/[id]', params: { id: row.item.id } })}
        onRank={() => router.push({ pathname: '/rank/[bevId]', params: { bevId: row.item.id, entry: 'search' } })}
      />
      <View style={styles.info}>
        {signals.length ? <Text style={[type.body, { color: colors.primary }]}>{signals.join(' · ')}</Text> : null}
        {orders && prediction?.suggestedOrder ? <OrderSuggestion suggestion={prediction.suggestedOrder} /> : null}
        <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
          {venue.name}
        </Text>
        {placeSubtitle(venue) ? (
          <Text style={[type.body, { color: colors.text }]}>{placeSubtitle(venue)}</Text>
        ) : null}
        <Text style={[type.body, { color: colors.textSecondary }]}>
          {distanceMeters < 100 ? 'Within about 350 ft' : `About ${distanceLabel(distanceMeters)}`} ·{' '}
          {openLabel(openNow)}
        </Text>
        <Text style={[type.caption, { color: colors.textSecondary }]}>{menuLine(listing)}</Text>
        <View style={styles.actions}>
          {url ? (
            <Button
              variant="primary"
              icon="navigation"
              accessibilityLabel={`Directions to ${venue.name}`}
              onPress={() => {
                setFailed(undefined);
                void Linking.openURL(url).catch(() => setFailed(venue.id));
              }}
            >
              Directions
            </Button>
          ) : null}
          <Button variant="ghost" accessibilityLabel={`Details for ${venue.name}`} onPress={details}>
            Place details
          </Button>
        </View>
        {failed === venue.id ? (
          <Text role="alert" style={[type.body, { color: colors.text }]}>
            Couldn’t open directions. Check the address above.
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** A location is requested in the tap handler only. A refetch, route or restored
 * query can never start location services. Raw fixes stay out of query keys. */
export function LocalPicksScreen() {
  const { colors } = useTheme();
  const back = useBack();
  const instance = useId();
  const focused = useIsFocused();
  const config = useAppConfig();
  const me = useMe();
  const owner = me.data?.id;
  const adult = me.data?.canSeeAlcohol === true;
  const enabled = !!api.discovery?.nearby && config.data?.localPicksEnabled === true;
  const orders = config.data?.drinkOrdersEnabled === true && config.data.tasteFeedbackEnabled === true;
  const [area, setArea] = useState<Area>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<LocalFilter>('all');
  const [selected, select] = useState<LocalPick>();
  const attempt = useRef(0);
  const clear = useCallback(() => {
    attempt.current++;
    setBusy(false);
    setNotice('');
    setArea(undefined);
    setFilter('all');
    select(undefined);
  }, []);
  useEffect(() => {
    clear();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') clear();
    });
    return () => {
      attempt.current++;
      subscription.remove();
    };
  }, [owner, enabled, clear]);
  useEffect(() => {
    if (!focused) {
      attempt.current++;
      setBusy(false);
    }
  }, [focused]);

  async function locate() {
    if (!enabled || busy || !owner || !focused) return;
    const request = ++attempt.current;
    setBusy(true);
    setNotice('');
    const result = await currentPosition().catch(() => ({ kind: 'unavailable' as const }));
    if (request !== attempt.current) return;
    setBusy(false);
    if (result.kind !== 'ok') {
      setNotice(
        result.kind === 'denied'
          ? 'Location is off. Choose a starting place below.'
          : 'Couldn’t find your location. Try again or choose a place below.',
      );
      return;
    }
    setArea({ owner, request, point: rounded(result.position), label: 'your location' });
  }

  const active = focused && enabled && !!owner && area?.owner === owner;
  const recs = useRecommendations(20, undefined, active);
  // Give a quick prediction read a chance to influence the menu order. A
  // slow snapshot must not block discovery. Match late scores to the visible
  // drinks in place, without sending the point again or closing a branch.
  const waiting = active && recs.isPending && recs.fetchStatus !== 'paused';
  const [waitedFor, setWaitedFor] = useState<number>();
  useEffect(() => {
    if (!waiting || !area || waitedFor === area.request) return;
    const timer = setTimeout(() => setWaitedFor(area.request), 750);
    return () => clearTimeout(timer);
  }, [waiting, area, waitedFor]);
  const local = useQuery({
    queryKey: keys.venues.localPicks(owner ?? '', instance, area?.request ?? 0),
    enabled: active && (!waiting || waitedFor === area?.request),
    gcTime: 0,
    networkMode: 'always',
    retry: false,
    queryFn: async ({ signal }) => {
      if (
        !area ||
        !owner ||
        area.owner !== owner ||
        !api.discovery ||
        (await api.getSession())?.userId !== owner ||
        signal.aborted
      )
        return [];
      const ids = (recs.data?.items ?? []).map((r) => r.bev.id);
      return api.discovery.nearby(area.point, ids, signal);
    },
  });
  const hour = new Date().getHours();
  const rows = localRows(active ? (local.data ?? []) : [], recs.data, adult, filter, hour);
  const onView = usePickViews<LocalRow>(selected ? [] : rows.flatMap((row) => row.view ?? []));
  const visible = rows.find(
    (row) => row.item.id === selected?.bevId && row.listing.venue.id === selected?.venue.id,
  )?.listing;
  useEffect(() => {
    // A removed item must not reopen its sheet when it later reappears.
    if (selected && !visible && !local.isPending) select(undefined);
  }, [selected, visible, local.isPending]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.fill, { backgroundColor: colors.surface }]}
    >
      <Header title="Nearby drinks" onBack={area ? clear : back} />
      {config.isPending || me.isPending ? (
        <View style={styles.pad}>
          <Skeleton variant="text" lines={4} />
        </View>
      ) : me.isError && !me.data ? (
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : !enabled || !owner ? (
        <EmptyState
          icon="map-pin"
          title="Nearby drinks aren’t available yet"
          body="You can still search for places on the map."
          action="Go back"
          onAction={back}
        />
      ) : !area || area.owner !== owner ? (
        <ChooseArea
          busy={busy}
          locate={() => void locate()}
          adult={adult}
          notice={notice}
          choose={(venue) => {
            setBusy(false);
            setArea({ owner, point: rounded(venue), label: venue.name, request: ++attempt.current });
          }}
        />
      ) : (
        <FlashList
          testID="local-drinks"
          data={rows}
          keyExtractor={(r) => r.item.id}
          onViewableItemsChanged={onView}
          viewabilityConfig={PICK_VIEWABILITY}
          refreshing={local.isRefetching}
          onRefresh={() => {
            if (active && !local.isPending) void local.refetch();
          }}
          ListHeaderComponent={
            <View style={styles.pad}>
              <Text accessibilityRole="header" style={[type.screenTitle, { color: colors.text }]}>
                Near {area.label}
              </Text>
              <Text style={[type.body, { color: colors.textSecondary }]}>
                Up to 20 drinks. Distances are approximate and listings don’t guarantee stock.
                {lateInDay(hour)
                  ? ' At night, drinks listed without caffeine come first within each group.'
                  : ''}
              </Text>
              <View style={styles.actions}>
                {FILTERS.map((f) => (
                  <Pill key={f.id} variant="outlined" active={filter === f.id} onPress={() => setFilter(f.id)}>
                    {f.label}
                  </Pill>
                ))}
              </View>
              <Button variant="ghost" onPress={clear}>
                Change area
              </Button>
            </View>
          }
          renderItem={({ item }) => (
            <NearbyDrink row={item} details={() => select(item.listing)} orders={orders} />
          )}
          ListEmptyComponent={
            local.isPending ? (
              <View style={styles.pad}>
                <Skeleton variant="text" lines={5} />
              </View>
            ) : local.isError ? (
              <ErrorState error={local.error} onRetry={() => void local.refetch()} />
            ) : (
              <EmptyState
                title={filter === 'all' ? 'No matching menus here' : 'No drinks match this filter'}
                body={
                  filter === 'all'
                    ? 'Try a different place or check back as menus are added.'
                    : 'Try all nearby drinks.'
                }
                action={filter === 'all' ? 'Choose another place' : 'Show all drinks'}
                onAction={() => (filter === 'all' ? clear() : setFilter('all'))}
              />
            )
          }
          ListFooterComponent={
            local.isRefetchError && rows.length ? (
              <ErrorState error={local.error} onRetry={() => void local.refetch()} />
            ) : null
          }
        />
      )}
      {enabled ? <Text style={[type.caption, styles.credit, { color: colors.textSecondary }]}>{OSM_ATTRIBUTION}</Text> : null}
      {/* Keep the sheet mounted until onClosed has delivered any pending drink navigation. */}
      <BevdPlaceSheet venueId={visible?.venue.id ?? null} scope="all" seed={visible} onClose={() => select(undefined)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  credit: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.xs },
  pad: { padding: spacing.gutter, gap: spacing.md },
  panel: { borderRadius: radius.card, padding: spacing.md, gap: spacing.md },
  card: {
    marginHorizontal: spacing.gutter,
    marginBottom: spacing.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    overflow: 'hidden',
  },
  info: { padding: spacing.md, gap: spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
});
