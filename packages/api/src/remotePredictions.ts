import type { SupabaseClient } from '@supabase/supabase-js';
import { MIN_N_USER, RANKING_VERSION } from '@bevi/ranking';
import { ApiError, type BevPrediction, type CategoryId, type RecommendationsResult } from '@bevi/shared';
import { publicUrl } from './mappers';
import { isMissingRpc, mapError } from './errors';

type ScoredDrink = { id: string; name: string; brand: string | null; prediction: BevPrediction };
type Route = {
  viewerId: string;
  generatedAt: string;
  rankingCount: number;
  hiddenCount: number;
  enabled: boolean;
};

export interface RemotePredictions {
  /** Null asks for the compatibility implementation. Empty is a completed read. */
  page(uid: string, limit: number, categoryId?: CategoryId): Promise<RecommendationsResult | null>;
  scores(uid: string, ids: string[]): Promise<Map<string, ScoredDrink> | null>;
  invalidate(): void;
}

function supported(score: number, confidence: number) {
  return (
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 10 &&
    Number.isFinite(confidence) &&
    confidence >= 0 &&
    confidence <= 1
  );
}

export function createRemotePredictions(client: SupabaseClient): RemotePredictions {
  let generation = 0;
  let current: { uid: string; until: number; promise: Promise<Route | null> } | undefined;
  // Coalesce eligibility checks for adjacent detail/prefetch requests. This is
  // a performance hint. The function authenticates and checks its own state.
  function route(uid: string) {
    if (!client.functions?.invoke) return Promise.resolve(null);
    if (current?.uid === uid && current.until > Date.now()) return current.promise;
    const promise = (async () => {
      const { data, error } = await client.rpc('get_prediction_route', { p_expected_user_id: uid });
      if (isMissingRpc(error, 'get_prediction_route')) return null;
      if (error) throw mapError(error);
      if (data?.viewerId !== uid) throw new ApiError('unauthorized', 'Account changed');
      if (!Number.isSafeInteger(data.rankingCount) || data.rankingCount < 0) return null;
      return data as Route;
    })();
    current = { uid, until: Date.now() + 15_000, promise };
    promise.catch(() => {
      if (current?.promise === promise) current = undefined;
    });
    return promise;
  }

  async function serve(uid: string, body: Record<string, unknown>, start: number) {
    if (generation !== start) throw new ApiError('conflict', 'Recommendation inputs changed');
    const { data, error } = await client.functions.invoke('serve-predictions', {
      body: { ...body, viewerId: uid, version: RANKING_VERSION },
    });
    if (generation !== start) throw new ApiError('conflict', 'Recommendation inputs changed');
    if (error) {
      const status = error.context?.status;
      if (status === 401 || status === 403) throw new ApiError('unauthorized', 'Account changed');
      // A missing deployment or deliberately disabled rollout can use the old
      // scorer. Never turn overload or a rate limit into a second expensive read.
      if (status === 404 || status === 410) return null;
      if (status === 429) throw new ApiError('rate_limited', 'Please try again later');
      throw new ApiError('network', 'Could not load suggestions');
    }
    if (data?.viewerId !== uid) throw new ApiError('unauthorized', 'Account changed');
    if (data.version !== RANKING_VERSION) return null;
    return data;
  }

  return {
    async page(uid, limit, categoryId) {
      const start = generation;
      const info = await route(uid);
      if (!info) return null;
      if (info.rankingCount < MIN_N_USER) {
        return {
          items: [],
          basedOnCount: info.rankingCount,
          rankingVersion: RANKING_VERSION,
          hiddenCount: info.hiddenCount,
          generatedAt: info.generatedAt,
        };
      }
      if (!info.enabled) return null;
      const response = await serve(uid, { mode: 'page', limit, categoryId }, start);
      if (response === null) return null;
      const page: RecommendationsResult = response.page;
      if (
        !page ||
        !Array.isArray(page.items) ||
        page.items.length > limit ||
        page.rankingVersion !== RANKING_VERSION ||
        page.items.some(
          (r) =>
            !r.bev?.id ||
            (categoryId && r.bev.categoryId !== categoryId) ||
            !supported(r.predictedScore, r.confidence),
        )
      )
        throw new ApiError('unknown', 'Invalid recommendation page');
      return {
        generatedAt: page.generatedAt,
        basedOnCount: page.basedOnCount,
        rankingVersion: page.rankingVersion,
        hiddenCount: page.hiddenCount,
        // The scorer returns storage paths so local and hosted URL origins stay separate.
        items: page.items.map((r) => ({
          ...r,
          bev: {
            ...r.bev,
            photoUrl: publicUrl(client, 'bev-photos', r.bev.photoUrl),
            iconUrl: publicUrl(client, 'bev-icons', r.bev.iconUrl ?? null),
          },
        })),
      };
    },
    async scores(uid, ids) {
      const start = generation;
      const info = await route(uid);
      if (!info) return null;
      const scores = new Map<string, ScoredDrink>();
      if (info.rankingCount < MIN_N_USER || !ids.length) return scores;
      if (!info.enabled) return null;
      // One request for a normal viewport. Larger viewports use bounded batches
      // and a small parallelism limit rather than one request per visible pin.
      const unique = [...new Set(ids)].sort();
      for (let i = 0; i < unique.length; i += 100) {
        const batch = unique.slice(i, i + 100);
        const response = await serve(uid, { mode: 'scores', ids: batch }, start);
        if (response === null) return null;
        if (!Array.isArray(response.scores) || response.scores.length > batch.length)
          throw new ApiError('unknown', 'Invalid estimates');
        for (const entry of response.scores as ScoredDrink[]) {
          const p = entry.prediction;
          if (
            p?.rankingVersion === RANKING_VERSION &&
            batch.includes(entry.id) &&
            supported(p.score, p.confidence)
          )
            scores.set(entry.id, entry);
        }
      }
      return scores;
    },
    invalidate() {
      generation++;
      current = undefined;
    },
  };
}
