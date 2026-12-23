import type { ExplorePost } from '@bevi/shared';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { orderLine } from '@/features/tastings/order';
import { FeedPost } from '@/components/FeedPost';
import { useTheme } from '@/theme';

import { ActorLink, actorLabel } from './FeedPostItem';

export interface ExplorePostItemProps {
  item: ExplorePost;
  /** The viewer followed the author from this list (Explore only ever serves people you don't follow). */
  following: boolean;
  onFollow: () => void;
  onOpenBev: () => void;
  onOpenActor: () => void;
  /** Opens the profile of someone else the post names, by id. */
  onOpenPerson?: (id: string) => void;
  /** Opens the post's More menu (Report post, Block account). */
  onMore: () => void;
}

/**
 * One Explore post (M-04): the plain, read-only FeedPost a stranger's Activity shows (D-15), so no
 * heart, counts, comments, Rank it or Want to Try, and no double-tap; tapping the photo opens the
 * Bev, the avatar and the author's name open their profile, and the author's Follow pill leads the action row.
 */
export const ExplorePostItem = memo(function ExplorePostItem({ item, following, onFollow, onOpenBev, onOpenActor, onOpenPerson, onMore }: ExplorePostItemProps) {
  const { colors } = useTheme();
  return (
    <View testID={`explore-post-${item.id}`} style={[styles.item, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
      <FeedPost
        actor={item.actor}
        bev={item.bev}
        photos={item.tasting?.photoUrls.map((src) => ({ src }))}
        score={item.score}
        bucket={item.bucket}
        note={item.note}
        orderLine={orderLine(item.tasting?.order)}
        time={item.tasting?.occurredAt ?? item.createdAt}
        // Text, not a link: the map draws the viewer and the people they follow, and an Explore
        // author is neither, so there would be no pin to open.
        place={item.venue?.name}
        following={following}
        onFollow={onFollow}
        onOpen={onOpenBev}
        onMore={onMore}
        moreLabel={`More actions, post by @${item.actor.handle}`}
        onOpenActor={onOpenActor}
        onOpenPerson={onOpenPerson}
        divider={false}
      />
      <ActorLink label={actorLabel(item.actor)} onPress={onOpenActor} />
    </View>
  );
});

const styles = StyleSheet.create({
  item: { borderBottomWidth: 1 },
});
