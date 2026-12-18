import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ANALYTICS_DEFINITIONS, type AnalyticsReport, type UsageEvent } from '@bevi/shared';
import { analyticsCsv, createAnalyticsApi, validateAnalyticsFilter, validateUsageEvents } from '../src/analytics';

const uid = '00000000-0000-4000-8000-000000003931';
const event: UsageEvent = { schemaVersion: 1, id: '00000000-0000-4000-8000-000000393001',
  sessionId: '00000000-0000-4000-8000-000000393002', occurredAt: '2026-12-08T12:00:00Z',
  platform: 'ios', appVersion: '0.1.0', build: '13', name: 'action',
  properties: { action: 'save', ok: true, durationMs: 15, bevId: '00000000-0000-4000-8000-000000393003' } };
const filter = { from: '2026-11-01', to: '2026-11-30' };
const fixture: AnalyticsReport = { schemaVersion: 1, generatedAt: '2026-12-08T12:00:00Z',
  timezone: 'America/New_York', filter, previous: { from: '2026-10-02', to: '2026-10-31' },
  installedAt: '2026-10-01T12:00:00Z', lastReceivedAt: null, deliveryFailures: 0,
  versions: ['0.1.0'], definitions: [...ANALYTICS_DEFINITIONS],
  coverage: [{ source: 'usage', from: null, through: null, retentionDays: 210, status: 'not_instrumented', note: 'No receipts.' }],
  rows: [{ metric: 'no_result_rate', group: 'all', value: 1, users: 2, denominator: 4,
    previous: 0, previousDenominator: 2, status: 'available', note: '' }] };
function mock(data: unknown = fixture) {
  const rpc = vi.fn().mockReturnValue(Promise.resolve({ data, error: null }));
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: uid } }, error: null });
  return { rpc, getUser, api: createAnalyticsApi({ auth: { getUser }, rpc } as unknown as SupabaseClient) };
}
describe('allowlisted usage transport', () => {
  it('copies an accepted event without mutating or retaining the caller properties', () => {
    const result = validateUsageEvents([event]);
    expect(result).toEqual([event]);
    expect(result[0].properties).not.toBe(event.properties);
  });
  it.each(['query','password','caption','gps','photo','recoveryCode','userId','errorMessage'])('rejects raw %s in properties', key => {
    expect(() => validateUsageEvents([{ ...event, properties: { ...event.properties, [key]: 'private input' } } as UsageEvent]))
      .toThrow(expect.objectContaining({ code: 'validation', message: 'Invalid analytics input' }));
  });
  it.each([
    { ...event, userId: uid }, { ...event, name: 'arbitrary_text' }, { ...event, schemaVersion: 2 },
    { ...event, sessionId: 'not-a-uuid' }, { ...event, appVersion: 'my password' },
    { ...event, properties: { ...event.properties, durationMs: Infinity } },
    { ...event, properties: { ...event.properties, durationMs: -1 } },
    { ...event, properties: { ...event.properties, durationMs: 0.5 } },
    { ...event, properties: { action: 'save' } },
    { ...event, name: 'comparison_start', properties: {} },
    { ...event, name: 'foreground', properties: { action: 'save' } },
  ])('rejects malformed or misplaced fields %#', value => {
    expect(() => validateUsageEvents([value as UsageEvent])).toThrow(expect.objectContaining({ code: 'validation' }));
  });
  it('enforces batch size and accepts explicit flow identity', () => {
    expect(() => validateUsageEvents(Array(51).fill(event))).toThrow();
    expect(validateUsageEvents([{ ...event, name: 'comparison_start', flowId: event.id, properties: {} }])).toHaveLength(1);
  });
  it('sends an account guard so a token switch cannot relabel the events', async () => {
    const { api, rpc } = mock({ acceptedIds: [event.id], receivedAt: event.occurredAt });
    expect(await api.record([event], uid)).toEqual({ acceptedIds: [event.id], receivedAt: event.occurredAt });
    expect(rpc).toHaveBeenCalledWith('record_usage_events', { p_events: [event], p_expected_user_id: uid });
  });
  it('rejects the old account queue before RPC when authentication changed', async () => {
    const { api, rpc } = mock();
    await expect(api.record([event], event.id)).rejects.toMatchObject({ code: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
describe('founder reads and aggregate export', () => {
  it('uses identical validated filters and definitions for reports and exports', async () => {
    const { api, rpc } = mock({ ...fixture, events: ['secret'], rows: [{ ...fixture.rows[0], userId: uid }] });
    const result = await api.report(filter);
    expect(result.definitions).toEqual(ANALYTICS_DEFINITIONS);
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(JSON.stringify(result)).not.toContain(uid);
    expect(rpc).toHaveBeenCalledWith('get_founder_engagement', { p_filter: { ...filter, includeInternal: false, cohort: 'all' } });
    const csv = await api.exportCsv(filter);
    expect(csv).toContain('"no_result_rate","all","1","percent","2","4"');
    expect(csv).toContain('America/New_York');
    expect(csv).toContain('No receipts.');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('retains the old aggregate report and filters only when the extension is missing', async () => {
    const { api, rpc } = mock();
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'get_founder_engagement' } });
    const result = await api.report({ ...filter, platform: 'ios' });
    expect(result.rows).toEqual(fixture.rows);
    expect(rpc.mock.calls.map(c => c[0])).toEqual(['get_founder_engagement','get_founder_analytics']);
    expect(rpc.mock.calls[0][1]).toEqual(rpc.mock.calls[1][1]);
  });
  it('keeps observed repeat usage and reaction denominators in the aggregate CSV', async () => {
    const { api } = mock({ ...fixture, rows: [
      { ...fixture.rows[0], metric: 'rec_loved_rate', value: 2, users: 3, denominator: 5 },
      { ...fixture.rows[0], metric: 'repeat_log_median_ms', value: 122.5 },
    ] });
    const csv = await api.exportCsv(filter);
    expect(csv).toContain('"rec_loved_rate","all","2","percent","3","5"');
    expect(csv).toContain('"repeat_log_median_ms","all","122.5","milliseconds"');
  });
  it('never falls back on permission errors or a cancelled request', async () => {
    const { api, rpc } = mock();
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'BEVI_UNAUTHORIZED' } });
    await expect(api.report(filter)).rejects.toMatchObject({ code: 'unauthorized' });
    const stop = new AbortController();
    stop.abort();
    rpc.mockReturnValueOnce({ abortSignal: () => Promise.resolve({ data: null, error: { code: 'PGRST202' } }) });
    await expect(api.report(filter, stop.signal)).rejects.toBeDefined();
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it('reauthorizes export after a successful report and honors revocation', async () => {
    const { api, rpc } = mock();
    await api.report(filter);
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'BEVI_UNAUTHORIZED' } });
    await expect(api.exportCsv(filter)).rejects.toMatchObject({ code: 'unauthorized' });
  });
  it('requires authentication for all reads, including the visibility gate', async () => {
    const { api, rpc, getUser } = mock();
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(api.canRead()).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.report(filter)).rejects.toMatchObject({ code: 'unauthorized' });
    await expect(api.exportCsv(filter)).rejects.toMatchObject({ code: 'unauthorized' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('does not treat a tester or an unavailable gate as authorized', async () => {
    const { api } = mock(false);
    expect(await api.canRead()).toBe(false);
  });
  it('passes cancellation to the report read', async () => {
    const { api, rpc } = mock();
    const abortSignal = vi.fn().mockResolvedValue({ data: fixture, error: null });
    rpc.mockReturnValue({ abortSignal });
    const controller = new AbortController();
    await api.report(filter, controller.signal);
    expect(abortSignal).toHaveBeenCalledWith(controller.signal);
  });
  it('quotes CSV and neutralizes spreadsheet formulas without exporting raw details', () => {
    const csv = analyticsCsv({ ...fixture, rows: [{ ...fixture.rows[0], group: '=HYPERLINK("bad")', value: null, note: 'a,b\nc' }] });
    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
    expect(csv).toContain('"a,b\nc No receipts."');
    expect(csv).not.toContain('"null"');
  });
  it('preserves all segment filters in downloaded aggregates', () => {
    const csv = analyticsCsv({ ...fixture, filter: { ...filter, platform: 'ios', appVersion: '1.0.0', cohort: 'new', includeInternal: true } });
    expect(csv).toContain('"platform","app_version","account_cohort","include_internal"');
    expect(csv).toContain('"ios","1.0.0","new","true"');
    expect(analyticsCsv(fixture)).toContain('"all","all","all","false"');
  });
  it.each([
    { ...filter, from: '2026-02-30' }, { ...filter, from: '2026-12-01' },
    { from: '2026-01-01', to: '2026-04-01' }, { ...filter, platform: 'android' },
    { ...filter, includeInternal: 'true' }, { ...filter, rawQuery: 'private' },
  ])('rejects invalid filters %#', value => {
    expect(() => validateAnalyticsFilter(value as typeof filter)).toThrow(expect.objectContaining({ code: 'validation' }));
  });
});
