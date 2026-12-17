import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { flattenPages, useAppConfig, useMyRankings } from '@/api/hooks';
import { supportsUsuals, useUsuals } from '@/api/hooks/usuals';
import { BevImage } from '@/components/BevImage';
import { bevImageProps, brandLine } from '@/components/BevParts';
import { Pill } from '@/components/Pill';
import { ScoreBubble } from '@/components/ScoreBubble';
import { visibleCategories } from '@/lib/categories';
import { MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

import { QuickLog, useCanQuickLog } from './QuickLog';
import { UsualActions, UsualSummary } from './UsualActions';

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
  const enabled = supportsUsuals(useAppConfig().data?.drinkOrdersEnabled === true);
  const mine = useUsuals(ownerId, enabled);
  const favorites = enabled && !mine.isError ? (mine.data ?? []).filter((u) => u.score !== null).slice(0, 4) : [];
  const plain = new Set(favorites.filter((u) => !Object.keys(u.order).length).map((u) => u.bevId));
  const visible = new Set(visibleCategories(canSeeAlcohol).map((c) => c.id));
  const rows = flattenPages(ranked.data)
    .filter((r) => r.userId === ownerId && visible.has(r.bev.categoryId) && !plain.has(r.bev.id))
    .slice(0, QUICK_RECENT.limit);
  if (!rows.length && !favorites.length && !enabled) return null;
  const cardWidth = Math.min(size.featuredCard * 2, Math.max(size.featuredCard, width - 2 * spacing.gutter - spacing.xxl));
  return (
    <View>
      <View style={styles.heading}>
        <View style={styles.labels}>
          <Text accessibilityRole="header" style={[type.sectionCaps, { color: colors.text }]}>
            Quick log
          </Text>
          {enabled ? (
            <Pill iconRight="chevron-right" onPress={() => router.push('/lists/usuals')}>
              My usuals
            </Pill>
          ) : null}
        </View>
        <Text style={[type.caption, { color: colors.textSecondary }]}>
          {favorites.length
            ? 'Log again posts the order with your current score'
            : rows.length
              ? 'Adds a post with your current score'
              : 'Rank a drink to log it again'}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.rail}
        decelerationRate="fast"
        snapToInterval={cardWidth + spacing.sm}
      >
        {favorites.map((usual) => (
          <View key={'usual-' + usual.id} style={[styles.card, { width: cardWidth, borderColor: colors.border }]}>
            <UsualSummary usual={usual} />
            <UsualActions ownerId={ownerId} usual={usual} />
          </View>
        ))}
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
                {enabled ? 'Customize' : 'Add details'}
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
  labels: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: size.target,
    gap: spacing.sm,
  },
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
