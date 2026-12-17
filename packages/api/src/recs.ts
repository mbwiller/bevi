import type { SupabaseClient } from '@supabase/supabase-js';
import { MIN_N_USER, RANKING_VERSION, RECOMMEND_N, localDayKey, parseTimestamp, recommend } from '@bevi/ranking';
import { ApiError, isTasteFeedback, type Recommendation, type RecommendationsResult, type RecsApi } from '@bevi/shared';
import { tasteHints } from './taste';
import { isMissingRpc, mapError, optionalRpcError } from './errors';
import { requireUserId } from './currentUser';
import type { SnapshotCache } from './snapshot';

/**
 * The day the seed is for. Only the day's shuffle depends on it, so an unreadable timestamp or
 * timezone (an engine's date parser, an unknown zone) falls back rather than failing the whole
 * list. In order: the viewer's local day at `generatedAt`; else the UTC date of `generatedAt`;
 * else, when `generatedAt` itself cannot be read, today's UTC date. Never a constant, which
 * would give that person the same shuffle every day.
 */
export function seedDay(generatedAt: string, timeZone: string): string {
  try {
    return localDayKey(generatedAt, timeZone);
  } catch {
    const ms = parseTimestamp(generatedAt);
    return new Date(Number.isNaN(ms) ? Date.now() : ms).toISOString().slice(0, 10);
  }
}

const round2 = (x: number) => Math.round(x * 100) / 100;

// Recommendations are @bevi/ranking's recommend() over the caller's
// PredictionSnapshot (./snapshot.ts), run here in the client. The seed is the
// user and their local day, so the list is stable within a day and shuffles a
// little from one day to the next (DEVELOPMENT-MATT §8.11).
export function createRecsApi(client: SupabaseClient, snapshots: SnapshotCache): RecsApi {
  async function setHidden(bevId: string, hidden: boolean) {
    await requireUserId(client);
    const { error } = await client.rpc('set_recommendation_hidden', { p_bev_id: bevId, p_hidden: hidden });
    if (error) throw optionalRpcError(error, 'set_recommendation_hidden', 'Recommendation feedback');
    if (!hidden) snapshots.invalidate();
  }
  return {
    async setTasteFeedback(input) {
      await requireUserId(client);
      if (!isTasteFeedback(input)) throw new ApiError('validation', 'Invalid taste feedback');
      try {
        const { error } = await client.rpc('set_taste_feedback', {
          p_bev_id: input.bevId,
          p_ranking_id: input.kind === 'ranking' ? input.rankingId : null,
          p_reason: input.reason,
          p_order_again: input.kind === 'ranking' ? input.orderAgain : null,
        });
        if (error) throw optionalRpcError(error, 'set_taste_feedback', 'Taste feedback');
        snapshots.invalidate();
      } catch (error) {
        throw mapError(error);
      }
    },
    dismiss: (bevId) => setHidden(bevId, true),
    restore: (bevId) => setHidden(bevId, false),
    async resetHidden() {
      await requireUserId(client);
      const { error } = await client.rpc('reset_hidden_recommendations');
      if (error) throw optionalRpcError(error, 'reset_hidden_recommendations', 'Recommendation feedback');
      snapshots.invalidate();
    },
    async recordImpressions(requestId, rows) {
      await requireUserId(client);
      const { error } = await client.rpc('record_recommendation_impressions', { p_request_id: requestId, p_rows: rows });
      if (error) throw optionalRpcError(error, 'record_recommendation_impressions', 'Recommendation impressions');
    },
    async getRecommendations(params = {}): Promise<RecommendationsResult> {
      const uid = await requireUserId(client);
      const hidden = await client.rpc('get_hidden_recommendations');
      if (hidden.error && !isMissingRpc(hidden.error, 'get_hidden_recommendations')) throw mapError(hidden.error);
      const hiddenIds = (hidden.data ?? []) as string[];
      const { snapshot, summaries, viewer } = await snapshots.get(uid);
      const generatedAt = snapshot.generatedAt;
      const base = { generatedAt, basedOnCount: viewer.rankingCount, rankingVersion: RANKING_VERSION, hiddenCount: hiddenIds.length };
      if (viewer.rankingCount < MIN_N_USER) return { ...base, items: [] };
      const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? RECOMMEND_N)));
      const seed = `${uid}:${seedDay(generatedAt, viewer.timezone)}`;
      const items: Recommendation[] = recommend(snapshot, uid, { ordering: 'personal', n: limit, seed, categoryId: params.categoryId, excludeBevIds: hiddenIds }).flatMap((r) => {
        const bev = summaries.get(r.bevId);
        if (!bev) return [];
        return [{ bev, predictedScore: round2(r.score), confidence: r.confidence, reason: r.reason, isExploration: r.isExploration, generatedAt, ...tasteHints(r) }];
      });
      let requestId: string | undefined;
      try {
        const recorded = await client.rpc('begin_recommendation_request', {
          p_policy: `ranking-${RANKING_VERSION}/personal-1`, p_scope: params.categoryId ?? null,
          p_snapshot_at: generatedAt, p_items: items.map((r, position) => ({ bevId: r.bev.id, position })),
        });
        if (!recorded.error && typeof recorded.data === 'string') requestId = recorded.data;
      } catch { /* Instrumentation never blocks recommendations. */ }
      return { ...base, items, ...(requestId ? { requestId } : {}) };
    },

    async refresh(): Promise<void> {
      await requireUserId(client);
      snapshots.invalidate();
    },
  };
}
