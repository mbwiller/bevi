import { createHash } from 'node:crypto';
import { parsePipelineHealth } from '../../supabase/functions/generate-bev-icon/readiness.ts';
import { checkWorker } from '../../supabase/functions/generate-bev-icon/check-core.ts';
import { readBounded } from '../../supabase/functions/generate-bev-icon/http.ts';

export interface IconOperationsSettings { url: string; key: string; webhook: string }
export type IconOperation = 'status' | 'check' | 'configure' | 'backfill';
export interface IconOperationsOptions { operation: IconOperation; projectRef: string; apply: boolean; limit: number }

export function parseOptions(args: string[]): IconOperationsOptions {
  const [operation, ...rest] = args;
  if (!['status', 'check', 'configure', 'backfill'].includes(operation)) throw new Error('Use status, check, configure or backfill');
  const options: IconOperationsOptions = { operation: operation as IconOperation, projectRef: '', apply: false, limit: 25 };
  const seen = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (seen.has(flag)) throw new Error('Duplicate option');
    seen.add(flag);
    if (flag === '--apply') options.apply = true;
    else if (flag === '--project-ref') options.projectRef = rest[++i] ?? '';
    else if (flag === '--limit' && /^\d+$/.test(rest[i + 1] ?? '')) options.limit = Number(rest[++i]);
    else throw new Error('Unknown or incomplete option');
  }
  if (!/^[a-z0-9]{20}$/.test(options.projectRef)) throw new Error('Pass --project-ref with the intended Supabase project reference');
  if (!Number.isInteger(options.limit) || options.limit < 1 || options.limit > 25) throw new Error('--limit must be between 1 and 25');
  if (options.apply && !['configure', 'backfill'].includes(operation)) throw new Error('--apply is only for configure or backfill');
  if (seen.has('--limit') && operation !== 'backfill') throw new Error('--limit is only for backfill');
  return options;
}

export function settingsFromEnv(env: Record<string, string | undefined>, projectRef: string): IconOperationsSettings {
  const expected = `https://${projectRef}.supabase.co`;
  if (env.SUPABASE_URL?.replace(/\/$/, '') !== expected) throw new Error('SUPABASE_URL must match the explicit --project-ref target');
  const webhook = env.ICON_WEBHOOK_SECRET ?? '';
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(webhook) || /^sb_(secret|publishable)_/.test(webhook)) {
    throw new Error('ICON_WEBHOOK_SECRET must be a dedicated random bearer (32–128 URL-safe characters), never a Supabase key');
  }
  return { url: expected, key: env.SUPABASE_SERVICE_ROLE_KEY ?? '', webhook };
}

/** No secrets or raw HTTP error bodies escape this operations boundary. */
export async function runOperation(
  options: IconOperationsOptions, settings: IconOperationsSettings, request: typeof fetch = fetch,
): Promise<unknown> {
  const functionUrl = `${settings.url}/functions/v1/generate-bev-icon`;
  const rpc = async (name: string, body: unknown): Promise<unknown> => {
    if (!settings.key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for database operations');
    let response: Response;
    try {
      response = await request(`${settings.url}/rest/v1/rpc/${name}`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
        headers: { apikey: settings.key, Authorization: `Bearer ${settings.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch { throw new Error('Icon operations request failed; check project access'); }
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Icon operations failed (HTTP ${response.status}); check access and applied migrations`);
    }
    if (response.status === 204) return null;
    try { return JSON.parse(new TextDecoder().decode(await readBounded(response, 64 * 1024))); }
    catch { throw new Error('Invalid icon operations response'); }
  };
  if (options.operation === 'check') return await checkWorker(functionUrl, settings.webhook, request);
  if (options.operation === 'status') {
    return parsePipelineHealth(await rpc('get_bev_icon_pipeline_health', {
      p_function_url: functionUrl,
      p_token_sha256: createHash('sha256').update(settings.webhook).digest('hex'),
    }));
  }
  if (options.operation === 'configure') {
    if (!options.apply) return { applied: false, operation: 'configure', projectRef: options.projectRef, generationEnabled: 'unchanged' };
    // Deploy disabled first; this only repairs the dedicated Vault pair and cron.
    await rpc('configure_bev_icon_worker', { p_function_url: functionUrl, p_webhook_token: settings.webhook });
    return { applied: true, operation: 'configure', generationEnabled: 'unchanged' };
  }
  // Always inspect the candidate count before --apply. Applying while enabled
  // wakes normal worker processing; applying while disabled only queues work.
  const result = await rpc('backfill_bev_icon_jobs', { p_limit: options.limit, p_apply: options.apply });
  if (!Array.isArray(result) || result.length > options.limit ||
    result.some((row) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row?.bev_id))) {
    throw new Error('Invalid icon backfill response');
  }
  return { applied: options.apply, count: result.length, bevIds: result.map((row) => row.bev_id) };
}
