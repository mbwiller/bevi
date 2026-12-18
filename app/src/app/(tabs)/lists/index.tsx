import type { CategoryId } from '@bevi/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { api } from '@/api/client';
import { useMe } from '@/api/hooks';
import { Header } from '@/components/Header';
import { ListScopeDropdown } from '@/components/ListScopeDropdown';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { SwipeTabs } from '@/components/SwipeTabs';
import { GatherTabs } from '@/features/gather/GatherTabs';
import { Shelves } from '@/features/gather/Shelves';
import { BevdTab } from '@/features/lists/BevdTab';
import { CategorySheet } from '@/features/lists/ListSheets';
import { RecommendedTab } from '@/features/lists/RecommendedTab';
import { TopTab } from '@/features/lists/TopTab';
import { WantToTryTab } from '@/features/lists/WantToTryTab';
import { visibleCategories } from '@/lib/categories';
import { spacing, useTheme } from '@/theme';

export type ListsTab = 'bevd' | 'want' | 'recommended' | 'top';

const TAB_IDS = ['bevd', 'want', 'recommended', 'top'] as const satisfies readonly ListsTab[];

const TABS = [
  { id: 'bevd', label: "Bev'd" },
  { id: 'want', label: 'Want to Try' },
  { id: 'recommended', label: 'For you' },
  { id: 'top', label: 'Top' },
] as const;

function parseTab(v: string | string[] | undefined): ListsTab {
  return v === 'want' || v === 'recommended' || v === 'top' ? v : 'bevd';
}

/**
 * Lists (§6.5–§6.7, §6.12): Bev'd, Want to Try, For you (Recommended for you) and Top (the Bevs
 * leaderboard), all scoped by one category dropdown. `?tab=` picks the tab; a swipe across the body
 * moves to the next or previous one.
 */
export default function ListsScreen() {
  const { colors, gather } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; shelf?: string }>();
  const tab = parseTab(params.tab);
  const me = useMe();
  // Until the profile loads, alcohol stays hidden.
  const categories = useMemo(() => visibleCategories(me.data?.canSeeAlcohol ?? false), [me.data?.canSeeAlcohol]);
  const [picked, setPicked] = useState<CategoryId | undefined>();
  const [scopeOpen, setScopeOpen] = useState(false);
  const categoryId = categories.some((c) => c.id === picked) ? picked : undefined;
  const scopeLabel = categories.find((c) => c.id === categoryId)?.label ?? 'All';

  // Never load a scope that may be alcoholic before the age is known (it would be ignored once it is).
  const waitingForAge = picked !== undefined && categoryId === undefined && me.isPending;

  const tabProps = { categoryId, categories, onCategory: setPicked, onCategoryPress: () => setScopeOpen(true) };

  const clearShelf = () => router.setParams({ tab: 'shelves', shelf: '' });
  const saved = params.tab === 'saved';
  if (gather && (!params.tab || params.tab === 'shelves' || saved)) {
    const filter = !saved && typeof params.shelf === 'string' ? params.shelf : undefined;
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface }]}>
        {!filter ? <>
          <Header title="Shelves" actions={[
            ...(api.lists ? [{ icon: 'plus' as const, label: 'New shelf', onPress: () => router.push('/lists/named') }] : []),
            { icon: 'search', label: 'Find a Bev', onPress: () => router.push({ pathname: '/add', params: { focus: '1' } }) },
            { icon: 'list', label: "Browse Bev'd, For you and Top", onPress: () => router.setParams({ tab: 'bevd' }) },
          ]} />
          <GatherTabs first="My shelves" second="Want to Try" secondActive={saved}
            change={(want) => router.setParams({ tab: want ? 'saved' : 'shelves', shelf: '' })} />
        </> : null}
        {saved ? (
          <>
            <WantToTryTab {...tabProps} />
            <CategorySheet open={scopeOpen} categories={categories} value={categoryId} onSelect={setPicked} onClose={() => setScopeOpen(false)} />
          </>
        ) : <Shelves filter={filter} clear={clearShelf} />}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface }]}>
      <Header centered={!gather} title="Lists" onBack={gather ? clearShelf : undefined}
        actions={[{ icon: 'list', label: 'My lists', onPress: () => router.push('/lists/named') }]} />
      <View style={styles.scope}>
        <ListScopeDropdown label={scopeLabel} onPress={() => setScopeOpen(true)} />
      </View>
      <SegmentedTabs tabs={[...TABS]} value={tab} onChange={(id) => router.setParams({ tab: id })} />
      <SwipeTabs tabs={TAB_IDS} value={tab} onChange={(id) => router.setParams({ tab: id })}>
        {tab === 'bevd' ? <BevdTab {...tabProps} /> : null}
        {tab === 'want' ? <WantToTryTab {...tabProps} /> : null}
        {tab === 'recommended' ? <RecommendedTab {...tabProps} /> : null}
        {tab === 'top' && !waitingForAge ? <TopTab categoryId={categoryId} /> : null}
      </SwipeTabs>
      <CategorySheet
        open={scopeOpen}
        categories={categories}
        value={categoryId}
        onSelect={setPicked}
        onClose={() => setScopeOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scope: { paddingHorizontal: spacing.gutter },
});
