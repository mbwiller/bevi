import type { BevSearchResult, ProfileRow } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { flattenPages, useCatalogSearch, useMe, useUserSearch } from '@/api/hooks';
import { restartPagedQuery } from '@/api/hooks/util';
import { keys } from '@/api/keys';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { SectionHeader } from '@/components/SectionHeader';
import { Skeleton } from '@/components/Skeleton';
import { UserRow } from '@/components/UserRow';
import { useRecents, type RecentBev } from '@/features/add-bev/recents';
import { useFollowToggle } from '@/features/people/FollowButton';
import { PeopleSkeleton } from '@/features/people/PeopleList';
import { QuickLogRail, QUICK_RECENT } from '@/features/tastings/QuickLogRail';
import { visibleCategories } from '@/lib/categories';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { spacing, type, useTheme } from '@/theme';

import { RecentRow, ResultRow, useOpenBev } from './BevRows';
import { footLift, keyboardTop } from './keyboardLift';
import { bevQueryFor, searchMode } from './panel';
import { usePopularBevs } from './popular';
import { useSearchViewerState } from './viewerState';
import { captureUsage } from '@/features/usage/events';

export const ADD_NEW = "Can't find it? Add a new Bev";
export const POPULAR_TITLE = 'Popular on Bevi';
const SKELETON_ROWS = 4;
const POPULAR_SKELETON_ROWS = 3;

type Group = 'bevs' | 'people' | 'popular';

interface HeaderAction {
  label: string;
  onPress: () => void;
}

type Item =
  | { kind: 'header'; key: string; title: string; action?: HeaderAction }
  | { kind: 'recent'; key: string; bev: RecentBev }
  | { kind: 'bev'; key: string; bev: BevSearchResult }
  | { kind: 'person'; key: string; row: ProfileRow }
  | { kind: 'loading'; key: string; group: Group }
  | { kind: 'more'; key: string; group: 'Bevs' | 'People'; loading: boolean; disabled: boolean; failed: boolean; load: () => void }
  | { kind: 'stateError'; key: string; retry: () => void }
  | { kind: 'error'; key: string; error: unknown; retry: () => void };

const header = (title: string, action?: HeaderAction): Item => ({ kind: 'header', key: `h:${title}`, title, action });

/** Live pages can shift when a ranking/catalog edit changes relevance. */
function uniqueRows<T extends { id: string }>(rows: readonly T[]): T[] {
  const seen = new Set<string>();
  return rows.filter(row => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export interface SearchPanelProps {
  /** The bar's text as typed. */
  q: string;
  /** The bar's text, trimmed and debounced 250ms by the screen. */
  query: string;
  visible?: boolean;
}

/**
 * The Add Bev screen's results list (design system ScreenSearchResults), the body of the screen.
 * Idle (an empty bar): Recents, then "Popular on Bevi", the most popular Bevs you haven't ranked,
 * with "See all" opening Lists' Top tab. Typing searches Bevs and people at once; results are
 * grouped under "Bevs" (BevRows: tap to rank, or to open one you've ranked; plus to rank; bookmark
 * for Want to Try) and "People" (UserRows with Follow, which toggles optimistically). A query
 * starting with "@" is a handle, so it searches people only. A group or section holds its place
 * while it loads, shows its own error with Retry, and is left out when it has nothing. A sticky
 * "Can't find it? Add a new Bev" closes the bottom, kept above the keyboard, and turns primary when
 * no Bev matches. Your own profile never shows.
 */
export function SearchPanel({ q, query, visible = true }: SearchPanelProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors } = useTheme();
  const typed = q.trim();
  const idle = searchMode(q) === 'idle';
  const settled = !idle && query === typed;
  const activeQuery = idle ? '' : query;
  const bevQuery = bevQueryFor(activeQuery);
  const [refreshing, setRefreshing] = useState(false);

  const me = useMe();
  const meId = me.data?.id;
  const canSeeAlcohol = me.data?.canSeeAlcohol ?? false;
  const { recents, remember, forget } = useRecents(meId);
  const { open, rank } = useOpenBev(remember);
  const toggle = useFollowToggle();

  const popular = usePopularBevs(canSeeAlcohol, idle);
  const bevs = useCatalogSearch(bevQuery);
  const people = useUserSearch(activeQuery, { enabled: activeQuery.length > 0 });
  useEffect(() => {
    if (idle || settled || !activeQuery) return;
    // Keep cached rows visible while cancelling work for text the user has changed.
    if (bevQuery) void qc.cancelQueries({ queryKey: keys.bevs.catalog(bevQuery.trim().replace(/\s+/g, ' ').toLowerCase()), exact: true });
    void qc.cancelQueries({ queryKey: keys.users.search(activeQuery), exact: true });
  }, [qc, idle, settled, activeQuery, bevQuery]);

  // The server already age-filters; this keeps the alcoholic three out even if a result slips through.
  const allowed = useMemo(() => new Set(visibleCategories(canSeeAlcohol).map((c) => c.id)), [canSeeAlcohol]);
  const summaries = useMemo(
    () => (bevQuery ? uniqueRows(flattenPages(bevs.data)).filter((b) => allowed.has(b.categoryId)) : []),
    [bevQuery, bevs.data, allowed],
  );
  const viewerState = useSearchViewerState(summaries, !!bevQuery);
  const bevResults = viewerState.bevs;
  const peopleResults = useMemo(() => uniqueRows(flattenPages(people.data)).filter((r) => r.id !== meId), [people.data, meId]);

  const searching = activeQuery.length > 0;
  const bevFailed = searching && bevQuery.length > 0 && bevs.isError && !bevs.data;
  const peopleFailed = searching && people.isError && !people.data;
  const popularFailed = popular.query.isError && !popular.query.data;
  // A group still waiting for its first answer to this query holds its place.
  const bevLoading = searching && bevQuery.length > 0 && !bevFailed && !bevs.data;
  const peopleLoading = searching && !peopleFailed && !people.data;
  const popularLoading = !popularFailed && popular.query.isPending;
  const noBev = settled && bevQuery.length > 0 && bevs.isSuccess && !bevs.isPlaceholderData && !bevs.hasNextPage && bevResults.length === 0;

  // One completed first page per changed debounced query. The query itself is
  // used only in this ephemeral guard; only result counts leave the screen.
  const measuredQuery = useRef<{ owner?: string; query: string; sent: boolean }>({ query: '', sent: false });
  useEffect(() => {
    if (measuredQuery.current.query !== activeQuery || measuredQuery.current.owner !== meId) measuredQuery.current = { owner: meId, query: activeQuery, sent: false };
    if (!visible || !meId || !settled || !activeQuery || measuredQuery.current.sent) return;
    const response = bevQuery ? bevs : people;
    if (!response.isSuccess || response.isPlaceholderData || !response.data?.pages[0]) return;
    measuredQuery.current.sent = true;
    captureUsage('search', { source: bevQuery ? 'catalog' : 'people', resultCount: Math.min(10000, response.data.pages[0].items.length) });
  }, [activeQuery, meId, visible, settled, bevQuery, bevs.isSuccess, bevs.data, bevs.isPlaceholderData, people.isSuccess, people.data, people.isPlaceholderData]);

  const seeAll = useCallback(() => router.push({ pathname: '/lists', params: { tab: 'top' } }), [router]);

  const refresh = async () => {
    if (refreshing || (!idle && !settled)) return;
    setRefreshing(true);
    try {
      if (idle) await Promise.all([
        popular.query.refetch(), popular.viewerState.refetch(),
        qc.invalidateQueries({ queryKey: keys.rankings.mine(QUICK_RECENT), exact: true }),
        qc.invalidateQueries({ queryKey: keys.usuals.all }),
      ]);
      else await Promise.all([
        ...(bevQuery ? [restartPagedQuery(qc, keys.bevs.catalog(bevQuery.trim().replace(/\s+/g, ' ').toLowerCase()))] : []),
        restartPagedQuery(qc, keys.users.search(activeQuery)),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const items = useMemo<Item[]>(() => {
    if (idle) {
      const out: Item[] = recents.length
        ? [header('Recents'), ...recents.map((bev): Item => ({ kind: 'recent', key: `r:${bev.id}`, bev }))]
        : [];
      const top = header(POPULAR_TITLE, { label: 'See all', onPress: seeAll });
      if (popularFailed) out.push(top, { kind: 'error', key: 'e:popular', error: popular.query.error, retry: () => void popular.query.refetch() });
      else if (popular.bevs.length) out.push(top, ...popular.bevs.map((bev): Item => ({ kind: 'bev', key: `pop:${bev.id}`, bev })));
      else if (popularLoading) out.push(top, { kind: 'loading', key: 'l:popular', group: 'popular' });
      if (popular.bevs.length && popular.viewerState.isError) out.push({ kind: 'stateError', key: 's:popular', retry: () => void popular.viewerState.refetch() });
      return out;
    }
    if (!searching) return [];
    const out: Item[] = [];
    if (bevFailed) out.push(header('Bevs'), { kind: 'error', key: 'e:bevs', error: bevs.error, retry: () => void bevs.refetch() });
    else if (bevResults.length || bevs.hasNextPage) out.push(header('Bevs'), ...bevResults.map((bev): Item => ({ kind: 'bev', key: `b:${bev.id}`, bev })));
    else if (bevLoading) out.push(header('Bevs'), { kind: 'loading', key: 'l:bevs', group: 'bevs' });
    if (bevs.isRefetchError) out.push({ kind: 'error', key: 'r:bevs', error: bevs.error, retry: () => void bevs.refetch() });
    if (bevs.hasNextPage) out.push({
      kind: 'more', key: 'm:bevs', group: 'Bevs', loading: bevs.isFetchingNextPage,
      disabled: !settled || bevs.isFetching || bevs.isPlaceholderData, failed: bevs.isFetchNextPageError,
      load: () => { if (settled && !bevs.isFetching && !bevs.isPlaceholderData) void bevs.fetchNextPage({ cancelRefetch: false }); },
    });
    if (bevResults.length && viewerState.query.isError) out.push({ kind: 'stateError', key: 's:bevs', retry: () => void viewerState.query.refetch() });
    if (peopleFailed) out.push(header('People'), { kind: 'error', key: 'e:people', error: people.error, retry: () => void people.refetch() });
    else if (peopleResults.length || people.hasNextPage) out.push(header('People'), ...peopleResults.map((row): Item => ({ kind: 'person', key: `p:${row.id}`, row })));
    else if (peopleLoading) out.push(header('People'), { kind: 'loading', key: 'l:people', group: 'people' });
    if (people.isRefetchError) out.push({ kind: 'error', key: 'r:people', error: people.error, retry: () => void people.refetch() });
    if (people.hasNextPage) out.push({
      kind: 'more', key: 'm:people', group: 'People', loading: people.isFetchingNextPage,
      disabled: !settled || people.isFetching || people.isPlaceholderData, failed: people.isFetchNextPageError,
      load: () => { if (settled && !people.isFetching && !people.isPlaceholderData) void people.fetchNextPage({ cancelRefetch: false }); },
    });
    return out;
    // The query objects change identity every render; their error and refetch are what's read.
  }, [
    idle,
    searching,
    settled,
    bevs.isPlaceholderData,
    people.isPlaceholderData,
    recents,
    seeAll,
    popularFailed,
    popular.bevs,
    popularLoading,
    popular.query.error,
    popular.query.refetch,
    popular.viewerState.isError,
    popular.viewerState.refetch,
    bevFailed,
    bevResults,
    bevLoading,
    bevs.error,
    bevs.refetch,
    bevs.hasNextPage,
    bevs.isFetching,
    bevs.isFetchingNextPage,
    bevs.isFetchNextPageError,
    bevs.isRefetchError,
    bevs.fetchNextPage,
    viewerState.query.isError,
    viewerState.query.refetch,
    peopleFailed,
    peopleResults,
    peopleLoading,
    people.error,
    people.refetch,
    people.hasNextPage,
    people.isFetching,
    people.isFetchingNextPage,
    people.isFetchNextPageError,
    people.isRefetchError,
    people.fetchNextPage,
  ]);

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      switch (item.kind) {
        case 'header':
          return <SectionHeader title={item.title} action={item.action?.label} onAction={item.action?.onPress} />;
        case 'recent':
          return <RecentRow bev={item.bev} onPress={() => open(item.bev)} onForget={() => forget(item.bev.id)} />;
        case 'bev':
          return <ResultRow bev={item.bev} source={item.key.startsWith('pop:') ? 'popular' : 'catalog'} onOpen={(ranked) => open(item.bev, ranked)} onRank={() => rank(item.bev)} />;
        case 'person':
          return (
            <UserRow
              user={item.row}
              following={item.row.isFollowing}
              onFollow={() => toggle(item.row.id, item.row.isFollowing)}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.row.id } })}
            />
          );
        case 'loading':
          return item.group === 'people' ? (
            <PeopleSkeleton count={1} />
          ) : (
            <View accessibilityLabel={item.group === 'popular' ? 'Loading popular Bevs' : 'Loading Bevs'} aria-busy>
              {Array.from({ length: item.group === 'popular' ? POPULAR_SKELETON_ROWS : 1 }, (_, i) => (
                <Skeleton key={i} variant="row" />
              ))}
            </View>
          );
        case 'error':
          return <ErrorState error={item.error} onRetry={item.retry} />;
        case 'stateError':
          return (
            <View style={styles.pageControl}>
              <Text accessibilityRole="alert" style={[type.body, { color: colors.textSecondary }]}>Couldn't load saved state</Text>
              <Button variant="ghost" block onPress={item.retry}>Retry saved state</Button>
            </View>
          );
        case 'more':
          return (
            <View style={styles.pageControl}>
              {item.failed ? <Text accessibilityRole="alert" style={[type.body, { color: colors.textSecondary }]}>{`Couldn't load more ${item.group === 'Bevs' ? 'Bevs' : 'people'}`}</Text> : null}
              <Button variant="ghost" block loading={item.loading} disabled={item.disabled} onPress={item.load}
                accessibilityLabel={item.loading ? `Loading more ${item.group}` : `${item.failed ? 'Retry' : 'Load more'} ${item.group}`}>
                {`${item.failed ? 'Retry' : 'Load more'} ${item.group}`}
              </Button>
            </View>
          );
      }
    },
    [open, rank, forget, toggle, router, colors.textSecondary],
  );

  let body;
  if (items.length || idle) {
    body = (
      <FlashList
        key={idle ? 'idle' : activeQuery}
        // Off, as in BevList: left on (FlashList's default) it holds the rows on screen in place when
        // rows are added above them. On iOS Recents arrive from storage after Popular is showing, and
        // a Bev just opened goes to the top of Recents, so both landed above the top edge, out of sight.
        maintainVisibleContentPosition={{ disabled: true }}
        data={items}
        ListHeaderComponent={idle && meId ? <QuickLogRail key={meId} ownerId={meId} canSeeAlcohol={canSeeAlcohol} /> : null}
        ListEmptyComponent={idle ? <EmptyState icon="search" title="Find a Bev or a friend" body="Search Bevs by name, brand or flavor, and people by name or @handle." /> : null}
        renderItem={renderItem}
        keyExtractor={(i) => i.key}
        getItemType={(i) => i.kind}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshing={refreshing}
        onRefresh={() => void refresh()}
      />
    );
  } else if (!settled) {
    body = (
      <View accessibilityLabel="Loading results" aria-busy>
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <Skeleton key={i} variant="row" />
        ))}
      </View>
    );
  } else {
    body = <EmptyState icon="search" title={`No Bevs or people match "${query}"`} body="Check the spelling, or add the Bev to Bevi." />;
  }

  const lift = useKeyboardLift();

  return (
    <View ref={lift.ref} onLayout={lift.measure} style={styles.wrap}>
      <View style={styles.body}>{body}</View>
      <View style={[styles.foot, { borderTopColor: colors.border, backgroundColor: colors.surface, marginBottom: lift.by }]}>
        <Button variant={noBev ? 'primary' : 'outlined'} block icon="circle-plus" onPress={() => router.push('/add/new')}>
          {ADD_NEW}
        </Button>
      </View>
    </View>
  );
}

/**
 * How far to raise the list's foot so the keyboard never covers it. The list ends above the tab
 * bar, so only the part of the keyboard taller than what lies below the list hides anything:
 * measure the list's bottom in the window, then compare it with the keyboard's top
 * (`keyboardLift.ts`, which explains why the web reads `window.innerHeight`).
 */
function useKeyboardLift() {
  const inset = useKeyboardInset();
  const { height } = useWindowDimensions();
  const ref = useRef<View>(null);
  const [bottom, setBottom] = useState<number | null>(null);
  const measure = useCallback(() => {
    ref.current?.measureInWindow?.((_x, y, _w, h) => setBottom(y + h));
  }, []);
  // Opening the keyboard can pan the page: measure again whenever the inset changes.
  useEffect(() => {
    if (inset > 0) measure();
  }, [inset, measure]);
  const layoutHeight = Platform.OS === 'web' && typeof window !== 'undefined' ? window.innerHeight : height;
  const by = inset > 0 && bottom != null ? footLift(bottom, keyboardTop(layoutHeight, inset)) : 0;
  return { ref, measure, by };
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { flex: 1 },
  pageControl: { paddingVertical: spacing.sm, paddingHorizontal: spacing.gutter, gap: spacing.xs },
  foot: { paddingVertical: spacing.md, paddingHorizontal: spacing.gutter, borderTopWidth: 1 },
});
