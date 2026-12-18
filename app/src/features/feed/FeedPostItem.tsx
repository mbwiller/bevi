import type { FeedItem, Profile } from '@bevi/shared';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Announce } from '@/components/Announce';
import { orderLine } from '@/features/tastings/order';
import { FeedPost, POST_AVATAR } from '@/components/FeedPost';
import { Icon } from '@/components/Icon';
import { usePressFeedback, type PressFeedback } from '@/components/PressFeedback';
import { radius, size, spacing, type, useTheme } from '@/theme';

export interface FeedPostItemProps {
  item: FeedItem;
  /** The viewer's own post ("You Bev'd …"). */
  you: boolean;
  /** Omitted when the viewer can't rank this Bev (alcohol under 21, or it's their own ranking). */
  onRank?: () => void;
  onSave: () => void;
  /** Toggles the like (the heart); a double-tap calls it only when the post isn't liked yet. */
  onLike: () => void;
  /** Shown under the actions when the last like or unlike on this post failed and was undone. */
  likeError?: string | null;
  /** Opens the post's comments (the comment bubble and "View all N comments"). */
  onComment: () => void;
  onOpenBev: () => void;
  onPhoto?: (index: number) => void;
  /** Omitted on the actor's own profile, where the avatar has nowhere to go. */
  onOpenActor?: () => void;
  /** Opens the post's More menu: Report post and Block account, or Delete post on the viewer's own post. */
  onMore?: () => void;
  /** Opens where the Bev was had (the Map tab). The place line shows without it, as text. */
  onOpenPlace?: () => void;
}

/**
 * One feed post. FeedPost has no prop for opening the actor, so a transparent target over its
 * avatar (`POST_AVATAR`, 44pt, at the post's top-left padding) opens the actor's profile. The
 * divider is drawn here so a like error sits inside the post, above it.
 */
export const FeedPostItem = memo(function FeedPostItem({
  item,
  you,
  onRank,
  onSave,
  onLike,
  likeError,
  onComment,
  onOpenBev,
  onPhoto,
  onOpenActor,
  onMore,
  onOpenPlace,
}: FeedPostItemProps) {
  const { colors, gather } = useTheme();
  // The actor link is transparent: while it is held, the avatar under it gives way (Press).
  const actorPress = usePressFeedback();
  return (
    <View testID={`feed-post-${item.id}`} style={gather ? styles.conversation : [styles.item, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
      <FeedPost
        key={item.id}
        conversation={!!gather}
        onPhoto={onPhoto}
        actor={item.actor}
        you={you}
        bev={item.bev}
        photos={item.tasting?.photoUrls.map((src) => ({ src }))}
        score={item.score}
        bucket={item.bucket}
        note={item.note}
        orderLine={orderLine(item.tasting?.order)}
        time={item.tasting?.occurredAt ?? item.createdAt}
        place={item.venue?.name}
        onPlace={onOpenPlace}
        saved={item.inMyWantToTry}
        liked={item.likedByMe}
        likeCount={item.likeCount}
        onLike={onLike}
        comments={item.comments}
        commentCount={item.commentCount}
        alsoBevdBy={alsoBevdProfiles(item)}
        alsoBevdCount={item.alsoBevdCount ?? 0}
        onComment={onComment}
        onRank={onRank}
        onSave={onSave}
        onOpen={onOpenBev}
        onMore={onMore}
        moreLabel={you ? 'More actions, your post' : `More actions, post by @${item.actor.handle}`}
        avatarPressStyle={onOpenActor ? actorPress.style : undefined}
        divider={false}
      />
      {gather ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Reply to @${item.actor.handle} about ${item.bev.name}`}
          onPress={onComment} style={({ pressed }) => [styles.reply, { borderColor: colors.border, backgroundColor: pressed ? colors.input : colors.surface }]}>
          <Text style={[type.body, styles.replyName, { color: colors.textSecondary }]} numberOfLines={1}>
            {you ? 'Add a comment…' : `Reply to ${item.actor.displayName.split(' ')[0] || item.actor.handle}…`}
          </Text>
          <Icon name="message-circle" color={colors.primary} size={spacing.xl} />
        </Pressable>
      ) : null}
      <Announce text={likeError} />
      {likeError ? (
        <Text style={[type.body, styles.error, { color: colors.scoreLow }]} accessibilityLiveRegion="polite" role="alert">
          {likeError}
        </Text>
      ) : null}
      {onOpenActor ? <ActorLink label={you ? 'Your profile' : actorLabel(item.actor)} onPress={onOpenActor} press={actorPress} /> : null}
    </View>
  );
});

/**
 * "Bev'd it too": the people FeedPost names, from the post's `alsoBevdBy` (people you follow who
 * ranked the Bev, newest first). FeedPost draws their names and avatars, not their scores. The
 * contract always sends the list; `?? []` keeps a post in an older shape (a mock, a fixture, a
 * cached object from before 2.12.0) from taking the Feed down.
 */
const alsoBevdProfiles = (item: FeedItem) => (item.alsoBevdBy ?? []).map((f) => f.profile);

/** The actor link's accessible name: "Friend A, @friend_a". */
export const actorLabel = (actor: Pick<Profile, 'displayName' | 'handle'>) => `${actor.displayName}, @${actor.handle}`;

/**
 * The transparent target over a FeedPost's avatar that opens the actor's profile. Inside the post's
 * wrapper View. `press` drives the avatar's Press feedback (give the same object's `style` to the
 * FeedPost's `avatarPressStyle`).
 */
export function ActorLink({ label, onPress, press }: { label: string; onPress: () => void; press?: PressFeedback }) {
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press?.onPressIn}
      onPressOut={press?.onPressOut}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={styles.actor}
    />
  );
}

const styles = StyleSheet.create({
  conversation: { marginHorizontal: spacing.gutter, marginBottom: spacing.xl },
  reply: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, minHeight: size.target,
    marginTop: spacing.sm, borderWidth: 1, borderRadius: radius.pill,
  },
  replyName: { flex: 1 },
  item: { borderBottomWidth: 1 },
  error: { paddingHorizontal: spacing.gutter, paddingBottom: spacing.md },
  actor: { position: 'absolute', top: spacing.lg, left: spacing.gutter, width: POST_AVATAR, height: POST_AVATAR, borderRadius: POST_AVATAR / 2 },
});
