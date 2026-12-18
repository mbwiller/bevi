import type { RankedBev } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useRemoveRanking, useSetVenue } from '@/api/hooks';
import { Announce } from '@/components/Announce';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { NoteEditor } from '@/features/ranking/NoteEditor';
import { QuickLog, useCanQuickLog } from '@/features/tastings/QuickLog';
import { ADD_LOCATION, CHANGE_LOCATION, PICKER_TITLE, shortPlaceName } from '@/features/places/copy';
import { PlacePickerBody } from '@/features/places/PlacePicker';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';

import { SheetOption } from './SheetOption';

export { NOTE_MAX } from '@/features/ranking/NoteEditor';
export const REMOVE_BODY = "This removes the ranking and its ranking posts, likes and comments. Separate tasting posts stay.";

type Mode = 'menu' | 'note' | 'place' | 'remove';

/**
 * A Bev'd row's actions (§6.5, §6.19): Bev it again (opens the ranking flow in re-rank mode), Edit note
 * (140 characters), Add or Change location (the place picker, in this sheet at its tall snap; BEV-22)
 * and Remove (with a short confirm that says the Bev's post, likes and comments go too).
 */
export function RankingActionsSheet({ ranked, onClose }: { ranked: RankedBev | null; onClose: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('menu');
  const remove = useRemoveRanking();
  // The ranking flow opens once this sheet has finished closing, not in the same tick: a screen
  // pushed under a Modal that is still presented leaves iOS with a stuck or blank screen.
  const rankNext = useRef<string | null>(null);
  const postNext = useRef<string | null>(null);
  const canLog = useCanQuickLog();
  const setVenue = useSetVenue();

  const bevId = ranked?.bevId;
  useEffect(() => {
    // A new row resets the sheet (deliberately keyed on the Bev only).
    setMode('menu');
    remove.reset();
    setVenue.reset();
  }, [bevId]);

  const name = ranked?.bev.name ?? '';

  const title = mode === 'note' ? 'Edit note' : mode === 'place' ? PICKER_TITLE : mode === 'remove' ? `Remove ${name}?` : name;

  return (
    <Sheet
      open={!!ranked}
      title={title}
      snap={mode === 'place' ? 90 : mode === 'menu' && canLog ? 60 : 40}
      onClose={onClose}
      onClosed={() => {
        const postId = postNext.current;
        postNext.current = null;
        if (postId) router.push({ pathname: '/post/[id]', params: { id: postId } });
        const bevId = rankNext.current;
        rankNext.current = null;
        if (bevId) router.push({ pathname: '/rank/[bevId]', params: { bevId, mode: 'rerank' } });
      }}
    >
      {ranked && mode === 'menu' ? (
        <>
          {canLog ? (
            <View style={{ paddingHorizontal: spacing.gutter }}>
              <Text style={[type.caption, { color: colors.textSecondary }]}>Add a post without changing your ranking</Text>
              <QuickLog ownerId={ranked.userId} bevId={ranked.bevId} name={name} onOpenPost={(id) => {
                postNext.current = id;
                onClose();
              }} />
            </View>
          ) : null}
          <SheetOption
            label="Bev it again"
            detail={canLog ? 'Re-rank' : undefined}
            icon="arrow-up-down"
            onPress={() => {
              rankNext.current = ranked.bevId;
              onClose();
            }}
          />
          <SheetOption label={ranked.note ? 'Edit note' : 'Add a note'} icon="file-text" onPress={() => setMode('note')} />
          <SheetOption
            label={ranked.venue ? CHANGE_LOCATION : ADD_LOCATION}
            icon="map-pin"
            detail={ranked.venue ? shortPlaceName(ranked.venue.name) : undefined}
            onPress={() => setMode('place')}
          />
          <SheetOption label="Remove from Bev'd" icon="x" destructive onPress={() => setMode('remove')} />
        </>
      ) : null}

      {ranked && mode === 'note' ? (
        <NoteEditor key={ranked.bevId} bevId={ranked.bevId} initialNote={ranked.note} onCancel={() => setMode('menu')} onSaved={onClose} />
      ) : null}

      {ranked && mode === 'place' ? (
        <PlacePickerBody
          active
          selected={ranked.venue}
          saving={setVenue.isPending}
          error={setVenue.error}
          onSelect={(venue) => setVenue.mutate({ bevId: ranked.bevId, venueId: venue.id }, { onSuccess: onClose })}
          onRemove={() => setVenue.mutate({ bevId: ranked.bevId, venueId: null }, { onSuccess: onClose })}
        />
      ) : null}

      {ranked && mode === 'remove' ? (
        <View style={styles.pad}>
          <Text style={[type.bodyLarge, { color: colors.text }]}>
            {REMOVE_BODY}
          </Text>
          <Announce text={remove.error ? actionErrorMessage(remove.error) : null} />
          {remove.error ? (
            <Text style={[type.body, { color: colors.scoreLow }]} accessibilityRole="alert">
              {actionErrorMessage(remove.error)}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <Button variant="outlined" onPress={() => setMode('menu')} style={styles.grow}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={remove.isPending}
              style={styles.grow}
              accessibilityLabel={`Remove ${name}`}
              onPress={() => remove.mutate(ranked.bevId, { onSuccess: onClose })}
            >
              Remove
            </Button>
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.lg },
  buttons: { flexDirection: 'row', gap: spacing.md },
  grow: { flex: 1 },
});
