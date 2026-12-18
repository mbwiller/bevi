import type { SupabaseClient } from '@supabase/supabase-js';
import { MIN_N_USER, RANKING_VERSION, RECOMMEND_N } from '@bevi/ranking';
import { ApiError, isTasteFeedback, type RecommendationsResult, type RecsApi } from '@bevi/shared';
import { scorePage } from './predictionEngine.ts';
import { isMissingRpc, mapError, optionalRpcError } from './errors';
import { requireUserId } from './currentUser';
import type { SnapshotCache } from './snapshot';

export { seedDay } from './predictionEngine.ts';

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
      const limit = Math.min(50, Math.max(1, Math.floor(params.limit ?? RECOMMEND_N)));
      let result = await snapshots.remote?.page(uid, limit, params.categoryId);
      if (!result) {
        const hidden = await client.rpc('get_hidden_recommendations');
        if (hidden.error && !isMissingRpc(hidden.error, 'get_hidden_recommendations')) throw mapError(hidden.error);
        result = scorePage(await snapshots.get(uid), (hidden.data ?? []) as string[], limit, params.categoryId);
      }
      if (result.basedOnCount < MIN_N_USER) return result;
      const { items, generatedAt } = result;
      let requestId: string | undefined;
      try {
        const recorded = await client.rpc('begin_recommendation_request', {
          p_policy: `ranking-${RANKING_VERSION}/personal-1`, p_scope: params.categoryId ?? null,
          p_snapshot_at: generatedAt, p_items: items.map((r, position) => ({ bevId: r.bev.id, position })),
        });
        if (!recorded.error && typeof recorded.data === 'string') requestId = recorded.data;
      } catch { /* Instrumentation never blocks recommendations. */ }
      return { ...result, ...(requestId ? { requestId } : {}) };
    },

    async refresh(): Promise<void> {
      await requireUserId(client);
      snapshots.invalidate();
    },
  };
}
