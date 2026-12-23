import { NutritionCard } from '@/features/create-bev/NutritionCard';
import { isApiError } from '@bevi/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useContext, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';

import { useAddWantToTry, useAppConfig, useBev, useBevIcon, useMe, useRemoveWantToTry, useStats } from '@/api/hooks';
import { Arrive, useArrival } from '@/components/Arrive';
import { bevImageProps, brandLine } from '@/components/BevParts';
import { BevImage } from '@/components/BevImage';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Pill } from '@/components/Pill';
import { FeedbackPressable } from '@/components/PressFeedback';
import { PriceTier } from '@/components/PriceTier';
import { Skeleton } from '@/components/Skeleton';
import { BevStats, FriendsRow } from '@/features/bev/BevStats';
import { GeneratedIconPanel, showGeneratedIcon } from '@/features/bev/GeneratedIconPanel';
import { openingFrom } from '@/features/bev/imageOrigin';
import { ReportSheet } from '@/features/bev/ReportSheet';
import { SimilarBevs } from '@/features/bev/SimilarBevs';
import { OrderSuggestion } from '@/features/recommendations/OrderSuggestion';
import { QuickLog, useCanQuickLog } from '@/features/tastings/QuickLog';
import { categoryById } from '@/lib/categories';
import { useBack } from '@/lib/useBack';
import { HitTarget } from '@/components/HitTarget';
import { useOpenProfile } from '@/features/profile/useOpenProfile';
import { radius, size, spacing, type, useTheme } from '@/theme';

const HERO = size.bevImageStrip;

function DetailSkeleton() {
  return (
    <View style={styles.hero} accessibilityLabel="Loading">
      <Skeleton variant="block" width={HERO} height={HERO} />
      <Skeleton width={HERO} height={22} />
      <Skeleton width={HERO * 0.7} />
      <View style={[styles.stats, styles.skeletonStats]}>
        <Skeleton variant="block" width="48%" height={140} />
        <Skeleton variant="block" width="48%" height={140} />
      </View>
    </View>
  );
}

/** Bev detail (§6.11): hero, Bevi score and your score or prediction, friends, Rank it and Want to Try. */
export default function BevDetailScreen() {
  const { colors } = useTheme();
  // A pushed screen has no tab bar: its scroll end clears the home indicator itself.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  const router = useRouter();
  const openProfile = useOpenProfile();
  const back = useBack();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBev(id);
  const me = useMe();
  const canLog = useCanQuickLog();
  const config = useAppConfig().data;
  const stats = useStats();
  const add = useAddWantToTry();
  const remove = useRemoveWantToTry();
  const [reporting, setReporting] = useState(false);
  // The hero tile, so the image viewer can grow out of it (imageOrigin.ts).
  const heroTile = useRef<View>(null);
  // Arrive: what replaces the skeleton rises in once (not on a refetch, nor for a Bev already cached).
  const arrival = useArrival(query.isPending);

  const bev = query.data;
  const cat = bev ? categoryById(bev.categoryId) : undefined;
  // Both ids have to be there: `undefined === undefined` would make every viewer the
  // owner of every catalog Bev while `me` is still loading.
  const isBevOwner = !!bev?.createdBy && !!me.data && bev.createdBy.id === me.data.id;
  // Only a Bev someone created can have a generated icon, so a catalog Bev spends no
  // lookup on one. A failure here leaves the panel out: an illustration is decoration,
  // and the screen already has the photo.
  const iconQuery = useBevIcon(id, { enabled: !!bev?.createdBy });
  const showGeneratedIconPanel = showGeneratedIcon(iconQuery.data, isBevOwner);
  // The server already refuses these (`age_restricted`); this covers a cached Bev after the profile changes.
  const hidden = !!cat?.isAlcoholic && me.data?.canSeeAlcohol === false;
  const code = isApiError(query.error) ? query.error.code : undefined;

  const header = (
    <Header
      onBack={back}
      actions={bev && !hidden ? [{ icon: 'ellipsis', label: 'More', onPress: () => setReporting(true) }] : []}
    />
  );

  let body;
  if (query.isPending) {
    body = <DetailSkeleton />;
  } else if (hidden || code === 'age_restricted') {
    body = <ErrorState title="Not available" message="This Bev isn't available on your account." icon="lock" />;
  } else if (code === 'not_found') {
    body = (
      <EmptyState
        icon="search"
        title="This Bev isn't here anymore"
        body="It may have been removed or merged. Search for it in Search."
        action="Search Bevs"
        onAction={() => router.replace({ pathname: '/add', params: { focus: '1' } })}
      />
    );
  } else if (!bev) {
    body = <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  } else {
    const brand = brandLine(bev);
    // Only a real photo opens the viewer, and the hero may now be the Bev's icon rather than the
    // photo (`bevImageProps` puts the icon first): tapping it still shows the photograph it was
    // made from, and a Bev with no photo is not pressable at all.
    const photo = bev.photoUrl;
    const ranked = !!bev.myRanking;
    const image = <BevImage size={HERO} {...bevImageProps(bev)} />;
    body = (
      <>
        <View style={[styles.hero, showGeneratedIconPanel && styles.heroBeforeIcon]}>
          {photo ? (
            // Press, not the Pills' brightness dim: on iOS that dim is a pale layer over the Pressable's
            // whole box, and around a rounded tile it showed as four light corners on a dark page (T-26).
            <FeedbackPressable
              accessibilityRole="imagebutton"
              accessibilityLabel={`View photo of ${bev.name}`}
              onPress={() => {
                // The viewer grows out of the tile and goes back into it.
                openingFrom(heroTile.current);
                router.push({ pathname: '/image/[url]', params: { url: photo } });
              }}
            >
              <View ref={heroTile} collapsable={false}>
                {image}
              </View>
            </FeedbackPressable>
          ) : (
            image
          )}
          <Text style={[type.screenTitle, styles.name, styles.center, { color: colors.text }]} accessibilityRole="header">
            {bev.name}
          </Text>
          {brand ? <Text style={[type.body, styles.center, { color: colors.textSecondary }]}>{brand}</Text> : null}
          <View style={styles.catLine}>
            {cat ? <Icon name={cat.icon} size={16} strokeWidth={2} color={colors.text} /> : null}
            <Text style={[type.body, { color: colors.text }]}>
              {cat ? `${cat.label} • ` : ''}
              <PriceTier tier={bev.priceTier} estimated={bev.priceEstimated} />
            </Text>
          </View>
        </View>

        {showGeneratedIconPanel ? (
          <GeneratedIconPanel icon={iconQuery.data} isOwner={isBevOwner} />
        ) : null}

        <View style={showGeneratedIconPanel ? styles.statsAfterIcon : undefined}>
          <BevStats bev={bev} myRankingCount={stats.data?.bevdCount} />
        </View>

        {!ranked && config?.tasteFeedbackEnabled && config.drinkOrdersEnabled && bev.prediction?.suggestedOrder ? (
          <View style={styles.suggestion}>
            <OrderSuggestion suggestion={bev.prediction.suggestedOrder} />
          </View>
        ) : null}

        {bev.myRanking?.note ? (
          <View style={[styles.note, { borderColor: colors.border }]}>
            <Text style={[type.sectionCaps, { color: colors.textSecondary }]}>Your note</Text>
            <Text style={[type.bodyLarge, { color: colors.text }]}>{bev.myRanking.note}</Text>
          </View>
        ) : null}

        <FriendsRow friends={bev.friends} onOpenProfile={openProfile} />
        {bev.myRanking && canLog && me.data ? (
          <View style={styles.log}>
            <Text style={[type.caption, { color: colors.textSecondary }]}>Add a post with your current score</Text>
            <QuickLog ownerId={me.data.id} bevId={bev.id} name={bev.name}>
              <Pill accessibilityLabel="Log tasting" onPress={() => router.push({
                pathname: '/tastings/[bevId]', params: { bevId: bev.id, mode: 'log' },
              })}>Add details</Pill>
            </QuickLog>
          </View>
        ) : null}

        <View style={[styles.buttons, !ranked && bev.friends.length === 0 && styles.buttonsGap]}>
          <Pill
            variant={ranked && canLog ? 'outlined' : 'filled'}
            icon={ranked ? 'arrow-up-down' : 'circle-plus'}
            style={styles.button}
            accessibilityLabel={ranked ? `Bev ${bev.name} again` : `Rank ${bev.name}`}
            onPress={() =>
              router.push({
                pathname: '/rank/[bevId]',
                params: ranked ? { bevId: bev.id, mode: 'rerank' } : { bevId: bev.id },
              })
            }
          >
            {ranked ? (canLog ? 'Re-rank' : 'Bev it again') : 'Rank it'}
          </Pill>
          {ranked && canLog ? (
            <Pill style={styles.button} accessibilityLabel="Your tastings" onPress={() => router.push({
              pathname: '/tastings/[bevId]', params: { bevId: bev.id },
            })}>Your tastings</Pill>
          ) : null}
          {ranked ? null : (
            <Pill
              variant="outlined"
              icon="bookmark"
              active={bev.inWantToTry}
              style={styles.button}
              accessibilityLabel={bev.inWantToTry ? 'Saved to Want to Try' : 'Save to Want to Try'}
              onPress={() => (bev.inWantToTry ? remove.mutate(bev.id) : add.mutate({ bevId: bev.id }))}
            >
              Want to Try
            </Pill>
          )}
        </View>

        {bev.nutrition ? <View style={styles.nutrition}><NutritionCard nutrition={bev.nutrition} /></View> : null}
        {bev.nutritionLabelUrl ? (
          <Pill
            icon="file-text"
            style={styles.label}
            accessibilityLabel={`View nutrition label for ${bev.name}`}
            onPress={() => router.push({ pathname: '/image/[url]', params: { url: bev.nutritionLabelUrl! } })}
          >
            Nutrition label
          </Pill>
        ) : null}

        <SimilarBevs bevId={bev.id} />

        {bev.createdBy ? (
          // The whole line opens the person who added it, with a 44pt target around the caption.
          <View style={styles.footer}>
            <FeedbackPressable
              onPress={() => openProfile(bev.createdBy!.id)}
              accessibilityRole="link"
              accessibilityLabel={`Added by @${bev.createdBy.handle}. Open their profile`}
              style={styles.addedBy}
              testID="bev-added-by"
            >
              <HitTarget height={type.caption.lineHeight} />
              <Text style={[type.caption, styles.center, { color: colors.textSecondary }]}>
                {'Added by '}
                <Text style={[styles.addedByName, { color: colors.text }]}>{`@${bev.createdBy.handle}`}</Text>
              </Text>
            </FeedbackPressable>
          </View>
        ) : null}

        <ReportSheet bevId={bev.id} name={bev.name} open={reporting} onClose={() => setReporting(false)} />
      </>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: colors.surface }]}>
      {header}
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: spacing.xxl + bottomInset }]}>
        {query.isPending ? body : <Arrive progress={arrival}>{body}</Arrive>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  suggestion: { marginHorizontal: spacing.gutter, marginTop: spacing.md },
  screen: { flex: 1 },
  scroll: { paddingBottom: spacing.xxl },
  hero: { alignItems: 'center', gap: spacing.xs, paddingTop: spacing.xs, paddingBottom: spacing.lg, paddingHorizontal: spacing.gutter },
  heroBeforeIcon: { paddingBottom: 0 },
  statsAfterIcon: { marginTop: spacing.lg },
  name: { marginTop: spacing.md },
  center: { textAlign: 'center' },
  catLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  stats: { flexDirection: 'row', gap: spacing.md },
  skeletonStats: { alignSelf: 'stretch', justifyContent: 'space-between', marginTop: spacing.lg },
  note: {
    marginHorizontal: spacing.gutter,
    marginTop: spacing.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.card,
  },
  buttons: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.gutter },
  log: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, paddingBottom: spacing.sm },
  buttonsGap: { marginTop: spacing.xl },
  button: { flex: 1, justifyContent: 'center', minHeight: size.target },
  nutrition: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xl },
  label: { alignSelf: 'center', marginTop: spacing.xl },
  footer: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xxl },
  addedBy: { alignSelf: 'center' },
  addedByName: { fontWeight: '600' },
});
