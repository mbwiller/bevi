import { ANALYTICS_DEFINITIONS, ApiError, type AnalyticsFilter, type AnalyticsReport, type AnalyticsRow, type Session } from '@bevi/shared';
import type { DashboardApi } from '../src/controller';
import { preset, shiftDay } from '../src/model';

export const PREVIEW_NOW = new Date('2026-12-08T17:00:00Z');
export const FOUNDER: Session = { userId: 'fixture-founder', handle: 'founder_preview' };
export const MEMBER: Session = { userId: 'fixture-member', handle: 'member_preview' };
export const SYNTHETIC_ANALYTICS_FIXTURE = 'SYNTHETIC_ANALYTICS_FIXTURE';
export function reportFixture(filter: AnalyticsFilter = { ...preset(30, PREVIEW_NOW), cohort: 'all', includeInternal: false }): AnalyticsReport {
  const items: AnalyticsRow[] = [];
  const add = (metric: string, value: number | null, users: number | null, options: Partial<AnalyticsRow> = {}) => {
    items.push({ metric, group: 'all', value, previous: value === null ? null : Math.round(value * .82), users,
      denominator: null, previousDenominator: null, status: value === null ? 'not_instrumented' : 'available', note: '', ...options });
  };
  add('accounts_current', 340, null, { previous: null, note: 'Current surviving accounts, not a historical account balance.' });
  add('new_accounts', 54, 54); add('dau', 73, 73); add('wau', 148, 148); add('mau', 218, 218);
  add('new_active', 41, 41); add('returning_active', 177, 177); add('sessions', 546, 218);
  add('actions_per_user', 1476, 218, { denominator: 218, previous: 1172, previousDenominator: 187 });
  add('signup_starts', null, null, { note: 'Pre-authentication acquisition is not collected.' });
  add('onboarding_profile', 40, 40, { denominator: 50 }); add('onboarding_picks', 34, 34, { denominator: 50 }); add('onboarding_complete', 28, 28, { denominator: 50 });
  add('voluntary_rank_7d', 11, 22, { denominator: 22, previous: 9, previousDenominator: 25, status: 'partial' });
  add('logging_three_days', 35, 148, { denominator: 148, previous: 31, previousDenominator: 135, status: 'partial' });
  add('rec_loved_rate', 14, 21, { denominator: 25, previous: 13, previousDenominator: 26, status: 'partial' });
  add('repeat_log_median_ms', 322, 15, { denominator: 42, previous: 351, previousDenominator: 34, status: 'partial' });
  add('activation_first', 37, 50, { denominator: 50, previous: 29, previousDenominator: 45 });
  add('activation_third', 24, 50, { denominator: 50, previous: 19, previousDenominator: 45 });
  add('time_to_first', 28_800, 37); add('time_to_third', 129_600, 24); add('reactivated', 12, 12);
  add('searches', 523, 160); add('no_result_rate', 38, 160, { denominator: 523, previous: 40, previousDenominator: 420 });
  add('search_opens', 392, 137); add('search_saves', 54, 40); add('search_rankings', 77, 52);
  add('barcode_matched', 43, 19); add('barcode_missed', 12, 9); add('barcode_errors', 3, 3); add('creation_after_miss', 7, 5);
  add('recommendations_served', 340, 185); add('recommendations_viewed', 960, 180);
  add('rec_view_to_save', 83, 150, { denominator: 740, previous: 65, previousDenominator: 660 });
  add('rec_view_to_rank', 62, 150, { denominator: 740, previous: 48, previousDenominator: 660 });
  for (const [group, n] of [['LOVED', 37], ['FINE', 18], ['DISLIKED', 7], ['Unknown', 6]] as const) add('rec_satisfaction', n, n, { group });
  add('rec_reversals', 7, 5, { group: 'unsaved' }); add('rec_reversals', 2, 2, { group: 'ranking_removed' });
  for (const [group, n] of [['position:1', 280], ['position:2', 260], ['position:3', 230], ['position:4', 190], ['category:coffee', 360], ['category:tea', 320], ['category:soda', 280], ['policy:personalized', 720], ['policy:explore', 240]] as const) add('recommendations_viewed', n, Math.min(n, 180), { group });
  for (const [group, n] of [['ranking_submit', 113], ['ranking_rerank', 25], ['ranking_remove', 7], ['save', 87], ['unsave', 13], ['drink_create', 18], ['list_create', 23], ['list_view', 147], ['list_share', 9], ['tasting_log', 39], ['follow', 54], ['like', 280], ['comment', 82], ['rec_hide', 34], ['rec_undo', 7], ['rec_reset', 2]] as const) add('feature_actions', n, Math.max(1, Math.round(n / 3)), { group });
  add('comparison_started', 82, 54); add('comparison_completed', 68, 47, { denominator: 82 }); add('comparison_abandoned', 9, 8, { denominator: 75, note: 'Only starts older than eight days are eligible.' });
  for (const [group, n] of [['draft_save:ranking', 20], ['draft_resume:ranking', 15], ['draft_complete:ranking', 12], ['draft_save:creation', 10]] as const) add('draft_actions', n, n - 2, { group });
  add('server_rankings', 113, 61); add('server_reranks', 25, 18);
  add('api_failures', 3, 3, { group: 'ranking_submit', denominator: 116, previous: 4, previousDenominator: 98 });
  add('api_failures', 2, 2, { group: 'ranking_submit:validation', denominator: 116, previous: 2, previousDenominator: 98 });
  add('api_failures', 1, 1, { group: 'ranking_submit:network', denominator: 116, previous: 2, previousDenominator: 98 });
  add('api_latency', 482, 61, { group: 'ranking_submit', denominator: 116 }); add('api_latency', 290, 43, { group: 'save', denominator: 87 });
  add('js_reports', 7, 3); add('js_reports', 7, 3, { group: 'ios / 1.0.0' }); add('native_crashes', null, null);
  add('delivery_dropped', 4, 2, { status: 'partial', note: 'Reported loss is a lower bound; offline devices may never report.' }); add('delivery_lag', 14, 218, { denominator: 3260 });
  let i = 0;
  for (let day = filter.from; day <= filter.to && i < 90; day = shiftDay(day, 1), i++) {
    add('daily_active', 42 + i % 7 * 4 + Math.floor(i / 3), 42 + i % 7 * 4 + Math.floor(i / 3), { group: day, previous: null });
    add('new_accounts', 1 + i % 3, 1 + i % 3, { group: day, previous: null });
    if (i % 3 === 0 && filter.cohort !== 'existing') for (const horizon of [1, 7, 30]) {
      const mature = shiftDay(day, horizon + 8) <= '2026-12-08', n = 10 + i % 9;
      add(`retention_d${horizon}`, mature ? Math.round(n * (horizon === 1 ? .7 : horizon === 7 ? .5 : .3)) : null, n,
        { group: day, denominator: mature ? n : 0, previous: null, status: mature ? 'available' : 'unavailable', note: 'Exact-day signup cohort; immature follow-up has no percentage.' });
    }
  }
  if (filter.platform || filter.appVersion) for (const item of items) {
    if (['milestones', 'rankings'].includes(ANALYTICS_DEFINITIONS.find(d => d.id === item.metric)!.source) || item.metric === 'accounts_current') {
      item.status = 'unavailable'; item.value = null; item.previous = null; item.note = 'Server history has no platform/version context.';
    }
  }
  if (filter.to === '2026-12-08') for (const item of items) { item.previous = null; item.previousDenominator = null; }
  const span = Math.round((Date.parse(filter.to) - Date.parse(filter.from)) / 86_400_000) + 1;
  return { schemaVersion: 1, timezone: 'America/New_York', filter, generatedAt: PREVIEW_NOW.toISOString(), previous: { from: shiftDay(filter.from, -span), to: shiftDay(filter.from, -1) },
    installedAt: '2026-10-01T12:00:00Z', lastReceivedAt: '2026-12-08T16:58:00Z', deliveryFailures: 0,
    definitions: [...ANALYTICS_DEFINITIONS], rows: items, versions: ['1.0.0', '1.1.0'],
    coverage: (['accounts', 'milestones', 'usage', 'rankings', 'recommendations', 'diagnostics'] as const).map(source => ({ source, from: source === 'accounts' ? null : '2026-10-01T12:00:00Z', through: PREVIEW_NOW.toISOString(),
      retentionDays: source === 'usage' ? 210 : source === 'recommendations' ? 90 : source === 'diagnostics' ? 30 : null, status: 'partial',
      note: source === 'usage' ? 'Instrumented clients only. Seven-day late arrivals and opt-outs leave gaps.' : 'Synthetic example coverage; no live source has been queried.' })) };
}

export function fixtureApi(mode = 'ready'): { api: DashboardApi; changeSession: (next: Session | null) => void } {
  let session: Session | null = mode === 'signedout' ? null : mode === 'denied' ? MEMBER : FOUNDER;
  const listeners = new Set<(s: Session | null) => void>();
  function changeSession(next: Session | null) { session = next; for (const cb of listeners) cb(next); }
  const api: DashboardApi = {
    getSession: async () => session,
    onAuthChange: cb => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    signIn: async ({ username }) => { const next = username === 'member' ? MEMBER : FOUNDER; changeSession(next); return next; },
    signOut: async () => { changeSession(null); },
    analytics: {
      record: async () => { throw new Error('Dashboard visits must never be recorded as app visits'); },
      canRead: async () => session?.userId === FOUNDER.userId,
      report: async filter => {
        if (session?.userId !== FOUNDER.userId) throw new ApiError('unauthorized', 'Denied');
        if (mode === 'error') throw new ApiError('network', 'Synthetic unavailable server');
        const report = reportFixture(filter);
        if (mode === 'empty') { report.rows = []; report.lastReceivedAt = null; report.coverage = report.coverage.map(c => ({ ...c, from: null, through: null, status: 'not_instrumented' })); }
        return report;
      },
      exportCsv: async filter => { await api.analytics!.report(filter); return `"metric","value","from","to"\r\n"synthetic_accounts","340","${filter.from}","${filter.to}"\r\n`; },
    },
  };
  return { api, changeSession };
}
