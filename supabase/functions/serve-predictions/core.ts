import { MIN_N_USER, RANKING_VERSION } from '../../../packages/ranking/src/index.ts';
import {
  decodeSnapshot,
  scoreOne,
  scorePage,
  type SnapshotJson,
  type ViewerSnapshot,
} from '../../../packages/api/src/predictionEngine.ts';
import type { CategoryId } from '../../../shared/src/enums.ts';

type Query = { viewerId: string } & (
  | { mode: 'page'; limit: number; categoryId?: CategoryId }
  | { mode: 'scores'; ids: string[] }
);
type Stamp = {
  viewerId: string;
  enabled: boolean;
  visible: boolean;
  revision: string;
  hidden: string[];
  rankingCount: number;
  generatedAt: string;
};
export interface Source {
  stamp(viewerId: string, ids: string[]): Promise<Stamp>;
  snapshot(viewerId: string): Promise<SnapshotJson | null>;
}

const TTL = 90_000;
const MAX_PAGES = 64;
const MAX_RESPONSE_BYTES = 192 * 1024;
const uuid = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
export class Unavailable extends Error {
  status: number;
  constructor(status: number) {
    super('Unavailable');
    this.status = status;
  }
}

function readQuery(value: unknown): Query {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Unavailable(400);
  const x = value as Record<string, unknown>;
  if (!uuid(x.viewerId)) throw new Unavailable(400);
  if (x.version !== RANKING_VERSION) throw new Unavailable(410);
  if (
    x.mode === 'scores' &&
    Array.isArray(x.ids) &&
    x.ids.length > 0 &&
    x.ids.length <= 100 &&
    x.ids.every(uuid)
  ) {
    return { viewerId: x.viewerId, mode: 'scores', ids: [...new Set(x.ids)].sort() };
  }
  if (
    x.mode === 'page' &&
    typeof x.limit === 'number' &&
    Number.isInteger(x.limit) &&
    x.limit > 0 &&
    x.limit <= 50 &&
    (x.categoryId === undefined || (typeof x.categoryId === 'string' && /^[a-z_]{1,32}$/.test(x.categoryId)))
  ) {
    return {
      viewerId: x.viewerId,
      mode: 'page',
      limit: x.limit,
      categoryId: x.categoryId as CategoryId | undefined,
    };
  }
  throw new Unavailable(400);
}

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'cache-control': 'private, no-store',
  'content-type': 'application/json',
};
async function body(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Unavailable(400);
  const bytes = new Uint8Array(8192);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > bytes.length) {
      await reader.cancel();
      throw new Unavailable(413);
    }
    bytes.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes.subarray(0, size)));
  } catch {
    throw new Unavailable(400);
  }
}

function finish(query: Query, current: ViewerSnapshot, hidden: string[]) {
  const { viewerId } = query;
  const base = { version: RANKING_VERSION, viewerId };
  if (query.mode === 'page') {
    const page = scorePage(current, hidden, query.limit, query.categoryId);
    return { ids: page.items.map((item) => item.bev.id), output: { ...base, page } };
  }
  const skip = new Set(hidden);
  for (const row of current.snapshot.rankings) if (row.userId === viewerId) skip.add(row.bevId);
  const scores = query.ids.flatMap((id) => {
    if (skip.has(id)) return [];
    const bev = current.summaries.get(id);
    const prediction = scoreOne(current, id);
    return bev && prediction ? [{ id, name: bev.name, brand: bev.brand, prediction }] : [];
  });
  return { ids: scores.map((row) => row.id), output: { ...base, scores } };
}

type Cached = { expires: number; revision: string; ids: string[]; text: string };

/** A warm worker keeps only bounded finished responses. A request must prove
 * identity and current eligibility before any cached response can leave it.
 * Raw snapshots are shared only by concurrent computations for the same user. */
export function createHandler(sourceFor: (auth: string) => Source, clock = Date.now) {
  const pages = new Map<string, Cached>();
  const loading = new Map<string, Promise<ViewerSnapshot>>();
  function load(source: Source, uid: string, stamp: Stamp) {
    const key = uid + '/' + stamp.revision;
    const active = loading.get(key);
    if (active) return active;
    if (loading.size >= 4) throw new Unavailable(503);
    const work = (async () => {
      const json = await source.snapshot(uid);
      if (!json) throw new Unavailable(410);
      if (json.viewer.id !== uid) throw new Unavailable(403);
      return decodeSnapshot(json, (_bucket, path) => path);
    })().finally(() => loading.delete(key));
    loading.set(key, work);
    return work;
  }
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
    try {
      if (req.method !== 'POST') throw new Unavailable(405);
      const auth = req.headers.get('authorization');
      if (!auth || !/^Bearer \S+$/i.test(auth)) throw new Unavailable(401);
      const q = readQuery(await body(req));
      const source = sourceFor(auth);
      const key = JSON.stringify([RANKING_VERSION, q]);
      for (const [k, entry] of pages) if (entry.expires <= clock()) pages.delete(k);
      const cached = pages.get(key);
      const before = await source.stamp(q.viewerId, cached?.ids ?? []);
      if (before.viewerId !== q.viewerId) throw new Unavailable(403);
      if (!before.enabled) throw new Unavailable(410);
      if (!before.revision || !Array.isArray(before.hidden) || !Number.isInteger(before.rankingCount))
        throw new Unavailable(503);
      if (cached && before.visible && cached.revision === before.revision && cached.expires > clock()) {
        pages.delete(key);
        pages.set(key, cached);
        return new Response(cached.text, { headers });
      }
      pages.delete(key);
      if (before.rankingCount < MIN_N_USER) {
        const empty =
          q.mode === 'page'
            ? {
                page: {
                  items: [],
                  basedOnCount: before.rankingCount,
                  rankingVersion: RANKING_VERSION,
                  hiddenCount: before.hidden.length,
                  generatedAt: before.generatedAt,
                },
              }
            : { scores: [] };
        return Response.json({ viewerId: q.viewerId, version: RANKING_VERSION, ...empty }, { headers });
      }
      const { ids, output } = finish(q, await load(source, q.viewerId, before), before.hidden);
      const after = await source.stamp(q.viewerId, ids);
      if (after.viewerId !== q.viewerId || !after.enabled || !after.visible || after.revision !== before.revision)
        throw new Unavailable(409);
      const text = JSON.stringify(output);
      if (new TextEncoder().encode(text).length > MAX_RESPONSE_BYTES) throw new Unavailable(503);
      if (pages.size >= MAX_PAGES) pages.delete(pages.keys().next().value!);
      pages.set(key, { expires: clock() + TTL, revision: after.revision, ids, text });
      return new Response(text, { headers });
    } catch (error) {
      const status = error instanceof Unavailable ? error.status : 503;
      return Response.json({ error: 'unavailable' }, { status, headers });
    }
  };
}
