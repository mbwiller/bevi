import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { flattenPages, useAppConfig, useWantToTry } from '@/api/hooks';
import { supportsUsuals } from '@/api/hooks/usuals';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { SkeletonRows } from '@/features/lists/BevList';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { spacing, type, useTheme } from '@/theme';

import { ShelfCard } from './ShelfCard';
import { groupDrinks, namedEntries, type Shelf, type ShelfEntry } from './shelfModel';
import { useShelves } from './useShelves';

export function Shelves({ filter, clear }: { filter?: string; clear: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();
  const showUsuals = supportsUsuals(useAppConfig().data?.drinkOrdersEnabled === true);
  const { canSeeAlcohol, ranked, rankings, shelves, shelf, mine, detail, list, waiting } = useShelves(filter);
  const saved = useWantToTry();
  const bookmarks = useMemo(() => flattenPages(saved.data), [saved.data]);
  const groups = useMemo(() => groupDrinks(ranked, bookmarks, canSeeAlcohol), [ranked, bookmarks, canSeeAlcohol]);
  const entries = useMemo(() => shelf?.list
    ? namedEntries(list, ranked, bookmarks, canSeeAlcohol)
    : groups.get(shelf?.id ?? '') ?? [], [shelf, groups, list, ranked, bookmarks, canSeeAlcohol]);
  const partial = !!(rankings.hasNextPage || saved.hasNextPage);
  const paging = rankings.isFetchingNextPage || saved.isFetchingNextPage;
  const loadMore = () => {
    if (rankings.hasNextPage && !rankings.isFetching) void rankings.fetchNextPage();
    if (saved.hasNextPage && !saved.isFetching) void saved.fetchNextPage();
  };
  const { refreshing, onRefresh } = usePullToRefresh(() => Promise.all([
    rankings.refetch(), saved.refetch(), api.lists && mine.refetch(), shelf?.list && detail.refetch(),
  ]));
  const open = useCallback((id: string) => router.push({ pathname: '/bev/[id]', params: { id } }), [router]);
  const openList = () => shelf?.list && router.push({ pathname: '/list/[id]', params: { id: shelf.list.id } });
  const renderShelf = useCallback(({ item }: { item: Shelf }) => (
    <ShelfCard shelf={item} entries={groups.get(item.id) ?? []} partial={partial}
      open={() => router.setParams({ shelf: item.id })} openDrink={open} />
  ), [groups, partial, open, router]);
  const renderDrink = useCallback(({ item }: { item: ShelfEntry }) => (
    <BevRow bev={item.bev} score={item.ranking?.score} bucket={item.ranking?.bucket} showImage actions={false}
      meta={item.ranking ? 'Your score' : item.ranked ? "Bev'd" : item.saved ? 'Want to Try' : 'On this shelf'}
      onPress={() => open(item.bev.id)} />
  ), [open]);
  const footer = (
    <View style={styles.footer}>
      {rankings.isError || saved.isError || mine.isError ? (
        <ErrorState error={rankings.error ?? saved.error ?? mine.error} onRetry={onRefresh} />
      ) : null}
      {partial ? <>
        <Text style={[type.caption, { color: colors.textSecondary }]}>
          More drinks are available. Shelf counts and personal scores update as you load them.
        </Text>
        <Button block loading={paging} disabled={rankings.isFetching || saved.isFetching} onPress={loadMore}>
          {rankings.isFetchNextPageError || saved.isFetchNextPageError ? 'Retry loading drinks' : 'Load more drinks'}
        </Button>
      </> : null}
      {!filter ? (
        <View style={styles.links}>
          <Button variant="ghost" onPress={() => router.setParams({ tab: 'bevd' })}>Bev'd</Button>
          <Button variant="ghost" onPress={() => router.setParams({ tab: 'top' })}>Top</Button>
        </View>
      ) : null}
    </View>
  );

  if (waiting || rankings.isPending || saved.isPending) return <SkeletonRows count={3} />;
  if (filter) {
    const header = <Header title={shelf?.label ?? 'Shelves'} onBack={clear}
      actions={shelf?.list && list?.list.canEdit ? [{ icon: 'list', label: 'Edit shelf', onPress: openList }] : []} />;
    if (!shelf || (shelf.list && (detail.isError || !list?.list.canEdit))) {
      return <>{header}{mine.isError || detail.isError ?
        <ErrorState error={mine.error ?? detail.error} onRetry={onRefresh} /> :
        <EmptyState title="Shelf unavailable" body="Choose another shelf." action="My shelves" onAction={clear} />}</>;
    }
    return (
      <>
        {header}
        <FlashList key={shelf.id} data={entries} renderItem={renderDrink} keyExtractor={(item) => item.bev.id}
          refreshing={refreshing} onRefresh={onRefresh}
          ListHeaderComponent={
            <View style={styles.detail}>
              {entries.length ? <ShelfCard shelf={shelf} entries={entries} openDrink={open} partial={!shelf.list && partial} /> : null}
              <Button variant="primary" style={styles.seeRankings} icon="chart-no-axes-column" onPress={() =>
                router.push({ pathname: '/profile', params: { tab: 'rankings', shelf: shelf.id } })}>
                See rankings in You
              </Button>
            </View>
          }
          ListEmptyComponent={partial && !shelf.list || rankings.isError || saved.isError ? null :
            <EmptyState title="Nothing on this shelf yet" body="Add a drink to get started."
              action={shelf.list ? 'Edit shelf' : 'Find a Bev'} onAction={shelf.list ? openList : () => router.push('/add')} />}
          ListFooterComponent={footer}
        />
      </>
    );
  }
  return (
    <FlashList key="overview" data={shelves} keyExtractor={(item) => item.id} renderItem={renderShelf}
      refreshing={refreshing} onRefresh={onRefresh}
      ListHeaderComponent={
        <>
          <View style={[styles.links, styles.shortcuts]}>
            <Button variant="ghost" icon="heart" onPress={() => router.setParams({ tab: 'recommended' })}>
              For you
            </Button>
            {showUsuals ? (
              <Button variant="ghost" icon="lock" onPress={() => router.push('/lists/usuals')}>
                My usuals
              </Button>
            ) : null}
          </View>
          {!ranked.length && !bookmarks.length && !partial && !rankings.isError && !saved.isError ?
            <EmptyState title="Start your shelves" body="Rank or save a Bev and it will appear here."
              action="Find a Bev" onAction={() => router.push('/add')} /> : null}
        </>
      }
      ListFooterComponent={footer} />
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.xxl, gap: spacing.md },
  links: { flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap' },
  shortcuts: { marginHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: spacing.md, rowGap: spacing.sm },
  detail: { paddingTop: spacing.sm, marginBottom: spacing.sm },
  seeRankings: { alignSelf: 'stretch', marginHorizontal: spacing.gutter },
});
