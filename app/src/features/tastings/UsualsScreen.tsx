import { ApiError, type Usual } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppConfig, useMe } from '@/api/hooks';
import { supportsUsuals, useRemoveUsual, useSaveUsual, useUsuals } from '@/api/hooks/usuals';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { IconButton } from '@/components/IconButton';
import { Pill } from '@/components/Pill';
import { Skeleton } from '@/components/Skeleton';
import { useBack } from '@/lib/useBack';
import { spacing, type, useTheme } from '@/theme';
import { OrderSheet } from './OrderField';
import { orderLine } from './order';
import { UsualActions, usualError, UsualSummary } from './UsualActions';

export function UsualsScreen() {
  const { colors } = useTheme();
  const me = useMe();
  const config = useAppConfig();
  const back = useBack();
  const available = supportsUsuals(config.data?.drinkOrdersEnabled === true);
  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface }]}>
      <Header title="My usuals" onBack={back} />
      {me.isPending || config.isPending ? (
        <Skeleton variant="text" lines={3} />
      ) : me.isError ? (
        <ErrorState error={me.error} onRetry={() => void me.refetch()} />
      ) : config.isError && !config.data ? (
        <ErrorState error={config.error} onRetry={() => void config.refetch()} />
      ) : !available ? (
        <ErrorState error={new ApiError('unsupported', 'My usuals is unavailable')} />
      ) : (
        <UsualList ownerId={me.data.id} key={me.data.id} />
      )}
    </SafeAreaView>
  );
}

function UsualList({ ownerId }: { ownerId: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const mine = useUsuals(ownerId, true, true);
  const save = useSaveUsual(ownerId);
  const remove = useRemoveUsual(ownerId);
  // Keep the exact revision the user chose, even if a background refresh replaces a row.
  const [editing, setEditing] = useState<Usual | null>(null);
  const [manageId, setManageId] = useState<string>();
  const [deleting, setDeleting] = useState<Usual | null>(null);
  const [message, setMessage] = useState<string>();
  if (mine.isPending) return <Skeleton variant="text" lines={4} />;
  if (mine.isError && !mine.data) return <ErrorState error={mine.error} onRetry={() => void mine.refetch()} />;
  const rows = mine.data ?? [];
  const confirm = rows.find((u) => u.id === deleting?.id && u.revision === deleting.revision);
  function editOrder(item: Usual) {
    save.reset();
    setMessage(undefined);
    setDeleting(null);
    setEditing(item);
  }
  function confirmRemove(item: Usual) {
    if (remove.isPending) return;
    remove.mutate(
      { id: item.id, revision: item.revision },
      {
        onError: (e) => setMessage(usualError(e)),
        onSettled: () => setDeleting(null),
      },
    );
  }
  return (
    <>
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        extraData={{ confirm, manageId, busy: remove.isPending }}
        refreshing={mine.isFetching}
        onRefresh={() => void mine.refetch()}
        ListHeaderComponent={
          <View style={styles.intro}>
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Only you can see your usuals. Log again shares the order in a new post. Customize changes just that post.
            </Text>
            {mine.isError ? <ErrorState error={mine.error} onRetry={() => void mine.refetch()} /> : null}
            {message ? (
              <Text accessibilityRole="alert" style={[type.body, { color: colors.scoreLow }]}>
                {message}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon="bookmark"
            title="Save your go-to order"
            body="After ranking a drink, choose Save as usual. You can also save an order from your tasting history."
            action="Add a Bev"
            onAction={() => router.push('/add')}
          />
        }
        renderItem={({ item }) => {
          const label = item.name + ', ' + (orderLine(item.order) || 'as served');
          return (
            <View style={[styles.item, { borderBottomColor: colors.border }]}>
              <UsualSummary usual={item} />
              {confirm?.id === item.id ? (
                <>
                  <Text style={[type.body, { color: colors.text }]}>Remove this usual? Your posts and ranking stay.</Text>
                  <View style={styles.actions}>
                    <Pill disabled={remove.isPending} onPress={() => setDeleting(null)}>
                      Keep usual
                    </Pill>
                    <Pill variant="filled" disabled={remove.isPending} onPress={() => confirmRemove(confirm)}>
                      Confirm removal
                    </Pill>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.main}>
                    <View style={styles.fill}>
                      <UsualActions usual={item} ownerId={ownerId} />
                    </View>
                    <IconButton
                      icon="ellipsis"
                      label={'Manage usual, ' + label}
                      size={22}
                      disabled={remove.isPending}
                      onPress={() => setManageId(manageId === item.id ? undefined : item.id)}
                    />
                  </View>
                  {manageId === item.id ? (
                    <View style={styles.actions}>
                      {item.score !== null ? (
                        <Pill
                          disabled={remove.isPending}
                          accessibilityLabel={'Edit usual, ' + label}
                          onPress={() => editOrder(item)}
                        >
                          Edit usual
                        </Pill>
                      ) : null}
                      <Pill
                        disabled={remove.isPending}
                        accessibilityLabel={'Remove usual, ' + label}
                        onPress={() => {
                          setMessage(undefined);
                          setDeleting(item);
                        }}
                      >
                        Remove
                      </Pill>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          );
        }}
      />
      <OrderSheet
        open={!!editing}
        value={editing?.order}
        privateOnly
        pending={save.isPending}
        error={save.isError ? usualError(save.error) : undefined}
        onClose={() => setEditing(null)}
        onApply={(order) => {
          if (!editing || save.isPending) return;
          const { id, revision, bevId } = editing;
          save.mutate({ bevId, order, replace: { id, revision } }, { onSuccess: () => setEditing(null) });
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  main: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  intro: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.md, gap: spacing.sm },
  item: {
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.sm,
    rowGap: spacing.lg,
    paddingVertical: spacing.sm,
  },
});
