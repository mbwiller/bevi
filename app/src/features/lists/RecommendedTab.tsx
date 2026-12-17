import { MIN_N_USER } from '@bevi/ranking';
import type { CategoryId, Recommendation } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FlashListProps } from '@shopify/flash-list';
import { Text, View } from 'react-native';

import { flattenPages, useAddWantToTry, useRecommendations, useRemoveWantToTry, useWantToTry } from '@/api/hooks';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { api } from '@/api/client';
import { keys } from '@/api/keys';
import { EmptyState } from '@/components/EmptyState';
import { FilterPill } from '@/components/FilterPill';
import type { CategoryInfo } from '@/lib/categories';
import { formatRelativeTime } from '@/lib/time';
import { MAX_FONT_SCALE_DENSE, type, useTheme } from '@/theme';

import { BevList, listStyles } from './BevList';
import { bevCount, MIN_CONFIDENCE, reasonText, RECS_LOCKED_TITLE } from './copy';
import { FilterSheet } from './ListSheets';

const IMPRESSION_CONFIG = { itemVisiblePercentThreshold: 50, minimumViewTime: 500 };

export interface RecommendedTabProps {
  categoryId: CategoryId | undefined;
  categories: readonly CategoryInfo[];
  onCategory: (id: CategoryId | undefined) => void;
  onCategoryPress: () => void;
}

/** "Based on 12 Bevs you've ranked · Updated 2 hours ago". */
export function basedOnLine(basedOnCount: number, generatedAt: string, now?: Date): string {
  return `Based on ${bevCount(basedOnCount)} you've ranked · Updated ${formatRelativeTime(generatedAt, now).replace(/^Just now$/, 'just now')}`;
}

/**
 * Recommended (§6.7): predicted bubbles (locked below `MIN_CONFIDENCE`), the reason in the meta
 * line, Rank it and Want to Try. Locked below `MIN_N_USER` rankings. The result has no
 * saved flag, so "saved" comes from the loaded Want to Try. Category scope is applied before
 * recommendation selection by the API; the UI also checks visible categories for cached data.
 */
export function RecommendedTab({ categoryId, categories, onCategory, onCategoryPress }: RecommendedTabProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const qc = useQueryClient();
  const [lastHidden, setLastHidden] = useState<{ id: string; name: string } | null>(null);
  const feedback = useMutation({
    mutationFn: async (action: { kind: 'hide' | 'undo' | 'reset'; id?: string; name?: string }) => {
      if (action.kind === 'hide') await api.recs.dismiss!(action.id!);
      else if (action.kind === 'undo') await api.recs.restore!(action.id!);
      else await api.recs.resetHidden!();
    },
    onSuccess: (_data, action) => {
      setLastHidden(action.kind === 'hide' ? { id: action.id!, name: action.name! } : null);
      void qc.invalidateQueries({ queryKey: keys.recommendationsAll });
      void qc.resetQueries({ queryKey: keys.venues.highlightsAll });
    },
  });
  const query = useRecommendations(20, categoryId);
  const want = useWantToTry();
  const add = useAddWantToTry();
  const remove = useRemoveWantToTry();

  const savedIds = useMemo(() => new Set(flattenPages(want.data).map((w) => w.bev.id)), [want.data]);
  const result = query.data;
  const locked = !!result && result.basedOnCount < MIN_N_USER;
  const items = useMemo(() => {
    const allowed = new Set(categories.map((c) => c.id));
    return (result?.items ?? []).filter((r) => allowed.has(r.bev.categoryId) && (!categoryId || r.bev.categoryId === categoryId));
  }, [result, categories, categoryId]);
  const category = categories.find((c) => c.id === categoryId);
  const current = useRef({ result, items }); current.current = { result, items };
  const seen = useRef({ requestId: '', ids: new Set<string>() });
  const viewable = useRef<NonNullable<FlashListProps<Recommendation>['onViewableItemsChanged']>>((info) => {
    const { result: served, items: visible } = current.current;
    if (!served?.requestId || !api.recs.recordImpressions) return;
    if (seen.current.requestId !== served.requestId) seen.current = { requestId: served.requestId, ids: new Set() };
    const rows = info.viewableItems.flatMap((token) => {
      const id = token.item.bev.id;
      const position = visible.findIndex((r) => r.bev.id === id);
      if (!token.isViewable || position < 0 || seen.current.ids.has(id)) return [];
      seen.current.ids.add(id); return [{ bevId: id, position }];
    });
    if (rows.length) void api.recs.recordImpressions(served.requestId, rows).catch(() => undefined);
  });

  const renderItem = useCallback(
    ({ item }: { item: Recommendation }) => {
      const saved = savedIds.has(item.bev.id);
      return (
        <View>
        <BevRow
          bev={item.bev}
          showImage
          score={item.predictedScore}
          scoreVariant={item.confidence < MIN_CONFIDENCE ? 'locked' : 'predicted'}
          meta={reasonText(item)}
          saved={saved}
          onSave={() => (saved ? remove.mutate(item.bev.id) : add.mutate({ bevId: item.bev.id }))}
          onRank={() => router.push({ pathname: '/rank/[bevId]', params: { bevId: item.bev.id } })}
          onPress={() => router.push({ pathname: '/bev/[id]', params: { id: item.bev.id } })}
        />
        {api.recs.dismiss ? <Button variant="ghost" disabled={feedback.isPending}
          accessibilityLabel={`Not interested in ${item.bev.name}`}
          onPress={() => feedback.mutate({ kind: 'hide', id: item.bev.id, name: item.bev.name })}>
          Not interested
        </Button> : null}
        </View>
      );
    },
    [add, remove, router, savedIds, feedback],
  );

  const header = locked ? null : (
    <View>
      {lastHidden ? <View style={listStyles.summary}>
        <Text style={[type.body, { color: colors.textSecondary }]}>{`${lastHidden.name} hidden.`}</Text>
        <Button variant="ghost" disabled={feedback.isPending} onPress={() => feedback.mutate({ kind: 'undo', id: lastHidden.id })}>Undo</Button>
      </View> : null}
      {(result?.hiddenCount ?? 0) > 0 && api.recs.resetHidden ? <Button variant="ghost" disabled={feedback.isPending}
        onPress={() => feedback.mutate({ kind: 'reset' })}>Reset hidden suggestions</Button> : null}
      {feedback.isError ? <ErrorState error={feedback.error} onRetry={() => feedback.variables && feedback.mutate(feedback.variables)} /> : null}
      {result ? (
        <Text
          style={[type.body, listStyles.summary, { color: colors.textSecondary }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}
        >
          {basedOnLine(result.basedOnCount, result.generatedAt)}
        </Text>
      ) : null}
      <View style={listStyles.filters}>
        <FilterPill count={categoryId ? 1 : 0} onPress={() => setFiltersOpen(true)} />
        <FilterPill label={category?.label ?? 'Category'} icon={null} chevron onPress={onCategoryPress} />
      </View>
    </View>
  );

  const remaining = result ? Math.max(0, MIN_N_USER - result.basedOnCount) : MIN_N_USER;
  const empty = locked ? (
    <EmptyState
      icon="lock"
      title={RECS_LOCKED_TITLE}
      body={`${remaining} more to go. Your picks get sharper with every Bev you rank.`}
      action="Add a Bev"
      onAction={() => router.push({ pathname: '/add', params: { focus: '1' } })}
    />
  ) : categoryId ? (
    <EmptyState
      icon="list-filter"
      title="No Bevs match these filters"
      body="Try another category."
      action="Clear filters"
      onAction={() => onCategory(undefined)}
    />
  ) : (
    <EmptyState icon="heart" title="No recommendations yet" body="Rank a few more Bevs and check back." />
  );

  return (
    <>
      <BevList
        data={locked ? [] : items}
        query={query}
        renderItem={renderItem}
        keyExtractor={(r) => r.bev.id}
        header={header}
        onViewableItemsChanged={viewable.current}
        viewabilityConfig={IMPRESSION_CONFIG}
        empty={empty}
      />
      <FilterSheet
        open={filtersOpen}
        categories={categories}
        categoryId={categoryId}
        onCategory={onCategory}
        onClose={() => setFiltersOpen(false)}
      />
    </>
  );
}
