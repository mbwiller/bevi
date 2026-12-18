import type { SupabaseClient } from '@supabase/supabase-js';
import { ANALYTICS_DEFINITIONS, ApiError, USAGE_ACTIONS, USAGE_EVENT_NAMES,
  type AnalyticsApi, type AnalyticsFilter, type AnalyticsReport, type UsageEvent } from '@bevi/shared';
import { requireUserId } from './currentUser';
import { isMissingRpc, mapError, optionalRpcError } from './errors';

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const VERSION = /^(unknown|\d{1,4}\.\d{1,4}\.\d{1,4}([-+][0-9A-Za-z.]{1,24})?)$/;
const BUILD = /^(web|unknown|\d{1,12})$/;
const ERROR_CODES = ['unauthorized','not_found','conflict','validation','rate_limited','age_restricted','network','unknown'];
const PROPS: Record<UsageEvent['name'], readonly string[]> = {
  foreground: [], action: ['action','ok','errorCode','durationMs','bevId','categoryId'],
  onboarding: ['step'], search: ['source','resultCount','peopleCount'], search_open: ['source','bevId','categoryId'],
  barcode: ['ok','resultCount','errorCode','durationMs'], comparison_start: ['bevId'], comparison_complete: ['bevId','resultCount'],
  draft_save: ['kind'], draft_resume: ['kind'], draft_complete: ['kind'], recommendation_context: ['requestId'],
  delivery_health: ['dropped','attempts'],
};
function invalid(field: string): never { throw new ApiError('validation', 'Invalid analytics input', { field }); }
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}
/** Reject, never forward or persist, extra payload fields. Server repeats this validation. */
export function validateUsageEvents(input: readonly UsageEvent[]): UsageEvent[] {
  if (!Array.isArray(input) || input.length > 50) invalid('events');
  const result = input.map((entry: unknown) => {
    if (!record(entry) || Object.keys(entry).some(k => !['schemaVersion','id','sessionId','flowId','occurredAt','platform','appVersion','build','name','properties'].includes(k))
      || entry.schemaVersion !== 1 || typeof entry.id !== 'string' || !UUID.test(entry.id)
      || typeof entry.sessionId !== 'string' || !UUID.test(entry.sessionId)
      || (entry.flowId !== undefined && (typeof entry.flowId !== 'string' || !UUID.test(entry.flowId)))
      || typeof entry.occurredAt !== 'string' || entry.occurredAt.length > 40 || !/^\d{4}-\d{2}-\d{2}T/.test(entry.occurredAt) || !Number.isFinite(Date.parse(entry.occurredAt))
      || !['ios','web'].includes(String(entry.platform)) || typeof entry.appVersion !== 'string' || !VERSION.test(entry.appVersion)
      || typeof entry.build !== 'string' || !BUILD.test(entry.build) || !USAGE_EVENT_NAMES.includes(entry.name as UsageEvent['name'])
      || !record(entry.properties)) invalid('events');
    const name = entry.name as UsageEvent['name'];
    const p = entry.properties as Record<string, unknown>;
    if (Object.keys(p).some(k => !PROPS[name].includes(k))) invalid('properties');
    for (const [k,value] of Object.entries(p)) {
      if (['durationMs','resultCount','peopleCount','dropped','attempts'].includes(k)) {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > (k === 'durationMs' ? 120000 : 10000)) invalid(k);
      } else if (k === 'ok') { if (typeof value !== 'boolean') invalid(k); }
      else if (k === 'action') { if (!USAGE_ACTIONS.includes(value as typeof USAGE_ACTIONS[number])) invalid(k); }
      else if (k === 'errorCode') { if (!ERROR_CODES.includes(String(value))) invalid(k); }
      else if (k === 'source') { if (!['catalog','people','popular','scan'].includes(String(value))) invalid(k); }
      else if (k === 'step') { if (!['profile','picks','complete'].includes(String(value))) invalid(k); }
      else if (k === 'kind') { if (!['ranking','creation'].includes(String(value))) invalid(k); }
      else if (k === 'bevId' || k === 'requestId') { if (typeof value !== 'string' || !UUID.test(value)) invalid(k); }
      else if (k === 'categoryId') { if (typeof value !== 'string' || !/^[a-z_]{1,30}$/.test(value)) invalid(k); }
    }
    const required: Partial<Record<UsageEvent['name'], string[]>> = {
      action:['action','ok','durationMs'],onboarding:['step'],search:['source','resultCount'],search_open:['source','bevId'],
      barcode:['ok','resultCount'],draft_save:['kind'],draft_resume:['kind'],draft_complete:['kind'],recommendation_context:['requestId'],
    };
    if (required[name]?.some(k => !(k in p))) invalid('properties');
    if (['comparison_start','comparison_complete','draft_save','draft_resume','draft_complete'].includes(name) && !entry.flowId) invalid('flowId');
    return { ...entry, properties: { ...p } } as unknown as UsageEvent;
  });
  // All accepted value strings are bounded ASCII except dates, which are bounded too.
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 65536) invalid('events');
  return result;
}
export function validateAnalyticsFilter(input: AnalyticsFilter): AnalyticsFilter {
  if (!record(input) || Object.keys(input).some(k => !['from','to','platform','appVersion','includeInternal','cohort'].includes(k))) invalid('filter');
  for (const key of ['from','to'] as const) {
    const value = input[key];
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))
      || new Date(value).toISOString().slice(0,10) !== value) invalid(key);
  }
  const span = (Date.parse(input.to) - Date.parse(input.from)) / 86400000 + 1;
  if (span < 1 || span > 90) invalid('dateRange');
  if (input.platform !== undefined && !['ios','web'].includes(input.platform)) invalid('platform');
  if (input.appVersion !== undefined && !VERSION.test(input.appVersion)) invalid('appVersion');
  if (input.includeInternal !== undefined && typeof input.includeInternal !== 'boolean') invalid('includeInternal');
  if (input.cohort !== undefined && !['all','new','existing'].includes(input.cohort)) invalid('cohort');
  return { ...input, includeInternal: input.includeInternal ?? false, cohort: input.cohort ?? 'all' };
}
function csvCell(value: unknown): string {
  let text = value == null ? '' : String(value);
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g,'""')}"`;
}
export function analyticsCsv(report: AnalyticsReport): string {
  const columns = ['metric','group','value','unit','users','denominator','previous','previous_denominator','status',
    'report_from','report_to','timezone','generated_at','platform','app_version','account_cohort','include_internal',
    'definition','source','coverage_from','coverage_through','retention_days','note'];
  return [columns, ...report.rows.map(row => {
    const definition = report.definitions.find(d => d.id === row.metric);
    const coverage = report.coverage.find(c => c.source === definition?.source);
    return [row.metric,row.group,row.value,definition?.unit,row.users,row.denominator,row.previous,row.previousDenominator,row.status,
      report.filter.from,report.filter.to,report.timezone,report.generatedAt,report.filter.platform ?? 'all',
      report.filter.appVersion ?? 'all',report.filter.cohort ?? 'all',report.filter.includeInternal ?? false,
      definition?.definition,definition?.source,
      coverage?.from,coverage?.through,coverage?.retentionDays,[row.note,coverage?.note].filter(Boolean).join(' ')];
  })].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
export function createAnalyticsApi(client: SupabaseClient): AnalyticsApi {
  async function report(filter: AnalyticsFilter, signal?: AbortSignal): Promise<AnalyticsReport> {
    await requireUserId(client);
    const args = { p_filter: validateAnalyticsFilter(filter) };
    const read = (name: string) => {
      const query = client.rpc(name, args);
      return signal ? query.abortSignal(signal) : query;
    };
    const result = await read('get_founder_engagement');
    const legacy = !signal?.aborted && isMissingRpc(result.error, 'get_founder_engagement');
    const { data, error } = legacy ? await read('get_founder_analytics') : result;
    if (error) throw optionalRpcError(error, legacy ? 'get_founder_analytics' : 'get_founder_engagement', 'Usage sharing');
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.rows) || !Array.isArray(data.coverage)
      || data.rows.length > 3000 || data.rows.some((r: { metric: string } | null) => !r || !ANALYTICS_DEFINITIONS.some(d => d.id === r.metric))) {
      throw new ApiError('unknown', 'Analytics response is unavailable');
    }
    // Explicit projection: accidental extra RPC fields never become an export or browser payload.
    return {
      schemaVersion: 1, generatedAt: data.generatedAt, timezone: data.timezone,
      filter: validateAnalyticsFilter(filter), previous: { from: data.previous.from, to: data.previous.to },
      installedAt: data.installedAt, lastReceivedAt: data.lastReceivedAt, deliveryFailures: data.deliveryFailures,
      versions: data.versions, definitions: [...ANALYTICS_DEFINITIONS],
      rows: data.rows.map((r: AnalyticsReport['rows'][number]) => ({ metric: r.metric, group: r.group,
        value: r.value, previous: r.previous, users: r.users, denominator: r.denominator,
        previousDenominator: r.previousDenominator, status: r.status, note: r.note })),
      coverage: data.coverage.map((c: AnalyticsReport['coverage'][number]) => ({ source: c.source, from: c.from,
        through: c.through, retentionDays: c.retentionDays, status: c.status, note: c.note })),
    };
  }
  return {
    async record(events, expectedUserId) {
      if (!UUID.test(expectedUserId)) invalid('expectedUserId');
      if (await requireUserId(client) !== expectedUserId) throw new ApiError('unauthorized', 'Account changed during measurement delivery');
      const { data, error } = await client.rpc('record_usage_events', { p_events: validateUsageEvents(events), p_expected_user_id: expectedUserId });
      if (error) throw optionalRpcError(error, 'record_usage_events', 'Usage sharing');
      if (!data || !Array.isArray(data.acceptedIds) || typeof data.receivedAt !== 'string') throw new ApiError('unknown','Usage receipt is unavailable');
      return { acceptedIds: data.acceptedIds, receivedAt: data.receivedAt };
    },
    async canRead() {
      await requireUserId(client);
      const { data, error } = await client.rpc('can_read_founder_analytics');
      if (isMissingRpc(error, 'can_read_founder_analytics')) return false;
      if (error) throw optionalRpcError(error, 'can_read_founder_analytics', 'Usage sharing');
      return data === true;
    },
    report,
    async exportCsv(filter) { return analyticsCsv(await report(filter)); },
  };
}
