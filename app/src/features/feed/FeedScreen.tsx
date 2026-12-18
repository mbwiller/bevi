import type { ExplorePost, FeedItem } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { flattenPages, restartExplore, useFeed, useStats, useUnreadNotificationCount, useUserFeed } from '@/api/hooks';
import { keys } from '@/api/keys';
import { Announce } from '@/components/Announce';
import { Arrive, useArrival } from '@/components/Arrive';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header, type HeaderAction } from '@/components/Header';
import { SearchBar } from '@/components/SearchBar';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Skeleton } from '@/components/Skeleton';
import { FirstPick, PICK_VIEWABILITY, useFirstPicks, usePickViews, type PickRow } from '@/features/discovery/FirstPicks';
import { LocalPicksButton } from '@/features/discovery/LocalPicksButton';
import { FeedPeople, recentPeople } from '@/features/gather/FeedPeople';
import { PhotoStories, type StoryPosition } from '@/features/gather/PhotoStories';
import { ThemePicker } from '@/features/gather/ThemePicker';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { spacing, type, useTheme } from '@/theme';

import { BevOfPeriod } from './BevOfPeriod';
import { SafetyFlow } from '../safety/SafetyFlow';
import { OwnPostSheet } from './OwnPostSheet';
import { PostCommentsSheet } from './PostCommentsSheet';
import { POST_GONE, useFeedPostActions } from './useFeedPostActions';
import { useExplorePosts } from './useExplorePosts';

// Kept exported from here for existing imports.
export { POST_GONE };

const SEARCH_PLACEHOLDER = 'Search a Bev or a person';
/** The bell's badge stops counting here; its spoken name still says the whole count. */
const MAX_BADGE = 99;

export type FeedSegment = 'feed' | 'explore';

const SEGMENTS = [
  { id: 'feed', label: 'Your feed' },
  { id: 'explore', label: 'Explore' },
];

/** `?segment=explore` opens Explore; anything else is Your feed. */
export function parseFeedSegment(v: string | string[] | undefined): FeedSegment {
  return v === 'explore' ? 'explore' : 'feed';
}

/** A row of the one list: a post in Your feed, or a read-only post in Explore. */
type Row = PickRow | { kind: 'post'; item: FeedItem } | { kind: 'explore'; item: ExplorePost };

function PostSkeletons({ count }: { count: number }) {
  return (
    <View testID="feed-skeleton">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} variant="post" />
      ))}
    </View>
  );
}

/**
 * Feed (§6.4): the header's bell (Notifications, with the unread count) and Find people, the filled search bar (opens the Search tab with its panel up), Bev of the day and week (M-05), then the
 * "Your feed · Explore" tabs (`?segment=explore`, M-04).
 *
 * Your feed: followed users' rankings, newest first, 20 per page, each with a heart (tap it, or
 * double-tap the post, to like) and a comment bubble that opens the post's comments in a sheet.
 * Following nobody → "Follow friends to see their Bevs" under the tabs while the Bev of the day and week stay.
 *
 * Explore: rankings by people you don't follow, most popular first, as plain read-only posts with
 * the author's Follow pill (`useExplorePosts`). Pull to refresh starts a fresh sequence.
 */
export function FeedScreen() {
  const { colors, gather } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ segment?: string }>();
  const segment = parseFeedSegment(params.segment);
  const exploring = segment === 'explore';
  const stats = useStats();
  const [friendId, setFriendId] = useState<string>();
  const [themes, setThemes] = useState(false);
  const [story, setStory] = useState<StoryPosition | null>(null);
  const everyone = useFeed();
  const people = useMemo(() => recentPeople(flattenPages(everyone.data)), [everyone.data]);
  const selected = gather && !exploring && people.some((p) => p.id === friendId) ? friendId : undefined;
  const personal = useUserFeed(selected);
  const feed = selected ? personal : everyone;
  const { renderItem: renderPost, commentsFor, openComments, closeComments, postGone, notice, safety: postSafety, ownPost } =
    useFeedPostActions({ onStory: gather ? setStory : undefined });
  const explore = useExplorePosts(exploring);
  const { renderItem: renderExplore } = explore;
  const qc = useQueryClient();

  const posts = useMemo(() => flattenPages(feed.data), [feed.data]);
  const followingNobody = stats.data?.following === 0;
  const showPicks = !exploring && !selected && followingNobody && !feed.isPending && !feed.isError;
  const picks = useFirstPicks(showPicks, 3);
  const onView = usePickViews<Row>(picks.rows.flatMap(row => row.view ?? []));
  const rows = useMemo<Row[]>(
    () =>
      exploring
        ? explore.posts.map((item) => ({ kind: 'explore', item }))
        : [...picks.rows, ...posts.map((item) => ({ kind: 'post' as const, item }))],
    [exploring, explore.posts, posts, picks.rows],
  );
  // Arrive: each segment's first page rises in once, in place of its skeleton; later pages and
  // rows scrolled into view hold still. Pending counts only while that segment shows its skeleton
  // (Explore's query is disabled, so pending, until Explore is opened).
  const feedArrival = useArrival(!exploring && feed.isPending);
  const exploreArrival = useArrival(exploring && explore.query.isPending);
  const renderItem = useCallback(
    ({ item: row }: { item: Row }) =>
      row.kind === 'pick' ? (
        <FirstPick row={row}
          onOpen={() => router.push({ pathname: '/bev/[id]', params: { id: row.item.id } })}
          onRank={() => router.push({ pathname: '/rank/[bevId]', params: { bevId: row.item.id } })} />
      ) : row.kind === 'post' ? (
        <Arrive progress={feedArrival}>{renderPost({ item: row.item })}</Arrive>
      ) : (
        <Arrive progress={exploreArrival}>{renderExplore(row.item)}</Arrive>
      ),
    [renderPost, renderExplore, feedArrival, exploreArrival, router],
  );


  const findPeople = useCallback(() => router.push('/people'), [router]);

  // The bell (T-31): the unread count as a badge (none at 0, while loading or after a failed read),
  // and said in its name, since the badge itself is not read out.
  const unread = useUnreadNotificationCount().data ?? 0;
  const actions = useMemo<HeaderAction[]>(
    () => [
      {
        icon: 'bell',
        label: unread > 0 ? `Notifications, ${unread} unread` : 'Notifications',
        badge: unread > 0 ? Math.min(unread, MAX_BADGE) : undefined,
        onPress: () => router.push('/notifications'),
      },
      { icon: 'user-plus', label: 'Find people', onPress: findPeople },
    ],
    [unread, router, findPeople],
  );

  const followPrompt = (
    <EmptyState
      icon="users"
      title="Follow friends to see their Bevs"
      body="Their rankings show up here."
      action="Find people"
      onAction={findPeople}
    />
  );

  const introduction = picks.rows.length > 0 ? (
    <View style={styles.intro}>
      <Text style={[type.heading, { color: colors.text }]} accessibilityRole="header">
        {picks.cold ? 'Popular on Bevi' : 'What to try next'}
      </Text>
      <Text style={[type.body, { color: colors.textSecondary }]}>Save a drink or rank one you’ve tried.</Text>
    </View>
  ) : !exploring && !selected && followingNobody && posts.length > 0 ? followPrompt : null;

  const header = gather ? (
    <View>
      <FeedPeople people={people} selected={selected} exploring={exploring}
        onFilter={(id) => {
          setFriendId(id);
          if (exploring) router.setParams({ segment: 'feed' });
        }}
        onExplore={() => router.setParams({ segment: 'explore' })} />
      {exploring || (!feed.isPending && posts.length === 0) ? <BevOfPeriod /> : null}
      {!exploring && !selected && followingNobody ? <LocalPicksButton /> : null}
      {introduction}
    </View>
  ) : (
    <View>
      <Pressable
        onPress={() => router.push({ pathname: '/add', params: { focus: '1' } })}
        accessibilityRole="search"
        accessibilityLabel={SEARCH_PLACEHOLDER}
        style={styles.search}
      >
        {/* The bar is a doorway to the Search tab, which opens with its bar focused: it never takes focus itself. */}
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <SearchBar variant="filled" placeholder={SEARCH_PLACEHOLDER} />
        </View>
      </Pressable>
      <BevOfPeriod />
      <SegmentedTabs
        tabs={SEGMENTS}
        value={segment}
        onChange={(id) => router.setParams({ segment: parseFeedSegment(id) })}
      />
      {!exploring && followingNobody ? <LocalPicksButton /> : null}
      {introduction}
    </View>
  );

  const xq = explore.query;
  const empty = exploring ? (
    xq.isPending ? (
      <PostSkeletons count={3} />
    ) : (
      <Arrive progress={exploreArrival}>
        {xq.isError ? (
          <ErrorState error={xq.error} onRetry={() => void xq.refetch()} />
        ) : (
          <EmptyState icon="sparkles" title={EXPLORE_EMPTY_TITLE} body={EXPLORE_EMPTY_BODY} />
        )}
      </Arrive>
    )
  ) : feed.isPending ? (
    <PostSkeletons count={3} />
  ) : (
    <Arrive progress={feedArrival}>
      {feed.isError ? (
        <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
      ) : followingNobody ? (
        followPrompt
      ) : (
        <EmptyState icon="newspaper" title="No Bevs from friends yet" body="When people you follow Bev something, it shows up here." />
      )}
    </Arrive>
  );

  // The segment's paging and refresh. Explore never asks for its next page while a fresh sequence is
  // loading: that page's cursor belongs to the old sequence.
  const footer = exploring ? (
    xq.isFetchingNextPage ? (
      <PostSkeletons count={1} />
    ) : xq.isFetchNextPageError ? (
      <ErrorState error={xq.error} onRetry={() => void xq.fetchNextPage()} />
    ) : (
      <View style={styles.foot} />
    )
  ) : feed.isFetchingNextPage ? (
    <PostSkeletons count={1} />
  ) : feed.isFetchNextPageError ? (
    <ErrorState error={feed.error} onRetry={() => void feed.fetchNextPage()} />
  ) : (
    <View style={styles.foot} />
  );
  const onEndReached = () => {
    if (exploring) {
      if (xq.hasNextPage && !xq.isFetching && !xq.isFetchNextPageError) void xq.fetchNextPage();
    } else if (feed.hasNextPage && !feed.isFetching && !feed.isFetchNextPageError) void feed.fetchNextPage();
  };
  const { refreshing, onRefresh } = usePullToRefresh(() =>
    Promise.all([
      exploring ? restartExplore(qc) : Promise.all([everyone.refetch(), selected && personal.refetch(), stats.refetch()]),
      qc.invalidateQueries({ queryKey: keys.bevOfPeriod() }),
      showPicks && picks.query.refetch(),
    ]),
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Header wordmark actions={gather ? [
        { icon: 'search', label: SEARCH_PLACEHOLDER, onPress: () => router.push({ pathname: '/add', params: { focus: '1' } }) },
        ...actions,
        { icon: 'sparkles', label: 'Choose a theme', onPress: () => setThemes(true) },
      ] : actions} />
      <Announce text={notice} />
      {notice ? (
        <Text style={[type.body, styles.notice, { color: colors.textSecondary }]} role="alert" accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      <FlashList
        testID="feed-list"
        // On the first feed, recommendations can arrive above an existing post.
        // Keep the introduction in view while preserving normal feed anchoring.
        maintainVisibleContentPosition={showPicks ? { disabled: true } : undefined}
        data={rows}
        renderItem={renderItem}
        keyExtractor={keyOf}
        getItemType={typeOf}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={picks.rows.length ? <>{followPrompt}{footer}</> : footer}
        viewabilityConfig={PICK_VIEWABILITY}
        onViewableItemsChanged={onView}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
      <PostCommentsSheet eventId={commentsFor} onClose={closeComments} onGone={postGone} />
      <SafetyFlow {...postSafety} />
      <SafetyFlow {...explore.safety} />
      <OwnPostSheet {...ownPost} />
      <ThemePicker open={themes} onClose={() => setThemes(false)} />
      {gather && !exploring ? <PhotoStories posts={posts} position={story} change={setStory} reply={openComments} /> : null}
    </SafeAreaView>
  );
}

const keyOf = (r: Row) => `${r.kind}-${r.item.id}`;
const typeOf = (r: Row) => r.kind;

export const EXPLORE_EMPTY_TITLE = 'Nothing popular yet';
export const EXPLORE_EMPTY_BODY = "Popular Bevs from people you don't follow show up here.";

const styles = StyleSheet.create({
  intro: { gap: spacing.xs, padding: spacing.gutter },
  screen: { flex: 1 },
  search: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  foot: { height: spacing.xxl },
  notice: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
});
