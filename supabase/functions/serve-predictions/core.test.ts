import { RANKING_VERSION } from '../../../packages/ranking/src/index.ts';
import {
  decodeSnapshot,
  scoreOne,
  scorePage,
  type SnapshotJson,
} from '../../../packages/api/src/predictionEngine.ts';
import { createHandler, type Source } from './core.ts';

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const viewer = id(200);
const page = { viewerId: viewer, version: RANKING_VERSION, mode: 'page', limit: 20 };
const generatedAt = '2026-12-18T03:11:00Z';
const assert = (ok: unknown) => {
  if (!ok) throw Error('Unexpected response');
};
function equal(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('Responses differ');
}
function fixture() {
  const json: SnapshotJson = {
    generatedAt,
    viewer: { id: viewer, rankingCount: 3, timezone: 'America/New_York', canSeeAlcohol: false },
    global: { n: 3, mean: 6, stddev: 2, byCategoryMean: {} },
    users: [[viewer, 3, 6, 2]],
    categoryStats: [],
    bevs: Array.from({ length: 51 }, (_, n) => [
      id(n),
      'Bev ' + n,
      null,
      null,
      n % 2 ? 'tea' : 'coffee',
      2,
      false,
      null,
      n === 50,
      1,
      6,
      0,
      6,
    ]),
    rankings: [
      [viewer, id(0), 9],
      [viewer, id(1), 5],
      [viewer, id(2), 8],
    ],
  };
  let clock = 0,
    calls = 0,
    reads = 0;
  const state = {
    enabled: true,
    viewerId: viewer,
    generatedAt,
    rankingCount: 3,
    visible: true,
    revision: 'a',
    hidden: [id(4)],
  };
  const source: Source = {
    stamp: async () => {
      reads++;
      return { ...state };
    },
    snapshot: async () => {
      calls++;
      return json;
    },
  };
  const handler = createHandler(
    () => source,
    () => clock,
  );
  const request = (data: unknown = page, auth = true) =>
    handler(
      new Request('http://localhost/', {
        method: 'POST',
        headers: auth ? { authorization: 'Bearer test' } : {},
        body: JSON.stringify(data),
      }),
    );
  return {
    state,
    source,
    request,
    json,
    calls: () => calls,
    reads: () => reads,
    expire() {
      clock += 91_000;
    },
  };
}

Deno.test('same scoped page, confidence, hints and ordering as local scoring, without raw inputs', async () => {
  const f = fixture();
  const response = await f.request({ ...page, categoryId: 'coffee' });
  equal(response.status, 200);
  equal(response.headers.get('cache-control'), 'private, no-store');
  const data = await response.json();
  const expected = scorePage(
    decodeSnapshot(f.json, () => null),
    f.state.hidden,
    20,
    'coffee',
  );
  assert(expected.items.length === 20);
  equal(data.page, expected);
  assert(!JSON.stringify(data).includes('rankings'));
  assert(!JSON.stringify(data).includes(id(4)));
  assert(!JSON.stringify(data).includes(id(50)));
});

Deno.test('batch returns only unique eligible predictions and preserves exact detail scores', async () => {
  const f = fixture();
  const res = await f.request({ ...page, mode: 'scores', ids: [id(0), id(4), id(6), id(6), id(50), id(99)] });
  const data = await res.json();
  equal(data.scores, [
    {
      id: id(6),
      name: 'Bev 6',
      brand: null,
      prediction: scoreOne(
        decodeSnapshot(f.json, () => null),
        id(6),
      ),
    },
  ]);
});

Deno.test('warm responses recheck identity and eligibility, scope, personal revision and expiry', async () => {
  const f = fixture();
  equal((await f.request()).status, 200);
  equal((await f.request()).status, 200);
  equal(f.calls(), 1);
  equal(f.reads(), 3);
  equal((await f.request({ ...page, viewerId: id(201) })).status, 403);
  await f.request({ ...page, categoryId: 'coffee' });
  equal(f.calls(), 2);
  f.state.revision = 'b';
  const first = (await (await f.request()).json()).page.items[0].bev.id;
  equal(f.calls(), 3);
  f.state.revision = 'c';
  f.state.hidden.push(first);
  assert(!JSON.stringify(await (await f.request()).json()).includes(first));
  equal(f.calls(), 4);
  f.expire();
  await f.request();
  equal(f.calls(), 5);
  f.state.visible = false;
  equal((await f.request()).status, 409);
  f.state.enabled = false;
  equal((await f.request()).status, 410);
});

Deno.test('no delivery on mid-compute invalidation or failed snapshot, retry works', async () => {
  const f = fixture();
  const original = f.source.snapshot;
  f.source.snapshot = () => {
    f.state.revision = 'changed';
    return Promise.resolve(f.json);
  };
  equal((await f.request()).status, 409);
  f.source.snapshot = () => Promise.reject(new Error('private details'));
  const failed = await f.request();
  equal(failed.status, 503);
  assert(!(await failed.text()).includes('private details'));
  f.source.snapshot = original;
  equal((await f.request()).status, 200);
  equal(f.calls(), 1);
});

Deno.test('bounds, authentication and cold starts avoid building a snapshot', async () => {
  const f = fixture();
  equal((await f.request(page, false)).status, 401);
  equal((await f.request({ ...page, version: 'older' })).status, 410);
  for (const bad of [
    null,
    { ...page, limit: 51 },
    { ...page, limit: 1.5 },
    { ...page, mode: 'other' },
    { ...page, mode: 'scores', ids: Array(101).fill(id(1)) },
    { ...page, mode: 'scores', ids: ['bad'] },
  ])
    equal((await f.request(bad)).status, 400);
  equal((await f.request({ ...page, filler: 'x'.repeat(9000) })).status, 413);
  equal(f.reads(), 0);
  f.state.rankingCount = 2;
  equal((await (await f.request()).json()).page.items, []);
  equal(f.calls(), 0);
});
