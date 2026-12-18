import type { FeedItem } from '@bevi/shared';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { gatherMetrics, MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

/** The first appearance of each author wins, keeping the most recent people on the left. */
export function recentPeople(posts: FeedItem[]) {
  const seen = new Set<string>();
  return posts.filter(({ actor }) => {
    if (seen.has(actor.id)) return false;
    seen.add(actor.id);
    return true;
  }).slice(0, 18).map(({ actor }) => actor);
}

interface FeedPeopleProps {
  people: FeedItem['actor'][];
  selected?: string;
  exploring: boolean;
  onFilter: (id?: string) => void;
  onExplore: () => void;
}

export function FeedPeople({ people, selected, exploring, onFilter, onExplore }: FeedPeopleProps) {
  const { colors, gather } = useTheme();
  const everyone = !selected && !exploring;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
      {(['Everyone', 'Explore'] as const).map((name) => {
        const on = name === 'Everyone' ? everyone : exploring;
        return (
          <Pressable key={name} onPress={() => name === 'Everyone' ? onFilter() : onExplore()}
            accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on }} style={styles.person}>
            <View style={[styles.ring, { backgroundColor: on ? colors.primary : colors.input }]}>
              <Icon name={name === 'Everyone' ? 'users' : 'sparkles'} color={on ? colors.onPrimary : colors.primary} />
            </View>
            <Text style={[type.caption, on && styles.selected, { color: on ? colors.primary : colors.textSecondary }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>{name}</Text>
          </Pressable>
        );
      })}
      {people.map((person) => {
        const on = selected === person.id && !exploring;
        return (
          <Pressable key={person.id} onPress={() => onFilter(on ? undefined : person.id)}
            accessibilityRole="button" accessibilityLabel={`Posts by @${person.handle}`}
            accessibilityState={{ selected: on }} style={styles.person}>
            <View style={[styles.ring, {
              borderColor: on ? colors.primary : (gather?.colors.ring ?? colors.border),
              borderWidth: on ? spacing.xs : 2,
            }]}>
              <Avatar name={person.displayName} src={person.avatarUrl ?? undefined} size={44} />
              {on ? <View style={[styles.mark, { backgroundColor: colors.primary }]}>
                <Icon name="check" color={colors.onPrimary} size={spacing.lg} />
              </View> : null}
            </View>
            <Text style={[type.caption, styles.name, on && styles.selected, { color: on ? colors.primary : colors.text }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} numberOfLines={1}>
              {person.displayName.trim().split(' ')[0] || person.handle}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  people: { gap: spacing.md, paddingHorizontal: spacing.gutter, paddingVertical: spacing.md },
  person: { minWidth: size.target, gap: spacing.xs, alignItems: 'center' },
  ring: {
    width: gatherMetrics.storyAvatar, height: gatherMetrics.storyAvatar,
    alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill,
  },
  name: { maxWidth: gatherMetrics.shelfImage },
  mark: { position: 'absolute', bottom: -spacing.xs, right: -spacing.xs, borderRadius: radius.pill },
  selected: { fontWeight: '700' },
});
