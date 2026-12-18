import { MIN_N_USER } from '@bevi/ranking';
import { isApiError, type BevdHere, type BevdScope, type BevSummary, type FeedItem } from '@bevi/shared';
import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import {
  useAddWantToTry,
  useAppConfig,
  useBevdAt,
  useBevViewerStates,
  useMe,
  useRecommendations,
  useRemoveWantToTry,
  useVenue,
} from '@/api/hooks';
import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { CatalogCorrection, useCanSuggest } from '@/features/discovery/CatalogCorrection';
import { menuLine } from '@/features/discovery/local';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { Sheet, SheetScrollView } from '@/components/Sheet';
import { PRESSED } from '@/components/HitTarget';
import { ScoreBubble } from '@/components/ScoreBubble';
import { Skeleton } from '@/components/Skeleton';
import { MIN_CONFIDENCE } from '@/features/lists/copy';
import { OSM_ATTRIBUTION } from '@/features/map/attribution';
import { visibleCategories } from '@/lib/categories';
import { formatScore } from '@/lib/format';
import { formatShortDate } from '@/lib/time';
import { size, spacing, type, useTheme } from '@/theme';

import type { MapPlace } from './bevdCanvasTypes';
import { PLACE_GONE } from './copy';
import { drinkName, placePicks, type PersonalPick } from './highlights';
import { PlaceActions } from './PlaceActions';

export interface BevdPlaceSheetProps {
  venueId: string | null;
  scope: BevdScope;
  seed?: MapPlace | null;
  post?: FeedItem | null;
  resolvingPost?: boolean;
  postError?: unknown;
  retryPost?: () => void;
  onClose: () => void;
}

const shortName = (p: FeedItem['actor']) => p.displayName.trim().split(/\s+/)[0] || p.handle;
const missing = (e: unknown) => isApiError(e) && e.code === 'not_found';

type Row = { key: string } & (
  | { kind: 'title'; text: string }
  | { kind: 'visit'; item: BevdHere }
  | { kind: 'post'; item: FeedItem }
  | { kind: 'match'; pick: PersonalPick }
  | { kind: 'catalog'; bev: BevSummary }
);

/** The sheet opens on the branch, then expands to the drink list. A post snapshot never creates a ranking. */
export function BevdPlaceSheet({
  venueId,
  scope,
  seed,
  post,
  resolvingPost,
  postError,
  retryPost,
  onClose,
}: BevdPlaceSheetProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const me = useMe().data;
  const at = useBevdAt(venueId, scope);
  const pin = seed?.venue.id === venueId ? seed : null;
  const highlight = pin?.highlight?.venueId === venueId ? pin.highlight : undefined;
  const venue = pin?.venue ?? at.data?.venue;
  const detail = useVenue(venue?.id ?? null, pin && 'openNow' in pin ? pin : null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const catalogOpen = scope === 'all' || (!!venueId && expandedId === venueId);
  const scrollTop = useSharedValue(0);
  useEffect(() => {
    scrollTop.value = 0;
    if (!venueId) setExpandedId(null);
  }, [venueId, scrollTop]);

  const allowed = new Set(visibleCategories(me?.canSeeAlcohol ?? false).map((c) => c.id));
  const catalog = (detail.data?.bevs ?? []).filter((b) => allowed.has(b.categoryId));
  const items = (at.data?.items ?? []).filter((r) => allowed.has(r.ranking.bev.categoryId));
  const visits = items.filter(
    ({ user, ranking }) =>
      !(
        post &&
        post.actor.id === user.id &&
        post.bev.id === ranking.bev.id &&
        post.tasting?.kind !== 'occasion' &&
        post.score === ranking.score &&
        post.createdAt === ranking.createdAt
      ),
  );
  const showPost = post && allowed.has(post.bev.categoryId);
  const shown = catalogOpen ? catalog : [];
  const states = useBevViewerStates(shown.map((b) => b.id));
  const byId = new Map(states.data?.map((s) => [s.bevId, s]));
  const add = useAddWantToTry();
  const remove = useRemoveWantToTry();
  const recs = useRecommendations(20, undefined, shown.length > 0);
  const picks = new Map(
    (recs.data && recs.data.basedOnCount >= MIN_N_USER ? recs.data.items : [])
      .filter((r) => r.confidence >= MIN_CONFIDENCE)
      .map((r) => [r.bev.id, r]),
  );
  const [correcting, setCorrecting] = useState<string>();
  const canSuggest = useCanSuggest();
  const canReadMenus = useAppConfig().data?.localPicksEnabled === true && !!api.discovery?.menu;
  const evidence = useQuery({
    queryKey: keys.venues.menuEvidence(me?.id ?? '', venueId ?? ''),
    enabled: canReadMenus && !!me && !!venueId && shown.length > 0,
    queryFn: ({ signal }) => api.discovery!.menu(venueId!, signal),
    retry: false,
  });
  const byDrink = new Map((canReadMenus ? evidence.data : undefined)?.map((m) => [m.bevId, m]));
  const [saveError, setSaveError] = useState(false);
  useEffect(() => {
    setSaveError(false);
    setCorrecting(undefined);
  }, [venueId]);

  // Reuse full catalog rows (including Want to Try actions) when available.
  // A closed or partial catalog can still name the highlighted drinks.
  const personal = highlight ? placePicks(highlight) : [];
  const selected = new Map(personal.map((p) => [p.bevId, p]));
  const shownIds = new Set(shown.map((b) => b.id));
  const matches = personal.filter(
    (p) =>
      !shownIds.has(p.bevId) &&
      !(p.loved && !p.saved && p.estimate === undefined && visits.some((v) => v.ranking.bev.id === p.bevId)),
  );
  const rows: Row[] = [];
  if (showPost) {
    rows.push(
      { kind: 'title', key: 'original', text: 'From this post' },
      { kind: 'post', key: 'post', item: post },
    );
  }
  if (matches.length) {
    rows.push({ kind: 'title', key: 'picks', text: 'For you here' });
    for (const pick of matches) rows.push({ kind: 'match', key: 'match:' + pick.bevId, pick });
  }
  function appendMenu() {
    if (!shown.length) return;
    rows.push({ kind: 'title', key: 'catalog', text: 'Drinks listed on Bevi' });
    // Keep the explanation for the pin in view when there are many visits.
    for (const bev of [...shown.filter((b) => selected.has(b.id)), ...shown.filter((b) => !selected.has(b.id))]) {
      rows.push({ kind: 'catalog', key: 'catalog:' + bev.id, bev });
    }
  }
  const menuFirst = scope === 'all' && shown.some((b) => selected.has(b.id));
  if (menuFirst) appendMenu();
  if (visits.length) {
    rows.push({
      kind: 'title',
      key: 'history',
      text: scope === 'mine' ? 'You Bev’d here' : scope === 'friends' ? 'Friends Bev’d here' : 'You and friends',
    });
    for (const item of visits) rows.push({ kind: 'visit', key: item.ranking.id, item });
  }
  if (!menuFirst) appendMenu();

  // Wait for UIKit to finish dismissing the modal before pushing a drink.
  const openNext = useRef<string | null>(null);
  const openBev = (id: string) => {
    openNext.current = id;
    onClose();
  };
  const busy = at.isLoading || resolvingPost || (detail.isFetching && !detail.data);
  const empty = !busy && !rows.length && (!at.error || missing(at.error)) && (!postError || missing(postError));
  const header = (
    <View>
      {venue ? <PlaceActions key={venue.id} venue={venue} openNow={detail.data?.openNow ?? null} /> : null}
      {canSuggest && me && venue && venue.id === venueId ? (
        <Button
          variant="ghost"
          block
          onPress={() => {
            scrollTop.value = 0;
            setCorrecting(venue.id);
          }}
        >
          Suggest a correction
        </Button>
      ) : null}
      {busy && !rows.length ? (
        <View testID="bevd-place-loading">
          <Skeleton variant="row" />
        </View>
      ) : null}
      {postError && !missing(postError) ? <ErrorState error={postError} onRetry={retryPost} /> : null}
      {at.error && !missing(at.error) ? <ErrorState error={at.error} onRetry={() => void at.refetch()} /> : null}
      {detail.error && !missing(detail.error) ? (
        <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />
      ) : null}
      {empty && (!detail.error || missing(detail.error)) && !catalog.length ? (
        <Text style={[type.body, styles.info, { color: colors.textSecondary }]}>
          {venue ? 'No drinks listed here yet.' : PLACE_GONE}
        </Text>
      ) : null}
      {saveError ? (
        <Text accessibilityRole="alert" style={[type.body, styles.info, { color: colors.text }]}>
          Couldn’t update Want to Try. Try again.
        </Text>
      ) : null}
    </View>
  );
  const footer = (
    <View>
      {!catalogOpen && catalog.length > 0 ? (
        <Button block onPress={() => setExpandedId(venueId)}>
          See drinks listed here
        </Button>
      ) : null}
      {venue ? (
        <Text style={[type.caption, styles.info, { color: colors.textSecondary }]}>{OSM_ATTRIBUTION}</Text>
      ) : null}
    </View>
  );
  function renderRow({ item: row }: { item: Row }) {
    if (row.kind === 'title')
      return (
        <Text accessibilityRole="header" style={[type.heading, styles.title, { color: colors.text }]}>
          {row.text}
        </Text>
      );
    if (row.kind === 'match') {
      const { pick } = row;
      const meta = [
        pick.saved ? 'Want to Try' : '',
        pick.loved ? 'Loved by a friend' : '',
        pick.estimate !== undefined ? 'Predicted ' + formatScore(pick.estimate) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={drinkName(pick) + ', ' + meta}
          onPress={() => openBev(pick.bevId)}
          style={({ pressed }) => [styles.match, pressed && PRESSED]}
        >
          <View style={styles.details}>
            <Text style={[type.heading, { color: colors.text }]}>{drinkName(pick)}</Text>
            <Text style={[type.caption, { color: colors.primary }]}>{meta}</Text>
          </View>
          {pick.estimate !== undefined ? <ScoreBubble score={pick.estimate} variant="predicted" /> : null}
        </Pressable>
      );
    }
    if (row.kind === 'catalog') {
      const { bev } = row;
      const state = byId.get(bev.id);
      const match = selected.get(bev.id);
      const prediction = state?.isRanked ? undefined : (match?.estimate ?? picks.get(bev.id)?.predictedScore);
      const saved = state?.inWantToTry ?? !!match?.saved;
      // The bookmark and dotted score are already labelled. Keep this single-line
      // caption short enough for a small screen when all three overlap.
      const reason = match?.loved
        ? saved
          ? 'Saved · Friend favorite'
          : 'Loved by a friend'
        : prediction !== undefined
          ? "You'd rate it"
          : saved
            ? 'Want to Try'
            : undefined;
      const toggle = () => {
        if (add.isPending || remove.isPending) return;
        setSaveError(false);
        const onError = () => setSaveError(true);
        if (saved) remove.mutate(bev.id, { onError });
        else add.mutate({ bevId: bev.id }, { onError });
      };
      const listing = byDrink.get(bev.id);
      return (
        <View>
          <BevRow
            bev={bev}
            showImage
            score={prediction ?? bev.bayesScore}
            scoreVariant={prediction !== undefined ? 'predicted' : 'default'}
            meta={reason}
            count={bev.ratingCount}
            saved={saved}
            onSave={state && !state.isRanked ? toggle : undefined}
            divider={!listing}
            onPress={() => openBev(bev.id)}
          />
          {listing ? (
            <Text
              style={[
                type.caption,
                styles.evidence,
                { color: colors.textSecondary, borderBottomColor: colors.border },
              ]}
            >
              {menuLine(listing)}
            </Text>
          ) : null}
        </View>
      );
    }
    const user = row.kind === 'post' ? row.item.actor : row.item.user;
    const ranking = row.kind === 'post' ? row.item : row.item.ranking;
    const date =
      row.kind === 'post' ? (row.item.tasting?.occurredAt ?? row.item.createdAt) : row.item.ranking.createdAt;
    const mine = user.id === me?.id;
    return (
      <BevRow
        bev={ranking.bev}
        showImage
        score={ranking.score}
        bucket={mine ? ranking.bucket : undefined}
        meta={
          `${mine ? 'You' : shortName(user)} · ${formatShortDate(date)}` +
          (row.kind === 'visit' && !mine && ranking.bucket === 'LOVED' && selected.get(ranking.bev.id)?.loved
            ? ' · Loved'
            : '')
        }
        onPress={() => openBev(ranking.bev.id)}
      />
    );
  }

  return (
    <Sheet
      open={!!venueId}
      title={venue?.name ?? ''}
      snap={scope === 'all' ? 60 : 40}
      expand
      scroll={false}
      // The correction flow owns its ScrollView and search list. Keep the drag handle
      // active without intercepting those scrolls as a swipe to dismiss on phones.
      scrollTop={correcting === venueId ? undefined : scrollTop}
      onClose={onClose}
      onClosed={() => {
        const id = openNext.current;
        openNext.current = null;
        if (id) router.push({ pathname: '/bev/[id]', params: { id } });
      }}
    >
      {venue && correcting === venue.id && venueId === venue.id ? (
        <CatalogCorrection
          key={venue.id}
          target={{ kind: 'venue', venue, listed: catalog }}
          onClose={() => setCorrecting(undefined)}
        />
      ) : (
        <FlashList
          key={venueId ?? ''}
          data={rows}
          // A highlighted drink can move above earlier rows when the menu
          // arrives. Anchoring the old row scrolls the address out of view.
          maintainVisibleContentPosition={{ disabled: true }}
          renderItem={renderRow}
          keyExtractor={(r) => r.key}
          getItemType={(r) => r.kind}
          renderScrollComponent={SheetScrollView}
          onScroll={(e) => {
            scrollTop.value = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          ListHeaderComponent={header}
          ListFooterComponent={footer}
        />
      )}
    </Sheet>
  );
}
const styles = StyleSheet.create({
  evidence: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  match: {
    minHeight: size.target,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  details: { flex: 1, gap: spacing.xs },
  info: { paddingVertical: spacing.md, textAlign: 'center' },
  title: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
});
