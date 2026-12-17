import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Header } from '@/components/Header';
import { spacing, type, useTheme } from '@/theme';

export function DraftPrompt({ ranking = false, onResume, onDiscard, onClose }: {
  ranking?: boolean; onResume: () => void; onDiscard: () => void; onClose: () => void;
}) {
  const { colors } = useTheme();
  return <View style={[styles.fill, { backgroundColor: colors.surface }]}>
    <Header title="Unfinished draft" actions={[{ icon: 'x', label: 'Close', onPress: onClose }]} />
    <View style={styles.body}>
      <Text style={[type.screenTitle, { color: colors.text }]}>Resume your draft?</Text>
      <Text style={[type.body, { color: colors.textSecondary }]}>{ranking
        ? 'Review your saved details and drink options. Compare again using your current list before saving your ranking.'
        : 'Your details and recoverable photos are saved on this device.'}</Text>
      <Text style={[type.caption, { color: colors.textSecondary }]}>Drafts last seven days and are removed on sign-out.</Text>
      <Button block onPress={onResume}>Resume draft</Button>
      <Button block variant="outlined" onPress={onDiscard}>Discard draft</Button>
    </View>
  </View>;
}
const styles = StyleSheet.create({ fill: { flex: 1 }, body: { padding: spacing.gutter, gap: spacing.lg } });
