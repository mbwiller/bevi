import type { FeedItem } from '@bevi/shared';
import { Image } from 'expo-image';
import { useMemo, useRef } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Sheet } from '@/components/Sheet';
import { orderLine } from '@/features/tastings/order';
import { formatScore } from '@/lib/format';
import { radius, spacing, type, useTheme } from '@/theme';

export type StoryPosition = { eventId: string; photo: number };

interface StoryProps {
  posts: FeedItem[];
  position: StoryPosition | null;
  change: (next: StoryPosition | null) => void;
  reply: (id: string) => void;
}

/** Browse only loaded, visible posts. Event identity survives a refresh or a re-rank of the same Bev. */
export function PhotoStories({ posts, position, change, reply }: StoryProps) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const afterClose = useRef<string | null>(null);
  const stories = useMemo(() => !position ? [] : posts.flatMap((item) =>
    (item.tasting?.photoUrls ?? []).map((uri, photo) => ({ item, photo, uri }))), [posts, position]);
  const index = stories.findIndex(({ item, photo }) => item.id === position?.eventId && photo === position.photo);
  const story = stories[index];
  const preparation = orderLine(story?.item.tasting?.order);
  const jump = (step: number) => {
    const next = stories[index + step];
    if (next) change({ eventId: next.item.id, photo: next.photo });
  };
  return (
    <Sheet open={!!story} title="Story" snap={90} onClose={() => change(null)}
      onClosed={() => {
        const id = afterClose.current;
        afterClose.current = null;
        if (id && posts.some((post) => post.id === id)) reply(id);
      }}>
      {story ? (
        <View style={styles.content}>
          <View style={styles.row}>
            <Avatar name={story.item.actor.displayName} src={story.item.actor.avatarUrl ?? undefined} size={44} />
            <View style={styles.identity}>
              <Text style={[type.heading, { color: colors.text }]}>{story.item.actor.displayName}</Text>
              <Text style={[type.body, { color: colors.textSecondary }]}>
                {story.item.bev.name} · {formatScore(story.item.score)}
              </Text>
            </View>
            <Text style={[type.caption, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
              {index + 1} / {stories.length}
            </Text>
            <IconButton icon="x" label="Close story" onPress={() => change(null)} />
          </View>
          <Image source={{ uri: story.uri }} recyclingKey={story.uri} cachePolicy="memory-disk" contentFit="contain"
            accessible accessibilityLabel={`Photo ${index + 1} of ${stories.length}, ${story.item.bev.name}`}
            style={{ height: height * 0.46, backgroundColor: colors.input, borderRadius: radius.card }} />
          <View style={styles.row}>
            <IconButton icon="chevron-left" label="Previous photo" disabled={index === 0} onPress={() => jump(-1)} />
            <Button style={styles.identity} onPress={() => { afterClose.current = story.item.id; change(null); }}>
              Reply to post
            </Button>
            <IconButton icon="chevron-right" label="Next photo" disabled={index === stories.length - 1} onPress={() => jump(1)} />
          </View>
          {story.item.note ? <Text style={[type.bodyLarge, { color: colors.text }]}>{story.item.note}</Text> : null}
          {preparation ? <Text style={[type.body, { color: colors.textSecondary }]}>{preparation}</Text> : null}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.gutter, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  identity: { flex: 1, minWidth: 0 },
});
