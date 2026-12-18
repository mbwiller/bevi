import type { RankedBev } from '@bevi/shared';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { SkeletonRows } from '@/features/lists/BevList';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { radius, size, spacing, type, useTheme } from '@/theme';

import { ScoreChart, ScoreRow } from './ScoreChart';
import { rankingsOnShelf } from './shelfModel';
import { useShelves } from './useShelves';

export function GatherRankings({ filter, refresh }: { filter?: string; refresh: () => unknown }) {
  const router = useRouter();
  const { colors } = useTheme();
  const { canSeeAlcohol, ranked, rankings, shelves, shelf, mine, detail, list, waiting } = useShelves(filter);
  const [chooser, setChooser] = useState(false);
  const [selected, setSelected] = useState<string>();
  const listRef = useRef<FlashListRef<RankedBev>>(null);
  const rows = useMemo(
    () => filter && !shelf ? [] : rankingsOnShelf(ranked, canSeeAlcohol, shelf, list),
    [filter, ranked, canSeeAlcohol, shelf, list],
  );
  const active = rows.some((r) => r.bev.id === selected) ? selected : rows[0]?.bev.id;
  const choose = (shelfId: string) => {
    setChooser(false);
    setSelected(undefined);
    router.setParams({ tab: 'rankings', shelf: shelfId });
  };
  const selectRow = useCallback((id: string) => {
    setSelected(id);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);
  const render = useCallback(({ item, index }: { item: RankedBev; index: number }) =>
    <ScoreRow item={item} index={index} active={item.bev.id === active} onSelect={selectRow} />, [active, selectRow]);
  const { refreshing, onRefresh } = usePullToRefresh(() => Promise.all([
    rankings.refetch(), api.lists && mine.refetch(), shelf?.list && detail.refetch(), refresh(),
  ]));
  const more = () => {
    if (rankings.hasNextPage && !rankings.isFetching) void rankings.fetchNextPage();
  };
  const unavailable = !!filter && (!shelf || (shelf.list && !list?.list.canEdit));
  const error = rankings.error ?? (filter?.startsWith('list-') ? mine.error ?? detail.error : null);
  const loading = rankings.isPending || waiting;
  const header = (
    <View>
      <View style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Filter rankings, ${shelf?.label ?? 'All shelves'}`}
          onPress={() => setChooser(true)} style={({ pressed }) => [styles.filter, { borderColor: colors.borderStrong }, pressed && styles.pressed]}>
          <Icon name="list" color={colors.text} size={spacing.lg} />
          <Text style={[type.body, styles.filterName, { color: colors.text }]} numberOfLines={1}>{shelf?.label ?? 'All shelves'}</Text>
          <Icon name="chevron-down" size={spacing.lg} />
        </Pressable>
        <Text style={[type.caption, { color: colors.textSecondary }]}>Score / 10</Text>
      </View>
      <ScoreChart rows={rows} selectedId={active} select={setSelected}
        open={(id) => router.push({ pathname: '/bev/[id]', params: { id } })} />
    </View>
  );
  const empty = loading ? <SkeletonRows count={3} /> :
    error ? <ErrorState error={error} onRetry={onRefresh} /> :
    unavailable ? <EmptyState title="Shelf unavailable" body="Choose another shelf." action="All shelves" onAction={() => choose('')} /> :
    rankings.hasNextPage ? <Text style={[type.body, styles.more, { color: colors.textSecondary }]}>
      No matches in the rankings loaded so far.
    </Text> :
    <EmptyState title="No scores yet" body={shelf ? 'Rank a drink from this shelf to see it here.' : 'Rank a drink to see your scores.'}
      action={shelf ? 'Open shelf' : 'Rank a Bev'}
      onAction={() => shelf ? router.push({ pathname: '/lists', params: { tab: 'shelves', shelf: shelf.id } }) : router.push('/add')} />;
  return (
    <>
      <FlashList ref={listRef} key={filter || 'all'} data={rows} renderItem={render} keyExtractor={(row) => row.bev.id}
        extraData={active} ListHeaderComponent={header} ListEmptyComponent={empty} refreshing={refreshing} onRefresh={onRefresh}
        onEndReached={() => { if (!filter && !rankings.isFetchNextPageError) more(); }} onEndReachedThreshold={0.5}
        ListFooterComponent={
          <View style={styles.more}>
            {rows.length && error ? <ErrorState error={error} onRetry={onRefresh} /> : null}
            {!loading && !unavailable && rankings.hasNextPage ? <Button block onPress={more}
              disabled={rankings.isFetching} loading={rankings.isFetchingNextPage}>
              {rankings.isFetchNextPageError ? 'Retry next rankings' : 'Load more rankings'}
            </Button> : null}
          </View>
        } />
      <Sheet title="Filter rankings by shelf" snap={60} open={chooser} onClose={() => setChooser(false)}>
        {[{ id: '', label: 'All shelves' }, ...shelves].map(({ id, label }) => (
          <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label}
            accessibilityState={{ checked: id === (filter || '') }} onPress={() => choose(id)}
            style={({ pressed }) => [styles.option, { borderColor: colors.border }, pressed && styles.pressed]}>
            <Text style={[type.bodyLarge, styles.optionName, { color: colors.text }]}>{label}</Text>
            {id === (filter || '') ? <Icon name="check" color={colors.primary} /> : null}
          </Pressable>
        ))}
        {mine.isError ? <ErrorState error={mine.error} onRetry={() => void mine.refetch()} /> : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  tools: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm,
    marginHorizontal: spacing.gutter, marginBottom: spacing.xs,
  },
  filter: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1, minHeight: size.target,
    borderWidth: 1, paddingHorizontal: spacing.md, borderRadius: radius.pill,
  },
  filterName: { fontWeight: '600', flexShrink: 1 },
  pressed: { opacity: 0.7 },
  more: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.md },
  option: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.gutter, paddingVertical: spacing.md,
    borderBottomWidth: 1, minHeight: size.target,
  },
  optionName: { flex: 1 },
});
