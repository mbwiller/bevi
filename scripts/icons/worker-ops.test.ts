import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions, runOperation, settingsFromEnv } from './worker-ops-core.ts';

const ref = 'abcdefghijklmnopqrst';
const env = { SUPABASE_URL: `https://${ref}.supabase.co`, SUPABASE_SERVICE_ROLE_KEY: 'test-service', ICON_WEBHOOK_SECRET: 'test-only-bearer-'.repeat(3) };
const settings = settingsFromEnv(env, ref);
const options = (args: string[]) => parseOptions([...args, '--project-ref', ref]);

test('icon operations require an explicit matching project and bounded actions', () => {
  assert.throws(() => parseOptions(['status']), /project-ref/);
  assert.throws(() => settingsFromEnv({ ...env, SUPABASE_URL: 'https://example.com' }, ref), /match/);
  assert.throws(() => settingsFromEnv({ ...env, ICON_WEBHOOK_SECRET: 'sb_secret_' + 'x'.repeat(40) }, ref), /dedicated/);
  for (const args of [['backfill', '--limit', '26'], ['backfill', '--limit', '0'], ['check', '--apply'], ['status', '--limit', '3'], ['configure', '--oops'], ['configure', '--apply', '--apply']]) {
    assert.throws(() => options(args));
  }
});
test('configure previews without I/O and apply sends the dedicated bearer only to the explicit project', async () => {
  let calls = 0;
  const request: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(String(url), `${settings.url}/rest/v1/rpc/configure_bev_icon_worker`);
    assert.equal(init?.redirect, 'error');
    assert.ok(init?.signal instanceof AbortSignal);
    assert.equal(JSON.parse(String(init?.body)).p_webhook_token, settings.webhook);
    return new Response(null, { status: 204 });
  };
  assert.deepEqual(await runOperation(options(['configure']), settings, request), {
    applied: false, operation: 'configure', projectRef: ref, generationEnabled: 'unchanged',
  });
  assert.equal(calls, 0);
  const applied = await runOperation(options(['configure', '--apply']), settings, request);
  assert.equal(calls, 1);
  assert.ok(!JSON.stringify(applied).includes(settings.webhook));
});
test('backfill defaults to a bounded preview, explicitly applies and strips unexpected response fields', async () => {
  const bodies: unknown[] = [];
  const bevId = '00000000-0000-4000-8000-000000000001';
  const request: typeof fetch = async (_url, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    return Response.json([{ bev_id: bevId, secret: 'do-not-print' }]);
  };
  assert.deepEqual(await runOperation(options(['backfill', '--limit', '3']), settings, request), { applied: false, count: 1, bevIds: [bevId] });
  await runOperation(options(['backfill', '--limit', '3', '--apply']), settings, request);
  assert.deepEqual(bodies, [{ p_limit: 3, p_apply: false }, { p_limit: 3, p_apply: true }]);
});
test('HTTP and transport failures do not print secrets or response bodies', async () => {
  for (const request of [
    async () => new Response('private-service-key private-webhook', { status: 503 }),
    async () => { throw new Error('private-service-key private-webhook'); },
  ]) {
    await assert.rejects(runOperation(options(['backfill']), settings, request as typeof fetch), (error: Error) => !error.message.includes('private-'));
  }
});
