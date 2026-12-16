import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, type CategoryProgress, type ProfileStats, type StatsApi, type TasteProfileRow, type TasteComparisonItem } from '@bevi/shared';
import { mapError, optionalRpcError } from './errors';
import { requireUserId } from './currentUser';
import { bucketFromDb, mapBevSummary, mapCategoryProgress, mapTasteProfileRow, type BevSummaryRow, type CategoryProgressRow, type TasteProfileRpcRow } from './mappers';
import { clampLimit, decodeCursor, encodeCursor } from './paging';

interface ProfileStatsRow {
  followers: number;
  following: number;
  bevd_count: number;
  want_count: number;
  rank_on_bevi: number | null;
  rank_points: number;
  current_streak: number;
  longest_streak: number;
  streak_alive_today: boolean;
}

// One RPC (20261012000500): counts, the live "rank on Bevi" and points (the
// same helper the People leaderboard uses, so they always agree), and the
// streak as it stands today in the user's timezone.
async function fetchStats(client: SupabaseClient, userId: string): Promise<ProfileStats> {
  const { data, error } = await client.rpc('get_profile_stats', { p_user_id: userId }).maybeSingle();
  if (error) throw mapError(error);
  const row = data as ProfileStatsRow | null;
  if (!row) throw new ApiError('not_found', `No profile for user ${userId}`);
  return {
    followers: row.followers,
    following: row.following,
    bevdCount: row.bevd_count,
    wantToTryCount: row.want_count,
    rankOnBevi: row.rank_on_bevi,
    rankPoints: row.rank_points,
    currentStreak: row.current_streak,
    longestStreak: row.longest_streak,
    streakAliveToday: row.streak_alive_today,
  };
}

export function createStatsApi(client: SupabaseClient): StatsApi {
  return {
    async compareTastes(userId, page) {
      await requireUserId(client);
      const limit = clampLimit(page?.limit);
      const raw = decodeCursor<{ offset?: unknown }>(page?.cursor)?.offset;
      const offset = typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
      const { data, error } = await client.rpc('compare_tastes', { p_user_id: userId, p_offset: offset, p_limit: limit + 1 });
      if (error) throw optionalRpcError(error, 'compare_tastes', 'Taste comparison');
      const result = data as { overlap: number; items: Array<{ bev: BevSummaryRow; mine: { bucket: number; score: number };
        theirs: { bucket: number; score: number }; kind: TasteComparisonItem['kind'] }> };
      return {
        overlap: Number(result.overlap),
        items: result.items.slice(0, limit).map((r) => ({ bev: mapBevSummary(client, r.bev),
          mine: { bucket: bucketFromDb(r.mine.bucket), score: Number(r.mine.score) },
          theirs: { bucket: bucketFromDb(r.theirs.bucket), score: Number(r.theirs.score) }, kind: r.kind })),
        nextCursor: result.items.length > limit ? encodeCursor({ offset: offset + limit }) : null,
      };
    },
    async getMine(): Promise<ProfileStats> {
      const uid = await requireUserId(client);
      return fetchStats(client, uid);
    },
    async getUser(id: string): Promise<ProfileStats> {
      await requireUserId(client);
      return fetchStats(client, id);
    },
    // 20261018000200: one row per category the caller can see, in sort order.
    async getCategoryProgress(): Promise<CategoryProgress[]> {
      await requireUserId(client);
      const { data, error } = await client.rpc('get_category_progress');
      if (error) throw mapError(error);
      return (data as CategoryProgressRow[]).map(mapCategoryProgress);
    },
    // 20261019000100: highest mean first; alcoholic categories already dropped for an under-21 caller.
    async getTasteProfile(userId: string): Promise<TasteProfileRow[]> {
      await requireUserId(client);
      const { data, error } = await client.rpc('get_taste_profile', { p_user_id: userId });
      if (error) throw mapError(error);
      return (data as TasteProfileRpcRow[]).map(mapTasteProfileRow);
    },
  };
}
