import type { ApiErrorCode } from './errors';
import type { CategoryId } from './enums';

/** #393. Client observations are not a census of every installed client. */
export const USAGE_SCHEMA_VERSION = 1 as const;
export const ANALYTICS_TIMEZONE = 'America/New_York' as const;
export const USAGE_EVENT_NAMES = [
  'foreground', 'action', 'onboarding', 'search', 'search_open', 'barcode',
  'comparison_start', 'comparison_complete', 'draft_save', 'draft_resume',
  'draft_complete', 'recommendation_context', 'delivery_health',
] as const;
export const USAGE_ACTIONS = [
  'signup_complete', 'ranking_submit', 'ranking_rerank', 'ranking_remove', 'save', 'unsave',
  'drink_create', 'list_create', 'list_view', 'list_add', 'list_remove', 'list_reorder',
  'list_share', 'list_unshare', 'tasting_log', 'follow', 'unfollow', 'like', 'unlike',
  'comment', 'comment_remove', 'rec_hide', 'rec_undo', 'rec_reset',
] as const;
export type UsageEventName = typeof USAGE_EVENT_NAMES[number];
export type UsageAction = typeof USAGE_ACTIONS[number];
export type AnalyticsPlatform = 'ios' | 'web';
export interface UsageProperties {
  action?: UsageAction;
  ok?: boolean;
  errorCode?: ApiErrorCode;
  durationMs?: number;
  resultCount?: number;
  peopleCount?: number;
  source?: 'catalog' | 'people' | 'popular' | 'scan';
  step?: 'profile' | 'picks' | 'complete';
  kind?: 'ranking' | 'creation';
  bevId?: string;
  requestId?: string;
  categoryId?: CategoryId;
  dropped?: number;
  attempts?: number;
}
/** UUID identities; caller identity is always taken from authentication by the server.
 * Only these allowlisted properties may be transmitted, never method arguments or results.
 * Events may arrive up to seven days late / five minutes ahead; first accepted ID wins. */
export interface UsageEvent {
  schemaVersion: typeof USAGE_SCHEMA_VERSION;
  id: string;
  sessionId: string;
  flowId?: string;
  occurredAt: string;
  platform: AnalyticsPlatform;
  appVersion: string;
  build: string;
  name: UsageEventName;
  properties: UsageProperties;
}
export interface UsageReceipt { acceptedIds: string[]; receivedAt: string }
export interface AnalyticsFilter {
  /** Inclusive New York calendar days; max 90 days. Today is partial and has no period comparison. */
  from: string;
  to: string;
  platform?: AnalyticsPlatform;
  appVersion?: string;
  /** Explicit roles only: admin/tester at collection or currently. Default false. */
  includeInternal?: boolean;
  cohort?: 'all' | 'new' | 'existing';
}
export type AnalyticsSection = 'overview' | 'activation' | 'retention' | 'discovery' | 'recommendations' | 'features' | 'reliability';
export type AnalyticsAvailability = 'available' | 'partial' | 'not_instrumented' | 'unavailable';
export interface AnalyticsDefinition {
  id: string;
  label: string;
  section: AnalyticsSection;
  unit: 'count' | 'percent' | 'ratio' | 'seconds' | 'milliseconds';
  definition: string;
  source: 'accounts' | 'milestones' | 'usage' | 'rankings' | 'recommendations' | 'diagnostics' | 'none';
}
export interface AnalyticsRow {
  metric: string;
  /** 'all', a date, or an aggregate category/action/version; never a person's ID. */
  group: string;
  value: number | null;
  previous: number | null;
  users: number | null;
  denominator: number | null;
  previousDenominator: number | null;
  status: AnalyticsAvailability;
  note: string;
}
export interface AnalyticsCoverage {
  source: AnalyticsDefinition['source'];
  from: string | null;
  through: string | null;
  retentionDays: number | null;
  status: AnalyticsAvailability;
  note: string;
}
export interface AnalyticsReport {
  schemaVersion: 1;
  generatedAt: string;
  timezone: typeof ANALYTICS_TIMEZONE;
  filter: AnalyticsFilter;
  previous: { from: string; to: string };
  installedAt: string;
  lastReceivedAt: string | null;
  deliveryFailures: number;
  coverage: AnalyticsCoverage[];
  rows: AnalyticsRow[];
  definitions: AnalyticsDefinition[];
  versions: string[];
}
export interface AnalyticsApi {
  /** Optional measurement, max 50 events / 64 KiB. No direct table writes.
   * expectedUserId is the queue owner's authentication guard, never the recorded identity.
   * The backend rejects a session switched to another account during delivery.
   * @throws unauthorized, validation, rate_limited. Errors must not block a product action. */
  record(events: readonly UsageEvent[], expectedUserId: string): Promise<UsageReceipt>;
  /** False for regular users/testers; signed-out callers are unauthorized. */
  canRead(): Promise<boolean>;
  /** Backend authorizes every read, regardless of client button visibility. */
  report(filter: AnalyticsFilter, signal?: AbortSignal): Promise<AnalyticsReport>;
  /** Reauthorizes with a fresh aggregate read; never exports event/user-level records. */
  exportCsv(filter: AnalyticsFilter): Promise<string>;
}

const definition = (id: string, label: string, section: AnalyticsSection, unit: AnalyticsDefinition['unit'], source: AnalyticsDefinition['source'], text: string): AnalyticsDefinition =>
  ({ id, label, section, unit, source, definition: text });
/** Each rate's value is its numerator. Null denominator means no eligible sample, not 0%. */
export const ANALYTICS_DEFINITIONS: readonly AnalyticsDefinition[] = [
  definition('voluntary_rank_7d', 'First ranking after onboarding', 'activation', 'percent', 'usage', 'Observed new accounts with a successful ranking submission strictly after completing onboarding and within seven days of completion, divided by observed finishers with full follow-up and late-arrival time. Excludes quiz submissions, re-ranks and repeat logs.'),
  definition('logging_three_days', 'Logged on three days in a week', 'retention', 'percent', 'usage', 'Observed active people with successful submissions or repeat logs on at least three separate New York dates in the seven days ending on the selected date, divided by active people in that week. Starter activity on a single day cannot qualify alone.'),
  definition('repeat_log_median_ms', 'Median repeat log save time', 'reliability', 'milliseconds', 'usage', 'Median client request duration of successful repeat logs with a recorded duration, including quick logs and edited preparations. Excludes time choosing a drink and failed attempts.'),
  definition('rec_loved_rate', 'Loved after a recommendation', 'recommendations', 'percent', 'recommendations', 'First ranking outcomes marked Loved among known reactions attributed to a mature, actually viewed recommendation within seven days. Unknown reactions are excluded. Observational and conditional on trying a drink.'),
  definition('accounts_current', 'Current accounts', 'overview', 'count', 'accounts', 'Existing accounts now, after explicit internal-role exclusions. Not a historical account balance; platform/version filters cannot describe accounts that never reported activity.'),
  definition('new_accounts', 'New accounts', 'overview', 'count', 'accounts', 'Existing accounts created in the selected New York days. Account deletion removes the account from this historical count. With release filters, only accounts observed on that release qualify.'),
  definition('dau', 'Daily active users', 'overview', 'count', 'usage', 'Distinct authenticated people with qualified foreground activity on the final selected day. Background refreshes are excluded.'),
  definition('wau', 'Weekly active users', 'overview', 'count', 'usage', 'Distinct active people in the seven days ending on the final selected day, not a sum of daily users.'),
  definition('mau', 'Monthly active users', 'overview', 'count', 'usage', 'Distinct active people in the 30 days ending on the final selected day, not a calendar-month sum.'),
  definition('daily_active', 'Active users by day', 'overview', 'count', 'usage', 'Distinct people per New York calendar day. A person on several platforms counts once.'),
  definition('new_active', 'New active users', 'overview', 'count', 'usage', 'Distinct active people whose account was created in this reporting period.'),
  definition('returning_active', 'Returning active users', 'overview', 'count', 'usage', 'Distinct active people whose account predates this reporting period.'),
  definition('sessions', 'Qualified sessions', 'overview', 'count', 'usage', 'Distinct caller/session UUID pairs with visible app activity. A session expires after 30 minutes without observed foreground activity; sessions crossing midnight count on their first day.'),
  definition('actions_per_user', 'Meaningful actions per active user', 'overview', 'ratio', 'usage', 'Successful allowlisted product actions divided by distinct qualified active users in the reporting period. Failed actions and background reads are excluded from the numerator.'),
  definition('signup_starts', 'Signup starts', 'activation', 'count', 'none', 'Pre-authentication acquisition is not collected. Authenticated signup completions and server account creation cannot establish a signup-start denominator.'),
  definition('onboarding_profile', 'Profile step completed', 'activation', 'count', 'usage', 'Distinct instrumented new accounts reporting a successful birthdate/profile onboarding step after account creation.'),
  definition('onboarding_picks', 'Category picks completed', 'activation', 'count', 'usage', 'Distinct new accounts reporting picks after the profile step. Out-of-order events are compared by occurrence time, not receipt order.'),
  definition('onboarding_complete', 'Onboarding completed', 'activation', 'count', 'usage', 'Distinct new accounts reporting onboarding completion after profile and picks. Client collection is partial until the instrumented release is deployed.'),
  definition('activation_first', 'First ranking within seven days', 'activation', 'percent', 'milestones', 'New accounts with a first distinct submitted Bev within seven elapsed days, divided by new accounts with complete server milestone history and a full seven-day follow-up. Re-ranks, backfills and repeated submissions of the same Bev do not count as another first.'),
  definition('activation_third', 'Third distinct ranking within seven days', 'activation', 'percent', 'milestones', 'New accounts reaching three distinct submitted Bevs within seven elapsed days, divided by mature new accounts with complete server milestone history. Later removals do not undo the milestone.'),
  definition('time_to_first', 'Median time to first ranking', 'activation', 'seconds', 'milestones', 'Median elapsed seconds from account creation to the first distinct ranking, among mature accounts converting within seven days. Non-converters are excluded and the sample count is shown.'),
  definition('time_to_third', 'Median time to third ranking', 'activation', 'seconds', 'milestones', 'Median elapsed seconds to the third distinct ranking among mature seven-day converters. This is conditional on conversion, not an estimate for all accounts.'),
  ...([1, 7, 30] as const).map(day => definition(`retention_d${day}`, `D${day} retention`, 'retention', 'percent', 'usage', `Exact-day retention by signup date: qualified activity on New York signup day + ${day}, divided by observed signup-cohort accounts with collection coverage and a closed observation day plus seven days for late arrivals. Immature cohorts have no percentage.`)),
  definition('reactivated', 'Reactivated users', 'retention', 'count', 'usage', 'Distinct people active in this period after at least 30 days with no observed activity, with an earlier observed visit and full gap coverage. New users are not reactivations.'),
  definition('searches', 'Catalog searches', 'discovery', 'count', 'usage', 'Completed visible first-page catalog searches, once per changed debounced query. Pagination and background refetches are excluded; no query text is collected.'),
  definition('no_result_rate', 'No-result rate', 'discovery', 'percent', 'usage', 'Completed catalog searches with zero Bev results divided by completed catalog searches. People-only searches are separate and not in this denominator.'),
  definition('search_opens', 'Search result interactions', 'discovery', 'count', 'usage', 'Open/rank/save interactions on visible catalog results, deduplicated by event ID. No raw search text or other users\' identities.'),
  definition('search_saves', 'Saves after search', 'discovery', 'count', 'usage', 'Successful saves with a preceding search interaction for the same caller and Bev within seven days. Last qualifying interaction wins; observational attribution, not causation.'),
  definition('search_rankings', 'Rankings after search', 'discovery', 'count', 'usage', 'Successful new rankings with a preceding search interaction for the same caller and Bev within seven days. Re-rankings are excluded.'),
  ...(['matched', 'missed', 'errors'] as const).map(kind => definition(`barcode_${kind}`, `Barcode ${kind}`, 'discovery', 'count', 'usage', 'Visible catalog barcode lookup outcomes, including ambiguous matches. The barcode, product text and scanned images are never recorded.')),
  definition('creation_after_miss', 'Creation after unsuccessful discovery', 'discovery', 'count', 'usage', 'Successful drink creation within one hour after the same caller\'s no-result catalog search or barcode miss. This temporal association does not prove the created Bev was the missed drink.'),
  definition('recommendations_served', 'Recommendation lists served', 'recommendations', 'count', 'recommendations', 'Distinct recorded served requests. Served requests are not impressions; releases without attached context cannot be included in platform/version slices.'),
  definition('recommendations_viewed', 'Recommendation rows viewed', 'recommendations', 'count', 'recommendations', 'Distinct request/Bev impressions: at least 50% visible for 500 ms under the existing client policy. The same Bev in a later request is a separate exposure.'),
  definition('rec_view_to_save', 'Viewed to saved', 'recommendations', 'percent', 'recommendations', 'Mature impressions receiving a save within seven days divided by mature impressions. Each outcome is assigned only to the latest actual preceding impression for that caller and Bev, not the latest served request. Exposure window plus seven-day follow-up must be complete.'),
  definition('rec_view_to_rank', 'Viewed to ranked', 'recommendations', 'percent', 'recommendations', 'Mature impressions receiving a first-ranking outcome within seven days divided by mature impressions, using the latest preceding actual impression. Observational and uncalibrated.'),
  definition('rec_satisfaction', 'Reaction after recommendation', 'recommendations', 'count', 'recommendations', 'Reaction captured immutably at the attributed ranking action, grouped as Loved/Fine/Disliked/Unknown. Historical outcomes without a reaction remain Unknown; today\'s ranking is never substituted.'),
  definition('rec_reversals', 'Recommendation outcome reversals', 'recommendations', 'count', 'recommendations', 'Observed unsaves and ranking removals attributed to a preceding actual impression within seven days, shown separately from positive outcomes.'),
  definition('feature_actions', 'Feature actions', 'features', 'count', 'usage', 'Successful allowlisted client-observed product actions grouped by feature, with distinct users. New rankings, re-rankings and removals are separate; retries of a delivered event do not add actions.'),
  definition('comparison_started', 'Comparison flows started', 'features', 'count', 'usage', 'Distinct caller/flow IDs that entered pairwise comparison. Gut checks requiring no comparisons do not count.'),
  definition('comparison_completed', 'Comparison flows completed', 'features', 'count', 'usage', 'Started comparison flows reaching placement completion after their start. This does not itself mean a ranking was saved.'),
  definition('comparison_abandoned', 'Comparison flows without completion', 'features', 'count', 'usage', 'Started flows with no completion within 24 hours, after an additional seven-day late-arrival allowance. This is inferred abandonment; unfinished immature flows are excluded.'),
  definition('draft_actions', 'Draft activity', 'features', 'count', 'usage', 'Explicit save-for-later, resume and completed resumed-draft actions, grouped by kind. Automatic keystroke persistence is not counted as a user save.'),
  definition('server_rankings', 'Server ranking submissions', 'features', 'count', 'rankings', 'Server ranking_events of kind submit; backfills are excluded. Re-submitting a removed Bev is a submission here, while activation counts distinct Bevs. Deleted accounts are removed from history.'),
  definition('server_reranks', 'Server re-rankings', 'features', 'count', 'rankings', 'Server ranking_events of kind rerank. Existing historical events do not carry platform/build context.'),
  definition('api_failures', 'Failed key actions', 'reliability', 'percent', 'usage', 'Failed allowlisted action attempts divided by settled attempts, grouped by action and error code; distinct affected users shown. No request/response bodies or error messages.'),
  definition('api_latency', 'Mean key-action latency', 'reliability', 'milliseconds', 'usage', 'Client-observed elapsed time for settled key actions, capped at 120 seconds and grouped by action. Includes network time; it is not server execution time.'),
  definition('js_reports', 'JavaScript reports', 'reliability', 'count', 'diagnostics', 'Received first-party JavaScript reports and distinct affected accounts, grouped by platform/release. Test reports excluded; retained for 30 days. This cannot establish crash-free native sessions.'),
  definition('native_crashes', 'Native crashes', 'reliability', 'count', 'none', 'Native process crashes remain in Apple\'s reports and are not ingested into this dashboard.'),
  definition('delivery_dropped', 'Reported measurement loss', 'reliability', 'count', 'usage', 'Client-reported expired, overflowed or permanently rejected queue entries. A device that never reconnects cannot report its loss; zero is not proof of perfect delivery.'),
  definition('delivery_lag', 'Mean event arrival delay', 'reliability', 'seconds', 'usage', 'Mean nonnegative time from event occurrence to first server receipt, with accepted event count. Late observations can revise a report during the seven-day allowance.'),
];
