import { MIN_N_USER } from '@bevi/ranking';
import type { BevSummary, Recommendation } from '@bevi/shared';
import type { FlashListProps } from '@shopify/flash-list';
import { useIsFocused } from 'expo-router';
import { useMemo, useRef } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import {
  flattenPages,
  useAddWantToTry,
  useBevViewerStates,
  useLeaderboardBevs,
  useMe,
  useRecommendations,
  useRemoveWantToTry,
  useWantToTry,
} from '@/api/hooks';
import { BevRow } from '@/components/BevRow';
import { MIN_CONFIDENCE, reasonText } from '@/features/lists/copy';
import { popularBevs } from '@/features/search/popular';
import { visibleCategories } from '@/lib/categories';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';

export interface PickView {
  requestId: string;
  bevId: string;
  position: number;
}

export interface PickRow {
  kind: 'pick';
  item: BevSummary;
  prediction?: Recommendation;
  view?: PickView;
  saved?: boolean;
}

export const PICK_VIEWABILITY = { itemVisiblePercentThreshold: 50, minimumViewTime: 500 };

/** A virtualized measurement, stale token, unfocused tab or popularity fallback is never a view. */
export function usePickViews<T>(active: readonly PickView[]) {
  const focused = useIsFocused();
  const current = useRef(active);
  current.current = focused ? active : [];
  const seen = useRef({ requestId: '', ids: new Set<string>() });
  const onChange = useRef<NonNullable<FlashListProps<T>['onViewableItemsChanged']>>(({ viewableItems }) => {
    if (
      !api.recs.recordImpressions ||
      !current.current.length ||
      (AppState.currentState && AppState.currentState !== 'active')
    )
      return;
    const rows: PickView[] = [];
    for (const token of viewableItems) {
      const view = (token.item as { view?: PickView })?.view;
      if (
        !token.isViewable ||
        !view ||
        !current.current.some(
          (item) =>
            item.requestId === view.requestId && item.bevId === view.bevId && item.position === view.position,
        )
      )
        continue;
      if (seen.current.requestId !== view.requestId) {
        seen.current = { requestId: view.requestId, ids: new Set() };
      }
      if (seen.current.ids.has(view.bevId)) continue;
      seen.current.ids.add(view.bevId);
      rows.push(view);
    }
    const request = rows[0]?.requestId;
    if (request) {
      void api.recs
        .recordImpressions(
          request,
          rows.filter((r) => r.requestId === request).map(({ bevId, position }) => ({ bevId, position })),
        )
        .catch(() => undefined);
    }
  });
  return onChange.current;
}

/** Share the served list with Recommended, including its original impression positions. */
export function useFirstPicks(enabled: boolean, limit: number, exclude?: ReadonlySet<string>) {
  const profile = useMe().data;
  const active = enabled && !!profile;
  const query = useRecommendations(20, undefined, active);
  const result = active ? query.data : undefined;
  // Leaderboard picks are only a cold start. Never resurface a hidden recommendation.
  const cold = active && !!result && result.basedOnCount < MIN_N_USER && !result.hiddenCount;
  const board = useLeaderboardBevs(undefined, cold);
  const suggestions = useMemo<PickRow[]>(() => {
    if (!result || !profile) return [];
    const allowed = new Set(visibleCategories(profile.canSeeAlcohol).map((c) => c.id));
    const used = new Set(exclude);
    if (cold)
      return popularBevs(flattenPages(board.data), profile.canSeeAlcohol)
        .filter((b) => !used.has(b.id))
        .slice(0, limit)
        .map((item) => ({ kind: 'pick', item }));
    if (result.basedOnCount < MIN_N_USER) return [];
    return result.items
      .flatMap<PickRow>((rec, position) => {
        const item = rec.bev;
        if (used.has(item.id) || !allowed.has(item.categoryId)) return [];
        used.add(item.id);
        return [
          {
            kind: 'pick',
            item,
            prediction: rec,
            view: result.requestId ? { requestId: result.requestId, bevId: item.id, position } : undefined,
          },
        ];
      })
      .slice(0, limit);
  }, [profile, result, exclude, board.data, limit, cold]);
  const states = useBevViewerStates(suggestions.map((row) => row.item.id));
  const needLegacySaves = suggestions.length > 0 && !states.isPending && !states.data?.length;
  const want = useWantToTry(undefined, needLegacySaves);
  const rows = useMemo(() => {
    const byId = new Map(states.data?.map((s) => [s.bevId, s]));
    const saved = new Set(flattenPages(want.data).map((w) => w.bev.id));
    return suggestions.flatMap((row) => {
      const state = byId.get(row.item.id);
      if (state?.isRanked) return [];
      const fallback = saved.has(row.item.id) ? true : want.data && !want.hasNextPage ? false : undefined;
      return [{ ...row, saved: state?.inWantToTry ?? fallback }];
    });
  }, [suggestions, states.data, want.data, want.hasNextPage]);
  return { rows, query, cold };
}

export function FirstPick({ row, onOpen, onRank }: { row: PickRow; onOpen?: () => void; onRank?: () => void }) {
  const { colors } = useTheme();
  const add = useAddWantToTry();
  const remove = useRemoveWantToTry();
  const { item, prediction, saved } = row;
  const error = add.variables?.bevId === item.id ? add.error : remove.variables === item.id ? remove.error : null;
  function save() {
    if (add.isPending || remove.isPending) return;
    add.reset();
    remove.reset();
    if (saved) remove.mutate(item.id);
    else add.mutate({ bevId: item.id });
  }
  return (
    <View>
      <BevRow
        bev={item}
        showImage
        score={prediction?.predictedScore}
        scoreVariant={prediction && prediction.confidence < MIN_CONFIDENCE ? 'locked' : 'predicted'}
        meta={prediction ? reasonText(prediction) : undefined}
        count={item.ratingCount}
        onPress={onOpen}
        onRank={onRank}
        saved={saved}
        onSave={saved === undefined ? undefined : save}
      />
      {error ? (
        <Text role="alert" style={[type.body, styles.error, { color: colors.text }]}>
          {actionErrorMessage(error)}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ error: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.md } });
