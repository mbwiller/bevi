import { MIN_N_USER } from '@bevi/ranking';
import { ApiError, type CategoryId, type Recommendation } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FlashListProps } from '@shopify/flash-list';
import { StyleSheet, Text, View } from 'react-native';

import { flattenPages, useAddWantToTry, useAppConfig, useMe, useRecommendations, useRemoveWantToTry, useWantToTry } from '@/api/hooks';
import { invalidateAfterTasteChange } from '@/api/hooks/util';
import { Announce } from '@/components/Announce';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { api } from '@/api/client';
import { IconButton } from '@/components/IconButton';
import { OrderSuggestion } from '@/features/recommendations/OrderSuggestion';
import { TasteFeedbackPrompt } from '@/features/recommendations/TasteFeedbackPrompt';
import { EmptyState } from '@/components/EmptyState';
import { FilterPill } from '@/components/FilterPill';
import type { CategoryInfo } from '@/lib/categories';
import { formatRelativeTime } from '@/lib/time';
import { MAX_FONT_SCALE_DENSE, spacing, type, useTheme } from '@/theme';

import { BevList, listStyles } from './BevList';
import { bevCount, MIN_CONFIDENCE, reasonText, RECS_LOCKED_TITLE } from './copy';
import { FilterSheet } from './ListSheets';

const IMPRESSION_CONFIG = { itemVisiblePercentThreshold: 50, minimumViewTime: 500 };

type HideAction = { ownerId: string } & (
  | { kind: 'hide'; id: string; name: string; categoryId: CategoryId }
  | { kind: 'undo'; id: string }
  | { kind: 'reset' }
);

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
  const ownerId = useMe().data?.id;
  const config = useAppConfig().data;
  const showOrders = config?.tasteFeedbackEnabled === true && config.drinkOrdersEnabled === true;
  const [lastHidden, setLastHidden] = useState<Extract<HideAction, { kind: 'hide' }> | null>(null);
  const hidden = lastHidden && lastHidden.ownerId === ownerId && categories.some((c) => c.id === lastHidden.categoryId)
    ? lastHidden : null;
  const feedback = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (action: HideAction) => {
      if ((await api.getSession())?.userId !== action.ownerId) throw new ApiError('unauthorized', 'Account changed');
      if (action.kind === 'hide') await api.recs.dismiss!(action.id);
      else if (action.kind === 'undo') await api.recs.restore!(action.id);
      else await api.recs.resetHidden!();
    },
    onSuccess: (_data, action) => {
      setLastHidden(action.kind === 'hide' ? action : null);
      void invalidateAfterTasteChange(qc);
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
        <View style={[styles.row, { borderBottomColor: colors.border }]}>
          <BevRow
            bev={item.bev}
            showImage
            divider={false}
            score={item.predictedScore}
            scoreVariant={item.confidence < MIN_CONFIDENCE ? 'locked' : 'predicted'}
            meta={reasonText(item)}
            saved={saved}
            onSave={() => (saved ? remove.mutate(item.bev.id) : add.mutate({ bevId: item.bev.id }))}
            onRank={() => router.push({ pathname: '/rank/[bevId]', params: { bevId: item.bev.id } })}
            onPress={() => router.push({ pathname: '/bev/[id]', params: { id: item.bev.id } })}
          />
          <View style={styles.actions}>
            {showOrders && item.suggestedOrder ? <OrderSuggestion compact suggestion={item.suggestedOrder} /> : null}
            {api.recs.dismiss && ownerId ? (
              <Button variant="ghost" disabled={feedback.isPending}
                accessibilityLabel={`Not interested in ${item.bev.name}`}
                onPress={() => feedback.mutate({
                  kind: 'hide', ownerId, id: item.bev.id, name: item.bev.name, categoryId: item.bev.categoryId,
                })}>
                Not interested
              </Button>
            ) : null}
          </View>
        </View>
      );
    },
    [add, remove, router, savedIds, feedback, ownerId, showOrders, colors.border],
  );

  const header = locked ? null : (
    <View>
      {(result?.hiddenCount ?? 0) > 0 && api.recs.resetHidden && ownerId ? <Button variant="ghost" disabled={feedback.isPending}
        onPress={() => feedback.mutate({ kind: 'reset', ownerId })}>Reset hidden suggestions</Button> : null}
      {feedback.isError && feedback.variables.ownerId === ownerId ? (
        <ErrorState error={feedback.error} onRetry={() => feedback.mutate(feedback.variables)} />
      ) : null}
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
      {hidden ? (
        <View key={hidden.ownerId + hidden.id} style={[styles.banner, { borderTopColor: colors.border }]}>
          <Announce text={hidden.name + ' hidden.'} />
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={hidden.name + ' hidden.'} style={styles.name}>
            <Text style={[type.caption, { color: colors.textSecondary }]}>Hidden</Text>
            <Text numberOfLines={1} style={[type.body, { color: colors.text }]}>{hidden.name}</Text>
          </View>
          <TasteFeedbackPrompt kind="hidden" ownerId={hidden.ownerId} bevId={hidden.id} name={hidden.name} disabled={feedback.isPending} />
          {api.recs.restore ? (
            <Button variant="ghost" disabled={feedback.isPending}
              onPress={() => feedback.mutate({ kind: 'undo', ownerId: hidden.ownerId, id: hidden.id })}>Undo</Button>
          ) : null}
          <IconButton icon="x" label="Dismiss hidden suggestion message" onPress={() => setLastHidden(null)} />
        </View>
      ) : null}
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

const styles = StyleSheet.create({
  row: { borderBottomWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingVertical: spacing.xs },
  banner: {
    flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.gutter, paddingRight: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.xs,
  },
  name: { flex: 1 },
});
