import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

export function GatherTabs({ first, second, secondActive, change }: {
  first: string; second: string; secondActive: boolean; change: (second: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: colors.input }]} accessibilityRole="tablist">
      {[first, second].map((label, index) => {
        const on = (index === 1) === secondActive;
        return (
          <Pressable accessibilityRole="tab" key={label} accessibilityLabel={label} accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.tab, on && { backgroundColor: colors.text }, pressed && styles.pressed]}
            onPress={() => change(index === 1)}>
            <Text style={[type.body, styles.label, { color: on ? colors.surface : colors.textSecondary }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row', borderRadius: radius.pill, padding: spacing.xs,
    marginHorizontal: spacing.gutter, marginVertical: spacing.md,
  },
  tab: { flex: 1, minHeight: size.target, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  label: { textAlign: 'center', fontWeight: '700' },
  pressed: { opacity: 0.72 },
});
