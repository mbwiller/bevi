import { isApiError, TASTE_COMPARISON_MIN_OVERLAP, type TasteComparisonItem } from '@bevi/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { flattenPages, useUser } from '@/api/hooks';
import { useTasteComparison } from '@/api/hooks/profile';
import { BevRow } from '@/components/BevRow';
import { EmptyState } from '@/components/EmptyState';
import { Header } from '@/components/Header';
import { SectionHeader } from '@/components/SectionHeader';
import { BevList } from '@/features/lists/BevList';
import { formatScore } from '@/lib/format';
import { useBack } from '@/lib/useBack';
import { spacing, type, useTheme } from '@/theme';

const GROUP: Record<TasteComparisonItem['kind'], string> = {
  shared_favourite: 'Shared favourites', disagreement: 'Different reactions', other: 'Other shared Bevs',
};
function inaccessible(error: unknown) {
  return isApiError(error) && ['not_found', 'unauthorized', 'age_restricted'].includes(error.code);
}
export function TasteComparisonScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter(); const back = useBack(); const { colors } = useTheme();
  const user = useUser(id); const query = useTasteComparison(id);
  const unavailable = inaccessible(query.error) || inaccessible(user.error);
  const rows = useMemo(() => unavailable ? [] : flattenPages(query.data), [query.data, unavailable]);
  const overlap = query.data?.pages[0]?.overlap;
  const header = overlap !== undefined && !unavailable ? <View style={styles.summary}>
    <Text style={[type.heading, { color: colors.text }]}>{`You both ranked ${overlap} ${overlap === 1 ? 'Bev' : 'Bevs'}`}</Text>
    {overlap > 0 && overlap < TASTE_COMPARISON_MIN_OVERLAP ? <Text style={[type.body, { color: colors.textSecondary }]}>
      {`This uses ${overlap} common ${overlap === 1 ? 'ranking' : 'rankings'}. Rank more of the same Bevs for a fuller comparison.`}
    </Text> : null}
    <Text style={[type.caption, { color: colors.textSecondary }]}>Based on your actual reactions and scores.</Text>
  </View> : null;
  return <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.surface }]}>
    <Header title={user.data ? `You and ${user.data.displayName}` : 'Compare tastes'} onBack={back} />
    <BevList data={rows} query={{ ...query, isError: query.isError || (unavailable && user.isError), error: query.error ?? user.error }} keyExtractor={(r) => r.bev.id} header={header}
      empty={<EmptyState icon="users" title="No shared rankings yet" body="Rank some of the same Bevs to compare tastes."
        action="Add a Bev" onAction={() => router.push({ pathname: '/add', params: { focus: '1' } })} />}
      renderItem={({ item, index }) => <View>
        {index === 0 || rows[index - 1]?.kind !== item.kind ? <SectionHeader title={GROUP[item.kind]} /> : null}
        <BevRow bev={item.bev} showImage score={item.mine.score} bucket={item.mine.bucket} actions={false}
          meta={`You ${formatScore(item.mine.score)} · Them ${formatScore(item.theirs.score)}`}
          onPress={() => router.push({ pathname: '/bev/[id]', params: { id: item.bev.id } })} />
      </View>} />
  </SafeAreaView>;
}
const styles = StyleSheet.create({ fill: { flex: 1 }, summary: { padding: spacing.gutter, gap: spacing.sm } });
