import { DIVERSITY_PENALTY, EPSILON, PERSONAL } from './constants.ts';
import { createPrng } from './prng.ts';
import type { BevId, Prediction, PredictionSnapshot, RecommendOptions, UserId } from './types.ts';

interface Candidate {
  id: BevId;
  group: string | null;
  stable: number;
  rotating: number;
  recent: number;
  discovery?: number;
}

/**
 * Select sequentially, so a future discovery never takes an earlier pick away.
 * Each draw belongs to a single Bev. Removing a lower pick can't shift the
 * random stream of any other candidate. Two sorts and four linear scans.
 */
export function personalOrder(
  snapshot: PredictionSnapshot,
  userId: UserId,
  opts: RecommendOptions,
  predictions: ReadonlyMap<BevId, Prediction>,
  pool: readonly BevId[],
  weights: readonly number[],
  community?: (id: BevId) => string,
): Array<{ id: BevId; explore: boolean }> {
  const seen = snapshot.viewer?.id === userId ? snapshot.viewer.taste?.seen : undefined;
  const chances = new Map(pool.map((id, i) => [id, weights[i]!]));
  const candidates: Candidate[] = [];
  for (const [id, p] of predictions) {
    const days = seen?.[id];
    const recent = days && days >= 1 && days <= PERSONAL.recentDays ? (PERSONAL.recentDays + 1 - days) / PERSONAL.recentDays : 0;
    const brand = snapshot.bevs[id]!.brandKey;
    const group = community ? community(id) : brand && brand !== 'generic' ? brand : null;
    const offset = PERSONAL.rotation * (2 * createPrng(opts.seed + ':rotate:' + id)() - 1);
    const candidate: Candidate = { id, group, recent, stable: p.z, rotating: p.z + offset - PERSONAL.recentPenalty * recent };
    const weight = chances.get(id);
    if (weight && !p.avoidDiscovery && p.z > -PERSONAL.feedback) {
      // Independent exponential clocks give weighted sampling without replacement.
      candidate.discovery = -Math.log1p(-createPrng(opts.seed + ':discover:' + id)()) / weight;
    }
    candidates.push(candidate);
  }
  const discoveries = candidates.filter((c) => c.discovery !== undefined)
    .sort((a, b) => a.recent - b.recent || a.discovery! - b.discovery! || byId(a, b));
  const length = Math.min(opts.n, candidates.length);
  const reserved = Math.round((opts.epsilon ?? EPSILON) * opts.n);
  const slots = new Set<number>();
  for (let i = 1; i <= Math.min(length, reserved); i++) {
    // Fixed fifth, tenth, fifteenth for the standard page, even when a category has fewer matches.
    const pos = opts.epsilon === undefined ? 5 * i - 1 : Math.floor((i * (opts.n + 1)) / (reserved + 1)) - 1;
    if (pos >= length) break;
    slots.add(pos);
  }

  const used = new Set<BevId>();
  const groups = new Map<string, number>();
  const penalty = (c: Candidate) => c.group
    ? (community ? DIVERSITY_PENALTY : PERSONAL.brandPenalty) * (groups.get(c.group) ?? 0)
    : 0;
  const out: Array<{ id: BevId; explore: boolean }> = [];
  let d = 0;
  let tail = 0;
  const prefix = 4;
  for (let pos = 0; pos < length; pos++) {
    if (pos === prefix) candidates.sort((a, b) => (b.rotating - penalty(b)) - (a.rotating - penalty(a)) || byId(a, b));
    let chosen: Candidate | undefined;
    if (slots.has(pos)) {
      while (d < discoveries.length && used.has(discoveries[d]!.id)) d++;
      chosen = discoveries[d++];
    }
    const explore = chosen !== undefined;
    if (!chosen && pos < prefix) {
      let best = -Infinity;
      for (const c of candidates) {
        if (used.has(c.id)) continue;
        const priority = (pos < PERSONAL.stablePicks ? c.stable : c.rotating) - penalty(c);
        if (priority > best) {
          chosen = c;
          best = priority;
        }
      }
    }
    if (!chosen) {
      while (used.has(candidates[tail]!.id)) tail++;
      chosen = candidates[tail++]!;
    }
    used.add(chosen.id);
    if (chosen.group && pos < prefix) groups.set(chosen.group, (groups.get(chosen.group) ?? 0) + 1);
    out.push({ id: chosen.id, explore });
  }
  return out;
}

function byId(a: Candidate, b: Candidate): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
