import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { PhotoStatusLine } from '@/features/create-bev/PhotoStep';
import type { PhotoUpload } from '@/features/create-bev/usePhotoUpload';
import { radius, size, spacing, type, useTheme } from '@/theme';

/** A personal post photo; a drink's catalog icon never controls its availability. */
export function RankingPhoto({ slot, disabled }: { slot: PhotoUpload; disabled: boolean }) {
  const { colors } = useTheme();
  return <View style={styles.section}>
    <Text style={[type.body, { color: colors.textSecondary }]}>Add a photo of your drink</Text>
    {slot.photo ? <Image source={{ uri: slot.photo.uri }} accessibilityLabel="Your post photo" accessible
      style={[styles.preview, { backgroundColor: colors.input }]} contentFit="cover" recyclingKey={slot.photo.uri} /> : null}
    <View style={styles.actions}>
      <Button variant="outlined" icon="image" disabled={disabled} onPress={() => void slot.choose('library')}>
        {slot.photo ? 'Change photo' : 'Add a photo'}
      </Button>
      <Button variant="outlined" icon="camera" disabled={disabled} onPress={() => void slot.choose('camera')}>Take photo</Button>
      {slot.photo || slot.phase === 'failed' ? <Button variant="ghost" disabled={disabled} onPress={slot.clear}>Remove photo</Button> : null}
    </View>
    <PhotoStatusLine slot={slot} />
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  preview: { width: size.bevImageStrip, aspectRatio: 4 / 3, borderRadius: radius.photo },
});
