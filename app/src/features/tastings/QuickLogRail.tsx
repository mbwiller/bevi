import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { flattenPages, useMyRankings } from '@/api/hooks';
import { BevImage } from '@/components/BevImage';
import { bevImageProps, brandLine } from '@/components/BevParts';
import { Pill } from '@/components/Pill';
import { ScoreBubble } from '@/components/ScoreBubble';
import { visibleCategories } from '@/lib/categories';
import { MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

import { QuickLog, useCanQuickLog } from './QuickLog';

export const QUICK_RECENT = { sort: 'recent', limit: 6 } as const;

interface RailProps {
  ownerId: string;
  canSeeAlcohol: boolean;
}

export function QuickLogRail(props: RailProps) {
  const enabled = useCanQuickLog();
  return enabled ? <RecentRankings {...props} /> : null;
}

function RecentRankings({ ownerId, canSeeAlcohol }: RailProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const ranked = useMyRankings(QUICK_RECENT);
  const visible = new Set(visibleCategories(canSeeAlcohol).map((c) => c.id));
  const rows = flattenPages(ranked.data)
    .filter((r) => r.userId === ownerId && visible.has(r.bev.categoryId))
    .slice(0, QUICK_RECENT.limit);
  if (!rows.length) return null;
  const cardWidth = Math.min(
    size.featuredCard * 1.75,
    Math.max(size.featuredCard, width - 2 * spacing.gutter - spacing.xxl),
  );
  return (
    <View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[type.sectionCaps, { color: colors.text }]}>
          Quick log
        </Text>
        <Text style={[type.caption, { color: colors.textSecondary }]}>Adds a post with your current score</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.rail}
        decelerationRate="fast"
        snapToInterval={cardWidth + spacing.sm}
      >
        {rows.map(({ bev, score, bucket }) => (
          <View key={bev.id} style={[styles.card, { width: cardWidth, borderColor: colors.border }]}>
            <View style={styles.row}>
              <BevImage {...bevImageProps(bev)} size={size.scoreBubble} />
              <View style={styles.title}>
                <Text
                  numberOfLines={2}
                  maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}
                  style={[type.heading, { color: colors.text }]}
                >
                  {bev.name}
                </Text>
                {brandLine(bev) ? (
                  <Text numberOfLines={1} style={[type.caption, { color: colors.textSecondary }]}>
                    {brandLine(bev)}
                  </Text>
                ) : null}
              </View>
              <ScoreBubble score={score} bucket={bucket} context="Your score" />
            </View>
            <QuickLog name={bev.name} bevId={bev.id} ownerId={ownerId}>
              <Pill
                accessibilityLabel={'Add details for ' + bev.name}
                onPress={() => router.push({ pathname: '/tastings/[bevId]', params: { bevId: bev.id, mode: 'log' } })}
              >
                Add details
              </Pill>
            </QuickLog>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  heading: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: spacing.xs },
  rail: { paddingHorizontal: spacing.gutter, gap: spacing.sm, paddingBottom: spacing.sm },
  card: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.card,
    justifyContent: 'space-between',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingBottom: spacing.xs },
  title: { flex: 1, minWidth: 0 },
});
