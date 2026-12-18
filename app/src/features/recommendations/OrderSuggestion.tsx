import type { DrinkOrder, TasteHints } from '@bevi/shared';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { orderLine } from '@/features/tastings/order';
import { radius, spacing, type, useTheme } from '@/theme';

interface Props {
  suggestion: NonNullable<TasteHints['suggestedOrder']>;
  compact?: boolean;
  onApply?: (order: DrinkOrder) => void;
  disabled?: boolean;
}

/** A hint from this viewer's posts. A shop's menu can differ. */
export function OrderSuggestion({ suggestion, compact, onApply, disabled }: Props) {
  const { colors } = useTheme();
  const line = orderLine(suggestion.order);
  if (!line) return null;
  if (compact) {
    return <Text style={[type.caption, styles.inline, { color: colors.textSecondary }]}>Try {line}</Text>;
  }
  return (
    <View style={[styles.card, { backgroundColor: colors.input }]}>
      <Text style={[type.caption, { color: colors.textSecondary }]}>
        {onApply ? 'Had it this way?' : 'Try it this way, if available'}
      </Text>
      <Text style={[type.heading, { color: colors.text }]}>{line}</Text>
      <Text style={[type.caption, { color: colors.textSecondary }]}>
        {onApply
          ? 'These options will appear on your post. You can edit them before saving.'
          : 'Based on your orders for ' + suggestion.count + ' similar Bevs.'}
      </Text>
      {onApply ? (
        <Button variant="ghost" disabled={disabled} onPress={() => onApply({ ...suggestion.order })}>
          Use these options
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flex: 1, paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  card: { padding: spacing.md, borderRadius: radius.card, gap: spacing.xs },
});
