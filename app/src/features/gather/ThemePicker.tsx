import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { SettingsRow } from '@/features/settings/SettingsRow';
import { GATHER_PALETTES, MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useAppearance, useTheme } from '@/theme';

const OPTIONS = [
  { id: 'automatic', name: 'Automatic', detail: 'Chai in light mode, Midnight in dark mode' },
  { id: 'classic', name: 'Classic Bevi', detail: 'Original tabs and system colors' },
];

export function ThemeSetting() {
  const [open, setOpen] = useState(false);
  const appearance = useAppearance();
  if (!appearance) return null;
  const selected = [...GATHER_PALETTES, ...OPTIONS].find((p) => p.id === appearance.choice);
  return (
    <>
      <SettingsRow label="Appearance" value={selected?.name} chevron={false} onPress={() => setOpen(true)} />
      <ThemePicker open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** All options immediately preview the app. Keep the sheet open while comparing palettes. */
export function ThemePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const appearance = useAppearance();
  const { colors } = useTheme();
  if (!appearance) return null;
  const { choice, choose, saveFailed } = appearance;
  return (
    <Sheet title="Choose a theme" open={open} onClose={onClose} snap={90}
      footer={
        <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={onClose}
          style={({ pressed }) => [styles.done, { backgroundColor: colors.primary }, pressed && styles.pressed]}>
          <Text style={[type.heading, { color: colors.onPrimary }]}>Done</Text>
        </Pressable>
      }>
      <View style={styles.body}>
        <Text style={[type.body, { color: colors.textSecondary }]}>One look across Bevi, saved on this device.</Text>
        <View style={styles.grid}>
          {GATHER_PALETTES.map(({ id, name, description, colors: c }) => {
            const checked = choice === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityHint={description}
                accessibilityState={{ checked }}
                onPress={() => choose(id)}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: c.paper, borderColor: checked ? c.pour : c.rim },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.picture, { backgroundColor: c.wash }]}>
                  <Icon name="cup-soda" size={size.scoreBubble} color={c.pour} />
                  <View style={styles.bars}>
                    {[1, 0.82, 0.7, 0.56, 0.4].map((ratio, index) => (
                      <View key={ratio} style={[styles.bar, {
                        height: size.scoreBubble * ratio,
                        backgroundColor: index === 0 ? c.pop : c.pour,
                      }]} />
                    ))}
                  </View>
                </View>
                <View style={styles.copy}>
                  <View style={styles.row}>
                    <Text style={[type.heading, styles.name, { color: c.foreground ?? c.ink }]} maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>
                      {name}
                    </Text>
                    {checked ? <Icon name="circle-check" color={c.pour} size={spacing.xl} /> : null}
                  </View>
                  <Text style={[type.caption, { color: c.secondary }]}>{description}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {OPTIONS.map(({ id, name, detail }) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityHint={detail}
            accessibilityState={{ checked: choice === id }}
            onPress={() => choose(id)}
            style={({ pressed }) => [styles.row, styles.option, { borderColor: colors.border }, pressed && styles.pressed]}
          >
            <View style={styles.name}>
              <Text style={[type.heading, { color: colors.text }]}>{name}</Text>
              <Text style={[type.caption, { color: colors.textSecondary }]}>{detail}</Text>
            </View>
            {choice === id ? <Icon name="circle-check" color={colors.primary} /> : null}
          </Pressable>
        ))}
        {saveFailed ? <Text role="alert" style={[type.body, { color: colors.scoreLow }]}>
          This theme is on for now. Tap it again to retry saving.
        </Text> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.gutter, gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexGrow: 1, flexBasis: '46%', overflow: 'hidden', borderWidth: 2, borderRadius: radius.card },
  picture: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', padding: spacing.md },
  bars: { flex: 1, flexDirection: 'row', gap: spacing.xs, alignItems: 'flex-end' },
  bar: { flex: 1, borderTopLeftRadius: radius.button, borderTopRightRadius: radius.button },
  copy: { padding: spacing.sm, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  option: { minHeight: size.target, borderTopWidth: 1, paddingVertical: spacing.sm },
  name: { flex: 1 },
  done: { margin: spacing.sm, minHeight: size.target, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  pressed: { opacity: 0.7 },
});
