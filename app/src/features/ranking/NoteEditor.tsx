import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useUpdateNote } from '@/api/hooks';
import { useUpdateTastingNote } from '@/api/hooks/tastings';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing } from '@/theme';

/** `rankings.updateNote` stores at most 140 characters. */
export const NOTE_MAX = 140;

/** Shared sheet body for a ranking's note and a post's caption. Key by item when switching targets. */
export function NoteEditor({ bevId, postId, initialNote, onSaved, onCancel, label = 'Note', saveLabel = 'Save note' }: {
  bevId: string;
  postId?: string;
  initialNote: string | null;
  onSaved: () => void;
  onCancel: () => void;
  label?: string;
  saveLabel?: string;
}) {
  const [note, setNote] = useState(initialNote ?? '');
  const update = useUpdateNote();
  const updatePost = useUpdateTastingNote();
  const mutation = postId ? updatePost : update;
  return (
    <View style={styles.pad}>
      <TextField
        label={label}
        value={note}
        onChange={(value) => setNote(value.slice(0, NOTE_MAX))}
        placeholder="What stood out?"
        maxLength={NOTE_MAX}
        hint={`${note.length}/${NOTE_MAX}`}
        error={mutation.error ? actionErrorMessage(mutation.error) : undefined}
        autoFocus
      />
      <View style={styles.buttons}>
        <Button variant="outlined" disabled={mutation.isPending} onPress={onCancel} style={styles.grow}>Cancel</Button>
        <Button
          variant="primary"
          loading={mutation.isPending}
          style={styles.grow}
          onPress={() => postId ? updatePost.mutate({ id:postId, note:note.trim() }, {onSuccess:onSaved}) : update.mutate({ bevId, note: note.trim() }, { onSuccess: onSaved })}
        >
          {saveLabel}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.gutter, paddingTop: spacing.sm, gap: spacing.lg },
  buttons: { flexDirection: 'row', gap: spacing.md },
  grow: { flex: 1 },
});
