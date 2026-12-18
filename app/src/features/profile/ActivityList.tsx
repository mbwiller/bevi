import type { FeedItem, Profile, RankedBev } from '@bevi/shared';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useIsMutating } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, type ReactElement, type RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { FOLLOW_MUTATION, flattenPages, useMe, useTasteProfile, useUserFeed, useUserRankings } from '@/api/hooks';
import { Announce } from '@/components/Announce';
import { Arrive, useArrival } from '@/components/Arrive';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { FeedPost } from '@/components/FeedPost';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { Skeleton } from '@/components/Skeleton';
import { TasteProfile } from '@/components/TasteProfile';
import { FeedPostItem } from '@/features/feed/FeedPostItem';
import { PostCommentsSheet } from '@/features/feed/PostCommentsSheet';
import { useFeedPostActions } from '@/features/feed/useFeedPostActions';
import { OwnPostSheet } from '@/features/feed/OwnPostSheet';
import { SafetyFlow } from '@/features/safety/SafetyFlow';
import { useBack } from '@/lib/useBack';
import { categoryById } from '@/lib/categories';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { spacing, type, useTheme } from '@/theme';
import { openPlace } from '@/features/places/openPlace';

import { tasteReadout } from './tasteReadout';

/** A row of the Activity list: a post (you and people you follow) or a plain ranking (anyone else). */
export type ActivityRow = RankedBev | FeedItem;

export type ProfileTab = 'activity' | 'taste';

const TABS = [
  { id: 'activity', label: 'Activity', icon: 'file-text' as const },
  { id: 'taste', label: 'Taste Profile', icon: 'chart-no-axes-column' as const },
];

export function parseProfileTab(v: string | string[] | undefined): ProfileTab {
  return v === 'taste' ? 'taste' : 'activity';
}

export interface ActivityListProps {
  /** Whose rankings: newest first, as FeedPosts. */
  profile: Profile;
  /** Your own profile: "You Bev'd …" and first-person empty copy. */
  self: boolean;
  /** The viewer follows this person. With `self`, Activity shows posts (hearts, comments); otherwise plain rankings. */
  following?: boolean;
  /** Everything above the tabs (hero, buttons, rows, stat cards); scrolls with the list. */
  header: ReactElement;
  /** When an enclosing profile has its own navigation, show just its posts. */
  hideTabs?: boolean;
  tab: ProfileTab;
  onTab: (tab: ProfileTab) => void;
  /** The Activity empty state's action (your own profile: rank your first Bev). */
  onEmptyAction?: () => void;
  /** Pull to refresh: refetch the header's queries too. The rankings refetch here. */
  onRefresh?: () => unknown;
  /** Extra space under the last row, for a pushed screen (no tab bar) to clear the home indicator. */
  bottomInset?: number;
  /** For `scrollToIndex({ index: 0 })`: brings the first post up under the screen header. */
  listRef?: RefObject<FlashListRef<ActivityRow> | null>;
}

/**
 * The scrolling body of a profile: the header, Activity · Taste Profile tabs, then the user's
 * posts (`feed.listUser`, as the Feed shows them) for you and people you follow, else their rankings
 * (`rankings.listUser`) as plain FeedPosts; infinite scroll. Taste Profile shows `stats.getTasteProfile`:
 * the preference read-out over a TasteBar per category.
 */
export function ActivityList({ profile, self, following = false, header, hideTabs = false, tab, onTab, onEmptyAction, onRefresh, bottomInset = 0, listRef }: ActivityListProps) {
  const { colors } = useTheme();
  const router = useRouter();
  // Posts for you and people you follow (feed.listUser returns nothing for anyone else); follow or
  // unfollow flips `following`, which swaps the query without a reload.
  // Not while a follow or unfollow of this person is in flight: the optimistic flag runs ahead of the server, and feed.listUser would come back empty.
  const followPending = useIsMutating({ mutationKey: FOLLOW_MUTATION, predicate: (m) => m.state.variables === profile.id }) > 0;
  const posts = self || (following && !followPending);
  const rankingsQuery = useUserRankings(posts ? undefined : profile.id);
  const postsQuery = useUserFeed(posts ? profile.id : undefined);
  const query = posts ? postsQuery : rankingsQuery;
  const items = useMemo<ActivityRow[]>(
    () => (posts ? flattenPages(postsQuery.data) : flattenPages(rankingsQuery.data)),
    [posts, postsQuery.data, rankingsQuery.data],
  );
  const data = tab === 'activity' ? items : [];
  // Taste Profile: fetched only while its tab is open. The server already drops the alcoholic three
  // unless viewer and owner are both 21+; dropping them here too keeps an under-21 viewer safe.
  const canSeeAlcohol = useMe().data?.canSeeAlcohol ?? false;
  const tasteQuery = useTasteProfile(tab === 'taste' ? profile.id : undefined);
  const first = profile.displayName.split(' ')[0] || `@${profile.handle}`;
  const tasteRows = useMemo(
    () => (tasteQuery.data ?? []).filter((r) => canSeeAlcohol || !categoryById(r.categoryId)?.isAlcoholic),
    [tasteQuery.data, canSeeAlcohol],
  );
  const readout = useMemo(() => tasteReadout(tasteRows, self ? undefined : first), [tasteRows, self, first]);
  const shown = tab === 'taste' ? tasteQuery : query;
  const { refreshing, onRefresh: pull } = usePullToRefresh(() => Promise.all([shown.refetch(), onRefresh?.()]));
  const { renderItem: renderPost, commentsFor, closeComments, postGone, notice, safety, ownPost } = useFeedPostActions({ linkActors: false });
  // Blocking the person whose Activity this is leaves their profile: it now reads as not found.
  const back = useBack();
  // Arrive: what replaces each tab's skeleton rises in once; later pages and rows scrolled into view
  // hold still. Pending counts only while that tab shows its skeleton (the taste query is disabled,
  // so pending, whenever its tab is closed).
  const activityArrival = useArrival(tab === 'activity' && query.isPending);
  const tasteArrival = useArrival(tab === 'taste' && tasteQuery.isPending);

  const renderItem = useCallback(
    ({ item }: { item: ActivityRow }) => (
      <Arrive progress={activityArrival}>
        {'actor' in item ? (
          renderPost({ item })
        ) : (
          <FeedPost
            actor={profile}
            you={self}
            bev={item.bev}
            score={item.score}
            bucket={item.bucket}
            note={item.note}
            time={item.createdAt}
            place={item.venue?.name}
            // The map has this person's pins when they are the viewer; for anyone else it may not.
            onPlace={self ? openPlace(router, item.venue, 'mine') : undefined}
            onOpen={() => router.push({ pathname: '/bev/[id]', params: { id: item.bev.id } })}
          />
        )}
      </Arrive>
    ),
    [profile, self, router, renderPost, activityArrival],
  );

  const listHeader = (
    <View>
      {header}
      {!hideTabs ? <SegmentedTabs variant="underline-icon" tabs={TABS} value={tab} onChange={(id) => onTab(parseProfileTab(id))} /> : null}
    </View>
  );

  const empty =
    tab === 'taste' ? (
      tasteQuery.isPending ? (
        <View accessibilityLabel="Loading" testID="taste-skeleton" style={styles.tasteSkeleton}>
          <Skeleton variant="text" />
          <Skeleton variant="text" />
          <Skeleton variant="text" />
          <Skeleton variant="text" />
        </View>
      ) : (
        <Arrive progress={tasteArrival}>
          {tasteQuery.isError ? (
            <ErrorState error={tasteQuery.error} onRetry={() => void tasteQuery.refetch()} />
          ) : tasteRows.length > 0 ? (
            <TasteProfile rows={tasteRows} readout={readout} />
          ) : self ? (
            <EmptyState
              icon="chart-no-axes-column"
              title="No taste profile yet"
              body="Rank a few Bevs and your categories will show up here."
              action="Rank your first Bev"
              onAction={onEmptyAction}
            />
          ) : (
            <EmptyState icon="chart-no-axes-column" title="No taste profile yet" body="Their taste profile will show up here." />
          )}
        </Arrive>
      )
    ) : query.isPending ? (
      <View accessibilityLabel="Loading" testID="activity-skeleton">
        <Skeleton variant="post" />
        <Skeleton variant="post" />
      </View>
    ) : (
      <Arrive progress={activityArrival}>
        {query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : self ? (
          <EmptyState
            icon="file-text"
            title="Your rankings will show up here"
            body="Rank a Bev and it lands on your profile."
            action="Rank your first Bev"
            onAction={onEmptyAction}
          />
        ) : (
          <EmptyState icon="file-text" title={`${first} hasn't Bev'd anything yet`} body="Their rankings will show up here." />
        )}
      </Arrive>
    );

  return (
    <View style={styles.fill}>
      <Announce text={notice} />
      {notice ? (
        <Text style={[type.body, styles.notice, { color: colors.textSecondary }]} role="alert" accessibilityLiveRegion="polite">
          {notice}
        </Text>
      ) : null}
      <FlashList
        ref={listRef}
        data={data}
        renderItem={renderItem}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={<>{empty}</>}
        ListFooterComponent={tab === 'activity' && query.isFetchingNextPage ? <Skeleton variant="post" /> : <View testID="activity-foot" style={[styles.foot, { height: spacing.xxl + bottomInset }]} />}
        onEndReached={() => {
          if (tab === 'activity' && query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshing={refreshing}
        onRefresh={pull}
      />
      <PostCommentsSheet eventId={commentsFor} onClose={closeComments} onGone={postGone} />
      <SafetyFlow {...safety} onBlocked={back} />
      <OwnPostSheet {...ownPost} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  foot: { height: spacing.xxl },
  tasteSkeleton: { gap: spacing.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.gutter },
  notice: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
});
