import { isApiError, type FeedItem } from '@bevi/shared';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { useUpdateTastingPhotos } from '@/api/hooks/tastings';
import { Announce } from '@/components/Announce';
import { Button } from '@/components/Button';
import { SheetScrollView } from '@/components/Sheet';
import { PhotoStatusLine } from '@/features/create-bev/PhotoStep';
import type { PhotoSource } from '@/features/create-bev/photo';
import { usePhotoUpload } from '@/features/create-bev/usePhotoUpload';
import { actionErrorMessage } from '@/lib/errorCopy';
import { radius, spacing, type, useTheme } from '@/theme';

const MAX_PHOTOS = 3;
export const STALE_PHOTOS = 'This post’s photos changed. Close and reopen the post to load the latest photos.';

function photoEditError(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === 'conflict') return STALE_PHOTOS;
    if (error.code === 'validation') return 'One of these photos is no longer available. Remove it or choose it again.';
    if (error.code === 'not_found') return 'This post is no longer available.';
    if (error.code === 'unsupported') return 'Photo editing is not available yet. Your post has not changed. Try again later.';
  }
  return actionErrorMessage(error);
}

/** Key by post id. Existing media is retained by asset id, never copied from the catalog icon. */
export function PostPhotoEditor({ post, onSaved, onCancel, onDismiss }: {
  post: FeedItem;
  onSaved: () => void;
  onCancel: () => void;
  onDismiss: () => void;
}) {
  const { colors } = useTheme();
  const update = useUpdateTastingPhotos();
  const first = usePhotoUpload('bev-photo');
  const second = usePhotoUpload('bev-photo');
  const third = usePhotoUpload('bev-photo');
  const slots = [first, second, third];
  const originalIds = useRef([...(post.tasting?.photoAssetIds ?? [])]);
  const [retained, setRetained] = useState(() => originalIds.current.map((id, index) => ({ id, url: post.tasting!.photoUrls[index]! })));
  const [authorized, setAuthorized] = useState(false);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [identityChanged, setIdentityChanged] = useState(false);
  const live = useRef(true);
  const generation = useRef(0);
  const busy = useRef(false);
  const clearPhotos = useRef(() => {});
  clearPhotos.current = () => slots.forEach(slot => slot.clear());

  useEffect(() => {
    live.current = true;
    const invalidate = () => {
      generation.current++;
      setAuthorized(false);
      setIdentityChanged(true);
      clearPhotos.current();
    };
    const unsubscribe = api.onAuthChange(session => {
      if (session?.userId !== post.actor.id) invalidate();
    });
    const started = generation.current;
    void api.getSession().then(session => {
      if (!live.current || started !== generation.current) return;
      if (session?.userId === post.actor.id) setAuthorized(true);
      else invalidate();
    }).catch(cause => { if (live.current && started === generation.current) setError(cause); });
    return () => { live.current = false; generation.current++; unsubscribe(); };
  }, [post.actor.id]);

  const pending = slots.filter(slot => slot.phase !== 'empty');
  const nextSlot = slots.findIndex(slot => slot.phase === 'empty');
  const total = retained.length + pending.length;
  const changed = pending.length > 0 || retained.length !== originalIds.current.length;
  const stale = isApiError(error) && error.code === 'conflict';
  const disabled = !authorized || picking || saving || identityChanged || stale;
  const message = identityChanged ? 'Your account changed. Close this post to continue.' : error ? photoEditError(error) : null;

  async function choose(index: number, source: PhotoSource) {
    if (disabled || busy.current) return;
    const started = generation.current;
    busy.current = true;
    setPicking(true);
    setError(null);
    try { await slots[index]!.choose(source); }
    finally {
      busy.current = false;
      if (live.current && started === generation.current) setPicking(false);
    }
  }

  async function save() {
    if (disabled || busy.current || !changed) return;
    const started = generation.current;
    const current = () => live.current && started === generation.current;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      const ids = retained.map(photo => photo.id);
      for (const slot of pending) {
        ids.push(await slot.ensureUploaded());
        if (!current()) return;
      }
      if (!current()) return;
      await update.mutateAsync({ id: post.id, photoAssetIds: ids, expectedPhotoAssetIds: originalIds.current });
      if (current()) onSaved();
    } catch (cause) {
      if (current()) setError(cause);
    } finally {
      busy.current = false;
      if (current()) setSaving(false);
    }
  }

  return (
    <SheetScrollView contentContainerStyle={styles.content}>
      <Text style={[type.body, { color: colors.textSecondary }]}>Add up to three photos to this post. Your drink’s icon stays in the corner.</Text>
      {identityChanged ? null : retained.map((photo, index) => (
        <View key={photo.id} style={styles.photo}>
          <Image source={{ uri: photo.url }} style={styles.preview} contentFit="cover" recyclingKey={photo.url}
            accessible accessibilityLabel={`Post photo ${index + 1}`} />
          <Button variant="ghost" disabled={disabled} accessibilityLabel={`Remove photo ${index + 1}`}
            onPress={() => { setRetained(current => current.filter(item => item.id !== photo.id)); setError(null); }}>Remove photo</Button>
        </View>
      ))}
      {identityChanged ? null : slots.map((slot, index) => slot.phase === 'empty' ? null : (
        <View key={index} style={styles.photo}>
          {slot.photo ? <Image source={{ uri: slot.photo.uri }} style={styles.preview} contentFit="cover" recyclingKey={slot.photo.uri}
            accessible accessibilityLabel={`New post photo ${index + 1}`} /> : null}
          <PhotoStatusLine slot={slot} />
          <View style={styles.actions}>
            <Button variant="outlined" disabled={disabled} accessibilityLabel={`Change new photo ${index + 1}`}
              onPress={() => void choose(index, 'library')}>Change photo</Button>
            <Button variant="ghost" disabled={disabled} accessibilityLabel={`Remove new photo ${index + 1}`}
              onPress={() => { slot.clear(); setError(null); }}>Remove photo</Button>
          </View>
        </View>
      ))}
      {total < MAX_PHOTOS && nextSlot >= 0 && !identityChanged ? (
        <>
          <PhotoStatusLine slot={slots[nextSlot]!} />
          <View style={styles.actions}>
            <Button variant="outlined" icon="image" disabled={disabled} onPress={() => void choose(nextSlot, 'library')}>Choose photo</Button>
            <Button variant="outlined" icon="camera" disabled={disabled} onPress={() => void choose(nextSlot, 'camera')}>Take photo</Button>
          </View>
        </>
      ) : null}
      <Text style={[type.caption, { color: colors.textSecondary }]}>{total}/{MAX_PHOTOS} photos</Text>
      <Announce text={message} />
      {message ? <Text style={[type.body, { color: colors.scoreLow }]} accessibilityRole="alert">{message}</Text> : null}
      <View style={styles.actions}>
        <Button variant="outlined" onPress={stale || identityChanged ? onDismiss : onCancel} style={styles.grow}>
          {stale || identityChanged ? 'Close' : 'Cancel'}
        </Button>
        <Button variant="primary" loading={saving} disabled={disabled || !changed} onPress={() => void save()} style={styles.grow}>Save photos</Button>
      </View>
    </SheetScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  photo: { gap: spacing.sm },
  preview: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.photo },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flex: 1 },
});
