import { BANDS } from '@bevi/ranking';
import { isApiError, type Bucket, type DrinkOrder, type TasteHints, type Venue, type VenueMatch } from '@bevi/shared';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { actionErrorMessage } from '@/lib/errorCopy';
import { FORM_SCROLL } from '@/lib/formScroll';
import { IconButton } from '@/components/IconButton';
import { ScoreBubble } from '@/components/ScoreBubble';
import { TextField } from '@/components/TextField';
import { OrderField } from '@/features/tastings/OrderField';
import { OrderSuggestion } from '@/features/recommendations/OrderSuggestion';
import { LocationRow } from '@/features/places/LocationRow';
import { NOTE_MAX } from '@/state/rankingFlow';
import { motion, size, spacing, type, useTheme } from '@/theme';

import { BUCKET_NAME, placeLine } from './copy';
import { Notice } from './Notice';
import { RankingPhoto } from './RankingPhoto';
import type { PhotoUpload } from '@/features/create-bev/usePhotoUpload';

export interface NoteStepProps {
  bucket: Bucket;
  /** The score this placement will be saved with (`storedScore` from @bevi/ranking), unrounded. */
  score: number;
  /** Where the Bev lands, 0 = best. */
  position: number;
  /** The bucket's size with this Bev in it; 1 is "First one in Loved". */
  bucketSize: number;
  note: string;
  onNoteChange: (note: string) => void;
  onSave: () => void;
  onSkip: () => void;
  /** Retry the previous choice, including whether its caption was skipped. */
  onRetry?: () => void;
  /** Take back the last comparison (absent when there were none). */
  onUndo?: () => void;
  onClose: () => void;
  saving: boolean;
  /** A failed save that Retry can fix (offline, rate limited): the placement is kept. */
  error?: unknown;
  /** Field message when the server rejected the note. */
  noteError?: string;
  notice?: string | null;
  /** Where the Bev was had: the place this save will carry, or null. */
  venue?: Venue | null;
  /** A nearby venue to offer while none is chosen. */
  venueSuggestion?: VenueMatch | null;
  /** Opens the place picker. Without it the step has no location row. */
  onPickVenue?: () => void;
  /** Takes `venueSuggestion` as the place. */
  onAcceptVenue?: () => void;
  /** Optional personal media, independent of the Bev's catalog art. */
  photo?: PhotoUpload;
  /** Confirmed by the existing app-config read; absent on an old backend. */
  photosEnabled?: boolean;
  ordersEnabled?: boolean;
  suggestedOrder?: TasteHints['suggestedOrder'];
  order?: DrinkOrder;
  onOrderChange?: (value: DrinkOrder) => void;
}

/**
 * Ranking flow step 3: the score revealed the moment placement finishes (ScoreBubble 72 over
 * "#4 of 31 in Loved", pouring in and counting up from the bucket's lower edge), then where it was
 * had (optional, above the note so it is seen before the keyboard is), an optional 140-character
 * note and personal photo, then Save (or Skip caption, which keeps the photo and chosen place).
 */
export function NoteStep({
  bucket,
  score,
  position,
  bucketSize,
  note,
  onNoteChange,
  onSave,
  onSkip,
  onRetry = onSave,
  onUndo,
  onClose,
  saving,
  error,
  noteError,
  notice,
  venue = null,
  venueSuggestion = null,
  onPickVenue,
  onAcceptVenue,
  photo,
  photosEnabled = false,
  ordersEnabled = false,
  suggestedOrder,
  order,
  onOrderChange,
}: NoteStepProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const firstInBucket = bucketSize === 1;
  return (
    <ScrollView contentContainerStyle={styles.content} {...FORM_SCROLL}>
      <View style={styles.top}>
        {onUndo ? (
          <Button variant="ghost" size="md" icon="undo-2" onPress={onUndo} disabled={saving}>
            Undo
          </Button>
        ) : (
          <View />
        )}
        <IconButton icon="x" label="Discard ranking" variant="filled" onPress={onClose} disabled={saving} />
      </View>
      {notice ? <Notice>{notice}</Notice> : null}
      <View style={styles.reveal}>
        <Animated.View testID="note-score" entering={reduced ? undefined : ZoomIn.duration(motion.pour)}>
          <ScoreBubble score={score} bucket={bucket} size={72} countFrom={BANDS[bucket][0]} />
        </Animated.View>
        <Text style={[type.screenTitle, styles.center, { color: colors.text }]} accessibilityRole="header">
          {firstInBucket ? `First one in ${BUCKET_NAME[bucket]}` : placeLine(position, bucketSize, bucket)}
        </Text>
      </View>
      <View style={styles.body}>
        <Text style={[type.body, styles.center, { color: colors.textSecondary }]}>
          {ordersEnabled
            ? 'Customize this drink or add details to your post. Everything here is optional.'
            : photo && photosEnabled
              ? 'Add a photo or note for this post. Both are optional.'
              : firstInBucket
                ? 'Nothing to compare yet. Add a note if you like.'
                : 'Optional. Your friends see it with your ranking.'}
        </Text>
        {onPickVenue ? (
          <LocationRow
            venue={venue}
            suggestion={venueSuggestion}
            onPick={onPickVenue}
            onAccept={onAcceptVenue}
            disabled={saving}
          />
        ) : null}
        {ordersEnabled && !order && onOrderChange && suggestedOrder ? (
          <OrderSuggestion suggestion={suggestedOrder} onApply={onOrderChange} disabled={saving} />
        ) : null}
        {onOrderChange ? (
          <OrderField value={order} enabled={ordersEnabled} onChange={onOrderChange} disabled={saving} />
        ) : null}
        {photo && photosEnabled ? <RankingPhoto slot={photo} disabled={saving} /> : null}
        <TextField
          label="Note"
          placeholder="Tastes like flat Sprite"
          value={note}
          onChange={onNoteChange}
          editable={!saving}
          maxLength={NOTE_MAX}
          hint={`${note.length}/${NOTE_MAX}`}
          error={noteError}
          enterKeyHint="done"
          onSubmit={saving ? undefined : onSave}
          autoFocus={!ordersEnabled && !(photo && photosEnabled)}
        />
        {error ? (
          <ErrorState
            error={error}
            message={
              isApiError(error) && error.code === 'unsupported'
                ? order
                  ? 'Drink options are unavailable. Clear the options to post or save a draft for later.'
                  : 'Photos are not available yet. Remove the photo, then save your ranking.'
                : actionErrorMessage(error)
            }
            onRetry={onRetry}
            style={styles.error}
          />
        ) : null}
        <Button variant="primary" block loading={saving} onPress={onSave}>
          Save
        </Button>
        <Button variant="ghost" block disabled={saving} onPress={onSkip}>
          Skip caption
        </Button>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: size.header,
    paddingHorizontal: spacing.sm,
  },
  reveal: { alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.gutter, paddingTop: spacing.lg },
  center: { textAlign: 'center' },
  body: { gap: spacing.lg, paddingHorizontal: spacing.gutter, paddingTop: spacing.lg },
  error: { paddingVertical: spacing.md },
});
