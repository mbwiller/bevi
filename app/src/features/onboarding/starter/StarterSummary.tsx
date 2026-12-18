import { FlashList } from '@shopify/flash-list';
import type { RankedBev } from '@bevi/shared';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { FormError } from '@/features/auth/AuthScreen';
import { formErrorMessage } from '@/features/auth/formError';
import {
  FirstPick,
  PICK_VIEWABILITY,
  useFirstPicks,
  usePickViews,
  type PickRow,
} from '@/features/discovery/FirstPicks';
import { categoryById } from '@/lib/categories';
import { formatScore } from '@/lib/format';
import { spacing, type, useTheme } from '@/theme';

import { STARTER_COPY, summaryTitle } from './copy';

export interface StarterSummaryProps {
  /** The user's rankings, best first. */
  rankings: readonly RankedBev[];
  finishing: boolean;
  finishError?: unknown;
  onFinish: () => void;
  onRankMore: () => void;
}

type SummaryRow = PickRow | { kind: 'ranked'; item: RankedBev; position: number };

/** Describe the supplied reactions without assigning a taste profile from one rating. */
export function tasteSummary(rankings: readonly RankedBev[]): string {
  const loved = rankings.filter((r) => r.bucket === 'LOVED');
  const categories = new Set(rankings.map((r) => r.bev.categoryId));
  const counts = new Map<string, number>();
  for (const row of loved) {
    const name = categoryById(row.bev.categoryId)?.label;
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  if (first && first[1] >= 2 && first[1] > (second?.[1] ?? 0)) {
    return `${first[0]} stands out. You loved ${first[1]} of your ${rankings.filter((r) => categoryById(r.bev.categoryId)?.label === first[0]).length} picks in this category.`;
  }
  if (loved.length === 1) return `You loved ${loved[0]!.bev.name}. Keep ranking to see what else fits.`;
  const span = categories.size === 1 ? 'one category' : `${categories.size} categories`;
  if (!loved.length) return `You tried drinks from ${span}. Your first favorite is still out there.`;
  return `You loved ${loved.length} of your ${rankings.length} picks across ${span}.`;
}

export function StarterSummary({ rankings, finishing, finishError, onFinish, onRankMore }: StarterSummaryProps) {
  const { colors } = useTheme();
  const top = rankings[0];
  const ranked = useMemo(() => new Set(rankings.map((r) => r.bevId)), [rankings]);
  const picks = useFirstPicks(true, 5, ranked);
  const onView = usePickViews<SummaryRow>(picks.rows.flatMap((row) => row.view ?? []));
  const data: SummaryRow[] = [
    ...picks.rows,
    ...rankings.map((item, position) => ({ kind: 'ranked' as const, item, position })),
  ];
  return (
    <View style={styles.fill}>
      <FlashList
        testID="starter-summary"
        // Recommendations arrive above the initial rankings. Anchoring the
        // previous first row would scroll past the summary and the first picks.
        maintainVisibleContentPosition={{ disabled: true }}
        data={data}
        keyExtractor={(row) => row.kind + '-' + row.item.id}
        getItemType={(row) => row.kind}
        viewabilityConfig={PICK_VIEWABILITY}
        onViewableItemsChanged={onView}
        renderItem={({ item: row }) =>
          row.kind === 'pick' ? (
            <FirstPick row={row} />
          ) : (
            <View>
              {row.position === 0 && picks.rows.length ? (
                <Text accessibilityRole="header" style={[type.heading, styles.head, { color: colors.text }]}>
                  Your rankings
                </Text>
              ) : null}
              <BevRow
                bev={row.item.bev}
                number={row.position + 1}
                score={row.item.score}
                bucket={row.item.bucket}
                divider={row.position < rankings.length - 1}
              />
            </View>
          )
        }
        ListHeaderComponent={
          <View style={styles.head}>
            <Text style={[type.displayDrop, { color: colors.text }]} accessibilityRole="header">
              {summaryTitle(rankings.length)}
            </Text>
            {top ? (
              <Text style={[type.bodyLarge, { color: colors.textSecondary }]}>
                Your top: {top.bev.name} {formatScore(top.score)}
              </Text>
            ) : null}
            {top ? <Text style={[type.body, { color: colors.text }]}>{tasteSummary(rankings)}</Text> : null}
            {picks.rows.length > 0 ? (
              <View style={styles.intro}>
                <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
                  {picks.cold ? 'Popular on Bevi' : 'What to try next'}
                </Text>
                <Text style={[type.body, { color: colors.textSecondary }]}>
                  Tap the bookmark to save a drink to Want to Try.
                </Text>
              </View>
            ) : null}
          </View>
        }
      />
      <View style={[styles.foot, { borderTopColor: colors.border }]}>
        <FormError>{finishError ? formErrorMessage(finishError) : null}</FormError>
        <Button variant="primary" block loading={finishing} onPress={onFinish}>
          {STARTER_COPY.finish}
        </Button>
        <Button variant="outlined" block size="lg" disabled={finishing} onPress={onRankMore}>
          {STARTER_COPY.rankMore}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  intro: { gap: spacing.xs, marginTop: spacing.md },
  head: { gap: spacing.xs, paddingHorizontal: spacing.gutter, paddingTop: spacing.lg, paddingBottom: spacing.md },
  foot: { gap: spacing.md, padding: spacing.gutter, borderTopWidth: 1 },
});
