import { FlashList } from '@shopify/flash-list';
import { ApiError, isApiError, type DrinkOrder, type LogTastingInput, type TastingRecord, type Venue } from '@bevi/shared';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppConfig, useBev, useMe } from '@/api/hooks';
import { useLogTasting, useRemoveTasting, useTastings, useUpdateTastingNote } from '@/api/hooks/tastings';
import { supportsUsuals, useUsuals } from '@/api/hooks/usuals';
import { flattenPages } from '@/api/hooks/util';
import { BevImage } from '@/components/BevImage';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { usePhotoUpload } from '@/features/create-bev/usePhotoUpload';
import { PlacePicker } from '@/features/places/PlacePicker';
import { formatScore } from '@/lib/format';
import { actionErrorMessage } from '@/lib/errorCopy';
import { FORM_SCROLL } from '@/lib/formScroll';
import { useBack } from '@/lib/useBack';
import { size, spacing, type, useTheme } from '@/theme';

import { OrderField } from './OrderField';
import { orderLine } from './order';
import { SaveUsual } from './UsualActions';

interface TastingProps {
  bevId: string;
  startLogging?: boolean;
  usualId?: string;
  revision?: string;
}

export function TastingScreen(props: TastingProps) {
  const me = useMe();
  const back = useBack();
  if (!me.data)
    return (
      <SafeAreaView style={styles.fill}>
        <Header title="Your tastings" onBack={back} />
        {me.isError ? (
          <ErrorState error={me.error} onRetry={() => void me.refetch()} />
        ) : (
          <Skeleton variant="text" lines={3} />
        )}
      </SafeAreaView>
    );
  if (props.startLogging && (props.usualId !== undefined || props.revision !== undefined))
    return (
      <UsualComposer
        key={JSON.stringify([me.data.id, props.bevId, props.usualId, props.revision])}
        {...props}
        ownerId={me.data.id}
      />
    );
  // A route/account change must also discard in-flight pickers, retries and edits.
  return (
    <TastingContent key={JSON.stringify([me.data.id, props.bevId, props.startLogging])} {...props} ownerId={me.data.id} />
  );
}

/** Look up an opaque preset on this account. Links carry no private preparation and never post. */
function UsualComposer({ ownerId, bevId, usualId, revision }: TastingProps & { ownerId: string }) {
  const config = useAppConfig();
  const enabled = supportsUsuals(config.data?.drinkOrdersEnabled === true);
  const mine = useUsuals(ownerId, enabled, true);
  const back = useBack();
  const [initial, setInitial] = useState<DrinkOrder>();
  const match = mine.data?.find(
    (u) => u.id === usualId && u.bevId === bevId && String(u.revision) === revision && u.score !== null,
  );
  useEffect(() => {
    // Once opened, this is an independent draft. Never replace edits on a refetch.
    if (!initial && enabled && match && mine.isFetchedAfterMount && !mine.isFetching && !mine.isError)
      setInitial(match.order);
  }, [initial, enabled, match, mine.isFetchedAfterMount, mine.isFetching, mine.isError]);
  if (initial) return <TastingContent ownerId={ownerId} bevId={bevId} startLogging initialOrder={initial} />;
  return (
    <SafeAreaView style={styles.fill}>
      <Header title="Log tasting" onBack={back} />
      {config.isPending || (enabled && !mine.isError && (!mine.isFetchedAfterMount || mine.isFetching || !!match)) ? (
        <Skeleton variant="text" lines={3} />
      ) : config.isError && !config.data ? (
        <ErrorState error={config.error} onRetry={() => void config.refetch()} />
      ) : enabled && mine.isError ? (
        <ErrorState error={mine.error} onRetry={() => void mine.refetch()} />
      ) : (
        <ErrorState
          error={new ApiError('not_found', 'Unavailable usual')}
          title="This usual is unavailable"
          message="Go back to My usuals to choose a current order."
        />
      )}
    </SafeAreaView>
  );
}

function TastingContent({
  bevId,
  startLogging = false,
  ownerId,
  initialOrder,
}: TastingProps & { ownerId: string; initialOrder?: DrinkOrder }) {
  const { colors } = useTheme(),
    back = useBack();
  const bev = useBev(bevId),
    history = useTastings(bevId, ownerId);
  const orders = useAppConfig().data?.drinkOrdersEnabled === true;
  const [order, setOrder] = useState<DrinkOrder | undefined>(
    initialOrder && Object.keys(initialOrder).length ? initialOrder : undefined,
  );
  const log = useLogTasting(ownerId),
    remove = useRemoveTasting(),
    edit = useUpdateTastingNote();
  const photo1 = usePhotoUpload('bev-photo'),
    photo2 = usePhotoUpload('bev-photo'),
    photo3 = usePhotoUpload('bev-photo');
  const photos = [photo1, photo2, photo3];
  const [composing, setComposing] = useState(startLogging),
    [note, setNote] = useState(''),
    [venue, setVenue] = useState<Venue | null>(null),
    [picking, setPicking] = useState(false);
  const [error, setError] = useState<unknown>(null),
    [saving, setSaving] = useState(false),
    [editing, setEditing] = useState<TastingRecord | null>(null),
    [deleting, setDeleting] = useState<string | null>(null);
  const pending = useRef<LogTastingInput | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function reset(open: boolean, options?: DrinkOrder) {
    setEditing(null);
    setDeleting(null);
    setPicking(false);
    setNote('');
    setVenue(null);
    setOrder(options);
    photos.forEach((p) => p.clear());
    pending.current = null;
    setError(null);
    setComposing(open);
  }
  const save = async () => {
    if (busy.current || !mounted.current || (order && !orders && !pending.current)) return;
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      if (!pending.current) {
        const photoAssetIds: string[] = [];
        for (const photo of photos) if (photo.phase !== 'empty') photoAssetIds.push(await photo.ensureUploaded());
        if (!mounted.current) return;
        pending.current = {
          bevId,
          ...(order ? { order } : {}),
          requestId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-tasting`,
          note: note.trim(),
          venueId: venue?.id ?? null,
          photoAssetIds,
          occurredAt: new Date().toISOString(),
        };
      }
      await log.mutateAsync(pending.current);
      if (mounted.current) reset(false);
    } catch (e) {
      if (!mounted.current) return;
      // A known rejection can be edited. A lost response must retry the identical payload.
      if (isApiError(e) && ['validation', 'unsupported', 'not_found', 'age_restricted'].includes(e.code))
        pending.current = null;
      setError(e);
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const cancel = () => {
    if (busy.current) return;
    reset(false);
    void history.refetch();
  };
  if (bev.isError)
    return (
      <SafeAreaView style={styles.fill}>
        <Header title="Your tastings" onBack={back} />
        <ErrorState error={bev.error} onRetry={() => void bev.refetch()} />
      </SafeAreaView>
    );
  if (!bev.data)
    return (
      <SafeAreaView style={styles.fill}>
        <Header title="Your tastings" onBack={back} />
        <Skeleton variant="text" lines={3} />
      </SafeAreaView>
    );
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={[styles.fill, { backgroundColor: colors.surface }]}>
      <Header title={composing ? 'Log tasting' : 'Your tastings'} onBack={composing ? cancel : back} />
      {composing ? (
        <ScrollView contentContainerStyle={styles.body} {...FORM_SCROLL}>
          <Text style={[type.screenTitle, { color: colors.text }]}>{bev.data.name}</Text>
          <Text style={[type.body, { color: colors.textSecondary }]}>
            Share this order in a new post with your current score. Your ranking stays the same.
          </Text>
          {!bev.data.myRanking ? (
            <ErrorState error={new ApiError('validation', 'Rank this Bev once before logging a tasting')} />
          ) : (
            <>
              <OrderField
                enabled={orders}
                value={order}
                disabled={!!pending.current || saving}
                onChange={(value) => {
                  setOrder(Object.keys(value).length ? value : undefined);
                  setError(null);
                }}
              />
              {orders ? (
                <SaveUsual ownerId={ownerId} bevId={bevId} order={order} disabled={saving || !!pending.current} />
              ) : null}
              <TextField
                label="Caption"
                value={note}
                onChange={(v) => setNote(v.slice(0, 140))}
                maxLength={140}
                editable={!pending.current && !saving}
              />
              <Button
                block
                icon="map-pin"
                variant="outlined"
                disabled={!!pending.current || saving}
                onPress={() => setPicking(true)}
              >
                {venue ? `Place: ${venue.name}` : 'Add place'}
              </Button>
              {venue ? (
                <Button variant="outlined" disabled={!!pending.current || saving} onPress={() => setVenue(null)}>
                  Remove place
                </Button>
              ) : null}
              {photos.map((photo, index) =>
                photo.phase === 'empty' && index !== photos.findIndex((p) => p.phase === 'empty') ? null : (
                  <View key={index} style={styles.photo}>
                    {photo.photo ? (
                      <BevImage src={photo.photo.uri} alt={`Tasting photo ${index + 1}`} size={size.bevImageStrip} />
                    ) : null}
                    <Button
                      block
                      icon="image"
                      variant="outlined"
                      disabled={!!pending.current || saving}
                      accessibilityLabel={`Choose tasting photo ${index + 1}`}
                      onPress={() => void photo.choose('library')}
                    >
                      {photo.photo ? 'Replace photo' : index === 0 ? 'Add a photo' : 'Add another photo'}
                    </Button>
                    {photo.phase !== 'empty' ? (
                      <Button
                        variant="outlined"
                        disabled={!!pending.current || saving}
                        accessibilityLabel={`Remove tasting photo ${index + 1}`}
                        onPress={photo.clear}
                      >
                        Remove photo
                      </Button>
                    ) : null}
                    {photo.error || photo.pickError ? (
                      <Text style={[type.body, { color: colors.scoreLow }]}>
                        {actionErrorMessage(photo.error ?? photo.pickError)}
                      </Text>
                    ) : null}
                  </View>
                ),
              )}
              {error ? (
                <ErrorState
                  error={error}
                  message={
                    isApiError(error) && error.code === 'unsupported' && order
                      ? 'Drink options are unavailable. Clear them to post this tasting as served.'
                      : undefined
                  }
                />
              ) : null}
              <Button
                block
                variant="primary"
                loading={saving}
                disabled={!!order && !orders && !pending.current}
                onPress={() => void save()}
              >
                {error && pending.current ? 'Retry' : 'Save tasting'}
              </Button>
              <Button block variant="ghost" disabled={saving} onPress={cancel}>
                Cancel
              </Button>
              {pending.current && error ? (
                <Text style={[type.body, { color: colors.textSecondary }]}>
                  Retry checks the same tasting. If you leave now, check your history before logging another.
                </Text>
              ) : null}
            </>
          )}
        </ScrollView>
      ) : history.isPending ? (
        <View style={styles.body}>
          <Skeleton variant="text" lines={3} />
        </View>
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => void history.refetch()} />
      ) : (
        <FlashList
          data={flattenPages(history.data)}
          keyExtractor={(item) => item.id}
          onEndReached={() => {
            if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage();
          }}
          ListHeaderComponent={
            <View style={styles.body}>
              <Text style={[type.heading, { color: colors.text }]}>{bev.data.name}</Text>
              {bev.data.myRanking ? (
                <Button block variant="primary" onPress={() => reset(true)}>
                  Log tasting
                </Button>
              ) : null}
              {error ? <ErrorState error={error} /> : null}
            </View>
          }
          ListEmptyComponent={
            <Text style={[type.body, styles.body, { color: colors.textSecondary }]}>No tasting posts yet</Text>
          }
          renderItem={({ item }) => (
            <View style={[styles.body, { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
              <Text style={[type.heading, { color: colors.text }]}>{new Date(item.occurredAt).toLocaleString()}</Text>
              <Text
                style={[type.body, { color: colors.textSecondary }]}
              >{`Score at this post: ${formatScore(item.score)}`}</Text>
              {item.legacySnapshot ? (
                <Text style={[type.caption, { color: colors.textSecondary }]}>Details saved at migration</Text>
              ) : null}
              {item.order ? <Text style={[type.body, { color: colors.text }]}>{orderLine(item.order)}</Text> : null}
              {item.note ? <Text style={[type.bodyLarge, { color: colors.text }]}>{item.note}</Text> : null}
              {item.venue ? <Text style={[type.body, { color: colors.textSecondary }]}>{item.venue.name}</Text> : null}
              {item.photoUrls.map((uri, index) => (
                <BevImage key={uri} src={uri} alt={`Tasting photo ${index + 1}`} size={size.bevImageStrip} />
              ))}
              {orders && item.order && bev.data?.myRanking && !editing && !deleting ? (
                <Button
                  variant="outlined"
                  accessibilityLabel={'Use this order, ' + orderLine(item.order)}
                  onPress={() => reset(true, item.order)}
                >
                  Use this order
                </Button>
              ) : null}
              {orders && bev.data?.myRanking && !editing && !deleting ? (
                <SaveUsual key={item.id} ownerId={ownerId} bevId={bevId} order={item.order} />
              ) : null}
              {editing?.id === item.id ? (
                <>
                  <TextField label="Edit caption" value={note} maxLength={140} onChange={(v) => setNote(v.slice(0, 140))} />
                  <Button
                    loading={edit.isPending}
                    onPress={() =>
                      edit.mutate({ id: item.id, note }, { onSuccess: () => setEditing(null), onError: setError })
                    }
                  >
                    Save caption
                  </Button>
                  <Button variant="outlined" onPress={() => setEditing(null)}>
                    Cancel editing
                  </Button>
                </>
              ) : (
                <Button
                  variant="outlined"
                  accessibilityLabel={`Edit caption for tasting ${item.id}`}
                  onPress={() => {
                    setEditing(item);
                    setNote(item.note ?? '');
                    setError(null);
                  }}
                >
                  Edit caption
                </Button>
              )}
              {deleting === item.id ? (
                <>
                  <Text style={[type.body, { color: colors.textSecondary }]}>Delete this post? Your ranking stays.</Text>
                  <Button
                    loading={remove.isPending}
                    onPress={() => remove.mutate(item.id, { onSuccess: () => setDeleting(null), onError: setError })}
                  >
                    Confirm delete post
                  </Button>
                  <Button variant="outlined" onPress={() => setDeleting(null)}>
                    Keep post
                  </Button>
                </>
              ) : (
                <Button
                  variant="outlined"
                  accessibilityLabel={`Delete tasting ${item.id}`}
                  onPress={() => setDeleting(item.id)}
                >
                  Delete post
                </Button>
              )}
            </View>
          )}
        />
      )}
      <PlacePicker
        open={picking}
        selected={venue}
        onClose={() => setPicking(false)}
        onSelect={(v) => {
          setVenue(v);
          setPicking(false);
        }}
        onRemove={() => {
          setVenue(null);
          setPicking(false);
        }}
      />
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { padding: spacing.gutter, gap: spacing.md },
  photo: { gap: spacing.sm },
});
