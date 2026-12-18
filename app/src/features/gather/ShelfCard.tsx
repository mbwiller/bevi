import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BevImage } from '@/components/BevImage';
import { bevImageProps } from '@/components/BevParts';
import { Icon } from '@/components/Icon';
import { formatScore } from '@/lib/format';
import { gatherMetrics, MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

import type { Shelf, ShelfEntry } from './shelfModel';

function shelfStatus(item: ShelfEntry) {
  if (item.ranking) return formatScore(item.ranking.score);
  if (item.ranked) return 'Ranked';
  return item.saved ? 'Saved' : 'On shelf';
}

export function ShelfCard({ shelf, entries, partial, open, openDrink }: {
  shelf: Shelf;
  entries: ShelfEntry[];
  partial: boolean;
  open?: () => void;
  openDrink: (id: string) => void;
}) {
  const { colors, gather } = useTheme();
  const count = entries.length;
  const preview = entries.slice(0, 3);
  const custom = shelf.list && !!open;
  const title = (
    <>
      <Text style={[type.screenTitle, styles.title, { color: colors.text }]}>{shelf.label}</Text>
      {custom ? <Icon name={shelf.list?.shared ? 'share' : 'lock'} size={spacing.lg} color={colors.textSecondary} /> : (
        <Text style={[type.caption, { color: colors.textSecondary }]}>
          {partial ? (count ? `${count}+ Bevs` : 'More available') : `${count} ${count === 1 ? 'Bev' : 'Bevs'}`}
        </Text>
      )}
      {open ? <Icon name="chevron-right" color={colors.text} size={spacing.xl} /> : null}
    </>
  );
  return (
    <View style={[styles.card, { backgroundColor: colors.input, borderColor: colors.border }]}>
      {open ? <Pressable onPress={open} accessibilityRole="button"
        accessibilityLabel={`Open ${shelf.label} shelf${custom ? (shelf.list?.shared ? ', shared' : ', private') : ''}`}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}>{title}</Pressable>
        : <View style={styles.header}>{title}</View>}
      {preview.length ? (
        <View style={styles.drinks}>
          <View pointerEvents="none" style={[styles.ledge, { backgroundColor: gather?.colors.pop, borderBottomColor: colors.primary }]} />
          {preview.map((entry) => (
            <Pressable key={entry.bev.id} accessibilityRole="button"
              accessibilityLabel={`Open ${entry.bev.name}, ${shelfStatus(entry)}`}
              onPress={() => openDrink(entry.bev.id)} style={({ pressed }) => [styles.drink, pressed && styles.pressed]}>
              <BevImage {...bevImageProps(entry.bev)} size={gatherMetrics.shelfImage} style={styles.art} />
              <Text style={[type.caption, styles.name, { color: colors.text }]}
                maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} numberOfLines={1}>{entry.bev.name}</Text>
              {entry.saved && !entry.ranking && !entry.ranked ?
                <Icon name="bookmark" filled color={colors.primary} size={spacing.lg} /> :
                <Text style={[type.caption, styles.score, { color: colors.text }]}>{shelfStatus(entry)}</Text>}
            </Pressable>
          ))}
        </View>
      ) : !custom && !partial && open ? <Text style={[type.caption, styles.empty, { color: colors.textSecondary }]}>
        Rank or save a drink to add it here.
      </Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.gutter, marginBottom: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
    borderRadius: radius.stat, borderWidth: 1,
  },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: size.target, gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  drinks: { flexDirection: 'row', paddingBottom: spacing.sm },
  ledge: {
    position: 'absolute', top: gatherMetrics.shelfImage - spacing.xs, left: 0, right: 0,
    height: spacing.sm, borderBottomWidth: 2, borderRadius: radius.button,
  },
  drink: { flex: 1, minWidth: size.target, alignItems: 'center', paddingHorizontal: spacing.xs },
  art: { backgroundColor: 'transparent' },
  name: { fontWeight: '600', width: '100%', textAlign: 'center', marginTop: spacing.sm },
  score: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { paddingBottom: spacing.sm },
  pressed: { opacity: 0.67 },
});
