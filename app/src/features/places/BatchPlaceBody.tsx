import type { RankedBev, Venue } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useBatchSetVenue } from '@/api/hooks';
import { Announce } from '@/components/Announce';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { PRESSED } from '@/components/HitTarget';
import { Icon } from '@/components/Icon';
import { SheetScrollView } from '@/components/Sheet';
import { formatShortDate } from '@/lib/time';
import { radius, size, spacing, type, useTheme } from '@/theme';

import {
  BACKFILL_NONE, BATCH_CHANGE_PLACE, BATCH_SELECT, BATCH_SINGLE, DONE, SAVE, UNDO,
  batchPartial, batchSelected, batchSuccess, batchUndone, batchUndoPartial, tagBevLabel,
} from './copy';
import { PlacePickerBody } from './PlacePicker';

export const BATCH_UNDO_MS = 6000;

/** One place for a selection of unplaced Bevs. Successful writes leave the list; failures stay selected. */
export function BatchPlaceBody({ rankings, active, onBack, onClose }: {
  rankings: readonly RankedBev[];
  active: boolean;
  onBack: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const batch = useBatchSetVenue();
  const working = useRef(false);
  const [venue, setVenue] = useState<Venue | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [undoIds, setUndoIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null);
  // Never offer a row that a refetch now says is placed, including a change from another screen.
  const rows = rankings.filter((r) => !r.venue);
  const selectedIds = rows.filter((r) => selected.has(r.bevId)).map((r) => r.bevId);

  useEffect(() => {
    if (undoIds.length === 0) return;
    const timer = setTimeout(() => {
      setUndoIds([]);
      setFeedback((old) => old?.isError ? old : null);
    }, BATCH_UNDO_MS);
    return () => clearTimeout(timer);
  }, [undoIds]);

  const save = async () => {
    if (!venue || working.current || selectedIds.length === 0) return;
    working.current = true;
    setUndoIds([]);
    setFeedback(null);
    try {
      const result = await batch.mutateAsync({ bevIds: selectedIds, venueId: venue.id });
      setSelected(new Set(result.failed.map((f) => f.bevId)));
      setUndoIds(result.succeeded);
      setFeedback({
        message: result.failed.length ? batchPartial(result.succeeded.length, selectedIds.length) : batchSuccess(result.succeeded.length, venue.name),
        isError: result.failed.length > 0,
      });
    } finally {
      working.current = false;
    }
  };

  const undo = async () => {
    if (working.current || undoIds.length === 0) return;
    working.current = true;
    const ids = undoIds;
    setUndoIds([]);
    try {
      const result = await batch.mutateAsync({ bevIds: ids, venueId: null });
      // A failed undo remains available to retry, without touching any already undone Bev.
      setUndoIds(result.failed.map((f) => f.bevId));
      setFeedback({
        message: result.failed.length ? batchUndoPartial(result.succeeded.length, ids.length) : batchUndone(result.succeeded.length),
        isError: result.failed.length > 0,
      });
    } finally {
      working.current = false;
    }
  };

  return (
    <View style={styles.body}>
      <View style={styles.bar}>
        <Button variant="ghost" disabled={batch.isPending} onPress={onBack}>{BATCH_SINGLE}</Button>
        <Button variant="ghost" disabled={batch.isPending} onPress={onClose}>{DONE}</Button>
      </View>
      <Announce text={feedback?.message ?? null} />
      {feedback ? (
        <View style={[styles.banner, { backgroundColor: colors.primaryTint }]}>
          <Text accessibilityRole={feedback.isError ? 'alert' : undefined} style={[type.body, styles.grow, { color: colors.text }]}>
            {feedback.message}
          </Text>
          {undoIds.length > 0 ? <Button variant="ghost" disabled={batch.isPending} onPress={() => void undo()}>{UNDO}</Button> : null}
        </View>
      ) : null}
      {!venue ? (
        <SheetScrollView keyboardShouldPersistTaps="handled">
          <PlacePickerBody active={active} onSelect={setVenue} />
        </SheetScrollView>
      ) : (
        <>
          <View style={styles.bar}>
            <Text style={[type.heading, styles.grow, { color: colors.text }]}>{venue.name}</Text>
            <Button variant="ghost" disabled={batch.isPending} onPress={() => setVenue(null)}>{BATCH_CHANGE_PLACE}</Button>
          </View>
          <Text style={[type.body, styles.pad, { color: colors.textSecondary }]}>{BATCH_SELECT}</Text>
          <FlashList
            data={rows}
            extraData={{ selected, busy: batch.isPending }}
            keyExtractor={(r) => r.bevId}
            renderScrollComponent={SheetScrollView}
            ListEmptyComponent={<Text style={[type.body, styles.pad, { color: colors.textSecondary }]}>{BACKFILL_NONE}</Text>}
            renderItem={({ item }) => (
              <BatchPlaceRow
                ranked={item}
                checked={selected.has(item.bevId)}
                disabled={batch.isPending}
                onToggle={() => setSelected((old) => {
                  const next = new Set(old);
                  if (next.has(item.bevId)) next.delete(item.bevId);
                  else next.add(item.bevId);
                  return next;
                })}
              />
            )}
          />
          <View style={styles.footer}>
            <Text style={[type.body, { color: colors.textSecondary }]}>{batchSelected(selectedIds.length)}</Text>
            <Button variant="primary" block disabled={selectedIds.length === 0} loading={batch.isPending} onPress={() => void save()}>{SAVE}</Button>
          </View>
        </>
      )}
    </View>
  );
}

function BatchPlaceRow({ ranked, checked, disabled, onToggle }: {
  ranked: RankedBev;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={tagBevLabel(ranked.bev.name)}
      accessibilityState={{ checked, disabled }}
      aria-checked={checked}
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [styles.row, pressed && PRESSED]}
    >
      <View style={[styles.check, { borderColor: checked ? colors.primary : colors.borderStrong, backgroundColor: checked ? colors.primary : colors.surface }]}>
        {checked ? <Icon name="check" size={16} strokeWidth={2} color={colors.onPrimary} /> : null}
      </View>
      <View style={styles.grow} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <BevRow bev={ranked.bev} showImage score={ranked.score} bucket={ranked.bucket} meta={`Ranked ${formatShortDate(ranked.createdAt)}`} actions={false} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.gutter, gap: spacing.sm },
  pad: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm, gap: spacing.sm },
  footer: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: size.target, paddingLeft: spacing.gutter },
  check: { width: size.icon, height: size.icon, borderWidth: 1, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
});
