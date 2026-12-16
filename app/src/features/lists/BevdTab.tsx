import { BUCKET_ORDER, type Bucket, type CategoryId, type RankedBev, type RankingSort } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { flattenPages, useBucket, useCategoryProgress, useMyRankings } from '@/api/hooks';
import { BEV_ROW_FOOT_OVERLAY_BOTTOM, BevRow } from '@/components/BevRow';
import { CollectionSheet } from '@/components/CollectionSheet';
import { EmptyState } from '@/components/EmptyState';
import { FilterPill } from '@/components/FilterPill';
import { IconButton } from '@/components/IconButton';
import { ProgressStrip } from '@/components/ProgressStrip';
import { Skeleton } from '@/components/Skeleton';
import { SortToggle } from '@/components/SortToggle';
import { SearchBar } from '@/components/SearchBar';
import { useDebouncedValue } from '@/features/add-bev/useDebouncedValue';
import { categoryById, type CategoryInfo } from '@/lib/categories';
import { formatShortDate } from '@/lib/time';
import { size, spacing } from '@/theme';
import { shortPlaceName } from '@/features/places/copy';

import { BevList, listStyles } from './BevList';
import { BUCKET_SHORT } from './copy';
import { BucketSheet, FilterSheet, type BucketCounts } from './ListSheets';
import { RankingActionsSheet } from './RankingActionsSheet';

const SORTS: readonly RankingSort[] = ['score', 'recent', 'name'];
const SORT_LABEL: Record<RankingSort, string> = { score: 'Score', recent: 'Recent', name: 'Name' };

/** Bucket sizes from `listBucket` (the ordered ids the placement flow uses): filter counts and global numbers. */
function useBucketCounts(): BucketCounts {
  const loved = useBucket('LOVED');
  const fine = useBucket('FINE');
  const disliked = useBucket('DISLIKED');
  return { LOVED: loved.data?.length, FINE: fine.data?.length, DISLIKED: disliked.data?.length };
}

/** "#N" across the whole list: the Bevs in better buckets, then the position in this one. */
function globalNumber(r: RankedBev, counts: BucketCounts): number | undefined {
  let offset = 0;
  for (const b of BUCKET_ORDER) {
    if (b === r.bucket) return offset + r.position + 1;
    const n = counts[b];
    if (n == null) return undefined;
    offset += n;
  }
  return undefined;
}

/**
 * "Soda · 4 of 61 tried · 6%" for the scoped category, or every visible category summed as "All Bevs".
 * A Skeleton line while it loads; nothing if it fails or the scoped category isn't in the result, so it
 * never shows a wrong count.
 */
function CategoryProgressStrip({ categoryId, onPress }: { categoryId: CategoryId | undefined; onPress: () => void }) {
  const progress = useCategoryProgress();
  if (progress.isPending) {
    return (
      <View style={styles.stripLoading} testID="progress-strip-loading">
        <Skeleton variant="text" width="60%" />
      </View>
    );
  }
  if (!progress.data) return null;
  const rows = categoryId ? progress.data.filter((r) => r.categoryId === categoryId) : progress.data;
  if (rows.length === 0) return null;
  const ranked = rows.reduce((n, r) => n + r.ranked, 0);
  const total = rows.reduce((n, r) => n + r.total, 0);
  // The label comes from the full list, not the visible one, which is empty while `me` loads.
  return <ProgressStrip label={categoryId ? categoryById(categoryId).label : 'All Bevs'} ranked={ranked} total={total} onPress={onPress} />;
}

export interface BevdTabProps {
  categoryId: CategoryId | undefined;
  categories: readonly CategoryInfo[];
  onCategory: (id: CategoryId | undefined) => void;
  onCategoryPress: () => void;
}

/** Bev'd (§6.5): one list sorted by score, numbered globally; buckets show through bubble colour. */
export function BevdTab({ categoryId, categories, onCategory, onCategoryPress }: BevdTabProps) {
  const router = useRouter();
  const [bucket, setBucket] = useState<Bucket | undefined>();
  const [sort, setSort] = useState<RankingSort>('score');
  const [sheet, setSheet] = useState<'filters' | 'bucket' | 'collection' | null>(null);
  const progress = useCategoryProgress();
  const [acting, setActing] = useState<RankedBev | null>(null);
  const [search, setSearch] = useState('');
  const searchQuery = useDebouncedValue(search.trim());

  const query = useMyRankings({ bucket, categoryId, sort, query: searchQuery });
  const rows = useMemo(() => flattenPages(query.data), [query.data]);
  const counts = useBucketCounts();
  const total = BUCKET_ORDER.every((b) => counts[b] != null)
    ? BUCKET_ORDER.reduce((s, b) => s + (counts[b] ?? 0), 0)
    : undefined;
  const filtered = !!bucket || !!categoryId;
  const category = categories.find((c) => c.id === categoryId);

  const renderItem = useCallback(
    ({ item, index }: { item: RankedBev; index: number }) => {
      const unfilteredByScore = sort === 'score' && !filtered;
      const number = globalNumber(item, counts) ?? (unfilteredByScore ? index + 1 : undefined);
      return (
        <View>
          <BevRow
            bev={item.bev}
            showImage
            number={number}
            score={item.score}
            bucket={item.bucket}
            meta={rankedLine(item)}
            actions={false}
            onPress={() => router.push({ pathname: '/bev/[id]', params: { id: item.bevId } })}
          />
          <IconButton
            icon="ellipsis"
            label={`More for ${item.bev.name}`}
            onPress={() => setActing(item)}
            style={styles.more}
          />
        </View>
      );
    },
    [counts, filtered, router, sort],
  );

  const header = (
    <View>
      <View style={listStyles.filters}>
        <FilterPill count={(bucket ? 1 : 0) + (categoryId ? 1 : 0)} onPress={() => setSheet('filters')} />
        <FilterPill label={bucket ? BUCKET_SHORT[bucket] : 'Reaction'} icon={null} chevron onPress={() => setSheet('bucket')} />
        <FilterPill label={category?.label ?? 'Category'} icon={null} chevron onPress={onCategoryPress} />
      </View>
      <CategoryProgressStrip categoryId={categoryId} onPress={() => setSheet('collection')} />
      <SortToggle
        label={SORT_LABEL[sort]}
        onPress={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length]!)}
        onSearch={false}
      />
      <View style={listStyles.summary}>
        <SearchBar placeholder="Search name, brand or flavor" value={search} onChange={setSearch} />
      </View>
    </View>
  );

  const empty = searchQuery ? (
    <EmptyState icon="search" title="No Bevs match your search" body="Try another name, brand or flavor."
      action="Clear search" onAction={() => setSearch('')} />
  ) :
    filtered || (total ?? 0) > 0 ? (
      <EmptyState
        icon="list-filter"
        title="No Bevs match these filters"
        body="Try another reaction or category."
        action="Clear filters"
        onAction={() => {
          setBucket(undefined);
          onCategory(undefined);
        }}
      />
    ) : (
      <EmptyState
        icon="circle-plus"
        title="Add your first Bev"
        body="Rank what you drink and your list builds itself."
        action="Add a Bev"
        onAction={() => router.push({ pathname: '/add', params: { focus: '1' } })}
      />
    );

  return (
    <>
      <BevList
        data={rows}
        query={query}
        renderItem={renderItem}
        keyExtractor={(r) => r.id}
        header={header}
        empty={empty}
        resetScrollKey={`${sort}|${bucket ?? ''}|${categoryId ?? ''}|${searchQuery}`}
      />
      <FilterSheet
        open={sheet === 'filters'}
        bucket={bucket}
        counts={counts}
        categories={categories}
        categoryId={categoryId}
        onBucket={setBucket}
        onCategory={onCategory}
        onClose={() => setSheet(null)}
      />
      <CollectionSheet
        open={sheet === 'collection'}
        rows={progress.data ?? []}
        onSelect={(id) => {
          onCategory(id);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
      <BucketSheet open={sheet === 'bucket'} value={bucket} counts={counts} onSelect={setBucket} onClose={() => setSheet(null)} />
      <RankingActionsSheet ranked={acting} onClose={() => setActing(null)} />
    </>
  );
}

/** A place name in the row's meta is cut to this, so the line stays clear of the More button on a 320pt screen. */
const PLACE_IN_META = 16;

/** "Ranked Oct 12", and where it was had when the row says: "Ranked Oct 12 · Duane Reade". */
export function rankedLine(item: Pick<RankedBev, 'createdAt' | 'venue'>): string {
  const ranked = `Ranked ${formatShortDate(item.createdAt)}`;
  return item.venue ? `${ranked} · ${shortPlaceName(item.venue.name, PLACE_IN_META)}` : ranked;
}

const styles = StyleSheet.create({
  stripLoading: { justifyContent: 'center', minHeight: size.target, paddingHorizontal: spacing.gutter },
  // Centred on the BevRow's 32pt foot line, where Rank / Want to Try go on other lists, overhanging it
  // like they do; the glyph lines up with the gutter. The row's meta ("Ranked Oct 12", plus a place
  // name cut to `PLACE_IN_META` characters) is short and left-aligned, so it never runs under the button.
  more: { position: 'absolute', right: spacing.gutter - spacing.sm, bottom: BEV_ROW_FOOT_OVERLAY_BOTTOM },
});
