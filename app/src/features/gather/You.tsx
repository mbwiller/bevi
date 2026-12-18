import type { Profile, ProfileStats } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { IconButton } from '@/components/IconButton';
import { ActivityList } from '@/features/profile/ActivityList';
import { formatCount } from '@/lib/format';
import { MAX_FONT_SCALE_DENSE, size, spacing, type, useTheme } from '@/theme';

import { GatherTabs } from './GatherTabs';
import { GatherRankings } from './GatherRankings';

interface YouProps {
  profile: Profile;
  stats: ProfileStats;
  posts: boolean;
  filter?: string;
  refresh: () => unknown;
}

export function You({ profile, stats, posts, filter, refresh }: YouProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const fullProfile = () => router.setParams({ tab: 'activity' });
  return (
    <View style={styles.fill}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Profile and stats for @${profile.handle}`}
          onPress={fullProfile} style={({ pressed }) => [styles.identity, pressed && styles.pressed]}>
          <Avatar name={profile.displayName} src={profile.avatarUrl ?? undefined} size={44} />
          <View style={styles.fill}>
            <Text style={[type.heading, { color: colors.text }]} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}>
              {profile.displayName}
            </Text>
            <Text style={[type.caption, { color: colors.textSecondary }]} numberOfLines={1}>{'@'}{profile.handle}</Text>
          </View>
          <Icon name="chevron-right" size={spacing.lg} color={colors.textSecondary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${stats.bevdCount} ranked, open Bev'd`}
          onPress={() => router.push({ pathname: '/lists', params: { tab: 'bevd' } })}
          style={({ pressed }) => [styles.count, { borderColor: colors.border }, pressed && styles.pressed]}>
          <Text style={[type.heading, { color: colors.text }]}>{formatCount(stats.bevdCount)}</Text>
          <Text style={[type.caption, { color: colors.textSecondary }]}>ranked</Text>
        </Pressable>
        <IconButton icon="menu" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <GatherTabs first="Rankings" second="My posts" secondActive={posts}
        change={(on) => router.setParams({ tab: on ? 'posts' : 'rankings' })} />
      {posts ? (
        <ActivityList self profile={profile} header={<View />} hideTabs tab="activity" onTab={fullProfile}
          onEmptyAction={() => router.push({ pathname: '/add', params: { focus: '1' } })} onRefresh={refresh} />
      ) : <GatherRankings filter={filter} refresh={refresh} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingTop: spacing.sm, paddingLeft: spacing.gutter, paddingRight: spacing.xs },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: size.target },
  count: { minHeight: size.target, minWidth: size.target, alignItems: 'center', paddingHorizontal: spacing.md, borderLeftWidth: 1 },
  pressed: { opacity: 0.7 },
});
