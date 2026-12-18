import type { RankedBev } from '@bevi/shared';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BevImage } from '@/components/BevImage';
import { bevImageProps, brandLine } from '@/components/BevParts';
import { Icon } from '@/components/Icon';
import { categoryById } from '@/lib/categories';
import { formatScore } from '@/lib/format';
import { gatherMetrics, MAX_FONT_SCALE_DENSE, radius, scoreColor, size, spacing, type, useTheme } from '@/theme';

import { CHART_GROUP, chartWindow } from './shelfModel';

function numberLabel(position: number) {
  return String(position).padStart(2, '0');
}

function rankLabel({ bev, score }: RankedBev, index: number) {
  return `Rank ${index + 1}, ${bev.name}, ${formatScore(score)} out of 10`;
}

interface ChartProps {
  rows: RankedBev[];
  selectedId?: string;
  select: (id: string) => void;
  open: (id: string) => void;
}

/** Selection is a Bev ID. The server owns ordering, ties, score and bucket. */
export function ScoreChart({ rows, selectedId, select, open }: ChartProps) {
  const { colors, gather } = useTheme();
  const { selected, start, bars } = chartWindow(rows, selectedId);
  if (!selected || !gather) return null;
  const { ink, pop } = gather.colors;
  const title = start ? `Ranks ${start + 1}–${start + bars.length}` :
    bars.length === CHART_GROUP ? 'Top six.' : `Top ${bars.length}.`;
  const subtitle = brandLine(selected.bev) || categoryById(selected.bev.categoryId)?.label;
  return (
    <View style={styles.chart}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[type.displayDrop, styles.flex, { color: colors.text }]}>{title}</Text>
        {start > 0 && rows[0] ? (
          <Pressable onPress={() => select(rows[0]!.bev.id)} accessibilityRole="button" accessibilityLabel="Back to top"
            style={styles.back}>
            <Text style={[type.body, { color: colors.primary }]}>Back to top</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bars}>
        {bars.map((row, i) => {
          const active = selected.bev.id === row.bev.id;
          const height = gatherMetrics.chartHeight * (row.score / 10);
          const labelHeight = size.scoreBubbleLg + spacing.sm;
          const above = height < labelHeight;
          const foreground = active && !above ? ink : colors.text;
          return (
            <Pressable key={row.bev.id} accessibilityRole="button" accessibilityLabel={rankLabel(row, start + i)}
              accessibilityState={{ selected: active }} onPress={() => select(row.bev.id)}
              style={({ pressed }) => [styles.column, pressed && styles.pressed]}>
              <View style={styles.plot}>
                <View style={[styles.fill, {
                  backgroundColor: active ? pop : colors.input,
                  height,
                  borderTopWidth: height > 0 ? 2 : 0,
                  borderTopColor: active ? colors.primary : colors.border,
                }]} />
                <View style={[styles.barLabel, {
                  // Keep the label readable for low scores, including zero.
                  bottom: above ? Math.min(height, gatherMetrics.chartHeight - labelHeight) : height - labelHeight,
                }]}>
                  <BevImage {...bevImageProps(row.bev)} size={gatherMetrics.chartIcon} cutout />
                  <Text style={[type.caption, styles.numeric, { color: foreground }]}
                    maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>{formatScore(row.score)}</Text>
                </View>
              </View>
              <Text style={[type.caption, styles.numeric, { color: active ? colors.primary : colors.textSecondary }]}>
                {numberLabel(start + i + 1)}
              </Text>
              <View style={[styles.indicator, { backgroundColor: active ? colors.primary : 'transparent' }]} />
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`Open ${selected.bev.name}, your score ${formatScore(selected.score)}`}
        accessibilityLiveRegion="polite" onPress={() => open(selected.bev.id)}
        style={({ pressed }) => [styles.readout, { backgroundColor: ink, borderColor: pop }, pressed && styles.pressed]}>
        <BevImage {...bevImageProps(selected.bev)} size={size.scoreBubble} cutout />
        <Text style={[type.screenTitle, styles.numeric, { color: pop }]} maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>
          {formatScore(selected.score)}
        </Text>
        <View style={styles.flex}>
          <Text style={[type.heading, { color: colors.onDeep }]} numberOfLines={2}>{selected.bev.name}</Text>
          {subtitle ? <Text style={[type.caption, { color: colors.onDeep }]} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        <Icon name="chevron-right" size={spacing.xl} color={colors.onDeep} />
      </Pressable>
    </View>
  );
}

export function ScoreRow({ item, index, active, onSelect }: {
  item: RankedBev; index: number; active: boolean; onSelect: (id: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      accessibilityLabel={`Select ${rankLabel(item, index)}`} onPress={() => onSelect(item.bev.id)}
      style={({ pressed }) => [styles.row, {
        borderColor: colors.border, backgroundColor: active || pressed ? colors.input : colors.surface,
      }]}>
      <Text style={[type.caption, styles.numeric, { color: colors.textSecondary }]}>{numberLabel(index + 1)}</Text>
      <Text style={[type.body, styles.flex, active && styles.active, { color: colors.text }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} numberOfLines={2}>{item.bev.name}</Text>
      <BevImage {...bevImageProps(item.bev)} size={gatherMetrics.chartIcon} cutout />
      <Text style={[type.heading, styles.numeric, { color: colors[scoreColor(item.score, item.bucket)] }]}>
        {formatScore(item.score)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chart: { paddingHorizontal: spacing.gutter, gap: spacing.sm, paddingBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.target },
  back: { minHeight: size.target, minWidth: size.target, justifyContent: 'center' },
  bars: { flexGrow: 1, gap: spacing.xs, paddingTop: spacing.xs },
  column: { minWidth: gatherMetrics.chartWidth, flex: 1, alignItems: 'center', gap: spacing.xs },
  plot: { height: gatherMetrics.chartHeight, width: '100%', justifyContent: 'flex-end' },
  fill: {
    width: '100%', borderTopLeftRadius: radius.button, borderTopRightRadius: radius.button,
  },
  barLabel: { position: 'absolute', width: '100%', alignItems: 'center', borderRadius: radius.button, paddingVertical: spacing.xs },
  indicator: { width: spacing.lg, height: spacing.xs, borderRadius: radius.pill },
  readout: {
    flexDirection: 'row', gap: spacing.sm, padding: spacing.md, alignItems: 'center', borderWidth: 1, borderRadius: radius.card,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderBottomWidth: 1, borderRadius: radius.input,
    paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, marginHorizontal: spacing.gutter, minHeight: size.target,
  },
  flex: { flex: 1, minWidth: 0 },
  active: { fontWeight: '700' },
  numeric: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.72 },
});
