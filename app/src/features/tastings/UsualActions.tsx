import { isApiError, MAX_USUALS, type DrinkOrder, type Usual, type ValidationErrorDetail } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useSaveUsual, useUsuals, supportsUsuals } from '@/api/hooks/usuals';
import { Pill } from '@/components/Pill';
import { ScoreBubble } from '@/components/ScoreBubble';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';
import { orderLine } from './order';
import { QuickLog } from './QuickLog';

export function usualError(error: unknown) {
  if (isApiError(error)) {
    if (error.code === 'conflict')
      return 'This usual changed or matches another order. Check your latest usuals before editing.';
    if (error.code === 'not_found') return 'Check that this usual still exists and the drink is ranked.';
    if (error.code === 'validation' && (error.detail as ValidationErrorDetail | undefined)?.reason === 'full')
      return 'You have ' + MAX_USUALS + ' usuals. Remove one before saving another.';
  }
  return actionErrorMessage(error);
}

function sameOptions(a: DrinkOrder, b: DrinkOrder) {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    (Object.keys(a) as (keyof DrinkOrder)[]).every((key) => a[key] === b[key])
  );
}

interface SaveProps {
  ownerId: string;
  bevId: string;
  order?: DrinkOrder;
  disabled?: boolean;
}

/** Saving is always private. Logging is always a separate, explicit action. */
export function SaveUsual({ ownerId, bevId, order = {}, disabled }: SaveProps) {
  const { colors } = useTheme();
  const mine = useUsuals(ownerId, true);
  const save = useSaveUsual(ownerId);
  if (!supportsUsuals(true)) return null;
  const matches = (u?: { bevId: string; order: DrinkOrder }) => !!u && u.bevId === bevId && sameOptions(u.order, order);
  if (mine.data?.some(matches) || (mine.isError && matches(save.data))) {
    return (
      <Text accessibilityLiveRegion="polite" style={[type.caption, { color: colors.textSecondary }]}>
        Saved in My usuals
      </Text>
    );
  }
  return (
    <View style={styles.save}>
      <Pill
        icon="bookmark"
        disabled={disabled || save.isPending}
        accessibilityLabel={'Save as usual, ' + (orderLine(order) || 'as served')}
        onPress={() => save.mutate({ bevId, order })}
      >
        {save.isPending ? 'Saving…' : 'Save as usual'}
      </Pill>
      {save.isError && matches(save.variables) ? (
        <Text accessibilityRole="alert" style={[type.caption, { color: colors.scoreLow }]}>
          {usualError(save.error)}
        </Text>
      ) : null}
    </View>
  );
}

export function UsualSummary({ usual }: { usual: Usual }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.name}>
        <Text style={[type.heading, { color: colors.text }]}>{usual.name}</Text>
        {usual.brand ? <Text style={[type.caption, { color: colors.textSecondary }]}>{usual.brand}</Text> : null}
        <Text style={[type.body, { color: colors.textSecondary }]}>{orderLine(usual.order) || 'As served'}</Text>
      </View>
      {usual.score !== null ? <ScoreBubble score={usual.score} context="Your score" /> : null}
    </View>
  );
}

export function UsualActions({ usual, ownerId }: { usual: Usual; ownerId: string }) {
  const router = useRouter();
  const { bevId, id, revision, name } = usual;
  if (usual.score === null)
    return (
      <View style={styles.save}>
        <Pill
          accessibilityLabel={'Rank ' + name + ' again'}
          onPress={() => router.push({ pathname: '/rank/[bevId]', params: { bevId } })}
        >
          Rank to log again
        </Pill>
      </View>
    );
  const label = name + ', ' + (orderLine(usual.order) || 'as served');
  return (
    <QuickLog bevId={bevId} name={label} ownerId={ownerId} usual={usual}>
      <Pill
        accessibilityLabel={'Customize ' + label + ' for this post'}
        onPress={() =>
          router.push({
            pathname: '/tastings/[bevId]',
            params: { bevId, mode: 'log', usual: id, revision: String(revision) },
          })
        }
      >
        Customize
      </Pill>
    </QuickLog>
  );
}

const styles = StyleSheet.create({
  save: { gap: spacing.sm, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, minWidth: 0, gap: spacing.xs },
});
