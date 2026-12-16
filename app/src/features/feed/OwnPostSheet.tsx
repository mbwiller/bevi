import type { FeedItem } from '@bevi/shared';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppConfig, useRemoveRanking } from '@/api/hooks';
import { api } from '@/api/client';
import { useRemoveTasting } from '@/api/hooks/tastings';
import { Announce } from '@/components/Announce';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { SheetOption } from '@/features/lists/SheetOption';
import { NoteEditor } from '@/features/ranking/NoteEditor';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';
import { PostPhotoEditor } from './PostPhotoEditor';

export const DELETE_POST = 'Delete post';
export const DELETE_TITLE = 'Remove this ranking?';
export const DELETE_BODY = 'This Bev leaves your ranked list. All its ranking posts, likes and comments are deleted. Separate tasting occasions stay.';
export const EDIT_CAPTION = 'Edit caption';
export const ADD_CAPTION = 'Add caption';
export const ADD_PHOTOS = 'Add photos';
export const EDIT_PHOTOS = 'Edit photos';

/**
 * Owners can edit photos/captions, delete this post, or remove the ranking and its ranking posts.
 * Older backends without tasting snapshots retain their legacy ranking actions.
 * `onDeleted` runs once the sheet has finished closing after a delete (the Post screen goes back):
 * navigating under a Modal that is still dismissing leaves iOS with a stuck screen. It still runs
 * when the sheet was dismissed while the delete was in flight.
 */
export function OwnPostSheet({ post, onClose, onDeleted }: { post: FeedItem | null; onClose: () => void; onDeleted?: () => void }) {
  const { colors } = useTheme();
  const appConfig = useAppConfig();
  const [confirming, setConfirming] = useState(false);
  const [removingRanking, setRemovingRanking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingPhotos, setEditingPhotos] = useState(false);
  const remove = useRemoveRanking();
  const removePost = useRemoveTasting();
  // A delete succeeded and `onDeleted` waits for the sheet to finish closing.
  const deleted = useRef(false);
  // The sheet has finished closing (or never opened): a delete that lands now goes straight on.
  const gone = useRef(true);
  // The post the sheet last opened on, so it keeps its content while it slides closed.
  const last = useRef<FeedItem | null>(null);
  if (post) last.current = post;
  const shown = post ?? last.current;
  const postOnly = !!shown?.tasting && !removingRanking;
  const removal = postOnly ? removePost : remove;
  const canEditPhotos = appConfig.data?.postPhotoEditingEnabled === true && !!api.tastings?.updatePhotos && shown?.tasting?.photoAssetIds !== undefined
    && shown.tasting.photoAssetIds.length === shown.tasting.photoUrls.length;
  const confirmLabel = postOnly ? 'Delete' : 'Remove';

  const postId = post?.id;
  useEffect(() => {
    // Opening on a post starts at the menu with no old error. Only on open, never on mount or close:
    // a reset on close would drop the in-flight delete's onSuccess, and one on mount notifies the
    // mutation's observer for nothing on every screen that hosts this sheet.
    if (postId == null) return;
    gone.current = false;
    setConfirming(false);
    setRemovingRanking(false);
    setEditing(false);
    setEditingPhotos(false);
    if (!remove.isIdle) remove.reset();
    if (!removePost.isIdle) removePost.reset();
  }, [postId]);

  return (
    <Sheet
      open={!!post}
      title={confirming ? (postOnly ? 'Delete this post?' : DELETE_TITLE) : editingPhotos ? (shown?.tasting?.photoUrls.length ? EDIT_PHOTOS : ADD_PHOTOS) : editing ? (shown?.note ? EDIT_CAPTION : ADD_CAPTION) : (shown?.bev.name ?? '')}
      snap={editingPhotos ? 90 : 40}
      scroll={!editingPhotos}
      onClose={onClose}
      onClosed={() => {
        gone.current = true;
        if (!deleted.current) return;
        deleted.current = false;
        onDeleted?.();
      }}
    >
      {shown && !confirming && !editing && !editingPhotos ? (
        <>
          {canEditPhotos ? <SheetOption label={shown.tasting!.photoUrls.length ? EDIT_PHOTOS : ADD_PHOTOS} icon="image" onPress={() => setEditingPhotos(true)} /> : null}
          <SheetOption label={shown.note ? EDIT_CAPTION : ADD_CAPTION} icon="file-text" onPress={() => setEditing(true)} />
          <SheetOption label={shown.tasting ? DELETE_POST : 'Remove ranking'} icon="x" destructive onPress={() => { setRemovingRanking(!shown.tasting); setConfirming(true); }} />
          {shown.tasting?.kind === 'ranking' ? <SheetOption label="Remove ranking" icon="x" destructive onPress={() => { setRemovingRanking(true); setConfirming(true); }} /> : null}
        </>
      ) : null}

      {post && editingPhotos ? (
        <PostPhotoEditor key={post.id} post={post} onSaved={onClose} onCancel={() => setEditingPhotos(false)} onDismiss={onClose} />
      ) : null}

      {shown && editing ? (
        <NoteEditor
          key={shown.id}
          bevId={shown.bev.id}
          postId={shown.tasting ? shown.id : undefined}
          initialNote={shown.note}
          label="Caption"
          saveLabel="Save"
          onCancel={() => setEditing(false)}
          onSaved={onClose}
        />
      ) : null}

      {shown && confirming ? (
        <View style={styles.pad}>
          <Text style={[type.bodyLarge, { color: colors.text }]}>{postOnly ? 'This post, its likes and comments will be deleted. Your ranking stays in your ranked list.' : DELETE_BODY}</Text>
          <Announce text={removal.error ? actionErrorMessage(removal.error) : null} />
          {removal.error ? (
            <Text style={[type.body, { color: colors.scoreLow }]} accessibilityRole="alert">
              {actionErrorMessage(removal.error)}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <Button variant="outlined" size="lg" onPress={() => setConfirming(false)} style={styles.grow}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={removal.isPending}
              style={styles.grow}
              accessibilityLabel={`${confirmLabel} ${shown.bev.name}`}
              onPress={() =>
                removal.mutate(postOnly ? shown.id : shown.bev.id, {
                  onSuccess: () => {
                    if (gone.current) {
                      onDeleted?.();
                      return;
                    }
                    deleted.current = true;
                    onClose();
                  },
                })
              }
            >
              {confirmLabel}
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
