import type { PlaceType } from '@bevi/shared';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PRESSED } from '@/components/HitTarget';
import { Icon } from '@/components/Icon';
import { MAX_FONT_SCALE_DENSE, radius, spacing, type, useTheme } from '@/theme';

import { placeIcon } from './placeIcon';

/** A place row is two lines of text: taller than a Sheet's 48pt option, and above the 44pt target. */
const ROW = 60;
/** The disc behind the glyph, as the EmptyState's is to its icon, at row scale. */
const DISC = 36;


export interface PlaceRowProps {
  name: string;
  /** "425 Main Street · 150 ft"; an empty string draws one line. */
  subtitle?: string;
  highlight?: string;
  /** What kind of place it is, for the glyph (`placeIcon`); a plain pin without one. */
  placeType?: PlaceType | null;
  /** A `primary` check: the place this Bev has now. */
  selected?: boolean;
  /** The row is being saved: it dims and takes no press. */
  busy?: boolean;
  /** Extra content at the end, e.g. the people represented on a map pin. */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  onPress?: () => void;
}

/** One place in the picker and in the Map tab's list: glyph, name, where it is and how far. */
export function PlaceRow({ name, subtitle, highlight, placeType, selected = false, busy = false, trailing, accessibilityLabel, onPress }: PlaceRowProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (subtitle ? `${name}, ${subtitle}` : name)}
      accessibilityState={{ selected, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border }, pressed && PRESSED, busy && styles.busy]}
    >
      <View style={[styles.disc, { backgroundColor: colors.input }]}>
        <Icon name={placeIcon(placeType)} size={20} strokeWidth={2} color={colors.textSecondary} />
      </View>
      <View style={styles.text}>
        <Text style={[type.heading, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>
          {name}
        </Text>
        {subtitle ? (
          <Text
            style={[type.body, { color: colors.textSecondary }]}
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}
          >
            {subtitle}
          </Text>
        ) : null}
        {highlight ? <Text style={[type.caption, {color:colors.primary}]}>{highlight}</Text> : null}
      </View>
      {trailing}
      {selected ? <Icon name="check" size={22} strokeWidth={2} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  disc: { width: DISC, height: DISC, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0 },
  busy: { opacity: 0.5 },
});
