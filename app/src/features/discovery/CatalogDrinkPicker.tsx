import type { BevSearchResult, BevSummary } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { flattenPages, useCatalogSearch, useMe } from '@/api/hooks';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { SearchBar } from '@/components/SearchBar';
import { Skeleton } from '@/components/Skeleton';
import { useDebouncedValue } from '@/features/add-bev/useDebouncedValue';
import { visibleCategories } from '@/lib/categories';
import { spacing, type, useTheme } from '@/theme';

interface Props {
  onSelect: (bev: BevSummary) => void;
  /** Exclude prior rankings for the starter quiz, and existing listings for additions. */
  exclude?: ReadonlySet<string>;
  unrankedOnly?: boolean;
  hint: string;
}

const PLACEHOLDER = 'Search a drink, brand or flavor';

/** Stays in the current protected flow. A stale search never selects the previous result. */
export function CatalogDrinkPicker({ onSelect, exclude, unrankedOnly, hint }: Props) {
  const { colors } = useTheme();
  const me = useMe().data;
  const [typed, setTyped] = useState('');
  const query = useDebouncedValue(typed.trim());
  const search = useCatalogSearch(query, undefined, { enabled: !!me });
  const ready = !!query && query === typed.trim() && !search.isPlaceholderData;
  const results = useMemo(() => {
    const allowed = new Set(visibleCategories(me?.canSeeAlcohol === true).map((c) => c.id));
    const seen = new Set(exclude);
    return flattenPages(search.data).filter((bev: BevSearchResult) => {
      if (!allowed.has(bev.categoryId) || seen.has(bev.id) || (unrankedOnly && bev.isRanked)) return false;
      seen.add(bev.id);
      return true;
    });
  }, [search.data, me?.canSeeAlcohol, exclude, unrankedOnly]);

  return (
    <View style={styles.fill}>
      <View style={styles.pad}>
        <SearchBar variant="outlined" autoFocus value={typed} onChange={setTyped} placeholder={PLACEHOLDER} />
        <Text style={[type.body, { color: colors.textSecondary }]}>{hint}</Text>
      </View>
      {typed.trim() ? (
        !ready || search.isPending ? (
          <View style={styles.pad} accessibilityLabel="Searching" aria-busy>
            <Skeleton variant="text" lines={3} />
          </View>
        ) : search.isError && !search.data ? (
          <ErrorState error={search.error} onRetry={() => void search.refetch()} />
        ) : (
          <FlashList
            data={results}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(b) => b.id}
            renderItem={({ item }) => (
              <BevRow bev={item} showImage actions={false} onPress={() => onSelect(item)} />
            )}
            ListEmptyComponent={
              !search.hasNextPage ? (
                <Text style={[styles.pad, type.body, { color: colors.text }]} accessibilityLiveRegion="polite">
                  {unrankedOnly ? 'No new drinks found. Try another name.' : 'No matches. Try another name.'}
                </Text>
              ) : null
            }
            ListFooterComponent={
              search.hasNextPage ? (
                <Button
                  variant="ghost"
                  loading={search.isFetchingNextPage}
                  onPress={() => void search.fetchNextPage()}
                >
                  {search.isFetchNextPageError ? 'Try loading more again' : 'More matches'}
                </Button>
              ) : null
            }
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { padding: spacing.gutter, gap: spacing.md },
});
