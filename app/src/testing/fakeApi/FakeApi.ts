// FakeApi: an in-memory `BeviApi` that behaves like the real server, for the app's jest suites.
// TEST-ONLY: jest.setup.js swaps `@/api/client` for it; no production file imports src/testing/**.
// It runs @bevi/ranking for real (placement validity, respacing, stats,
// the Bayesian leaderboard, MIN_N_USER gating), so the UI sees the same scores and errors
// (`conflict`, `validation`, `age_restricted`…) it will see in production. It does no ranking
// maths of its own: predictions (`predictScore`), recommendations (`recommend`), streaks
// (`computeStreak` over `localDayKey`) and the user board (`rankPoints`, `rankUsers`) are all calls
// into @bevi/ranking over a `PredictionSnapshot` built from the fake's tables; this file only maps
// data. Starter selection is the app's job (`selectStarterSet`, per the contract), so
// `getStarterCandidates` only returns the candidates.
//
// Fixture people and passwords are in ./people.ts.

import {
  BAYES_C,
  BUCKET_ORDER,
  MIN_N_USER,
  RANKING_VERSION,
  RECOMMEND_N,
  bayesianAverage,
  categoryAffinity,
  categoryPrior,
  computeStreak,
  effectiveUserStats,
  flavorTokens,
  globalPrior,
  insertIntoBucket,
  isLeaderboardEligible,
  leaderboardOrder,
  localDayKey,
  normaliseBrand,
  populationStats,
  compareCodePoints,
  predictScore,
  rankPoints,
  rankUsers,
  recommend,
  respaceBucket,
  userStats,
  zScore,
  type BevFeatures,
  type PredictionSnapshot,
  type Stats,
  type StreakResult,
  type UserSnapshot,
} from '@bevi/ranking';
import {
  ApiError,
  ANALYTICS_DEFINITIONS,
  isDrinkOrder,
  isTasteFeedback,
  MAX_USUALS,
  MAX_HIGHLIGHT_VENUES,
  MAP_PREDICTION_MIN_CONFIDENCE,
  type MenuDrink,
  type SavedMenu,
  type VenueHighlight,
  type Usual,
  type DrinkOrder,
  type UsageEvent,
  NYC_BOUNDS,
  hoursKnown,
  openAt,
  HANDLE_PATTERN,
  MAX_CATEGORY_PICKS,
  REPORT_NOTE_MAX,
  REPORT_REASONS,
  RESERVED_HANDLES,
  type ApiErrorCode,
  type AppConfig,
  type AuthApi,
  type Bev,
  type BeviApi,
  type BevdAtVenue,
  type BevdHere,
  type BevdPin,
  type BevdScope,
  type BevLocationSummary,
  type BlockedUser,
  type BlocksApi,
  type BevOfPeriod,
  type BevPrediction,
  type BevsApi,
  type BevIcon,
  type BevLeaf,
  type BugReportResult,
  type BugReportSummary,
  type BugsApi,
  type BevSimilarity,
  type BevSummary,
  type Bucket,
  type BucketBev,
  type CategoriesApi,
  type CategoryId,
  type CategoryProgress,
  type CheckHandleResult,
  type Comment,
  type CommentsApi,
  type Comparison,
  type ExplorePost,
  type FeedApi,
  type FeedItem,
  type FollowsApi,
  type FriendScore,
  type IconStatus,
  type LeaderboardApi,
  type MediaApi,
  type MetaApi,
  type Notification,
  type NotificationKind,
  type NotificationSettings,
  type NotificationsApi,
  type Page,
  type PageParams,
  type PeriodWinner,
  type PostNotificationPerson,
  type PriceTier,
  type Profile,
  type ProfileApi,
  type ProfileRow,
  type ProfileStats,
  type RankedBev,
  type Ranking,
  type RankingsApi,
  type Recommendation,
  type RecsApi,
  type ReportContentInput,
  type ReportContentKind,
  type ReportContentResult,
  type ReportReason,
  type ReportsApi,
  type Session,
  type SignInInput,
  type SignUpInput,
  type StatsApi,
  type SuggestedProfile,
  type TasteProfileRow,
  type SubmitRankingInput,
  type SubmitRankingResult,
  type UpdateMeInput,
  type ExternalPlace,
  type LatLng,
  type Venue,
  type VenueMatch,
  type VenuePin,
  type VenuesApi,
  type WantToTryApi,
} from '@bevi/shared';

import {
  clearDb,
  clone,
  loadDb,
  saveDb,
  type FakeAsset,
  type FakeBev,
  type FakeComment,
  type FakeDb,
  type FakeFeedEvent,
  type FakeRanking,
  type FakeUser,
  type FakeBevLocation,
  type FakeVenue,
  type StorageLike,
} from './db';
import { CATALOG_CATEGORY_NODES, type CatalogCategoryNode } from './catalog';
import { catalogTaste, viewerTaste } from './taste';
import { ALCOHOLIC, CATEGORIES, buildFixtures, isAdult } from './fixtures';
import { buildEdgeMirror, type EdgeMirror } from './graph';
import { FRIEND, ME } from './people';

/**
 * Code-point string order, the tie-break every id order in the SQL uses
 * (`collate "C"`; M-22, `compareCodePoints` in @bevi/ranking). Every id these
 * comparisons see is a uuid or a snake_case slug, so plain `<` on ASCII agrees
 * with it -- this exists so the fake's ordering reads as the same rule rather
 * than as an accident of the data.
 */
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Password rule: at least this many characters (`validation`, field 'password'). */
export const FAKE_MIN_PASSWORD_LENGTH = 8;
export const NOTE_MAX = 140;
const NAME_MAX = 80;
const DISPLAY_NAME_MAX = 50;
const REPORT_REASON_MAX = 500;
const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
/** Narrower than UPLOAD_MIME_TYPES, matching the `bug-evidence` bucket (packages/api/src/bugs.ts). */
const BUG_EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const BUG_KINDS: readonly string[] = ['bug', 'fix', 'idea', 'design'];
const BUG_SEVERITIES: readonly string[] = ['blocker', 'bad', 'annoying', 'polish'];
/** The priority a new fake ticket starts with, from the severity: the fake's own choice, so suites can tell severities apart. */
const BUG_PRIORITY: Record<BugReportSummary['severity'], number> = { blocker: 1, bad: 2, annoying: 3, polish: 4 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BUG_TICKET_RE = /^[A-Z][A-Z0-9]*-\d{1,9}$/;
/** The states a ticket is ranked in (supabase/functions/bug-report/rank.ts `OPEN_STATES`). */
const BUG_OPEN_STATES: readonly BugReportSummary['state'][] = ['triage', 'todo', 'in_progress'];
const BUG_STATE_LABELS: Record<BugReportSummary['state'], string | null> = {
  triage: 'New',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  canceled: 'Canceled',
  unknown: null,
};

/**
 * The priority a rank implies, as the function computes it (rank.ts `priorityForRank`): the top
 * quarter High (2), the middle half Medium (3), the rest Low (4), measured at the middle of the
 * slot; an Urgent (1) ticket stays Urgent.
 */
function bugPriorityForRank(index: number, count: number, current: number | null): number {
  if (current === 1) return 1;
  const f = (index + 0.5) / Math.max(count, 1);
  if (f <= 0.25) return 2;
  if (f <= 0.75) return 3;
  return 4;
}

/** Default time the fake's "background removal" takes before a bev photo is 'ready'. */
const PHOTO_PROCESSING_MS = 3000;
/** How long the fake icon pipeline "takes" once an eligible Bev is created. */
const ICON_GENERATION_MS = 4000;

/** Writes that only change the session; they leave seeded fixtures "clean" (see FakeDb.dirty). */
const SESSION_ONLY_METHODS = new Set(['signIn', 'signOut']);
/**
 * The fake's `app_config` row until `controls.setAppConfig` edits it: no maintenance, and floors
 * the app is not below. `minAppVersion` is what the fake has always answered (the app's own
 * version); `minContractVersion` and the message are the server's seed (IA-2: '0.0.0', none).
 */
const DEFAULT_APP_CONFIG: AppConfig = {
  rankingPhotosEnabled: true,
  drinkOrdersEnabled: true,
  venueHighlightsEnabled: true,
  tasteFeedbackEnabled: true,
  postPhotoEditingEnabled: true,
  minAppVersion: '0.1.0',
  minContractVersion: '0.0.0',
  maintenance: false,
  maintenanceMessage: null,
};
/** `app_config`'s CHECKs on the two floors, and on the message's length. */
const APP_CONFIG_VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const MAINTENANCE_MESSAGE_MAX = 280;

export type Latency = number | readonly [min: number, max: number];

export interface FakeApiOptions {
  /** Persistence (a Web Storage-like object). Default: none, memory only. */
  storage?: StorageLike | null;
  /** Per-call latency in ms (uniform in [min, max]). Default [200, 600]. */
  latency?: Latency;
  /** Clock, for tests. */
  now?: () => Date;
  /** How long an uploaded bev photo stays 'processing'. Default 3000 ms. */
  photoProcessingMs?: number;
  /** How long a generated icon takes to appear. Default 4000; 0 makes it immediate. */
  iconGenerationMs?: number;
}

function sameOrder(a: DrinkOrder = {}, b: DrinkOrder = {}): boolean {
  return Object.keys(a).length === Object.keys(b).length &&
    (Object.keys(a) as (keyof DrinkOrder)[]).every(key => a[key] === b[key]);
}

function fail(code: ApiErrorCode, message: string, detail?: unknown): never {
  throw new ApiError(code, message, detail);
}

function invalid(field: string, message: string, reason?: string): never {
  return fail('validation', message, reason ? { field, reason } : { field });
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Mirrors `public.venue_pin_cap`: 60 pins at zoom 11 up to 300 at zoom 15, flat outside. A
 * fractional zoom is floored (packages/api floors it before the integer RPC parameter), and a
 * non-finite one is 11, which is what the RPC makes of the null packages/api sends for it.
 */
const venuePinCap = (zoom: number): number => {
  const z = Number.isFinite(zoom) ? Math.floor(zoom) : 11;
  return 60 + (Math.min(Math.max(z, 11), 15) - 11) * 60;
};

/** Metres between two positions: the haversine formula `private.distance_m` uses (20261119193000). */
const distanceMeters = (a: LatLng, b: LatLng): number => {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** `lower(unaccent(...))` with runs of whitespace collapsed, as `venues_search` normalises both sides. */
const foldPlace = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** pg_trgm's `similarity`: shared trigrams over all trigrams, each word padded with two spaces before and one after. */
const trigramSimilarity = (a: string, b: string): number => {
  const grams = (text: string): Set<string> => {
    const out = new Set<string>();
    for (const word of text.split(/[^a-z0-9]+/).filter(Boolean)) {
      const padded = `  ${word} `;
      for (let i = 0; i + 3 <= padded.length; i += 1) out.add(padded.slice(i, i + 3));
    }
    return out;
  };
  const x = grams(a);
  const y = grams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const g of x) if (y.has(g)) shared += 1;
  return shared / (x.size + y.size - shared);
};

/** `venues_search`'s third tier: a name at least this similar to the query (20261119193000). */
const PLACE_SIMILARITY_MIN = 0.35;

const BEVD_SCOPES: readonly BevdScope[] = ['mine', 'friends', 'all'];

/** An empty filter array is no filter (contract 2.10.0), as in `venues_in_view` and packages/api. */
const activeFilter = <T>(values: readonly T[] | undefined): readonly T[] | null =>
  values !== undefined && values.length > 0 ? values : null;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
// Whitespace only, punctuation kept inside a token: "a&w" is one token, "barq's" is one. Splitting on
// [^a-z0-9]+ (as this did until 20261102000200) made "a&w" the tokens "a" and "w", substrings of
// almost every name. search_bevs/find_similar_bevs split the same way (20261102000200); the SQL side
// also unaccents, which `norm` does not.
const tokens = (s: string) => norm(s).split(' ').filter(Boolean);

function paginate<T>(items: readonly T[], page: PageParams | undefined, defaultLimit: number): Page<T> {
  const limit = clamp(Math.floor(page?.limit ?? defaultLimit), 1, 100);
  let start = 0;
  if (page?.cursor) {
    const m = /^o:(\d+)$/.exec(page.cursor);
    if (!m) invalid('cursor', 'Malformed cursor');
    start = Number(m[1]);
  }
  const end = start + limit;
  return { items: items.slice(start, end), nextCursor: end < items.length ? `o:${end}` : null };
}

/** Search has a stricter, query-bound cursor than the fake's generic lists. */
function catalogPage<T>(items: readonly T[], params: Parameters<BevsApi['search']>[0]): Page<T> {
  const q = norm(params.q);
  if (q.length > 200) invalid('q', 'Search is limited to 200 characters.');
  const requested = params.limit ?? 20;
  const limit = Number.isFinite(requested) && requested > 0 ? clamp(Math.trunc(requested), 1, 50) : 20;
  const categoryId = params.categoryId ?? null;
  let offset = 0;
  if (params.cursor) {
    try {
      const c = JSON.parse(decodeURIComponent(params.cursor.slice('catalog:'.length)));
      if (!params.cursor.startsWith('catalog:') || !c || c.v !== 1 || c.q !== q || c.categoryId !== categoryId || c.limit !== limit
        || !Number.isInteger(c.offset) || c.offset < 0 || c.offset > 2_147_483_647) invalid('cursor', 'Invalid search cursor.');
      offset = c.offset;
    } catch {
      invalid('cursor', 'Invalid search cursor.');
    }
  }
  const end = offset + limit;
  return {
    items: items.slice(offset, end),
    nextCursor: end < items.length ? `catalog:${encodeURIComponent(JSON.stringify({ v: 1, q, categoryId, limit, offset: end }))}` : null,
  };
}

/** `comments.add` refuses longer bodies (contract); `get_feed` carries this many comments per post. */
const COMMENT_MAX = 280;
const FEED_INLINE_COMMENTS = 7;
/** Contract 2.12.0: how many people `FeedItem.alsoBevdBy` and `SuggestedProfile.followedBy` list (20261111000100). */
const ALSO_BEVD_MAX = 3;
const FOLLOWED_BY_MAX = 2;
/** T-31: how many actors a notification row lists (get_notifications), and its page cap. */
const NOTIFICATION_ACTORS_MAX = 2;
const NOTIFICATIONS_PAGE_MAX = 50;
/** `get_notifications` / `mark_notifications_read` take a bigint id; packages/api refuses anything else. */
const NOTIFICATION_ID_RE = /^\d{1,15}$/;

/**
 * T-31: one row of the fake's `notifications` ledger, as the triggers write it (20261126000100).
 * Ids are the ledger's own sequence, so they order rows the way the identity column does.
 */
interface FakeNotification {
  id: number;
  recipientId: string;
  actorId: string;
  kind: NotificationKind;
  feedEventId: string | null;
  commentId: string | null;
  createdAt: string;
  readAt: string | null;
  /**
   * Set on the rows `seedNotifications` deals ME, which record things that happened before the
   * fixtures begin: the follow, like or comment behind them is not in the fixture data (seeding
   * those would move follower, like and comment counts other suites assert), so the "is it still
   * there" rule is skipped for them. Blocks, the age gate and the post's own existence still apply.
   */
  fixture?: { commentBody?: string };
}

/** One displayed row: a follow or a comment alone, or every like on one post. Newest member first. */
interface FakeNotificationGroup {
  head: FakeNotification;
  members: FakeNotification[];
}

/** T-31 Release 2: `notification_settings`' defaults, what someone who never saved any gets. */
const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = { paused: false, follows: true, likes: true, comments: true, posts: false };
const NOTIFICATION_SETTING_FIELDS = ['paused', 'follows', 'likes', 'comments', 'posts'] as const;
/** `push_tokens`' check, and its per-user cap (register_push_token keeps the 10 most recently seen). */
const PUSH_TOKEN_RE = /^Expo(nent)?PushToken\[[!-~]{1,180}\]$/;
const PUSH_TOKEN_MAX = 200;
const PUSH_TOKENS_PER_USER = 10;
/** get_post_notification_people refuses a longer `q`. */
const POST_PEOPLE_QUERY_MAX = 80;

/** T-31 Release 2: one `push_outbox` row, as the two queue triggers write it (20261127000100). */
interface FakePush {
  kind: NotificationKind | 'post';
  recipientId: string;
  actorId: string;
  feedEventId: string | null;
  commentId: string | null;
}

/** What `controls.pendingPushes` answers: one push claim_push_batch would send now. */
export interface FakePendingPush {
  kind: NotificationKind | 'post';
  actorHandle: string;
  /** The post it is about; null for a follow. */
  postId: string | null;
}
/** Bev of the day / week is "strictly New York City" (get_bev_of_period, 20261018000100). */
const BEV_OF_PERIOD_ZONE = 'America/New_York';
/** D-01: below this many users Explore widens from two hops to everyone (get_explore, 20261019000300). */
const EXPLORE_GLOBAL_FALLBACK_USERS = 20;
/**
 * Explore's order: hot = (likes + 1) / (ageHours + 2)^1.5, docs/bevi-ranking-math.tex §10.4.
 * The server's one copy of the two constants is `explore_hotness()` in 20261019000300; this is the
 * fake's, kept here next to it rather than spread through the method. @bevi/ranking has no hotness
 * helper to import (nothing in the app computes it: the ordering is the server's).
 */
const exploreHotness = (likes: number, ageHours: number) => (likes + 1) / Math.pow(Math.max(ageHours, 0) + 2, 1.5);
/** get_bev_similarities' guard on how many ids one call may ask about (20261019000500). */
const SIMILARITIES_MAX_IDS = 500;
/** get_similar_bevs' default and its server-side clamp. */
const SIMILAR_DEFAULT_N = 10;
const SIMILAR_MAX_N = 50;
/** The ISO week's Monday for a `YYYY-MM-DD` day key. */
function isoWeekStart(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const codePointOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const commentSeq = (c: FakeComment) => Number(c.id.split('-')[1]);

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

interface Aggregates {
  global: Stats;
  byBev: Map<string, number[]>;
  byCategory: Map<CategoryId, number[]>;
  /** Built lazily by `snapshot()`; dropped with the aggregates on every write. */
  snapshot?: PredictionSnapshot;
}

/** One user's streak, as @bevi/ranking's computeStreak sees it, plus whether today counts. */
interface UserStreak extends StreakResult {
  aliveToday: boolean;
}

export class FakeApi implements BeviApi {
  private usageEvents = new Map<string, UsageEvent>();
  analytics: NonNullable<BeviApi['analytics']> = {
    record: (events, expectedUserId) => this.call('analytics.record', () => {
      const me = this.requireUser();
      if (me.id !== expectedUserId) fail('unauthorized', 'Account changed');
      if (events.length > 50) invalid('events', 'Too many usage events');
      for (const e of events) if (!this.usageEvents.has(`${me.id}:${e.id}`)) this.usageEvents.set(`${me.id}:${e.id}`, { ...e, properties: { ...e.properties } });
      return { acceptedIds: events.map(e => e.id), receivedAt: this.clock().toISOString() };
    }),
    canRead: () => this.call('analytics.canRead', () => { this.requireUser(); return this.bugRanker; }),
    report: (filter) => this.call('analytics.report', () => {
      this.requireUser(); if (!this.bugRanker) fail('unauthorized', 'Founder access required');
      return { schemaVersion: 1 as const, generatedAt: this.clock().toISOString(), timezone: 'America/New_York' as const,
        filter, previous: { from: filter.from, to: filter.to }, installedAt: this.clock().toISOString(), lastReceivedAt: null,
        deliveryFailures: 0, rows: [], versions: [], definitions: [...ANALYTICS_DEFINITIONS],
        coverage: [{ source: 'usage' as const, from: null, through: null, retentionDays: 210, status: 'not_instrumented' as const, note: 'Test double has no aggregate history.' }] };
    }),
    exportCsv: async (filter) => { await this.analytics.report(filter); return 'metric,group,value\r\n'; },
  };
  recovery: NonNullable<AuthApi['recovery']> = {
    createCode:password=>this.call('recovery.createCode',()=>{
      const me=this.requireUser();if(me.password!==password)fail('unauthorized','Could not verify your current password');
      // Deterministic fixture code. Security assertions exercise the real cryptographic Edge handler.
      const raw=Number(this.nextId('recovery').split('-')[1]).toString(16).padStart(64,'0');
      const code=`BEVI-${raw.match(/.{8}/g)!.join('-')}`,expiresAt=new Date(this.now().getTime()+365*24*60*60*1000).toISOString();
      (this.db.recoveryCodes??={})[me.id]={code,expiresAt,used:false};return {code,expiresAt};
    },true),
    resetPassword:input=>this.call('recovery.resetPassword',()=>{
      const user=this.db.users.find(u=>u.handle===input.username.trim().toLowerCase()),saved=user&&this.db.recoveryCodes?.[user.id];
      const normalized=(s:string)=>s.replace(/[\s-]/g,'').toLowerCase();
      if(!user||!saved||normalized(saved.code)!==normalized(input.code)||Date.parse(saved.expiresAt)<=this.now().getTime())fail('unauthorized','The username or recovery code is invalid, expired, or already used');
      if(input.newPassword.length<8||input.newPassword.length>128)invalid('password','Use a password between 8 and 128 characters');
      if(saved!.used){if(saved!.requestId===input.requestId&&saved!.newPassword===input.newPassword&&Date.parse(saved!.retryUntil??'')>this.now().getTime())return;fail('unauthorized','The username or recovery code is invalid, expired, or already used');}
      saved!.used=true;saved!.requestId=input.requestId;saved!.newPassword=input.newPassword;saved!.retryUntil=new Date(this.now().getTime()+5*60*1000).toISOString();user!.password=input.newPassword;
      this.db.sessionUserId=null;this.emit();
    },true),
  };

  private myUsuals(me: FakeUser): Usual[] {
    return (this.db.usuals ?? []).flatMap(row => {
      if (row.ownerId !== me.id) return [];
      const bevId = this.resolvedBevId(row.bevId);
      const bev = this.db.bevs.find(b => b.id === bevId);
      if (!bev || !this.visible(bev, me) || (bev.status && bev.status !== 'active' && bev.createdById !== me.id)) return [];
      return [{id: row.id, revision: row.revision, bevId, name: bev.name, brand: bev.brand,
        order: {...row.order}, score: this.rankingOf(me.id, bevId)?.score ?? null}];
    });
  }

  usuals: NonNullable<BeviApi['usuals']> = {
    list: () => this.call('usuals.list', () => {
      const me = this.requireUser();
      return this.appConfig.drinkOrdersEnabled ? this.myUsuals(me) : [];
    }),
    save: ({bevId, order, replace}) => this.call('usuals.save', () => {
      const me = this.requireUser();
      if (!this.appConfig.drinkOrdersEnabled) fail('unsupported', 'My usuals is unavailable');
      if (!isDrinkOrder(order)) invalid('order', 'Invalid drink options');
      const id = this.resolvedBevId(bevId);
      const bev = this.bev(id);
      if (!this.rankingOf(me.id, id) || !this.visible(bev, me) ||
          (bev.status && bev.status !== 'active' && bev.createdById !== me.id)) fail('not_found', 'Rank this drink first');
      const mine = this.myUsuals(me);
      const existing = mine.find(u => u.bevId === id && sameOrder(order, u.order));
      const rows = this.db.usuals ??= [];
      if (replace) {
        const prev = mine.find(u => u.id === replace.id && u.bevId === id) ?? fail('not_found', 'No such usual');
        if (existing?.id === prev.id) return prev;
        if (existing || replace.revision !== prev.revision) fail('conflict', 'Check your saved orders');
        rows.splice(rows.findIndex(row => row.id === prev.id), 1);
      } else {
        if (existing) return existing;
        if (mine.length >= MAX_USUALS) invalid('usuals', 'Your usuals are full', 'full');
      }
      rows.unshift({ id: replace?.id ?? this.nextId('usual'), ownerId: me.id, bevId: id,
        revision: (replace?.revision ?? 0) + 1, order: {...order} });
      return this.myUsuals(me)[0]!;
    }, true),
    remove: ({id, revision}) => this.call('usuals.remove', () => {
      const me = this.requireUser();
      if (!this.appConfig.drinkOrdersEnabled) fail('unsupported', 'My usuals is unavailable');
      const rows = this.db.usuals ?? [];
      const row = rows.find(r => r.id === id && r.ownerId === me.id) ?? fail('not_found', 'No such usual');
      if (row.revision !== revision) fail('conflict', 'Check the latest usual');
      rows.splice(rows.indexOf(row), 1);
    }, true),
  };

  tastings: NonNullable<BeviApi['tastings']> = {
    list:(bevId,page)=>this.call('tastings.list',()=>{const me=this.requireUser();this.requireVisible(this.bev(bevId),me);
      const rows=Object.values(this.db.tastingPosts??{}).filter(t=>t.userId===me.id&&t.record.bevId===bevId)
        .sort((a,b)=>Number(b.record.id.split('-')[1])-Number(a.record.id.split('-')[1])).map(t=>t.record);
      return paginate(rows,page,20);
    }),
    log:input=>this.call('tastings.log',()=>{
      const me=this.requireUser();const r=this.rankingOf(me.id,input.bevId)??fail('not_found','Rank this Bev once first');
      this.requireVisible(this.bev(input.bevId),me);
      const order = this.postOrder(me, input.order);
      const old = Object.values(this.db.tastingPosts ?? {}).find(t => t.userId === me.id && t.requestId === input.requestId);
      if (old) {
        if (old.record.bevId !== input.bevId || !sameOrder(old.record.order, order)) fail('conflict', 'Tasting changed');
        return old.record;
      }
      if(!input.requestId||input.requestId.length>80||(input.note?.length??0)>140||(input.photoAssetIds?.length??0)>3)invalid('note','Invalid tasting');
      const photoUrls=(input.photoAssetIds??[]).map(id=>{
        const asset=this.db.assets.find(a=>a.id===id&&a.userId===me.id&&a.kind==='bev-photo');
        if(!asset)invalid('photoAssetIds','Invalid tasting photo');return asset!.url;
      });
      const venue=input.venueId?this.toVenue(this.activeVenue(input.venueId)):null;
      const id=this.nextId('feed'),createdAt=this.nowIso();this.db.feed.push({id,type:'RANKING',actorId:me.id,bevId:input.bevId,createdAt});
      const record={id,bevId:input.bevId,kind:'occasion' as const,occurredAt:input.occurredAt??createdAt,note:input.note?.trim()||null,
        score:r.score,bucket:r.bucket,venue,photoUrls,...(order ? {order} : {}),photoAssetIds:[...(input.photoAssetIds??[])],legacySnapshot:false};
      (this.db.tastingPosts??={})[id]={userId:me.id,record,requestId:input.requestId};
      for(const s of this.postSubscriptions)if(s.targetId===me.id&&s.subscriberId!==me.id)this.pushOutbox.push({kind:'post',recipientId:s.subscriberId,actorId:me.id,feedEventId:id,commentId:null});
      return record;
    },true),
    updateNote:(id,note)=>this.call('tastings.updateNote',()=>{const me=this.requireUser(),t=this.db.tastingPosts?.[id];
      if(!t||t.userId!==me.id)fail('not_found','No such post');if(note.length>140)invalid('note','Caption is too long');t!.record.note=note.trim()||null;
    },true),
    updatePhotos:(id,input)=>this.call('tastings.updatePhotos',()=>{
      const me=this.requireUser(),t=this.db.tastingPosts?.[id];
      if(!t||t.userId!==me.id)fail('not_found','No such post');
      if(!Array.isArray(input.photoAssetIds))invalid('photoAssetIds','Choose up to three different photos');
      const photoUrls=this.rankingPhotos(me,input);
      const expected=input.expectedPhotoAssetIds;
      if(!Array.isArray(expected)||expected.length>3||expected.some(id=>typeof id!=='string'||!id)||new Set(expected).size!==expected.length)
        invalid('expectedPhotoAssetIds','Invalid expected photos');
      const current=t!.record.photoAssetIds??[];
      const same=(ids:string[])=>current.length===ids.length&&current.every((id,index)=>id===ids[index]);
      if(same(input.photoAssetIds))return;
      if(!same(expected))fail('conflict','The post photos changed');
      t!.record.photoUrls=photoUrls;t!.record.photoAssetIds=[...input.photoAssetIds];
    },true),
    remove:id=>this.call('tastings.remove',()=>{const me=this.requireUser(),t=this.db.tastingPosts?.[id];if(!t||t.userId!==me.id)fail('not_found','No such post');
      if (t!.rankingId) this.db.tasteAnswers = this.db.tasteAnswers?.filter(({ answer }) =>
        answer.kind !== 'ranking' || answer.rankingId !== t!.rankingId || answer.orderAgain === null);
      delete this.db.tastingPosts![id];this.db.feed=this.db.feed.filter(e=>e.id!==id);this.db.likes=this.db.likes?.filter(e=>e.feedEventId!==id);this.db.comments=this.db.comments?.filter(e=>e.feedEventId!==id);
      this.notificationRows=this.notificationRows.filter(n=>n.feedEventId!==id);this.pushOutbox=this.pushOutbox.filter(p=>p.feedEventId!==id);
    },true),
  };
  diagnostics: NonNullable<BeviApi['diagnostics']> = {
    record: (report) => this.call('diagnostics.record', () => {
      const me = this.requireUser();
      if (!report.id || !report.name || !report.message) throw new ApiError('validation', 'Invalid error report');
      const key = `${me.id}:${report.id}`;
      const reports = this.db.appErrorReports ?? (this.db.appErrorReports = {});
      reports[key] ??= { userId: me.id, report: { ...report } };
      this.commit();
      return report.id;
    }, true),
  };
  nutrition: NonNullable<BeviApi['nutrition']> = { lookupBarcode: async () => null, lookupProduct: async () => null };
  private db: FakeDb;
  private readonly storage: StorageLike | null;
  private readonly clock: () => Date;
  private readonly photoProcessingMs: number;
  private readonly iconGenerationMs: number;
  private latency: readonly [number, number];
  private readonly listeners = new Set<(session: Session | null) => void>();
  private failures: { code: ApiErrorCode; method?: string }[] = [];
  private agg: Aggregates | null = null;
  /** ./graph.ts's mirror, keyed on the Bev table it was built from (see `edges()`). */
  private edgeCache: { source: FakeBev[]; size: number; mirror: EdgeMirror } | null = null;
  /**
   * Whether the signed-in user is an internal reporter (`profiles.role` in ('admin','tester')).
   * Off by default, so a suite that doesn't opt in sees what an ordinary account sees. Not
   * persisted: it is a property of the account on the server, not of the fake's data.
   */
  private internalReporter = false;
  /**
   * Whether that reporter may also rank their tickets (`can_rank_bugs()`: an admin, a founder).
   * `setInternalReporter(true)` makes a founder (both true); `setTesterReporter()` a tester, who
   * reports but does not rank. Never true without `internalReporter`.
   */
  private bugRanker = false;
  /** The fake's `bug_reports` ledger, keyed by idempotency key per user, with the summary My reports shows. */
  private bugLedger = new Map<string, { userId: string; result: BugReportResult; summary: BugReportSummary }>();
  /**
   * Each user's manual order of their tickets, top first: the fake's stand-in for the board's
   * shared order. A new ticket goes to the top. Ranks count only the open ones (BUG_OPEN_STATES).
   */
  private bugOrder = new Map<string, string[]>();
  private nextTicket = 100;
  /**
   * IS-7: `user_blocks` and `content_reports`. Kept beside the bug ledger rather than in FakeDb,
   * so they are in memory only (a reload of a persisted dev db starts with none) and FakeDb's
   * schema does not move. `resetToFixtures` and account deletion clear them.
   */
  private blockRows: { blockerId: string; blockedId: string; createdAt: string }[] = [];
  private contentReports: {
    id: string;
    reporterId: string;
    kind: ReportContentKind;
    targetId: string;
    reportedUserId: string;
    reason: ReportReason;
    note: string | null;
    createdAt: string;
  }[] = [];
  private nextContentReport = 1;
  /**
   * T-31: the `notifications` ledger. In memory beside the block rows, for the same reason (FakeDb's
   * schema does not move); `resetToFixtures` re-deals ME's fixture rows, account deletion and
   * `emptyUser` drop the rows the user is on either side of, and `clearNotifications` empties it.
   */
  private notificationRows: FakeNotification[] = [];
  private nextNotification = 1;
  /**
   * T-31 Release 2: `notification_settings`, `post_notification_subscriptions`, `push_tokens` and
   * `push_outbox`, in memory beside the inbox for the same reason. Cleared by `resetToFixtures`;
   * account deletion and `emptyUser` drop the user's rows. The fake sends nothing: the queue is
   * judged on demand by `pendingPushes`, with claim_push_batch's rules.
   */
  private notificationSettingsRows = new Map<string, NotificationSettings>();
  private postSubscriptions: { subscriberId: string; targetId: string }[] = [];
  private pushTokenRows: { token: string; userId: string; seen: number }[] = [];
  private pushOutbox: FakePush[] = [];
  private pushSeq = 0;
  /**
   * IA-2: the single `app_config` row `meta.getAppConfig` answers with. Not in FakeDb and not
   * persisted: it is the backend's, written by an operator, not part of anyone's data. Suites set
   * it with `controls.setAppConfig`; `resetToFixtures` puts the default back.
   */
  private appConfig: AppConfig = { ...DEFAULT_APP_CONFIG };

  constructor(options: FakeApiOptions = {}) {
    this.storage = options.storage ?? null;
    this.clock = options.now ?? (() => new Date());
    this.photoProcessingMs = options.photoProcessingMs ?? PHOTO_PROCESSING_MS;
    this.iconGenerationMs = options.iconGenerationMs ?? ICON_GENERATION_MS;
    this.latency = FakeApi.toRange(options.latency ?? [200, 600]);
    const stored = loadDb(this.storage);
    if (stored && stored.dirty !== false) {
      this.db = stored;
    } else {
      // Untouched fixtures are rebuilt for today (timestamps are relative to now), keeping the session.
      this.db = buildFixtures(this.clock());
      const session = stored?.sessionUserId;
      if (session && this.db.users.some((u) => u.id === session)) this.db.sessionUserId = session;
    }
    this.seedNotifications();
    saveDb(this.storage, this.db);
  }

  // -------------------------------------------------------------------------
  // Test controls (not part of BeviApi; exposed through ./controls.ts)
  // -------------------------------------------------------------------------

  /** The next call (to `method`, e.g. 'rankings.submitRanking', or to any method) rejects with `code`. */
  failNext(code: ApiErrorCode, method?: string): void {
    this.failures.push({ code, method });
  }

  setLatency(latency: Latency): void {
    this.latency = FakeApi.toRange(latency);
  }

  /** Back to the seeded fixtures, signed out. */
  resetToFixtures(): void {
    this.usageEvents.clear();
    clearDb(this.storage);
    this.db = buildFixtures(this.clock());
    this.failures = [];
    this.internalReporter = false;
    this.bugRanker = false;
    this.bugLedger.clear();
    this.bugOrder.clear();
    this.nextTicket = 100;
    this.blockRows = [];
    this.contentReports = [];
    this.nextContentReport = 1;
    this.seedNotifications();
    this.clearPushState();
    this.appConfig = { ...DEFAULT_APP_CONFIG };
    this.commit();
    this.emit();
  }

  /** T-31: an empty inbox for everyone (the fixture rows included) until `resetToFixtures()`. */
  clearNotifications(): void {
    this.notificationRows = [];
  }

  /** T-31 Release 2: no settings, subscriptions, devices or queued pushes for anyone. */
  private clearPushState(): void {
    this.notificationSettingsRows.clear();
    this.postSubscriptions = [];
    this.pushTokenRows = [];
    this.pushOutbox = [];
    this.pushSeq = 0;
  }

  /**
   * T-31 Release 2, a control: the pushes claim_push_batch would send `userId` now, oldest first.
   * The same rules: nothing while paused, nothing of a kind switched off, nothing across a block
   * either way, nothing about an alcoholic Bev under 21, and nothing that is no longer true (an
   * unliked like, a deleted comment, an unfollowed follow; a post push only while the subscription
   * and the follow stand). A post push is queued for a NEW ranking only, never a re-rank. Unlike
   * the server, a user with no registered device is not skipped, so a suite can assert the
   * settings without registering one (`pushTokens` lists the devices).
   */
  pendingPushes(userId: string): FakePendingPush[] {
    const me = this.db.users.find((u) => u.id === userId);
    if (!me) return [];
    const settings = this.notificationSettingsOf(userId);
    if (settings.paused) return [];
    const on = {
      follow: settings.follows,
      like: settings.likes,
      comment: settings.comments,
      post: settings.posts,
      reply: settings.comments,
      comment_like: settings.likes,
    };
    const visible = this.visibleNotifications(me);
    return this.pushOutbox
      .filter((p) => p.recipientId === userId && on[p.kind] && !this.blockedBetween(userId, p.actorId))
      .filter((p) => {
        if (p.kind !== 'post') {
          return visible.some(
            (n) => n.kind === p.kind && n.actorId === p.actorId && n.feedEventId === p.feedEventId && n.commentId === p.commentId,
          );
        }
        const e = this.db.feed.find((x) => x.id === p.feedEventId);
        const bev = e && this.db.bevs.find((b) => b.id === e.bevId);
        return (
          !!e &&
          !!bev &&
          !!this.rankingOf(e.actorId, e.bevId) &&
          this.visible(bev, me) &&
          this.isFollowing(userId, p.actorId) &&
          this.postSubscriptions.some((s) => s.subscriberId === userId && s.targetId === p.actorId)
        );
      })
      .flatMap((p) => {
        const actor = this.db.users.find((u) => u.id === p.actorId);
        return actor ? [{ kind: p.kind, actorHandle: actor.handle, postId: p.feedEventId }] : [];
      });
  }

  /** T-31 Release 2, a control: the push tokens registered to `userId`, most recently seen first. */
  pushTokens(userId: string): string[] {
    return this.pushTokenRows
      .filter((t) => t.userId === userId)
      .sort((a, z) => z.seen - a.seen)
      .map((t) => t.token);
  }

  private notificationSettingsOf(userId: string): NotificationSettings {
    return { ...(this.notificationSettingsRows.get(userId) ?? DEFAULT_NOTIFICATION_SETTINGS) };
  }

  /** drop_post_notification_on_unfollow: a follow that goes takes its post subscription with it. */
  private dropPostSubscription(followerId: string, followeeId: string): void {
    this.postSubscriptions = this.postSubscriptions.filter((s) => !(s.subscriberId === followerId && s.targetId === followeeId));
  }

  /**
   * ME's fixture inbox, so a FakeApi-backed build opens on something to show. Dealt from ME's own
   * posts and relative to now, so it is the same rows for the same clock:
   *
   *   1  follow   friend_d                       read, over a week ago (ME follows them back)
   *   2  like     friend_d on an older post      read, over a week ago
   *   3  comment  friend_b on that older post    read, over a week ago
   *   4  follow   friend_e                       unread (ME does NOT follow them back)
   *   5  comment  friend_a on ME's second-newest post   unread
   *   6  like     friend_b on ME's newest post           unread
   *   7  like     friend_a on ME's newest post           unread
   *
   * Listed, 6 and 7 are one row ("friend_a and friend_b"), so ME's badge is 3. Rows 1-3 need a post
   * of ME's over eight days old, and 5-7 two posts; a database without them gets what it can.
   */
  private seedNotifications(): void {
    this.notificationRows = [];
    this.nextNotification = 1;
    const byHandle = (handle: string) => this.db.users.find((u) => u.handle === handle);
    const me = byHandle(ME.handle);
    const [a, b, d, e] = [byHandle(FRIEND.handle), byHandle('friend_b'), byHandle('friend_d'), byHandle('friend_e')];
    if (!me || !a || !b || !d || !e) return;

    const MINUTE = 60_000;
    const DAY = 24 * 60 * MINUTE;
    const now = this.now().getTime();
    const at = (ms: number) => new Date(ms).toISOString();
    const posts = this.db.feed
      .filter((ev) => ev.actorId === me.id && ev.type === 'RANKING' && !!this.rankingOf(me.id, ev.bevId))
      .sort((x, z) => z.createdAt.localeCompare(x.createdAt));
    const add = (row: Omit<FakeNotification, 'id' | 'recipientId'>) =>
      this.notificationRows.push({ id: this.nextNotification++, recipientId: me.id, ...row });

    const older = posts.find((p) => Date.parse(p.createdAt) < now - 8 * DAY);
    if (older) {
      const t0 = Date.parse(older.createdAt);
      const read = (ms: number) => ({ createdAt: at(ms), readAt: at(ms + DAY) });
      add({ actorId: d.id, kind: 'follow', feedEventId: null, commentId: null, ...read(t0 + 30 * MINUTE), fixture: {} });
      add({ actorId: d.id, kind: 'like', feedEventId: older.id, commentId: null, ...read(t0 + 60 * MINUTE), fixture: {} });
      add({
        actorId: b.id,
        kind: 'comment',
        feedEventId: older.id,
        commentId: 'fixture-comment-1',
        ...read(t0 + 120 * MINUTE),
        fixture: { commentBody: 'Still thinking about this one' },
      });
    }
    add({ actorId: e.id, kind: 'follow', feedEventId: null, commentId: null, createdAt: at(now - 10 * MINUTE), readAt: null, fixture: {} });
    const [newest, second] = posts;
    if (newest && second) {
      add({
        actorId: a.id,
        kind: 'comment',
        feedEventId: second.id,
        commentId: 'fixture-comment-2',
        createdAt: at(now - 6 * MINUTE),
        readAt: null,
        fixture: { commentBody: 'Need to try this' },
      });
      add({ actorId: b.id, kind: 'like', feedEventId: newest.id, commentId: null, createdAt: at(now - 4 * MINUTE), readAt: null, fixture: {} });
      add({ actorId: a.id, kind: 'like', feedEventId: newest.id, commentId: null, createdAt: at(now - 2 * MINUTE), readAt: null, fixture: {} });
    }
  }

  /**
   * First-run state for the signed-in user: no rankings, follows, Want to Try or activity, and back
   * to onboarding (no birthdate, `onboarded: false`).
   */
  emptyUser(): void {
    const me = this.sessionUser();
    if (!me) throw new Error('emptyUser: sign in first');
    this.wipeUserData(me.id);
    me.onboarded = false;
    me.birthdate = null;
    this.db.dirty = true;
    this.commit();
  }

  /**
   * Edit the fake's `app_config` row, as an operator would the real one: the fields given replace
   * the current ones, the rest stay. Refuses what the table's CHECKs refuse, so a suite cannot
   * render a config the server could never send.
   */
  setAppConfig(config: Partial<AppConfig>): void {
    const next = { ...this.appConfig, ...config };
    for (const key of ['minAppVersion', 'minContractVersion'] as const) {
      if (!APP_CONFIG_VERSION_RE.test(next[key])) throw new Error(`setAppConfig: ${key} must be x.y.z, got '${next[key]}'`);
    }
    const message = next.maintenanceMessage;
    if (message !== null && (message.length < 1 || message.length > MAINTENANCE_MESSAGE_MAX)) {
      throw new Error(`setAppConfig: maintenanceMessage must be null or 1 to ${MAINTENANCE_MESSAGE_MAX} characters`);
    }
    this.appConfig = next;
    this.agg = null;
  }

  /** Make (or stop making) the signed-in user an internal bug reporter who is a founder: they report and rank. */
  setInternalReporter(internal: boolean): void {
    this.internalReporter = internal;
    this.bugRanker = internal;
  }

  /** Make the signed-in user a tester: an internal reporter who may not rank (`profiles.role` 'tester'). */
  setTesterReporter(): void {
    this.internalReporter = true;
    this.bugRanker = false;
  }

  /**
   * Move one of the fake's tickets to a workflow state, as a founder or an agent would on the board
   * (e.g. 'in_review', so My reports offers Verified on device; or 'done', so it leaves the ranks).
   */
  setBugTicketState(ticketId: string, state: BugReportSummary['state']): void {
    const entry = [...this.bugLedger.values()].find((e) => e.summary.ticketId === ticketId);
    if (!entry) throw new Error(`setBugTicketState: no ticket ${ticketId}`);
    entry.summary = { ...entry.summary, state, stateLabel: BUG_STATE_LABELS[state], updatedAt: this.now().toISOString() };
  }

  /**
   * The user's tickets with their ranks, newest first (what `bugs.listMine` answers). For a
   * reporter who may not rank (a tester) every rank is null, as the status route answers.
   */
  private bugSummaries(userId: string): BugReportSummary[] {
    const ranks = new Map(this.bugRanker ? this.openBugOrder(userId).map((id, i) => [id, i + 1]) : []);
    return [...this.bugLedger.values()]
      .filter((entry) => entry.userId === userId)
      .map((entry) => ({ ...entry.summary, rank: ranks.get(entry.summary.ticketId) ?? null }))
      .reverse();
  }

  /** The user's open tickets in their manual order, top first. */
  private openBugOrder(userId: string): string[] {
    const open = new Set(
      [...this.bugLedger.values()]
        .filter((e) => e.userId === userId && BUG_OPEN_STATES.includes(e.summary.state))
        .map((e) => e.summary.ticketId),
    );
    return (this.bugOrder.get(userId) ?? []).filter((id) => open.has(id));
  }

  /** Sign in as any fixture user without a password. */
  signInAs(handle: string): void {
    const user = this.db.users.find((u) => u.handle === handle);
    if (!user) throw new Error(`signInAs: no fixture user @${handle}`);
    this.db.sessionUserId = user.id;
    this.commit();
    this.emit();
  }

  private static toRange(l: Latency): readonly [number, number] {
    const [min, max] = typeof l === 'number' ? [l, l] : l;
    return [Math.max(0, min), Math.max(0, min, max)];
  }

  // -------------------------------------------------------------------------
  // Plumbing
  // -------------------------------------------------------------------------

  private async call<T>(method: string, fn: () => T, write = false): Promise<T> {
    const [min, max] = this.latency;
    const ms = min + Math.random() * (max - min);
    if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
    const i = this.failures.findIndex((f) => !f.method || f.method === method);
    if (i >= 0) {
      const [f] = this.failures.splice(i, 1);
      fail(f!.code, `Fake failure on ${method} (failNext)`);
    }
    this.ensureTastingSnapshots();
    const result = fn();
    if (write) {
      if (!SESSION_ONLY_METHODS.has(method)) this.db.dirty = true;
      this.commit();
    }
    return clone(result);
  }

  private commit(): void {
    this.agg = null;
    saveDb(this.storage, this.db);
  }

  private ensureTastingSnapshots() {
    if(this.db.tastingPosts){
      for(const {userId,record} of Object.values(this.db.tastingPosts)){
        if(record.photoAssetIds)continue;
        const ids=record.photoUrls.map(url=>this.db.assets.find(a=>a.userId===userId&&a.kind==='bev-photo'&&a.url===url)?.id);
        if(ids.every((id):id is string=>id!==undefined))record.photoAssetIds=ids;
      }
      return;
    }
    this.db.tastingPosts={};
    for(const e of this.db.feed)this.snapshotTasting(e,true);
  }
  private snapshotTasting(e:FakeFeedEvent,legacySnapshot=false) {
    const r=this.rankingOf(e.actorId,e.bevId);if(!r)return;
    (this.db.tastingPosts??={})[e.id]={userId:e.actorId,record:{id:e.id,bevId:e.bevId,kind:'ranking',occurredAt:e.createdAt,
      note:r.note,score:r.score,bucket:r.bucket,venue:this.venueOf(e.actorId,e.bevId),photoUrls:[],photoAssetIds:[],legacySnapshot}};
  }

  private emit(): void {
    const session = this.currentSession();
    for (const cb of [...this.listeners]) {
      try {
        cb(clone(session));
      } catch {
        // A listener's error must not break the mutation that triggered it.
      }
    }
  }

  private now(): Date {
    return this.clock();
  }

  private nowIso(): string {
    return this.now().toISOString();
  }

  private nextId(prefix: string): string {
    this.db.seq += 1;
    return `${prefix}-${this.db.seq}`;
  }

  private sessionUser(): FakeUser | null {
    const id = this.db.sessionUserId;
    return id ? (this.db.users.find((u) => u.id === id) ?? null) : null;
  }

  private currentSession(): Session | null {
    const u = this.sessionUser();
    return u ? { userId: u.id, handle: u.handle } : null;
  }

  private requireUser(): FakeUser {
    return this.sessionUser() ?? fail('unauthorized', 'Not signed in');
  }

  private user(id: string): FakeUser {
    return this.db.users.find((u) => u.id === id) ?? fail('not_found', 'No such user');
  }

  /**
   * private.is_blocked: a block between these two people in EITHER direction. The one rule for
   * "hidden by a block"; never exposed, since it would tell a blocked person who blocked them.
   */
  private blockedBetween(a: string, b: string): boolean {
    return this.blockRows.some((x) => (x.blockerId === a && x.blockedId === b) || (x.blockerId === b && x.blockedId === a));
  }

  /** `user(id)`, but 'not_found' across a block too, as every read of a named person now says. */
  private visibleUser(id: string, viewer: FakeUser): FakeUser {
    const u = this.user(id);
    return this.blockedBetween(viewer.id, u.id) ? fail('not_found', 'No such user') : u;
  }

  private venueRows(): FakeVenue[] {
    return this.db.venues ?? [];
  }

  /** The Bevs a venue carries that this viewer may see (the age gate). */
  private venueAssortment(venueId: string, viewer: FakeUser): FakeBev[] {
    return (this.db.venueBevs ?? [])
      .filter((vb) => vb.venueId === venueId)
      .flatMap((vb) => {
        const b = this.db.bevs.find((x) => x.id === vb.bevId);
        return b && this.visible(b, viewer) ? [b] : [];
      });
  }

  private menuDrink(b: FakeBev): MenuDrink {
    return { bevId: b.id, name: b.name, brand: b.brand };
  }

  private savedMenu(venueId: string, me: FakeUser): SavedMenu {
    const active = new Set(this.venueAssortment(venueId, me).filter(b => !b.status || b.status === 'active').map(b => b.id));
    const matches = this.db.wantToTry.filter(w => w.userId === me.id && active.has(w.bevId) && !this.rankingOf(me.id,w.bevId))
      .sort((a,b)=> b.savedAt.localeCompare(a.savedAt) || compareCodePoints(a.bevId,b.bevId));
    return {savedCount: matches.length, saved: matches.slice(0,3).map(w => this.menuDrink(this.bev(w.bevId)))};
  }

  private toVenue(v: FakeVenue): Venue {
    return {
      id: v.id,
      name: v.name,
      kind: v.kind,
      placeType: v.placeType ?? 'other',
      lat: v.lat,
      lng: v.lng,
      address: v.address,
      neighborhood: v.neighborhood,
      borough: v.borough,
      hoursOsm: v.hoursOsm,
      // What the evaluator understood, not just the column, as the RPCs report
      // it: so `hoursKnown` is true exactly when `openNow` is not null.
      hoursKnown: v.hoursKnown && hoursKnown(v.hoursOsm),
      website: v.website,
    };
  }

  private locationRows(): FakeBevLocation[] {
    return (this.db.bevLocations ??= []);
  }

  /** An active venue by id, or not_found: a hidden venue and an unknown one are the same answer. */
  private activeVenue(venueId: string): FakeVenue {
    return this.venueRows().find((v) => v.id === venueId && !v.hidden) ?? fail('not_found', 'No such venue');
  }

  /** Where `userId` had `bevId`, or null: nobody said, or the venue has since been hidden. */
  private venueOf(userId: string, bevId: string): Venue | null {
    const row = this.locationRows().find((l) => l.userId === userId && l.bevId === bevId);
    const venue = row ? this.venueRows().find((v) => v.id === row.venueId && !v.hidden) : undefined;
    return venue ? this.toVenue(venue) : null;
  }

  /** `private.put_bev_location`: set, replace or (null) clear. The caller has checked the ranking exists. */
  private putLocation(userId: string, bevId: string, venueId: string | null): Venue | null {
    const venue = venueId === null ? null : this.activeVenue(venueId);
    this.db.bevLocations = this.locationRows().filter((l) => !(l.userId === userId && l.bevId === bevId));
    if (!venue) return null;
    this.db.bevLocations.push({ userId, bevId, venueId: venue.id });
    return this.toVenue(venue);
  }

  /**
   * `private.visible_bev_locations`, narrowed to a scope: the rankings with a place that `me` may
   * see, by `me` ('mine'), by the people `me` follows ('friends'), or both.
   */
  private scopedLocations(me: FakeUser, scope: BevdScope): { ranking: FakeRanking; venue: FakeVenue }[] {
    return this.locationRows().flatMap((l) => {
      const mine = l.userId === me.id;
      const inScope = mine ? scope !== 'friends' : scope !== 'mine' && this.isFollowing(me.id, l.userId);
      if (!inScope || this.blockedBetween(me.id, l.userId)) return [];
      const ranking = this.rankingOf(l.userId, l.bevId);
      const venue = this.venueRows().find((v) => v.id === l.venueId && !v.hidden);
      const bev = this.db.bevs.find((b) => b.id === l.bevId);
      return ranking && venue && bev && this.visible(bev, me) ? [{ ranking, venue }] : [];
    });
  }

  private bev(id: string): FakeBev {
    return this.db.bevs.find((b) => b.id === id) ?? fail('not_found', 'No such Bev');
  }

  private resolvedBevId(id: string): string {
    let bev = this.db.bevs.find((b) => b.id === id); let hops = 0;
    while (bev?.status === 'merged') {
      if (++hops > 8 || !bev.mergedInto) fail('not_found', 'No such Bev');
      id = bev.mergedInto!; bev = this.db.bevs.find((b) => b.id === id);
    }
    return id;
  }

  private namedListRecord(id:string, token?:string, ownerOnly=false) {
    const me=this.requireUser();const list=this.db.namedLists?.[id]??fail('not_found','No such list');
    if(this.blockedBetween(me.id,list.userId)||(ownerOnly&&list.userId!==me.id)||
      (list.userId!==me.id&&(!list.shareToken||token!==list.shareToken))) fail('not_found','No such list');
    return list;
  }
  private namedListMeta(id:string,list:NonNullable<FakeDb['namedLists']>[string]) {
    const owner=list.userId===this.requireUser().id;
    return {id,name:list.name,createdAt:list.createdAt,updatedAt:list.updatedAt,canEdit:owner,shared:!!list.shareToken,shareToken:owner?list.shareToken:null};
  }

  private canSeeAlcohol(u: FakeUser): boolean {
    return isAdult(u.birthdate, this.now());
  }

  private visible(b: FakeBev, viewer: FakeUser): boolean {
    return !ALCOHOLIC.has(b.categoryId) || this.canSeeAlcohol(viewer);
  }

  private requireVisible(b: FakeBev, viewer: FakeUser): void {
    if (!this.visible(b, viewer)) fail('age_restricted', 'Not available');
  }

  private aggregates(): Aggregates {
    if (this.agg) return this.agg;
    const byBev = new Map<string, number[]>();
    const byCategory = new Map<CategoryId, number[]>();
    const byUser = new Map<string, number[]>();
    const catOf = new Map(this.db.bevs.map((b) => [b.id, b.categoryId]));
    const push = <K>(m: Map<K, number[]>, k: K, v: number) => {
      const list = m.get(k);
      if (list) list.push(v);
      else m.set(k, [v]);
    };
    for (const r of this.db.rankings) {
      push(byBev, r.bevId, r.score);
      push(byUser, r.userId, r.score);
      const cat = catOf.get(r.bevId);
      if (cat) push(byCategory, cat, r.score);
    }
    const global = populationStats(this.db.rankings.map((r) => r.score));
    this.agg = { global, byBev, byCategory };
    return this.agg;
  }

  /**
   * The fake's tables as a @bevi/ranking `PredictionSnapshot` (§9): every Bev's features, every
   * user's stats (via `userStats`), the global stats and the whole rankings table. Pure data
   * mapping; z-scores and everything else are computed inside @bevi/ranking.
   */
  private snapshot(): PredictionSnapshot {
    const agg = this.aggregates();
    const me = this.requireUser();
    const now = this.nowIso();
    if (agg.snapshot?.viewer?.id === me.id && localDayKey(agg.snapshot.generatedAt, me.timezone) === localDayKey(now, me.timezone)) return agg.snapshot;
    const visible = new Set<string>();
    const catOf = new Map(this.db.bevs.map((b) => [b.id, b.categoryId]));
    const bevs: Record<string, BevFeatures> = {};
    for (const b of this.db.bevs) {
      if (!this.visible(b, me) || (b.status && b.status !== 'active')) continue;
      visible.add(b.id);
      const s = populationStats(agg.byBev.get(b.id) ?? []);
      bevs[b.id] = {
        ...(this.appConfig.tasteFeedbackEnabled ? catalogTaste(b) : {}),
        id: b.id,
        categoryId: b.categoryId,
        brandKey: normaliseBrand(b.brand),
        flavorTokens: flavorTokens(b.name, b.flavor),
        priceTier: b.priceTier,
        ratingCount: s.n,
        mean: s.mean,
        stddev: s.stddev,
        isAlcoholic: ALCOHOLIC.has(b.categoryId),
      };
    }
    const users: Record<string, UserSnapshot> = {};
    for (const u of this.db.users) {
      const stats = userStats(
        this.db.rankings
          .filter((r) => r.userId === u.id && catOf.has(r.bevId))
          .map((r) => ({ bevId: r.bevId, categoryId: catOf.get(r.bevId)!, score: r.score })),
      );
      users[u.id] = { id: u.id, stats: stats.overall, categoryStats: stats.byCategory, canSeeAlcohol: this.canSeeAlcohol(u) };
    }
    const byCategoryMean: Record<string, number> = {};
    for (const [c, scores] of agg.byCategory) byCategoryMean[c] = populationStats(scores).mean;
    agg.snapshot = {
      version: RANKING_VERSION,
      generatedAt: now,
      viewer: {
        id: me.id, picks: this.db.categoryPicks?.[me.id] ?? [],
        taste: this.appConfig.tasteFeedbackEnabled ? viewerTaste(this.db, me, now, visible) : undefined,
      },
      global: { mean: agg.global.mean, stddev: agg.global.stddev, byCategoryMean },
      bevs,
      users,
      rankings: this.db.rankings.filter((r) => visible.has(r.bevId)).map((r) => ({ userId: r.userId, bevId: r.bevId, score: r.score })),
    };
    return agg.snapshot;
  }

  /**
   * The fake's `bev_edges` mirror (./graph.ts), built with `edgeWeight`/`topEdges` from
   * @bevi/ranking over the catalog.
   *
   * Cached outside `this.agg`, which every write drops: the mirror depends only on the Bev rows
   * (category, brand, flavour tokens, price tier, flavour profile) and not on the rankings table,
   * exactly as the real `bev_edges` only changes when a Bev or a flavour profile does. So it is
   * rebuilt when a Bev is added or the fixtures are reset, and not when someone ranks something.
   */
  private edges(): EdgeMirror {
    if (this.edgeCache && this.edgeCache.source === this.db.bevs && this.edgeCache.size === this.db.bevs.length) {
      return this.edgeCache.mirror;
    }
    const mirror = buildEdgeMirror(this.db.bevs, ALCOHOLIC);
    this.edgeCache = { source: this.db.bevs, size: this.db.bevs.length, mirror };
    return mirror;
  }

  /**
   * @bevi/ranking's computeStreak over the local days (profile timezone, `localDayKey`) on which
   * the user ranked: each ranking's createdAt plus every RANKING feed event (written on submit and
   * re-rank, kept on removal) and every submission made before onboarding (which posts no feed
   * event), so re-ranks count and removals don't break a streak (§8.14).
   */
  private streakOf(u: FakeUser): UserStreak {
    const stamps = [
      ...this.db.rankings.filter((r) => r.userId === u.id).map((r) => r.createdAt),
      ...this.db.feed.filter((e) => e.actorId === u.id && e.type === 'RANKING' && this.db.tastingPosts?.[e.id]?.record.kind!=='occasion').map((e) => e.createdAt),
      ...(this.db.unpostedRankings ?? []).filter((e) => e.userId === u.id).map((e) => e.createdAt),
    ];
    const keys = [...new Set(stamps.map((at) => localDayKey(at, u.timezone)))];
    const todayKey = localDayKey(this.nowIso(), u.timezone);
    const streak = computeStreak(keys, todayKey);
    return { ...streak, aliveToday: streak.lastKey === todayKey };
  }

  /** Bevs `u` added that at least one other user has ranked (§8.13 `bevsCreated`). */
  private bevsCreatedBy(u: FakeUser): number {
    const mine = new Set(this.db.bevs.filter((b) => b.createdById === u.id).map((b) => b.id));
    return new Set(this.db.rankings.filter((r) => r.userId !== u.id && mine.has(r.bevId)).map((r) => r.bevId)).size;
  }

  // -------------------------------------------------------------------------
  // Mappers
  // -------------------------------------------------------------------------

  private toProfile(u: FakeUser, viewer: FakeUser | null): Profile {
    const self = viewer?.id === u.id;
    return {
      id: u.id,
      handle: u.handle,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      timezone: u.timezone,
      createdAt: u.createdAt,
      birthdate: self ? u.birthdate : null,
      canSeeAlcohol: this.canSeeAlcohol(u),
      onboarded: u.onboarded,
    };
  }

  private isFollowing(followerId: string, followeeId: string): boolean {
    return this.db.follows.some((f) => f.followerId === followerId && f.followeeId === followeeId);
  }

  private toRow(u: FakeUser, viewer: FakeUser): ProfileRow {
    return { ...this.toProfile(u, viewer), isFollowing: u.id !== viewer.id && this.isFollowing(viewer.id, u.id) };
  }

  private assetUrlAndStatus(assetId: string | null): { url: string | null; status: 'processing' | 'ready' } {
    const a = assetId ? this.db.assets.find((x) => x.id === assetId) : undefined;
    if (!a) return { url: null, status: 'ready' };
    return { url: a.url, status: this.now().getTime() >= Date.parse(a.readyAt) ? 'ready' : 'processing' };
  }

  /**
   * A Bev's generated-icon state, derived the way `assetUrlAndStatus` derives a
   * photo's: from the clock, so no timer has to run.
   *
   * `iconReadyAt === null` is the load-bearing case -- the Bev was never
   * eligible, so the answer is 'none' and the caller stops polling. An
   * override set by `controls.setIconStatus` wins, which is how a suite renders
   * 'processing' or 'failed'.
   */
  private iconFor(b: FakeBev): { url: string | null; status: IconStatus } {
    const status: IconStatus =
      b.iconStatusOverride ??
      (b.iconReadyAt === null ? 'none' : this.now().getTime() >= Date.parse(b.iconReadyAt) ? 'completed' : 'pending');
    return { url: status === 'completed' ? `https://fake.bevi.test/bev-icons/${b.id}/icon-1024.png` : null, status };
  }

  /**
   * The authored catalogue icon `bev` may borrow, as `get_bev_icons` picks it:
   * the best match in its own category that is ACTUALLY PUBLISHED.
   *
   * Always null here, and that is the honest answer rather than a gap. The
   * real one joins `public.bev_icons`, which holds the published catalogue
   * art; this fake has no published icons at all -- `iconUrl` is null for
   * every Bev it serves, for the same reason. So there is nothing to borrow
   * and screens fall through to the category art, which is exactly what they
   * do against a database whose catalogue has not been published yet.
   *
   * To exercise the borrow path in a screen test, give the fake a few pretend
   * published icons and return one here; the ranking to copy is in the
   * migration's lateral join.
   */
  private fallbackIconUrlFor(_bev: FakeBev, _viewer: FakeUser): string | null {
    return null;
  }

  private bayes(bevId: string): number | null {
    const { global, byBev } = this.aggregates();
    const scores = byBev.get(bevId) ?? [];
    if (!isLeaderboardEligible(scores.length)) return null;
    const s = populationStats(scores);
    return round2(bayesianAverage(s.mean, s.n, { m: globalPrior(global), C: BAYES_C }));
  }

  private toSummary(b: FakeBev): BevSummary {
    const photo = this.assetUrlAndStatus(b.photoAssetId);
    // What `generatedIcons.ts` does to every summary the real API returns: a
    // COMPLETED generated icon takes the icon slot, and carries the band the
    // caller letters across it. Pending, failed and 'none' leave it empty, so
    // the Bev goes on showing its creator's photograph until the icon exists.
    const icon = this.iconFor(b);
    return {
      id: b.id,
      name: b.name,
      brand: b.brand,
      flavor: b.flavor,
      categoryId: b.categoryId,
      photoUrl: photo.url,
      // The fake catalog has no AUTHORED icon rows (see `fallbackIconUrlFor`),
      // so this is the generated icon or nothing, and bevImageProps falls back
      // to the photograph and then the category art.
      iconUrl: icon.url,
      iconLabelBand: icon.url ? { x: 0.33, y: 0.29, width: 0.34, height: 0.25, dark: true } : null,
      photoStatus: photo.status,
      priceTier: b.priceTier,
      priceEstimated: b.priceEstimated,
      ratingCount: this.aggregates().byBev.get(b.id)?.length ?? 0,
      bayesScore: this.bayes(b.id),
    };
  }

  private bucketIds(userId: string, bucket: Bucket): string[] {
    return this.db.rankings
      .filter((r) => r.userId === userId && r.bucket === bucket)
      .sort((a, z) => a.position - z.position)
      .map((r) => r.bevId);
  }

  private rankingOf(userId: string, bevId: string): FakeRanking | undefined {
    return this.db.rankings.find((r) => r.userId === userId && r.bevId === bevId);
  }

  private toRanking(r: FakeRanking): Ranking {
    const { id, userId, bevId, bucket, position, score, note, createdAt, updatedAt } = r;
    return { id, userId, bevId, bucket, position, score, note, createdAt, updatedAt };
  }

  private toRanked(r: FakeRanking): RankedBev {
    return { ...this.toRanking(r), bev: this.toSummary(this.bev(r.bevId)), venue: this.venueOf(r.userId, r.bevId) };
  }

  /** Positions and scores for a whole bucket via @bevi/ranking's respaceBucket. */
  private writeBucket(userId: string, bucket: Bucket, orderedBevIds: readonly string[]): void {
    for (const r of respaceBucket(orderedBevIds, bucket)) {
      const row = this.rankingOf(userId, r.bevId)!;
      row.bucket = bucket;
      row.position = r.position;
      row.score = r.score;
    }
  }

  private toBev(b: FakeBev, viewer: FakeUser): Bev {
    const scores = this.aggregates().byBev.get(b.id) ?? [];
    const s = scores.length ? populationStats(scores) : null;
    const mine = this.rankingOf(viewer.id, b.id);
    const label = this.assetUrlAndStatus(b.labelAssetId);
    const creator = b.createdById ? this.db.users.find((u) => u.id === b.createdById) : undefined;
    const followed = new Set(this.db.follows.filter((f) => f.followerId === viewer.id).map((f) => f.followeeId));
    return {
      ...this.toSummary(b),
      status: 'active',
      nutritionLabelUrl: label.url,
      nutrition: b.nutrition ? { ...b.nutrition } : null,
      avgScore: s ? round2(s.mean) : null,
      scoreStddev: s ? round2(s.stddev) : null,
      createdBy: creator ? { id: creator.id, handle: creator.handle } : null,
      createdAt: b.createdAt,
      myRanking: mine
        ? {
            bucket: mine.bucket,
            position: mine.position,
            bucketSize: this.bucketIds(viewer.id, mine.bucket).length,
            score: mine.score,
            note: mine.note,
          }
        : null,
      prediction: this.predictionFor(b, viewer, !!mine),
      inWantToTry: this.db.wantToTry.some((w) => w.userId === viewer.id && w.bevId === b.id),
      friends: this.db.rankings
        .filter((r) => r.bevId === b.id && followed.has(r.userId))
        .map((r) => ({ profile: this.toProfile(this.user(r.userId), viewer), score: r.score, bucket: r.bucket })),
      isStarter: b.isStarter,
      // The fake catalog carries no flavour profiles; null is the contract's "not labelled yet".
      flavorProfile: null,
    };
  }

  /**
   * `Bev.prediction`: null when the viewer has ranked the Bev or has fewer than MIN_N_USER
   * rankings (contract), else @bevi/ranking's predictScore over the snapshot.
   */
  private predictionFor(b: FakeBev, viewer: FakeUser, rankedByViewer: boolean): BevPrediction | null {
    if (rankedByViewer) return null;
    if (this.db.rankings.filter((r) => r.userId === viewer.id).length < MIN_N_USER) return null;
    const snapshot = this.snapshot();
    if (!snapshot.bevs[b.id]) return null;
    const p = predictScore(snapshot, viewer.id, b.id);
    return {
      score: round2(p.score), confidence: p.confidence, generatedAt: this.nowIso(), rankingVersion: RANKING_VERSION,
      ...(p.suggestedOrder ? { suggestedOrder: p.suggestedOrder } : {}),
      ...(p.sweetnessMatch ? { sweetnessMatch: p.sweetnessMatch } : {}),
    };
  }

  // -------------------------------------------------------------------------
  // Stats
  // -------------------------------------------------------------------------

  /**
   * "Rank on Bevi": @bevi/ranking's rankUsers (which drops Unranked users) in display order.
   * Given a subset of the users, the same board among just them: the same points and the same
   * order, with the ranks counted within the subset (`leaderboard.friends`).
   */
  private userBoard(users: readonly FakeUser[] = this.db.users) {
    const inputs = users.map((u) => ({
      u,
      streak: this.streakOf(u),
      bevsRanked: this.db.rankings.filter((r) => r.userId === u.id).length,
      bevsCreated: this.bevsCreatedBy(u),
    }));
    const byId = new Map(inputs.map((x) => [x.u.id, x]));
    return rankUsers(
      inputs.map((x) => ({
        userId: x.u.id,
        bevsRanked: x.bevsRanked,
        currentStreak: x.streak.current,
        bevsCreated: x.bevsCreated,
        createdAt: x.u.createdAt,
      })),
    ).map((r) => ({ ...byId.get(r.userId)!, points: r.points, rank: r.rank }));
  }

  private statsFor(u: FakeUser): ProfileStats {
    const bevsRanked = this.db.rankings.filter((r) => r.userId === u.id).length;
    const streak = this.streakOf(u);
    const board = this.userBoard().find((r) => r.u.id === u.id);
    return {
      followers: this.db.follows.filter((f) => f.followeeId === u.id).length,
      following: this.db.follows.filter((f) => f.followerId === u.id).length,
      bevdCount: bevsRanked,
      wantToTryCount: this.db.wantToTry.filter((w) => w.userId === u.id).length,
      rankOnBevi: board ? board.rank : null,
      rankPoints: rankPoints({ bevsRanked, currentStreak: streak.current, bevsCreated: this.bevsCreatedBy(u) }),
      currentStreak: streak.current,
      longestStreak: streak.longest,
      streakAliveToday: streak.aliveToday,
    };
  }

  private wipeUserData(userId: string): void {
    const db = this.db;
    db.tasteAnswers = db.tasteAnswers?.filter((a) => a.ownerId !== userId);
    if (db.hiddenRecommendations) delete db.hiddenRecommendations[userId];
    db.rankings = db.rankings.filter((r) => r.userId !== userId);
    db.bevLocations = (db.bevLocations ?? []).filter((l) => l.userId !== userId);
    db.comparisons = db.comparisons.filter((c) => c.userId !== userId);
    db.follows = db.follows.filter((f) => f.followerId !== userId && f.followeeId !== userId);
    this.blockRows = this.blockRows.filter((b) => b.blockerId !== userId && b.blockedId !== userId);
    // notifications: both people cascade from profiles.
    this.notificationRows = this.notificationRows.filter((n) => n.recipientId !== userId && n.actorId !== userId);
    // T-31 Release 2: settings, subscriptions either way, devices and queued pushes cascade too.
    this.notificationSettingsRows.delete(userId);
    this.postSubscriptions = this.postSubscriptions.filter((s) => s.subscriberId !== userId && s.targetId !== userId);
    this.pushTokenRows = this.pushTokenRows.filter((t) => t.userId !== userId);
    this.pushOutbox = this.pushOutbox.filter((p) => p.recipientId !== userId && p.actorId !== userId);
    db.wantToTry = db.wantToTry
      .filter((w) => w.userId !== userId)
      .map((w) => (w.viaUserId === userId ? { ...w, viaUserId: null } : w));
    db.feed = db.feed.filter((e) => e.actorId !== userId);
    if (db.usuals) db.usuals = db.usuals.filter(row => row.ownerId !== userId);
    for(const [id,t] of Object.entries(db.tastingPosts??{}))if(t.userId===userId)delete db.tastingPosts![id];
    db.unpostedRankings = (db.unpostedRankings ?? []).filter((e) => e.userId !== userId);
    const events = new Set(db.feed.map((e) => e.id));
    db.likes = (db.likes ?? []).filter((l) => l.userId !== userId && events.has(l.feedEventId));
    db.comments = (db.comments ?? []).filter((c) => c.userId !== userId && events.has(c.feedEventId));
    const comments = new Set(db.comments.map((c) => c.id));
    db.comments = db.comments.filter((c) => !c.parentId || comments.has(c.parentId));
    for (const c of db.comments) if (c.replyToUserId === userId) delete c.replyToUserId;
    db.commentLikes = (db.commentLikes ?? []).filter((l) => l.userId !== userId && comments.has(l.commentId));
    // user_category_picks cascades from profiles; and a first-run user (emptyUser) has none yet.
    if (db.categoryPicks) delete db.categoryPicks[userId];
  }

  /** The feed event `id` if `viewer` can see it (own or a followee's post, Bev age-visible), else not_found. */
  private visibleFeedEvent(id: string, viewer: FakeUser): FakeFeedEvent {
    const e = this.db.feed.find((x) => x.id === id);
    const bev = e && this.db.bevs.find((b) => b.id === e.bevId);
    const sees =
      !!e &&
      !!bev &&
      (e.actorId === viewer.id || this.db.follows.some((f) => f.followerId === viewer.id && f.followeeId === e.actorId)) &&
      !this.blockedBetween(viewer.id, e.actorId) &&
      this.visible(bev, viewer);
    return sees ? e! : fail('not_found', 'No such post');
  }

  /**
   * A post's comments that aren't deleted, oldest first. With a viewer, also without the
   * comments of anyone on the other side of a block from them (post_comments_select, IS-7).
   */
  private liveComments(eventId: string, viewer?: FakeUser): FakeComment[] {
    return (this.db.comments ?? [])
      .filter((c) => c.feedEventId === eventId && !c.deleted && !(viewer && this.blockedBetween(viewer.id, c.userId)))
      .sort((a, z) => commentSeq(a) - commentSeq(z));
  }

  private toComment(c: FakeComment, viewer: FakeUser): Comment {
    const likes = (this.db.commentLikes ?? []).filter((l) => l.commentId === c.id);
    const replyTo = c.replyToUserId ? this.db.users.find((u) => u.id === c.replyToUserId) : undefined;
    return {
      id: c.id,
      author: this.toProfile(this.user(c.userId), viewer),
      body: c.body,
      createdAt: c.createdAt,
      parentId: c.parentId ?? null,
      replyTo: replyTo ? { id: replyTo.id, handle: replyTo.handle } : null,
      likeCount: likes.length,
      likedByMe: likes.some((l) => l.userId === viewer.id),
      replyCount: c.parentId ? 0 : this.liveComments(c.feedEventId, viewer).filter((r) => r.parentId === c.id).length,
    };
  }

  /**
   * private.visible_comment: a live comment, on a post the viewer can see, by nobody on the other
   * side of a block; else not_found.
   */
  private visibleComment(id: string, viewer: FakeUser): FakeComment {
    const c = (this.db.comments ?? []).find((x) => x.id === id && !x.deleted);
    if (!c || this.blockedBetween(viewer.id, c.userId)) fail('not_found', 'No such comment');
    this.visibleFeedEvent(c.feedEventId, viewer);
    return c;
  }

  /** A comment body as add_comment and add_reply take it: btrim(E' \t\n\r'), then 1–280 code points. */
  private commentBody(body: string): string {
    const text = (body ?? '').replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '');
    const length = Array.from(text).length;
    if (length < 1 || length > COMMENT_MAX) invalid('body', `A comment is 1 to ${COMMENT_MAX} characters`);
    return text;
  }

  /**
   * The notify_on_* triggers (T-31): one row per thing that happened, never about yourself, and
   * never a second one for the same follow (per pair), like (per pair and post) or comment.
   */
  private notify(recipientId: string, actorId: string, kind: NotificationKind, feedEventId: string | null, commentId: string | null): void {
    if (recipientId === actorId) return;
    const exists = this.notificationRows.some(
      (n) =>
        n.kind === kind &&
        (kind === 'comment' || kind === 'reply'
          ? n.commentId === commentId
          : kind === 'comment_like'
            ? n.recipientId === recipientId && n.actorId === actorId && n.commentId === commentId
            : n.recipientId === recipientId && n.actorId === actorId && (kind === 'follow' || n.feedEventId === feedEventId)),
    );
    if (exists) return;
    this.notificationRows.push({
      id: this.nextNotification++,
      recipientId,
      actorId,
      kind,
      feedEventId,
      commentId,
      createdAt: this.nowIso(),
      readAt: null,
    });
    // enqueue_push_on_notification (T-31 Release 2): a NEW inbox row is a push to queue.
    this.pushOutbox.push({ kind, recipientId, actorId, feedEventId, commentId });
  }

  /**
   * visible_notifications: `me`'s rows that are still true. No block either way; the follow, the
   * like or the (undeleted) comment still there (skipped for fixture rows, see FakeNotification);
   * and for a post, the post still there with its ranking and its Bev within the age gate.
   */
  private visibleNotifications(me: FakeUser): FakeNotification[] {
    return this.notificationRows.filter((n) => {
      if (n.recipientId !== me.id || this.blockedBetween(me.id, n.actorId)) return false;
      if (!this.db.users.some((u) => u.id === n.actorId)) return false;
      if (n.kind === 'follow') return !!n.fixture || this.isFollowing(n.actorId, me.id);
      const e = this.db.feed.find((x) => x.id === n.feedEventId);
      // A removed ranking's post is gone (on the server its feed event, and these with it, cascade).
      if (!e || !this.rankingOf(e.actorId, e.bevId) && !this.db.tastingPosts?.[e.id]) return false;
      const bev = this.db.bevs.find((x) => x.id === e.bevId);
      if (!bev || !this.visible(bev, me)) return false;
      if (n.fixture) return true;
      if (n.kind === 'like') return (this.db.likes ?? []).some((l) => l.userId === n.actorId && l.feedEventId === n.feedEventId);
      const live = (this.db.comments ?? []).some((c) => c.id === n.commentId && !c.deleted);
      if (n.kind === 'comment_like') return live && (this.db.commentLikes ?? []).some((l) => l.userId === n.actorId && l.commentId === n.commentId);
      return live;
    });
  }

  /** get_notifications' rows before paging: likes on one post grouped, newest row first. */
  private notificationGroups(me: FakeUser): FakeNotificationGroup[] {
    const groups = new Map<string, FakeNotification[]>();
    // Newest first, so each group's first member is its head and the map's order is the rows'.
    for (const n of this.visibleNotifications(me).sort((x, z) => z.id - x.id)) {
      const key =
        n.kind === 'like' ? `like:${n.feedEventId}` : n.kind === 'comment_like' ? `comment_like:${n.commentId}` : `${n.kind}:${n.id}`;
      const members = groups.get(key);
      if (members) members.push(n);
      else groups.set(key, [n]);
    }
    return [...groups.values()].map((members) => ({ head: members[0]!, members }));
  }

  private toNotification({ head, members }: FakeNotificationGroup, me: FakeUser): Notification {
    const event = head.feedEventId ? this.db.feed.find((x) => x.id === head.feedEventId) : undefined;
    const bev = event ? this.db.bevs.find((x) => x.id === event.bevId) : undefined;
    const body =
      head.kind === 'comment' || head.kind === 'reply' || head.kind === 'comment_like'
        ? (head.fixture?.commentBody ?? (this.db.comments ?? []).find((c) => c.id === head.commentId)?.body ?? '')
        : null;
    return {
      id: String(head.id),
      kind: head.kind,
      createdAt: head.createdAt,
      unread: members.some((m) => m.readAt === null),
      actors: members.slice(0, NOTIFICATION_ACTORS_MAX).map((m) => this.toRow(this.user(m.actorId), me)),
      actorCount: new Set(members.map((m) => m.actorId)).size,
      postId: head.feedEventId,
      bev: bev ? this.toSummary(bev) : null,
      comment: body !== null && head.commentId ? { id: head.commentId, body } : null,
    };
  }

  // -------------------------------------------------------------------------
  // Auth
  // -------------------------------------------------------------------------

  signUp: AuthApi['signUp'] = (input: SignUpInput) =>
    this.call(
      'signUp',
      () => {
        const username = input.username ?? '';
        if (!HANDLE_PATTERN.test(username)) {
          invalid('username', 'Use 3–20 lowercase letters, numbers or _', 'invalid');
        }
        if (RESERVED_HANDLES.includes(username)) invalid('username', 'That username is reserved', 'reserved');
        if ((input.password ?? '').length < FAKE_MIN_PASSWORD_LENGTH) {
          invalid('password', `Use at least ${FAKE_MIN_PASSWORD_LENGTH} characters`, 'weak');
        }
        if (this.db.users.some((u) => u.handle === username)) fail('conflict', 'That username is taken');
        const user: FakeUser = {
          id: this.nextId('user'),
          handle: username,
          password: input.password,
          displayName: username,
          avatarUrl: null,
          timezone: 'UTC',
          createdAt: this.nowIso(),
          birthdate: null,
          onboarded: false,
        };
        this.db.users.push(user);
        this.db.sessionUserId = user.id;
        this.commit();
        this.emit();
        return { userId: user.id, handle: user.handle };
      },
      true,
    );

  signIn: AuthApi['signIn'] = (input: SignInInput) =>
    this.call(
      'signIn',
      () => {
        const username = norm(input.username);
        const user = this.db.users.find((u) => u.handle === username);
        if (!user || user.password !== input.password) fail('unauthorized', 'Wrong username or password');
        this.db.sessionUserId = user.id;
        this.commit();
        this.emit();
        return { userId: user.id, handle: user.handle };
      },
      true,
    );

  getSession: AuthApi['getSession'] = () => this.call('getSession', () => this.currentSession());

  onAuthChange: AuthApi['onAuthChange'] = (cb) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  /** Idempotent: signing out while signed out resolves. */
  signOut: AuthApi['signOut'] = () =>
    this.call(
      'signOut',
      () => {
        const was = this.db.sessionUserId;
        this.db.sessionUserId = null;
        this.commit();
        if (was) this.emit();
      },
      true,
    );

  deleteAccount: AuthApi['deleteAccount'] = () =>
    this.call(
      'deleteAccount',
      () => {
        const me = this.requireUser();
        this.wipeUserData(me.id);
        for (const key of this.usageEvents.keys()) if (key.startsWith(`${me.id}:`)) this.usageEvents.delete(key);
        if(this.db.recoveryCodes)delete this.db.recoveryCodes[me.id];
        for (const [id,row] of Object.entries(this.db.appErrorReports ?? {})) if (row.userId === me.id) delete this.db.appErrorReports![id];
        if (this.db.hiddenRecommendations) delete this.db.hiddenRecommendations[me.id];
        const removed = new Set(Object.entries(this.db.recommendationRequests ?? {}).filter(([, r]) => r.userId === me.id).map(([id]) => id));
        for (const id of removed) delete this.db.recommendationRequests![id];
        this.db.recommendationImpressions = this.db.recommendationImpressions?.filter((r) => !removed.has(r.requestId));
        this.db.recommendationOutcomes = this.db.recommendationOutcomes?.filter((r) => r.userId !== me.id);
        for(const [id,list] of Object.entries(this.db.namedLists??{})) if(list.userId===me.id) delete this.db.namedLists![id];
        // content_reports: a report about the account goes with it; one the account filed stays,
        // reporterless (reporter_id `on delete set null`), so the person it named is still reviewed.
        this.contentReports = this.contentReports
          .filter((r) => r.reportedUserId !== me.id)
          .map((r) => (r.reporterId === me.id ? { ...r, reporterId: '' } : r));
        this.db.assets = this.db.assets.filter((a) => a.userId !== me.id);
        for (const b of this.db.bevs) if (b.createdById === me.id) b.createdById = null;
        this.db.users = this.db.users.filter((u) => u.id !== me.id);
        this.db.sessionUserId = null;
        this.commit();
        this.emit();
      },
      true,
    );

  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------

  private handleProblem(handle: string, selfId?: string): CheckHandleResult['reason'] | null {
    if (!HANDLE_PATTERN.test(handle)) return 'invalid';
    if (RESERVED_HANDLES.includes(handle)) return 'reserved';
    if (this.db.users.some((u) => u.handle === handle && u.id !== selfId)) return 'taken';
    return null;
  }

  profile: ProfileApi = {
    getMe: () => this.call('profile.getMe', () => this.toProfile(this.requireUser(), this.sessionUser())),

    updateMe: (patch: UpdateMeInput) =>
      this.call(
        'profile.updateMe',
        () => {
          const me = this.requireUser();
          let displayName = me.displayName;
          if (patch.displayName !== undefined) {
            displayName = patch.displayName.trim();
            if (!displayName) invalid('displayName', 'Enter a name');
            if (displayName.length > DISPLAY_NAME_MAX) invalid('displayName', 'That name is too long');
          }
          if (patch.timezone !== undefined && !isValidTimeZone(patch.timezone)) invalid('timezone', 'Unknown timezone');
          let avatarUrl = me.avatarUrl;
          if (patch.avatarAssetId !== undefined) {
            if (patch.avatarAssetId === null) {
              avatarUrl = null;
            } else {
              // set_avatar's rule: the caller's own upload, to the avatars bucket.
              const asset = this.db.assets.find((a) => a.id === patch.avatarAssetId && a.userId === me.id && a.kind === 'avatar');
              if (!asset) invalid('avatarAssetId', "That photo isn't one of your uploads", 'unknown_asset');
              avatarUrl = asset.url;
            }
          }
          const handleChanged = patch.handle !== undefined && patch.handle !== me.handle;
          if (handleChanged) {
            const problem = this.handleProblem(patch.handle!, me.id);
            if (problem === 'taken') fail('conflict', 'That username is taken');
            if (problem) invalid('handle', problem === 'reserved' ? 'That username is reserved' : 'Use 3–20 lowercase letters, numbers or _', problem);
            me.handle = patch.handle!;
          }
          me.displayName = displayName;
          me.avatarUrl = avatarUrl;
          if (patch.timezone !== undefined) me.timezone = patch.timezone;
          if (patch.onboarded !== undefined) me.onboarded = patch.onboarded;
          this.commit();
          if (handleChanged) this.emit();
          return this.toProfile(me, me);
        },
        true,
      ),

    setBirthDate: (date: string) =>
      this.call(
        'profile.setBirthDate',
        () => {
          const me = this.requireUser();
          if (me.birthdate) invalid('birthdate', 'Your birthdate is already set', 'already_set');
          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
          const d = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
          if (!m || !d || d.toISOString().slice(0, 10) !== date || Number(m[1]) < 1900) {
            invalid('birthdate', 'Use a real date (YYYY-MM-DD)', 'malformed');
          }
          if (date > this.nowIso().slice(0, 10)) invalid('birthdate', 'That date is in the future', 'future');
          me.birthdate = date;
          return this.toProfile(me, me);
        },
        true,
      ),

    checkHandle: (handle: string) =>
      this.call('profile.checkHandle', (): CheckHandleResult => {
        const reason = this.handleProblem(handle, this.sessionUser()?.id);
        return reason ? { available: false, reason } : { available: true };
      }),

    getUser: (id: string) =>
      this.call('profile.getUser', () => {
        const me = this.requireUser();
        return this.toRow(this.visibleUser(id, me), me);
      }),

    searchUsers: (params) =>
      this.call('profile.searchUsers', () => {
        const me = this.requireUser();
        const q = norm(params.q).replace(/^@/, '');
        const rows = this.db.users
          .filter(
            (u) =>
              u.id !== me.id &&
              !this.blockedBetween(me.id, u.id) &&
              (!q || u.handle.includes(q) || norm(u.displayName).includes(q)),
          )
          .sort((a, z) => Number(z.handle.startsWith(q)) - Number(a.handle.startsWith(q)) || a.handle.localeCompare(z.handle))
          .map((u) => this.toRow(u, me));
        return paginate(rows, params, 25);
      }),

    // DELIVERABLE-44: `user_category_picks` is read through an own-rows policy, so only the
    // caller's own ever comes back.
    getCategoryPicks: () =>
      this.call('profile.getCategoryPicks', (): CategoryId[] => {
        // Outside the `?.[]`, which would skip the session check while nobody has picks yet.
        const me = this.requireUser();
        return [...(this.db.categoryPicks?.[me.id] ?? [])];
      }),

    // `set_category_picks`' rules, in its order: every validation failure is the one field, and
    // only a list that passes them all is age-checked. Nothing is saved when it throws.
    setCategoryPicks: (categoryIds: CategoryId[]) =>
      this.call(
        'profile.setCategoryPicks',
        (): CategoryId[] => {
          const me = this.requireUser();
          const bad = (message: string) => invalid('categoryIds', message);
          if (!Array.isArray(categoryIds)) bad('Choose up to three categories');
          if (categoryIds.length > MAX_CATEGORY_PICKS) bad(`Choose up to ${MAX_CATEGORY_PICKS} categories`);
          if (categoryIds.some((id) => id === null || id === undefined)) bad('Choose a category');
          if (new Set(categoryIds).size !== categoryIds.length) bad('Choose each category once');
          // CATEGORIES is the 15 roots: an unknown id and a leaf both fail here.
          if (!categoryIds.every((id) => CATEGORIES.some((c) => c.id === id))) bad('Choose a category');
          if (categoryIds.some((id) => ALCOHOLIC.has(id)) && !this.canSeeAlcohol(me)) fail('age_restricted', 'Not available');
          const picks = [...categoryIds];
          this.db.categoryPicks = { ...this.db.categoryPicks, [me.id]: picks };
          return [...picks];
        },
        true,
      ),
  };

  stats: StatsApi = {
    compareTastes: (userId, page) => this.call('stats.compareTastes', () => {
      const me = this.requireUser(); this.visibleUser(userId, me);
      const theirs = new Map(this.db.rankings.filter((r) => r.userId === userId).map((r) => [r.bevId, r]));
      const priority = { shared_favourite: 0, disagreement: 1, other: 2 } as const;
      const items = this.db.rankings.filter((r) => r.userId === me.id).flatMap((r) => {
        const t = theirs.get(r.bevId); const bev = this.bev(r.bevId);
        if (!t || !this.visible(bev, me) || (bev.status !== undefined && bev.status !== 'active')) return [];
        const kind: import('@bevi/shared').TasteComparisonItem['kind'] = r.bucket === 'LOVED' && t.bucket === 'LOVED'
          ? 'shared_favourite' : (r.bucket === 'LOVED' && t.bucket === 'DISLIKED') || (r.bucket === 'DISLIKED' && t.bucket === 'LOVED')
            ? 'disagreement' : 'other';
        return [{ bev: this.toSummary(bev), mine: { bucket: r.bucket, score: r.score }, theirs: { bucket: t.bucket, score: t.score }, kind }];
      }).sort((a, b) => priority[a.kind] - priority[b.kind] || a.bev.name.toLowerCase().localeCompare(b.bev.name.toLowerCase()) || a.bev.id.localeCompare(b.bev.id));
      return { ...paginate(items, page, 20), overlap: items.length };
    }),
    getMine: () => this.call('stats.getMine', () => this.statsFor(this.requireUser())),
    getUser: (id: string) =>
      this.call('stats.getUser', () => {
        const me = this.requireUser();
        return this.statsFor(this.visibleUser(id, me));
      }),
    getCategoryProgress: () => this.call('stats.getCategoryProgress', () => this.categoryProgress(this.requireUser())),
    getTasteProfile: (userId: string) =>
      this.call('stats.getTasteProfile', () => {
        const me = this.requireUser();
        return this.tasteProfile(me, this.visibleUser(userId, me));
      }),
  };

  /**
   * As `get_taste_profile()` over `refresh_user_category_stats()` (20261019000100),
   * computed with @bevi/ranking's own functions: per category the user's mean and
   * Σz / (n + K_AFF), z against their effective overall stats (their own from
   * MIN_N_USER rankings, else every stored score's). Rounded to 3 places as the
   * numeric(5,3) / numeric(6,3) columns store them. Alcoholic categories only
   * when the viewer and the owner are both 21+. Highest mean first.
   */
  private tasteProfile(viewer: FakeUser, owner: FakeUser): TasteProfileRow[] {
    const showAlcohol = this.canSeeAlcohol(viewer) && this.canSeeAlcohol(owner);
    const round3 = (x: number) => Math.round(x * 1000) / 1000;
    const all = this.db.rankings;
    const own = all.filter((r) => r.userId === owner.id);
    const effective = effectiveUserStats(populationStats(own.map((r) => r.score)), populationStats(all.map((r) => r.score)));
    const byCategory = new Map<CategoryId, number[]>();
    for (const r of own) {
      const c = this.bev(r.bevId).categoryId;
      byCategory.set(c, [...(byCategory.get(c) ?? []), r.score]);
    }
    const order = new Map(CATEGORIES.map((c) => [c.id, c.sortOrder]));
    return [...byCategory]
      .filter(([c]) => showAlcohol || !ALCOHOLIC.has(c))
      .map(([categoryId, scores]) => ({
        categoryId,
        rankingCount: scores.length,
        mean: round3(populationStats(scores).mean),
        affinity: round3(categoryAffinity(scores.map((sc) => zScore(sc, effective)))),
      }))
      .sort((a, z) => z.mean - a.mean || (order.get(a.categoryId) ?? 0) - (order.get(z.categoryId) ?? 0) || (a.categoryId < z.categoryId ? -1 : 1));
  }

  /**
   * As `get_category_progress()` (20261018000200): one row per category the
   * viewer can see, in sort order. Every FakeBev counts as active (the fake has
   * no pending_photo / hidden / merged states).
   */
  private categoryProgress(me: FakeUser): CategoryProgress[] {
    const adult = this.canSeeAlcohol(me);
    const mine = new Set(this.db.rankings.filter((r) => r.userId === me.id).map((r) => r.bevId));
    return CATEGORIES.filter((c) => adult || !c.isAlcoholic)
      .sort((a, z) => a.sortOrder - z.sortOrder)
      .map((c) => {
        const inCategory = this.db.bevs.filter((b) => b.categoryId === c.id);
        return { categoryId: c.id, ranked: inCategory.filter((b) => mine.has(b.id)).length, total: inCategory.length };
      });
  }

  // -------------------------------------------------------------------------
  // Follows
  // -------------------------------------------------------------------------

  follows: FollowsApi = {
    follow: (id: string) =>
      this.call(
        'follows.follow',
        () => {
          const me = this.requireUser();
          this.user(id);
          if (id === me.id) invalid('id', "You can't follow yourself");
          // follow_user (IS-7): refused across a block either way, as "no such user".
          this.visibleUser(id, me);
          if (!this.isFollowing(me.id, id)) {
            this.db.follows.push({ followerId: me.id, followeeId: id, createdAt: this.nowIso() });
            this.notify(id, me.id, 'follow', null, null);
          }
        },
        true,
      ),

    unfollow: (id: string) =>
      this.call(
        'follows.unfollow',
        () => {
          const me = this.requireUser();
          this.user(id);
          this.db.follows = this.db.follows.filter((f) => !(f.followerId === me.id && f.followeeId === id));
          this.dropPostSubscription(me.id, id);
        },
        true,
      ),

    listFollowers: (id: string, page?: PageParams) =>
      this.call('follows.listFollowers', () => {
        const me = this.requireUser();
        this.user(id);
        // follows_select (IS-7): no edge with someone across a block from the caller at either end.
        const rows = this.db.follows
          .filter((f) => f.followeeId === id && !this.blockedBetween(me.id, f.followerId) && !this.blockedBetween(me.id, f.followeeId))
          .sort((a, z) => z.createdAt.localeCompare(a.createdAt))
          .map((f) => this.toRow(this.user(f.followerId), me));
        return paginate(rows, page, 50);
      }),

    listFollowing: (id: string, page?: PageParams) =>
      this.call('follows.listFollowing', () => {
        const me = this.requireUser();
        this.user(id);
        const rows = this.db.follows
          .filter((f) => f.followerId === id && !this.blockedBetween(me.id, f.followerId) && !this.blockedBetween(me.id, f.followeeId))
          .sort((a, z) => z.createdAt.localeCompare(a.createdAt))
          .map((f) => this.toRow(this.user(f.followeeId), me));
        return paginate(rows, page, 50);
      }),

    suggested: () =>
      this.call('follows.suggested', () => {
        const me = this.requireUser();
        const count = (id: string) => this.db.rankings.filter((r) => r.userId === id).length;
        return this.db.users
          .filter((u) => u.id !== me.id && !this.isFollowing(me.id, u.id) && !this.blockedBetween(me.id, u.id))
          .sort((a, z) => count(z.id) - count(a.id) || a.handle.localeCompare(z.handle))
          .slice(0, 10)
          .map((u): SuggestedProfile => ({ ...this.toRow(u, me), ...this.followedBy(u, me) }));
      }),
  };

  /**
   * get_followed_by: the people `me` follows who follow `u`. All of them are counted; the first
   * FOLLOWED_BY_MAX are listed, the one who followed `u` most recently first.
   *
   * Two follows written in the same millisecond tie on `createdAt`, which happens here (two
   * calls of one test easily land in one millisecond) and in practice never in Postgres. The
   * fake breaks that tie by which was written later, the nearer reading of "most recently"; the
   * SQL breaks it by id, only to keep its order total.
   */
  private followedBy(u: FakeUser, me: FakeUser): Pick<SuggestedProfile, 'followedBy' | 'followedByCount'> {
    const mutual = this.db.follows
      .map((f, written) => ({ f, written }))
      .filter(({ f }) => f.followeeId === u.id && this.isFollowing(me.id, f.followerId))
      .sort((a, z) => z.f.createdAt.localeCompare(a.f.createdAt) || z.written - a.written);
    return {
      followedBy: mutual.slice(0, FOLLOWED_BY_MAX).map(({ f }) => this.toProfile(this.user(f.followerId), me)),
      followedByCount: mutual.length,
    };
  }

  categories: CategoriesApi = {
    list: () =>
      this.call('categories.list', () => {
        const me = this.requireUser();
        const adult = this.canSeeAlcohol(me);
        const totals = new Map(this.categoryProgress(me).map((p) => [p.categoryId, p.total]));
        return CATEGORIES.filter((c) => adult || !c.isAlcoholic)
          .map(({ id, name, sortOrder, isAlcoholic }) => ({ id, name, sortOrder, isAlcoholic, bevCount: totals.get(id) ?? 0 }))
          .sort((a, z) => a.sortOrder - z.sortOrder);
      }),

    // get_category_tree (20261026000100): the 75 nodes, age-gated by the ROOT's
    // flag so a leaf of `beer` is hidden with `beer` itself, ordered
    // root-then-leaf in sibling order.
    tree: () =>
      this.call('categories.tree', () => {
        const me = this.requireUser();
        const adult = this.canSeeAlcohol(me);
        const rootOf = (c: CatalogCategoryNode) => c.parentId ?? c.id;
        const byId = new Map(CATALOG_CATEGORY_NODES.map((c) => [c.id, c]));
        const sortOrderOf = (id: string) => byId.get(id)?.sortOrder ?? 0;
        return CATALOG_CATEGORY_NODES.filter((c) => adult || !c.isAlcoholic)
          .map(({ id, name, parentId, sortOrder, isAlcoholic, emoji }) => ({ id, name, parentId, sortOrder, isAlcoholic, emoji }))
          .sort(
            (a, z) =>
              sortOrderOf(rootOf(a)) - sortOrderOf(rootOf(z)) ||
              cmp(rootOf(a), rootOf(z)) ||
              Number(a.parentId !== null) - Number(z.parentId !== null) ||
              a.sortOrder - z.sortOrder ||
              cmp(a.id, z.id),
          );
      }),
  };

  // -------------------------------------------------------------------------
  // Bevs and media
  // -------------------------------------------------------------------------

  private estimateTier(categoryId: CategoryId): PriceTier {
    const tiers = this.db.bevs.filter((b) => b.categoryId === categoryId).map((b) => b.priceTier).sort();
    return (tiers.length ? tiers[Math.floor((tiers.length - 1) / 2)] : 2) as PriceTier;
  }

  bevs: BevsApi = {
    lookupBarcode: (barcode) => this.call('bevs.lookupBarcode', () => {
      const me = this.requireUser();
      const normalize = (code: string) => code.length === 13 && code.startsWith('0') ? code.slice(1) : code;
      const code = barcode.trim();
      if (!/^(?:\d{8}|\d{12}|\d{13})$/.test(code)) invalid('barcode', 'Enter an 8, 12 or 13 digit barcode.');
      const matches = new Map<string, BevSummary>();
      for (const raw of this.db.bevs) {
        const stored = raw.barcode ?? raw.nutrition?.barcode;
        if (!stored || normalize(stored) !== normalize(code)) continue;
        let bev = raw; let hops = 0;
        while (bev.status === 'merged') {
          if (++hops > 8 || !bev.mergedInto) fail('not_found', 'No such Bev');
          bev = this.bev(bev.mergedInto!);
        }
        if (bev.status === 'hidden' || (bev.status === 'pending_photo' && bev.createdById !== me.id) || !this.visible(bev, me)) continue;
        matches.set(bev.id, this.toSummary(bev));
      }
      return [...matches.values()];
    }),
    search: (params) =>
      this.call('bevs.search', () => {
        const me = this.requireUser();
        if (params.signal?.aborted) fail('network', 'Search cancelled');
        const q = norm(params.q);
        const qTokens = tokens(q);
        const catName = new Map(CATEGORIES.map((c) => [c.id, c.name]));
        const counts = this.aggregates().byBev;
        const hits = this.db.bevs
          .filter((b) => qTokens.length > 0 && (!b.status || b.status === 'active') && this.visible(b, me) && (!params.categoryId || b.categoryId === params.categoryId))
          .filter((b) => {
            const hay = norm([b.name, b.brand, b.flavor, catName.get(b.categoryId), ...b.aliases].join(' '));
            return qTokens.every((t) => hay.includes(t));
          })
          .sort(
            (a, z) =>
              Number(!!q && norm(z.name).startsWith(q)) - Number(!!q && norm(a.name).startsWith(q)) ||
              (counts.get(z.id)?.length ?? 0) - (counts.get(a.id)?.length ?? 0) ||
              a.name.localeCompare(z.name) || cmp(a.id, z.id),
          )
          .map((b) => ({
            ...this.toSummary(b), isRanked: !!this.rankingOf(me.id, b.id),
            inWantToTry: this.db.wantToTry.some(w => w.userId === me.id && w.bevId === b.id),
          }));
        return catalogPage(hits, params);
      }),

    getViewerStates: (bevIds, signal) => this.call('bevs.getViewerStates', () => {
      const me = this.requireUser();
      if (signal?.aborted) fail('network', 'State read cancelled');
      const ids = [...new Set(bevIds)];
      // Fixture IDs are catalog slugs, rather than the real API's UUIDs.
      if (ids.length > 50 || ids.some(id => !id.trim())) invalid('bevIds', 'Request at most 50 distinct Bev IDs.');
      return ids.flatMap(id => {
        const b = this.db.bevs.find(bev => bev.id === id);
        if (!b || (b.status && b.status !== 'active') || !this.visible(b, me)) return [];
        return [{ bevId: id, isRanked: !!this.rankingOf(me.id, id), inWantToTry: this.db.wantToTry.some(w => w.userId === me.id && w.bevId === id) }];
      });
    }),

    get: (id: string) =>
      this.call('bevs.get', () => {
        const me = this.requireUser();
        const b = this.bev(id);
        this.requireVisible(b, me);
        return this.toBev(b, me);
      }),

    findLikelyDuplicates: (input) =>
      this.call('bevs.findLikelyDuplicates', () => {
        const me = this.requireUser();
        const want = new Set(tokens([input.name, input.brand, input.flavor].join(' ')));
        if (!want.size) return [];
        return this.db.bevs
          .filter((b) => this.visible(b, me))
          .map((b) => {
            const have = new Set(tokens([b.name, b.brand, b.flavor, ...b.aliases].join(' ')));
            const inter = [...want].filter((t) => have.has(t)).length;
            const jaccard = inter / (want.size + have.size - inter);
            const nameHit = norm(b.name).includes(norm(input.name)) ? 0.3 : 0;
            const sameCat = input.categoryId !== undefined && input.categoryId === b.categoryId;
            const catHit = sameCat ? 0.1 : 0;
            // As find_similar_bevs orders (20261112000100): every token present first, then the
            // chosen category, then the score. The category reorders; it never excludes a Bev.
            return { b, s: jaccard + nameHit + catHit, tokHit: inter === want.size, sameCat };
          })
          .filter((x) => x.s >= 0.3)
          .sort(
            (a, z) =>
              Number(z.tokHit) - Number(a.tokHit) ||
              Number(z.sameCat) - Number(a.sameCat) ||
              z.s - a.s ||
              a.b.name.localeCompare(z.b.name),
          )
          .slice(0, 5)
          .map((x) => this.toSummary(x.b));
      }),

    create: (input) =>
      this.call(
        'bevs.create',
        () => {
          const me = this.requireUser();
          const name = (input.name ?? '').trim();
          const rawCode = input.barcode ?? input.nutrition?.barcode;
          const code = rawCode?.length === 13 && rawCode.startsWith('0') ? rawCode.slice(1) : rawCode;
          if (input.barcode !== undefined && !code) invalid('barcode', 'Enter a retail barcode.');
          const nutritionCode = input.nutrition?.barcode;
          if (nutritionCode && code && (nutritionCode.length === 13 && nutritionCode.startsWith('0') ? nutritionCode.slice(1) : nutritionCode) !== code) {
            invalid('barcode', 'The nutrition and barcode must describe the same product.');
          }
          if (code && !/^(?:\d{8}|\d{12}|\d{13})$/.test(code)) invalid('barcode', 'Enter a retail barcode.');
          if (code) {
            const duplicate = this.db.bevs.find((b) => {
              const stored = b.barcode ?? b.nutrition?.barcode;
              const normalized = stored?.length === 13 && stored.startsWith('0') ? stored.slice(1) : stored;
              return normalized === code && b.status !== 'merged';
            });
            if (duplicate) fail('conflict', 'That Bev already exists', this.visible(duplicate, me) && duplicate.status !== 'hidden'
              ? { existingBevId: duplicate.id } : undefined);
          }
          if (!name) invalid('name', 'Enter a name');
          if (name.length > NAME_MAX) invalid('name', 'That name is too long');
          const brand = input.brand?.trim() || null;
          const flavor = input.flavor?.trim() || null;
          if (!CATEGORIES.some((c) => c.id === input.categoryId)) invalid('categoryId', 'Choose a category');
          if (input.priceTier === null && !input.priceEstimated) invalid('priceTier', 'Choose a price or "Not sure"');
          if (input.priceTier !== null && ![1, 2, 3, 4].includes(input.priceTier)) invalid('priceTier', 'Choose a price');
          if (input.nutrition) {
            const n = input.nutrition;
            const fields = ['barcode', 'productName', 'basis', 'sourceUrl', 'calories', 'fatGrams', 'carbohydrateGrams', 'sugarGrams', 'proteinGrams', 'sodiumMg', 'source'];
            const values = [n.calories, n.fatGrams, n.carbohydrateGrams, n.sugarGrams, n.proteinGrams, n.sodiumMg];
            // The server's rules: an absent source is a barcode snapshot; a label read has no barcode or
            // source URL and must come with the label photo it was read from.
            const source = n.source ?? 'openfoodfacts';
            const provenance =
              source === 'openfoodfacts'
                ? typeof n.barcode === 'string' && /^(?:\d{8}|\d{12}|\d{13})$/.test(n.barcode) &&
                  n.sourceUrl === `https://world.openfoodfacts.org/product/${n.barcode}`
                : source === 'label-ocr' && n.barcode === null && n.sourceUrl === null;
            // Raised against the field, as the server raises it (detail =
            // 'labelAssetId'), because the wizard re-uploads the photo for that
            // field and clears the whole snapshot for 'nutrition'.
            if (source === 'label-ocr' && input.labelAssetId === undefined) {
              invalid('labelAssetId', 'Add the label photo this reading came from');
            }
            if (Object.keys(n).some((k) => !fields.includes(k)) ||
                [n.productName, n.basis].some((v) => typeof v !== 'string' || !v.trim() || v.length > 256) ||
                !provenance ||
                !values.some((v) => v !== null) ||
                values.some((v) => v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1_000_000))) {
              invalid('nutrition', 'Scan the nutrition label again');
            }
          }
          // The photo is optional (contract 3.0.0). When it is absent the Bev is
          // still created and is INELIGIBLE for icon generation; when it is
          // present it must be a real, finished upload of the caller's, exactly
          // as `create_bev` checks the storage object's bucket, folder and owner.
          let photo: FakeAsset | undefined;
          if (input.photoAssetId !== undefined) {
            photo = this.db.assets.find((a) => a.id === input.photoAssetId && a.userId === me.id && a.kind === 'bev-photo');
            if (!photo) invalid('photoAssetId', 'Upload a photo first', 'unknown_asset');
            if (this.assetUrlAndStatus(photo.id).status !== 'ready') {
              invalid('photoAssetId', 'The photo is still processing', 'asset_not_ready');
            }
          }
          if (input.labelAssetId !== undefined) {
            const label = this.db.assets.find((a) => a.id === input.labelAssetId && a.userId === me.id && a.kind === 'label');
            if (!label) invalid('labelAssetId', 'Upload the label again', 'unknown_asset');
          }
          if (ALCOHOLIC.has(input.categoryId) && !this.canSeeAlcohol(me)) fail('age_restricted', 'Not available');
          const existing = this.db.bevs.find(
            (b) =>
              norm(b.name) === norm(name) &&
              norm(b.brand) === norm(brand) &&
              norm(b.flavor) === norm(flavor) &&
              b.categoryId === input.categoryId,
          );
          if (existing) fail('conflict', 'That Bev already exists', { existingBevId: existing.id });
          const bev: FakeBev = {
            id: this.nextId('bev'),
            name,
            brand,
            flavor,
            categoryId: input.categoryId,
            // The wizard offers only the 15 roots, so a user-created Bev has no
            // leaf until something relabels it -- exactly what `create_bev`
            // leaves `leaf_category_id` as.
            leafCategoryId: null,
            priceTier: input.priceTier ?? this.estimateTier(input.categoryId),
            priceEstimated: input.priceTier === null ? true : input.priceEstimated,
            isStarter: false,
            aliases: [],
            photoAssetId: photo?.id ?? null,
            labelAssetId: input.labelAssetId ?? null,
            // A new Bev with a verified photo automatically enters generation.
            iconReadyAt: photo ? new Date(this.now().getTime() + this.iconGenerationMs).toISOString() : null,
            iconStatusOverride: null,
            // A snapshot sent by a client older than 3.10.0 carries no `source`;
            // every one of those is an Open Food Facts barcode match.
            ...(input.nutrition ? { nutrition: { ...input.nutrition, source: input.nutrition.source ?? 'openfoodfacts' } } : {}),
            ...(code ? { barcode: code } : {}),
            status: photo ? 'active' : 'pending_photo',
            createdById: me.id,
            createdAt: this.nowIso(),
          };
          this.db.bevs.push(bev);
          this.agg = null;
          return this.toBev(bev, me);
        },
        true,
      ),

    // report_bev (20261101000500): `duplicateOfId` must name another Bev the caller can see. The
    // fake has no hidden or merged Bevs, so "can see" is "exists, and not alcoholic for a minor";
    // unknown, self and age-gated are one error, as on the server.
    report: (id: string, reason: string, opts?: { duplicateOfId?: string }) =>
      this.call(
        'bevs.report',
        () => {
          const me = this.requireUser();
          this.bev(id);
          const r = (reason ?? '').trim();
          if (!r || r.length > REPORT_REASON_MAX) invalid('reason', 'Choose a reason', 'unknown_reason');
          const duplicateOfId = opts?.duplicateOfId ?? null;
          if (duplicateOfId !== null) {
            const original = this.db.bevs.find((b) => b.id === duplicateOfId);
            if (duplicateOfId === id || !original || !this.visible(original, me)) {
              invalid('duplicateOfId', 'Choose the Bev this one duplicates');
            }
          }
          this.db.reports.push({ bevId: id, userId: me.id, reason: r, duplicateOfId, createdAt: this.nowIso() });
        },
        true,
      ),

    // The contract has the app pick the 10 with selectStarterSet(candidates, { seed: userId }), so the
    // fake only returns the age-filtered starter candidates and never selects.
    getStarterCandidates: () =>
      this.call('bevs.getStarterCandidates', () => {
        const me = this.requireUser();
        return this.db.bevs.filter((b) => b.isStarter && this.visible(b, me)).map((b) => this.toSummary(b));
      }),

    // get_bev_similarities (20261019000500): the weights for the pairs the mirror has a row for.
    // A pair with no edge is absent, so the result is usually shorter than `otherIds` -- the
    // contract's "callers must handle empty" is the ordinary case, not a failure mode.
    similarities: (bevId: string, otherIds: readonly string[]) =>
      this.call('bevs.similarities', () => {
        const me = this.requireUser();
        if (otherIds.length > SIMILARITIES_MAX_IDS) invalid('otherIds', 'Too many Bevs to compare at once');
        const anchor = this.db.bevs.find((b) => b.id === bevId);
        // An anchor the caller cannot see contributes nothing, and is not an error: the SQL drops
        // the row rather than raising, because this feeds a placement heuristic.
        if (!anchor || !this.visible(anchor, me)) return [];
        const mirror = this.edges();
        const out: BevSimilarity[] = [];
        for (const id of new Set(otherIds)) {
          if (id === bevId) continue;
          const other = this.db.bevs.find((b) => b.id === id);
          if (!other || !this.visible(other, me)) continue;
          // Unrounded, as the server's numeric column is: the value is exactly what
          // `edgeWeight()` produced, which is what the sync job will store.
          const weight = mirror.weightOf(bevId, id);
          if (weight !== null) out.push({ bevId: id, weight });
        }
        return out;
      }),

    // get_bev_leaves (20261026000100): each visible Bev's leaf. Unlike
    // `similarities`, a visible Bev with NO leaf is still returned, with null --
    // "no finer placement" has to be distinguishable from "you may not see it".
    leaves: (bevIds: readonly string[]) =>
      this.call('bevs.leaves', () => {
        const me = this.requireUser();
        if (bevIds.length > SIMILARITIES_MAX_IDS) invalid('bevIds', 'Too many Bevs to look up at once');
        const out: BevLeaf[] = [];
        for (const id of new Set(bevIds)) {
          const bev = this.db.bevs.find((b) => b.id === id);
          if (!bev || !this.visible(bev, me)) continue;
          out.push({ bevId: bev.id, leafCategoryId: bev.leafCategoryId });
        }
        return out.sort((a, z) => cmp(a.bevId, z.bevId));
      }),

    // Copied from `leaves` on purpose, down to the cap and the omit-what-you-
    // cannot-see rule -- `get_bev_icons` (20261119185801) is copied from
    // `get_bev_leaves` for the same reason. READ-ONLY: drawing a screen must
    // never schedule generation, so nothing here touches `iconReadyAt`.
    icons: (bevIds: readonly string[]) =>
      this.call('bevs.icons', () => {
        const me = this.requireUser();
        if (bevIds.length > SIMILARITIES_MAX_IDS) invalid('bevIds', 'Too many Bevs to look up at once');
        const out: BevIcon[] = [];
        for (const id of new Set(bevIds)) {
          const bev = this.db.bevs.find((b) => b.id === id);
          if (!bev || !this.visible(bev, me)) continue;
          const icon = this.iconFor(bev);
          out.push({
            bevId: bev.id,
            generatedIconUrl: icon.url,
            iconStatus: icon.status,
            fallbackIconUrl: icon.url ? null : this.fallbackIconUrlFor(bev, me),
            // The real worker detects this from the render; the fake just has
            // to give the app something plausible to letter.
            labelBand: icon.url ? { x: 0.33, y: 0.29, width: 0.34, height: 0.25, dark: true } : null,
          });
        }
        return out.sort((a, z) => cmp(a.bevId, z.bevId));
      }),

    // get_similar_bevs: the heaviest neighbours, both stored orientations merged, age-filtered.
    similar: (bevId: string, n?: number) =>
      this.call('bevs.similar', () => {
        const me = this.requireUser();
        const anchor = this.db.bevs.find((b) => b.id === bevId);
        if (!anchor || !this.visible(anchor, me)) return [];
        const limit = clamp(Math.floor(n ?? SIMILAR_DEFAULT_N), 1, SIMILAR_MAX_N);
        return this.edges()
          .neighboursOf(bevId)
          .map((e) => this.db.bevs.find((b) => b.id === e.bevId))
          .filter((b): b is FakeBev => !!b && this.visible(b, me))
          .slice(0, limit)
          .map((b) => this.toSummary(b));
      }),
  };

  // -------------------------------------------------------------------------
  // controls.setIconStatus
  // -------------------------------------------------------------------------

  /**
   * Force a Bev's generated-icon state, so a suite can render 'processing' or
   * 'failed' without waiting on a clock. Passing 'none' also clears
   * `iconReadyAt`, so the Bev reads as never eligible.
   */
  setIconStatus(bevId: string, status: IconStatus | null): void {
    const bev = this.db.bevs.find((b) => b.id === bevId);
    if (!bev) return;
    bev.iconStatusOverride = status;
    if (status === 'none') bev.iconReadyAt = null;
    this.db.dirty = true;
  }

  media: MediaApi = {
    upload: (input) =>
      this.call(
        'media.upload',
        () => {
          const me = this.requireUser();
          if (!UPLOAD_MIME_TYPES.includes(input.mimeType)) invalid('mimeType', 'Use a JPEG, PNG, WebP or HEIC image');
          // Contract 2.15.0 widened `file` to Blob | ArrayBuffer | Uint8Array (a React Native Blob
          // uploads 0 bytes), so the size guard reads whichever measure the payload carries.
          const fileBytes = input.file instanceof ArrayBuffer || ArrayBuffer.isView(input.file) ? input.file.byteLength : input.file?.size;
          if (typeof fileBytes === 'number' && fileBytes > UPLOAD_MAX_BYTES) invalid('file', 'That image is too large');
          const id = this.nextId('asset');
          let url = `fake-asset://${id}`;
          try {
            // Only a real Blob has an object URL; bytes keep the placeholder.
            if (typeof Blob !== 'undefined' && input.file instanceof Blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
              url = URL.createObjectURL(input.file);
          } catch {
            // Not a real Blob (tests) or no object URLs: keep the placeholder.
          }
          const processing = input.kind === 'bev-photo' ? this.photoProcessingMs : 0;
          const readyAt = new Date(this.now().getTime() + processing).toISOString();
          this.db.assets.push({ id, userId: me.id, kind: input.kind, url, mimeType: input.mimeType, readyAt });
          return { assetId: id, url, status: processing > 0 ? ('processing' as const) : ('ready' as const) };
        },
        true,
      ),
  };

  // -------------------------------------------------------------------------
  // Rankings
  // -------------------------------------------------------------------------

  private checkPlacement(input: SubmitRankingInput): string | null | undefined {
    if (!BUCKET_ORDER.includes(input.bucket)) invalid('bucket', 'Unknown bucket');
    const { insertIndex, expectedBucketSize } = input;
    if (!Number.isInteger(expectedBucketSize) || expectedBucketSize < 0) invalid('expectedBucketSize', 'Bad bucket size');
    if (!Number.isInteger(insertIndex) || insertIndex < 0 || insertIndex > expectedBucketSize) {
      invalid('insertIndex', `insertIndex must be in [0, ${expectedBucketSize}]`);
    }
    if (!Array.isArray(input.comparisons)) invalid('comparisons', 'comparisons must be a list');
    if (input.note === undefined) return undefined;
    const note = (input.note ?? '').trim();
    if (note.length > NOTE_MAX) invalid('note', `Notes are up to ${NOTE_MAX} characters`);
    return note || null;
  }

  /** Ranking media is validated before any preference, venue or post is changed. */
  private postOrder(me: FakeUser, order: DrinkOrder | undefined): DrinkOrder | undefined {
    if (order === undefined) return;
    if (!isDrinkOrder(order)) invalid('order', 'Check your drink options');
    if (!Object.keys(order).length) return;
    if (!this.appConfig.drinkOrdersEnabled) fail('unsupported', 'Drink options are unavailable');
    if (!me.onboarded) invalid('order', 'Finish onboarding before adding drink options');
    return { ...order };
  }

  private rankingPhotos(me: FakeUser, input: Pick<SubmitRankingInput, 'photoAssetIds'>): string[] {
    const ids = input.photoAssetIds ?? [];
    if (!Array.isArray(ids) || ids.length > 3 || new Set(ids).size !== ids.length) {
      invalid('photoAssetIds', 'Choose up to three different photos');
    }
    if (ids.length && !me.onboarded) invalid('photoAssetIds', 'Finish onboarding before adding post photos');
    return ids.map((id) => {
      const asset = this.db.assets.find((a) => a.id === id && a.userId === me.id && a.kind === 'bev-photo');
      if (!asset) invalid('photoAssetIds', 'Choose a photo you uploaded');
      return asset!.url;
    });
  }

  /**
   * `post` false is a submission made before onboarding ended: `submit_ranking` writes no feed
   * event for it (DELIVERABLE-44), so it is kept in `unpostedRankings` for the streak instead and
   * there is no event id to return. A re-rank always posts, as `rerank_bev` does.
   */
  private logPlacement(me: FakeUser, rankingId: string, bevId: string, comparisons: readonly Comparison[], at: string, post = true, photoUrls: string[] = [], photoAssetIds: string[] = [], order?: DrinkOrder): string | null {
    for (const c of comparisons) {
      this.db.comparisons.push({ rankingId, userId: me.id, winnerBevId: c.winnerBevId, loserBevId: c.loserBevId, tie: !!c.tie, createdAt: at });
    }
    if (!post) {
      (this.db.unpostedRankings ??= []).push({ userId: me.id, bevId, createdAt: at });
      return null;
    }
    const id = this.nextId('feed');
    this.db.feed.push({ id, type: 'RANKING', actorId: me.id, bevId, createdAt: at });
    this.snapshotTasting(this.db.feed.at(-1)!);
    this.db.tastingPosts![id]!.rankingId = rankingId;
    if (order) this.db.tastingPosts![id]!.record.order = order;
    this.db.tastingPosts![id]!.record.photoUrls = photoUrls;
    this.db.tastingPosts![id]!.record.photoAssetIds = [...photoAssetIds];
    return id;
  }

  private recommendationOutcome(userId: string, bevId: string, kind: string) {
    const cutoff = this.now().getTime() - 7 * 24 * 60 * 60 * 1000;
    const request = Object.entries(this.db.recommendationRequests ?? {}).reverse().find(([, r]) =>
      r.userId === userId && Date.parse(r.createdAt) >= cutoff && r.items.some((i) => i.bevId === bevId));
    (this.db.recommendationOutcomes ??= []).push({ userId, bevId, kind, requestId: request?.[0] ?? null, at: this.nowIso() });
  }

  rankings: RankingsApi = {
    listMine: (params = {}) =>
      this.call('rankings.listMine', () => {
        const me = this.requireUser();
        if ((params.query?.length ?? 0) > 200) invalid('query', 'Search must be at most 200 characters');
        const query = params.query?.trim().toLowerCase() ?? '';
        const catOf = new Map(this.db.bevs.map((b) => [b.id, b]));
        const sort = params.sort ?? 'score';
        const rows = this.db.rankings
          .filter((r) => r.userId === me.id)
          .filter((r) => this.visible(this.bev(r.bevId), me))
          .filter((r) => {
            const b = catOf.get(r.bevId);
            return !query || [b?.name, b?.brand, b?.flavor].join(' ').toLowerCase().includes(query);
          })
          .filter((r) => !params.bucket || r.bucket === params.bucket)
          .filter((r) => !params.categoryId || catOf.get(r.bevId)?.categoryId === params.categoryId)
          .sort((a, z) => {
            if (sort === 'recent') return z.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(z.id);
            if (sort === 'name') return (catOf.get(a.bevId)?.name ?? '').localeCompare(catOf.get(z.bevId)?.name ?? '');
            return BUCKET_ORDER.indexOf(a.bucket) - BUCKET_ORDER.indexOf(z.bucket) || a.position - z.position;
          })
          .map((r) => this.toRanked(r));
        return paginate(rows, params.page, 50);
      }),

    listUser: (id: string, page?: PageParams) =>
      this.call('rankings.listUser', () => {
        const me = this.requireUser();
        this.user(id);
        // rankings_select (IS-7): someone across a block has no visible rankings, so an empty list.
        const rows = this.db.rankings
          .filter((r) => r.userId === id && !this.blockedBetween(me.id, id) && this.visible(this.bev(r.bevId), me))
          .sort((a, z) => z.updatedAt.localeCompare(a.updatedAt) || z.id.localeCompare(a.id))
          .map((r) => this.toRanked(r));
        return paginate(rows, page, 20);
      }),

    listBucket: (bucket: Bucket) =>
      this.call('rankings.listBucket', () => {
        const me = this.requireUser();
        if (!BUCKET_ORDER.includes(bucket)) invalid('bucket', 'Unknown bucket');
        return this.bucketIds(me.id, bucket);
      }),

    // list_bucket_bevs (20261019000500): listBucket's ids, same order, each with the two catalog
    // fields the similarity formulas need. brandKey is normaliseBrand's, from @bevi/ranking, which
    // is also what the SQL's lower/trim/collapse reproduces.
    //
    // Built on `bucketIds`, so it is the same row set as `listBucket` above -- which is the
    // invariant the SQL version is written to hold too (rankings_select age-gates both or neither).
    // Neither applies a visibility filter here because the fake cannot produce a ranking of a Bev
    // its ranker could not see: `submitRanking` calls `requireVisible` first.
    listBucketBevs: (bucket: Bucket) =>
      this.call('rankings.listBucketBevs', (): BucketBev[] => {
        const me = this.requireUser();
        if (!BUCKET_ORDER.includes(bucket)) invalid('bucket', 'Unknown bucket');
        return this.bucketIds(me.id, bucket).map((id) => {
          const b = this.bev(id);
          return { id: b.id, categoryId: b.categoryId, brandKey: normaliseBrand(b.brand) };
        });
      }),

    submitRanking: (input: SubmitRankingInput) =>
      this.call(
        'rankings.submitRanking',
        (): SubmitRankingResult => {
          const me = this.requireUser();
          const bev = this.bev(input.bevId);
          this.requireVisible(bev, me);
          if (this.rankingOf(me.id, bev.id)) fail('conflict', 'Already ranked; use rerankBev', { reason: 'already_ranked' });
          const note = this.checkPlacement(input) ?? null;
          const order = this.postOrder(me, input.order);
          const photoUrls = this.rankingPhotos(me, input);
          const ids = this.bucketIds(me.id, input.bucket);
          if (ids.length !== input.expectedBucketSize) {
            fail('conflict', 'Your list changed', { reason: 'bucket_changed', bucketSize: ids.length });
          }
          // submit_ranking_with_location saves both or neither, so the venue is checked before
          // anything is written.
          if (input.venueId) this.activeVenue(input.venueId);
          const next = insertIntoBucket(ids, bev.id, input.insertIndex);
          const at = this.nowIso();
          const row: FakeRanking = {
            id: this.nextId('rank'),
            userId: me.id,
            bevId: bev.id,
            bucket: input.bucket,
            position: 0,
            score: 0,
            note,
            createdAt: at,
            updatedAt: at,
          };
          this.db.rankings.push(row);
          this.recommendationOutcome(me.id, bev.id, 'ranked');
          this.writeBucket(me.id, input.bucket, next);
          if (this.db.wantToTry.some((w) => w.userId === me.id && w.bevId === bev.id)) this.recommendationOutcome(me.id, bev.id, 'unsaved');
          this.db.wantToTry = this.db.wantToTry.filter((w) => !(w.userId === me.id && w.bevId === bev.id));
          if (input.venueId) this.putLocation(me.id, bev.id, input.venueId);
          const eventId = this.logPlacement(me, row.id, bev.id, input.comparisons, at, me.onboarded, photoUrls, input.photoAssetIds, order);
          // enqueue_push_on_post (T-31 Release 2): a NEW ranking ('ranked', never a re-rank) queues
          // a post push for everyone who asked for this person's posts. The trigger is on the feed
          // event, so a starter ranking, which has none, pushes nothing.
          if (eventId !== null) {
            for (const s of this.postSubscriptions) {
              if (s.targetId === me.id && s.subscriberId !== me.id) {
                this.pushOutbox.push({ kind: 'post', recipientId: s.subscriberId, actorId: me.id, feedEventId: eventId, commentId: null });
              }
            }
          }
          return { ranking: this.toRanking(row), bucketSize: next.length };
        },
        true,
      ),

    rerankBev: (input: SubmitRankingInput) =>
      this.call(
        'rankings.rerankBev',
        (): SubmitRankingResult => {
          const me = this.requireUser();
          const row = this.rankingOf(me.id, input.bevId) ?? fail('not_found', "You haven't ranked this Bev");
          const note = this.checkPlacement(input);
          const order = this.postOrder(me, input.order);
          const photoUrls = this.rankingPhotos(me, input);
          const target = this.bucketIds(me.id, input.bucket).filter((id) => id !== row.bevId);
          if (target.length !== input.expectedBucketSize) {
            fail('conflict', 'Your list changed', { reason: 'bucket_changed', bucketSize: target.length });
          }
          if (input.venueId) this.activeVenue(input.venueId);
          const from = row.bucket;
          if (from !== input.bucket) this.writeBucket(me.id, from, this.bucketIds(me.id, from).filter((id) => id !== row.bevId));
          const next = insertIntoBucket(target, row.bevId, input.insertIndex);
          this.writeBucket(me.id, input.bucket, next);
          const at = this.nowIso();
          // A re-rank replaces the current identity. A private answer belongs only to the old one.
          this.db.tasteAnswers = this.db.tasteAnswers?.filter(({ answer }) => answer.kind !== 'ranking' || answer.rankingId !== row.id);
          row.id = this.nextId('rank');
          row.createdAt = at;
          row.updatedAt = at;
          if (note !== undefined) row.note = note;
          // Left out, the place is kept (it is keyed by user and Bev, not by this row); a venue
          // replaces it and null removes it.
          if (input.venueId !== undefined) this.putLocation(me.id, row.bevId, input.venueId);
          // Historical posts and their engagement survive re-ranking.
          this.logPlacement(me, row.id, row.bevId, input.comparisons, at, true, photoUrls, input.photoAssetIds, order);
          this.recommendationOutcome(me.id, row.bevId, 'reranked');
          return { ranking: this.toRanking(row), bucketSize: next.length };
        },
        true,
      ),

    updateNote: (bevId: string, note: string) =>
      this.call(
        'rankings.updateNote',
        () => {
          const me = this.requireUser();
          const row = this.rankingOf(me.id, bevId) ?? fail('not_found', "You haven't ranked this Bev");
          const n = (note ?? '').trim();
          if (n.length > NOTE_MAX) invalid('note', `Notes are up to ${NOTE_MAX} characters`);
          row.note = n || null;
          row.updatedAt = this.nowIso();
        },
        true,
      ),

    removeRanking: (bevId: string) =>
      this.call(
        'rankings.removeRanking',
        () => {
          const me = this.requireUser();
          const row = this.rankingOf(me.id, bevId) ?? fail('not_found', "You haven't ranked this Bev");
          this.db.rankings = this.db.rankings.filter((r) => r !== row);
          this.db.tasteAnswers = this.db.tasteAnswers?.filter(({ answer }) => answer.kind !== 'ranking' || answer.rankingId !== row.id);
          const removedPosts=new Set(this.db.feed.filter(e=>e.actorId===me.id&&e.bevId===row.bevId&&this.db.tastingPosts?.[e.id]?.record.kind!=='occasion').map(e=>e.id));
          this.db.feed=this.db.feed.filter(e=>!removedPosts.has(e.id));
          for(const id of removedPosts)delete this.db.tastingPosts?.[id];
          this.notificationRows=this.notificationRows.filter(n=>!n.feedEventId||!removedPosts.has(n.feedEventId));
          this.pushOutbox=this.pushOutbox.filter(p=>!p.feedEventId||!removedPosts.has(p.feedEventId));
          this.recommendationOutcome(me.id, row.bevId, 'ranking_removed');
          this.writeBucket(me.id, row.bucket, this.bucketIds(me.id, row.bucket));
          // The place goes with the ranking (bev_locations_follow_ranking_delete).
          this.putLocation(me.id, row.bevId, null);
        },
        true,
      ),

    setVenue: (bevId: string, venueId: string | null) =>
      this.call(
        'rankings.setVenue',
        (): Venue | null => {
          const me = this.requireUser();
          const row = this.rankingOf(me.id, bevId) ?? fail('not_found', "You haven't ranked this Bev");
          return this.putLocation(me.id, row.bevId, venueId);
        },
        true,
      ),

    getVenue: (bevId: string) =>
      this.call('rankings.getVenue', (): Venue | null => {
        const me = this.requireUser();
        return this.rankingOf(me.id, bevId) ? this.venueOf(me.id, bevId) : null;
      }),

    locationSummary: () =>
      this.call('rankings.locationSummary', (): BevLocationSummary => {
        const me = this.requireUser();
        const mine = this.db.rankings.filter((r) => r.userId === me.id);
        const located = new Set(this.locationRows().filter((l) => l.userId === me.id).map((l) => l.bevId));
        return { rankedCount: mine.length, locatedCount: mine.filter((r) => located.has(r.bevId)).length };
      }),
  };

  // -------------------------------------------------------------------------
  // Want to Try, feed, leaderboard, recommendations, meta
  // -------------------------------------------------------------------------

  wantToTry: WantToTryApi = {
    list: (page?: import('@bevi/shared').WantToTryListParams) =>
      this.call('wantToTry.list', () => {
        const me = this.requireUser();
        if ((page?.query?.length ?? 0) > 200) invalid('query', 'Search must be at most 200 characters');
        const query = page?.query?.trim().toLowerCase() ?? '';
        const rows = this.db.wantToTry
          .filter((w) => w.userId === me.id)
          .filter((w) => {
            const b = this.bev(w.bevId);
            return this.visible(b, me) && (!page?.categoryId || b.categoryId === page.categoryId)
              && (!query || [b.name, b.brand, b.flavor].join(' ').toLowerCase().includes(query));
          })
          .sort((a, z) => z.savedAt.localeCompare(a.savedAt))
          .map((w) => {
            const via = w.viaUserId ? this.db.users.find((u) => u.id === w.viaUserId) : undefined;
            return { bev: this.toSummary(this.bev(w.bevId)), savedAt: w.savedAt, via: via ? this.toProfile(via, me) : null };
          });
        return paginate(rows, page, 50);
      }),

    add: (bevId: string, viaUserId?: string) =>
      this.call(
        'wantToTry.add',
        () => {
          const me = this.requireUser();
          const bev = this.bev(bevId);
          this.requireVisible(bev, me);
          if (this.db.wantToTry.some((w) => w.userId === me.id && w.bevId === bevId)) return;
          const via = viaUserId && viaUserId !== me.id && this.db.users.some((u) => u.id === viaUserId) ? viaUserId : null;
          const at = this.nowIso();
          this.db.wantToTry.push({ userId: me.id, bevId, savedAt: at, viaUserId: via });
          this.recommendationOutcome(me.id, bevId, 'saved');
        },
        true,
      ),

    remove: (bevId: string) =>
      this.call(
        'wantToTry.remove',
        () => {
          const me = this.requireUser();
          if (this.db.wantToTry.some((w) => w.userId === me.id && w.bevId === bevId)) this.recommendationOutcome(me.id, bevId, 'unsaved');
          this.db.wantToTry = this.db.wantToTry.filter((w) => !(w.userId === me.id && w.bevId === bevId));
        },
        true,
      ),
  };

  /** Whose posts the caller may see (feed_event_visible): themselves and the users they follow. */
  private feedActors(me: FakeUser): Set<string> {
    return new Set([me.id, ...this.db.follows.filter((f) => f.followerId === me.id).map((f) => f.followeeId)]);
  }

  /**
   * feed_also_bevd: the people `me` follows, other than the post's actor (and never `me`), who
   * have ranked the Bev. All of them are counted; the first ALSO_BEVD_MAX are listed with their
   * own score and bucket, the most recently ranked first. A tie on the timestamp goes to the
   * ranking written later (its id's sequence number), for the reason `followedBy` gives.
   */
  private alsoBevd(me: FakeUser, actorId: string, bevId: string): Pick<FeedItem, 'alsoBevdBy' | 'alsoBevdCount'> {
    const written = (r: FakeRanking) => Number(r.id.split('-')[1]);
    const friends = this.db.rankings
      .filter(
        (r) => r.bevId === bevId && r.userId !== actorId && r.userId !== me.id && this.isFollowing(me.id, r.userId),
      )
      .sort((a, z) => z.createdAt.localeCompare(a.createdAt) || written(z) - written(a));
    return {
      alsoBevdBy: friends.slice(0, ALSO_BEVD_MAX).map(
        (r): FriendScore => ({ profile: this.toProfile(this.user(r.userId), me), score: r.score, bucket: r.bucket }),
      ),
      alsoBevdCount: friends.length,
    };
  }

  /** get_feed's rows for these actors, newest first, age-gated like the SQL. */
  private feedItems(me: FakeUser, actors: Set<string>): FeedItem[] {
    const saved = new Set(this.db.wantToTry.filter((w) => w.userId === me.id).map((w) => w.bevId));
    const likes = this.db.likes ?? [];
    const items: FeedItem[] = [];
    const events = this.db.feed
      .filter((e) => actors.has(e.actorId))
      .sort((a, z) => z.createdAt.localeCompare(a.createdAt) || Number(z.id.split('-')[1]) - Number(a.id.split('-')[1]));
    for (const e of events) {
      const actor = this.db.users.find((u) => u.id === e.actorId);
      const bev = this.db.bevs.find((b) => b.id === e.bevId);
      if (!actor || !bev || !this.visible(bev, me) || this.blockedBetween(me.id, actor.id)) continue;
      // The feed carries rankings only (contract 2.0.0): a save is never a post.
      const tasting=this.db.tastingPosts?.[e.id]?.record;
      const r = tasting ?? (e.type === 'RANKING' ? this.rankingOf(e.actorId, e.bevId) : undefined);
      if (!r) continue; // ranking since removed
      items.push({
        id: e.id,
        type: e.type,
        actor: this.toProfile(actor, me),
        bev: this.toSummary(bev),
        score: r.score,
        bucket: r.bucket,
        note: r.note,
        createdAt: e.createdAt,
        inMyWantToTry: saved.has(bev.id),
        likeCount: likes.filter((l) => l.feedEventId === e.id).length,
        likedByMe: likes.some((l) => l.feedEventId === e.id && l.userId === me.id),
        commentCount: this.liveComments(e.id, me).length,
        // The first seven, oldest first, as get_feed returns them.
        // 3.30.0: top-level comments only; commentCount above still counts replies.
        comments: this.liveComments(e.id, me)
          .filter((c) => !c.parentId)
          .slice(0, FEED_INLINE_COMMENTS)
          .map((c) => this.toComment(c, me)),
        // Relative to the caller, whoever's page this is. The Bev is visible to `me` (checked
        // above), which is the only age gate the SQL applies to it too.
        ...this.alsoBevd(me, e.actorId, bev.id),
        venue: tasting ? tasting.venue : this.venueOf(e.actorId, bev.id),
        ...(tasting?{tasting}:{}),
      });
    }
    return items;
  }

  /**
   * get_explore's scope: the users up to two follows away, minus the caller and everyone the
   * caller already follows -- so an Explore post is always a stranger's, and never one the feed
   * has already shown. Below EXPLORE_GLOBAL_FALLBACK_USERS users the two-hop set would be empty
   * for almost everyone, so it widens to all users, with the same two exclusions (D-01).
   */
  private exploreAuthors(me: FakeUser): Set<string> {
    const following = (id: string) => this.db.follows.filter((f) => f.followerId === id).map((f) => f.followeeId);
    const direct = new Set(following(me.id));
    const twoHops = new Set(direct);
    for (const id of direct) for (const id2 of following(id)) twoHops.add(id2);
    const candidates =
      this.db.users.length < EXPLORE_GLOBAL_FALLBACK_USERS ? this.db.users.map((u) => u.id) : [...twoHops];
    return new Set(candidates.filter((id) => id !== me.id && !direct.has(id) && !this.blockedBetween(me.id, id)));
  }

  /**
   * get_explore's rows: hottest first (§10.4), age-gated like the feed, and with no like or
   * comment data at all -- an Explore post is read-only (D-15).
   */
  private explorePosts(me: FakeUser): ExplorePost[] {
    const authors = this.exploreAuthors(me);
    const saved = new Set(this.db.wantToTry.filter((w) => w.userId === me.id).map((w) => w.bevId));
    const likes = this.db.likes ?? [];
    const now = Date.parse(this.nowIso());
    const rows: { post: ExplorePost; hot: number; seq: number }[] = [];
    for (const e of this.db.feed) {
      if (!authors.has(e.actorId)) continue;
      const actor = this.db.users.find((u) => u.id === e.actorId);
      const bev = this.db.bevs.find((b) => b.id === e.bevId);
      if (!actor || !bev || !this.visible(bev, me)) continue;
      // Rankings only, as in the feed.
      const tasting=this.db.tastingPosts?.[e.id]?.record;
      const r = tasting ?? (e.type === 'RANKING' ? this.rankingOf(e.actorId, e.bevId) : undefined);
      if (!r) continue;
      rows.push({
        // Like counts order the rows and never leave the server (D-15).
        hot: exploreHotness(
          likes.filter((l) => l.feedEventId === e.id).length,
          (now - Date.parse(e.createdAt)) / 3_600_000,
        ),
        seq: Number(e.id.split('-')[1]),
        post: {
          id: e.id,
          type: e.type,
          actor: this.toProfile(actor, me),
          bev: this.toSummary(bev),
          score: r.score,
          bucket: r.bucket,
          note: r.note,
          createdAt: e.createdAt,
          inMyWantToTry: saved.has(bev.id),
          venue: tasting ? tasting.venue : this.venueOf(e.actorId, bev.id),
          ...(tasting?{tasting}:{}),
        },
      });
    }
    // `hot desc, id desc`: the id keeps the order total, so paging cannot repeat a row.
    rows.sort((a, z) => z.hot - a.hot || z.seq - a.seq);
    return rows.map((x) => x.post);
  }

  feed: FeedApi = {
    getFeed: (page?: PageParams) =>
      this.call('feed.getFeed', () => {
        const me = this.requireUser();
        return paginate(this.feedItems(me, this.feedActors(me)), page, 20);
      }),

    listUser: (userId: string, page?: PageParams) =>
      this.call('feed.listUser', () => {
        const me = this.requireUser();
        this.visibleUser(userId, me);
        // feed_event_visible: only the caller's own and followed users' posts; anyone else's page is empty.
        const actors = this.feedActors(me).has(userId) ? new Set([userId]) : new Set<string>();
        return paginate(this.feedItems(me, actors), page, 20);
      }),

    // Popularity order, not time order, and read-only rows (D-15). Paging is by offset over that
    // order, as get_explore pages: the real one also freezes the clock in its cursor, which the
    // fake has no need of (its ordering only moves when a test moves it).
    getExplore: (page?: PageParams) =>
      this.call('feed.getExplore', () => {
        const me = this.requireUser();
        return paginate(this.explorePosts(me), page, 20);
      }),

    getFeatured: () =>
      this.call('feed.getFeatured', () => {
        const me = this.requireUser();
        const now = this.nowIso();
        return this.db.featured
          .filter((f) => f.startsAt <= now && (f.endsAt === null || f.endsAt > now))
          .map((f) => ({ f, b: this.db.bevs.find((b) => b.id === f.bevId) }))
          .filter((x): x is { f: (typeof x)['f']; b: FakeBev } => !!x.b && this.visible(x.b, me))
          .map(({ f, b }) => ({ bev: this.toSummary(b), heroImageUrl: f.heroImageUrl, tagline: f.tagline, startsAt: f.startsAt, endsAt: f.endsAt }));
      }),

    // As get_bev_of_period: among Bevs ranked in the period (New York day / ISO week), the best
    // current Bayesian score, then more rankings in the period, more raters, name, id. An empty
    // current period falls back to the latest one with a ranking.
    getBevOfPeriod: () =>
      this.call('feed.getBevOfPeriod', (): BevOfPeriod => {
        const me = this.requireUser();
        const now = this.nowIso();
        const { global, byBev } = this.aggregates();
        const m = globalPrior(global);
        const bevs = new Map(this.db.bevs.filter((b) => this.visible(b, me)).map((b) => [b.id, b]));
        const days = this.db.rankings
          .filter((r) => r.createdAt <= now && bevs.has(r.bevId))
          .map((r) => ({ bevId: r.bevId, day: localDayKey(r.createdAt, BEV_OF_PERIOD_ZONE) }));
        const today = localDayKey(now, BEV_OF_PERIOD_ZONE);

        const winner = (periodOf: (day: string) => string): PeriodWinner | null => {
          if (days.length === 0) return null;
          const start = days.map((r) => periodOf(r.day)).reduce((a, k) => (k > a ? k : a));
          const inPeriod = new Map<string, number>();
          for (const r of days) if (periodOf(r.day) === start) inPeriod.set(r.bevId, (inPeriod.get(r.bevId) ?? 0) + 1);
          const rows = [...inPeriod].map(([bevId, k]) => {
            const s = populationStats(byBev.get(bevId) ?? []);
            return { bevId, k, n: s.n, name: bevs.get(bevId)!.name, bayes: bayesianAverage(s.mean, s.n, { m, C: BAYES_C }) };
          });
          rows.sort(
            (a, z) => z.bayes - a.bayes || z.k - a.k || z.n - a.n || codePointOrder(a.name, z.name) || codePointOrder(a.bevId, z.bevId),
          );
          const w = rows[0]!;
          return {
            // The score it won with, set even below MIN_RATERS (toSummary would give null).
            bev: { ...this.toSummary(bevs.get(w.bevId)!), bayesScore: round2(w.bayes) },
            periodStart: start,
            rankingsInPeriod: w.k,
            isCurrent: start === periodOf(today),
          };
        };
        return { day: winner((d) => d), week: winner(isoWeekStart) };
      }),

    // get_post (T-31): the one post, exactly as this caller's feed would show it, or not_found when
    // it is gone or not theirs to see (feed_event_visible: own or followed, no block, the age gate).
    getPost: (id: string) =>
      this.call('feed.getPost', (): FeedItem => {
        const me = this.requireUser();
        const e = this.visibleFeedEvent(id, me);
        return this.feedItems(me, new Set([e.actorId])).find((item) => item.id === e.id) ?? fail('not_found', 'No such post');
      }),

    like: (id: string) =>
      this.call(
        'feed.like',
        () => {
          const me = this.requireUser();
          const e = this.visibleFeedEvent(id, me);
          const likes = (this.db.likes ??= []);
          if (!likes.some((l) => l.userId === me.id && l.feedEventId === id)) {
            likes.push({ userId: me.id, feedEventId: id });
            this.notify(e.actorId, me.id, 'like', id, null);
          }
        },
        true,
      ),

    unlike: (id: string) =>
      this.call(
        'feed.unlike',
        () => {
          const me = this.requireUser();
          const likes = this.db.likes ?? [];
          // Your own like can always be taken back, as in unlike_post (A-02).
          if (!likes.some((l) => l.userId === me.id && l.feedEventId === id)) {
            this.visibleFeedEvent(id, me);
            return;
          }
          this.db.likes = likes.filter((l) => !(l.userId === me.id && l.feedEventId === id));
        },
        true,
      ),
  };

  // Comments (S-03), as add_comment / delete_comment / get_comments do them (20261014000300).
  comments: CommentsApi = {
    list: (eventId: string, page?: PageParams) =>
      this.call('comments.list', () => {
        const me = this.requireUser();
        this.visibleFeedEvent(eventId, me);
        // Newest first, keyset-paged like get_comments (`p_before_id`): a comment added meanwhile
        // never shifts a later page.
        // get_comments and packages/api's MAX_LIMIT cap a page at 50.
        const limit = clamp(Math.floor(page?.limit ?? 20), 1, 50);
        let before = Infinity;
        if (page?.cursor) {
          const m = /^c:(\d+)$/.exec(page.cursor);
          if (!m) invalid('cursor', 'Malformed cursor');
          before = Number(m[1]);
        }
        const rows = this.liveComments(eventId, me)
          .reverse()
          .filter((c) => commentSeq(c) < before)
          .slice(0, limit);
        const last = rows[rows.length - 1];
        return {
          items: rows.map((c) => this.toComment(c, me)),
          nextCursor: rows.length === limit && last ? `c:${commentSeq(last)}` : null,
        };
      }),

    add: (eventId: string, body: string) =>
      this.call(
        'comments.add',
        () => {
          const me = this.requireUser();
          const e = this.visibleFeedEvent(eventId, me);
          const text = this.commentBody(body);
          const row: FakeComment = { id: this.nextId('comment'), feedEventId: eventId, userId: me.id, body: text, createdAt: this.nowIso() };
          (this.db.comments ??= []).push(row);
          this.notify(e.actorId, me.id, 'comment', eventId, row.id);
          return this.toComment(row, me);
        },
        true,
      ),

    remove: (id: string) =>
      this.call(
        'comments.remove',
        () => {
          const me = this.requireUser();
          // Own comments only; removing one already removed is a no-op.
          const row = (this.db.comments ?? []).find((c) => c.id === id && c.userId === me.id);
          if (!row) fail('not_found', 'No such comment');
          // 3.30.0: a top-level comment takes its replies with it.
          if (!row.deleted) for (const c of this.db.comments ?? []) if (c.parentId === row.id) c.deleted = true;
          row.deleted = true;
        },
        true,
      ),

    threads: (eventId: string, page?: PageParams) =>
      this.call('comments.threads', () => {
        const me = this.requireUser();
        this.visibleFeedEvent(eventId, me);
        // Newest first, keyset-paged like get_comment_threads (`p_before_id`).
        const limit = clamp(Math.floor(page?.limit ?? 20), 1, 50);
        let before = Infinity;
        if (page?.cursor) {
          const m = /^t:(\d+)$/.exec(page.cursor);
          if (!m) invalid('cursor', 'Malformed cursor');
          before = Number(m[1]);
        }
        const rows = this.liveComments(eventId, me)
          .filter((c) => !c.parentId)
          .reverse()
          .filter((c) => commentSeq(c) < before)
          .slice(0, limit);
        const last = rows[rows.length - 1];
        return {
          items: rows.map((c) => this.toComment(c, me)),
          nextCursor: rows.length === limit && last ? `t:${commentSeq(last)}` : null,
        };
      }),

    replies: (commentId: string, page?: PageParams) =>
      this.call('comments.replies', () => {
        const me = this.requireUser();
        const parent = this.visibleComment(commentId, me);
        if (parent.parentId) fail('not_found', 'A reply has no thread of its own');
        // Oldest first, keyset-paged like get_comment_replies (`p_after_id`).
        const limit = clamp(Math.floor(page?.limit ?? 20), 1, 50);
        let after = -Infinity;
        if (page?.cursor) {
          const m = /^r:(\d+)$/.exec(page.cursor);
          if (!m) invalid('cursor', 'Malformed cursor');
          after = Number(m[1]);
        }
        const rows = this.liveComments(parent.feedEventId, me)
          .filter((c) => c.parentId === parent.id && commentSeq(c) > after)
          .slice(0, limit);
        const last = rows[rows.length - 1];
        return {
          items: rows.map((c) => this.toComment(c, me)),
          nextCursor: rows.length === limit && last ? `r:${commentSeq(last)}` : null,
        };
      }),

    reply: (commentId: string, body: string) =>
      this.call(
        'comments.reply',
        () => {
          const me = this.requireUser();
          const target = this.visibleComment(commentId, me);
          const rootId = target.parentId ?? target.id;
          if (rootId !== target.id) this.visibleComment(rootId, me);
          const text = this.commentBody(body);
          const row: FakeComment = {
            id: this.nextId('comment'),
            feedEventId: target.feedEventId,
            userId: me.id,
            body: text,
            createdAt: this.nowIso(),
            parentId: rootId,
            ...(target.userId !== me.id ? { replyToUserId: target.userId } : {}),
          };
          (this.db.comments ??= []).push(row);
          // notify_on_comment tells the post's author, unless the reply answers them: then
          // notify_on_reply's 'reply' says it instead.
          const e = this.visibleFeedEvent(target.feedEventId, me);
          if (e.actorId !== row.replyToUserId) this.notify(e.actorId, me.id, 'comment', target.feedEventId, row.id);
          if (row.replyToUserId) this.notify(row.replyToUserId, me.id, 'reply', target.feedEventId, row.id);
          return this.toComment(row, me);
        },
        true,
      ),

    like: (commentId: string) =>
      this.call(
        'comments.like',
        () => {
          const me = this.requireUser();
          const c = this.visibleComment(commentId, me);
          const likes = (this.db.commentLikes ??= []);
          if (likes.some((l) => l.commentId === commentId && l.userId === me.id)) return;
          likes.push({ commentId, userId: me.id });
          // notify_on_comment_like.
          this.notify(c.userId, me.id, 'comment_like', c.feedEventId, c.id);
        },
        true,
      ),

    unlike: (commentId: string) =>
      this.call(
        'comments.unlike',
        () => {
          const me = this.requireUser();
          this.db.commentLikes = (this.db.commentLikes ?? []).filter((l) => !(l.commentId === commentId && l.userId === me.id));
        },
        true,
      ),
  };

  leaderboard: LeaderboardApi = {
    bevs: (params = {}) =>
      this.call('leaderboard.bevs', () => {
        const me = this.requireUser();
        const { global, byBev, byCategory } = this.aggregates();
        const m = params.categoryId
          ? categoryPrior(populationStats(byCategory.get(params.categoryId) ?? []), global)
          : globalPrior(global);
        const bevs = this.db.bevs.filter((b) => this.visible(b, me) && (!params.categoryId || b.categoryId === params.categoryId));
        const input = bevs.map((b) => {
          const s = populationStats(byBev.get(b.id) ?? []);
          return { bevId: b.id, n: s.n, name: b.name, bayes: bayesianAverage(s.mean, s.n, { m, C: BAYES_C }) };
        });
        const byId = new Map(input.map((r) => [r.bevId, r]));
        const bevById = new Map(bevs.map((b) => [b.id, b]));
        const rows = leaderboardOrder(input).map((bevId, i) => {
          const r = byId.get(bevId)!;
          const bayesScore = round2(r.bayes);
          return {
            rank: i + 1,
            // On a category board the prior is the category's, so the row's score can differ from
            // the Bev's global score; the summary carries the board's score so the two agree.
            bev: { ...this.toSummary(bevById.get(bevId)!), bayesScore },
            bayesScore,
            ratingCount: r.n,
            myScore: this.rankingOf(me.id, bevId)?.score ?? null,
          };
        });
        return paginate(rows, params.page, 50);
      }),

    users: (page?: PageParams) =>
      this.call('leaderboard.users', () => {
        const me = this.requireUser();
        // get_user_leaderboard (IS-7): rows across a block drop out, and the others keep their global
        // rank rather than being renumbered.
        const rows = this.userBoard()
          .filter((r) => !this.blockedBetween(me.id, r.u.id))
          .map((r) => ({
          rank: r.rank,
          profile: this.toProfile(r.u, me),
          points: r.points,
          bevsRanked: r.bevsRanked,
          currentStreak: r.streak.current,
        }));
        return paginate(rows, page, 50);
      }),

    // get_friends_leaderboard: the caller and the people they follow, on the same board. Someone
    // with no rankings is Unranked there too, the caller included.
    friends: (page?: PageParams) =>
      this.call('leaderboard.friends', () => {
        const me = this.requireUser();
        const members = this.db.users.filter((u) => u.id === me.id || this.isFollowing(me.id, u.id));
        const rows = this.userBoard(members).map((r) => ({
          rank: r.rank,
          profile: this.toProfile(r.u, me),
          points: r.points,
          bevsRanked: r.bevsRanked,
          currentStreak: r.streak.current,
        }));
        return paginate(rows, page, 50);
      }),
  };

  lists: NonNullable<BeviApi['lists']> = {
    listMine:()=>this.call('lists.listMine',()=>{
      const me=this.requireUser();return Object.entries(this.db.namedLists??{}).filter(([,l])=>l.userId===me.id).map(([id,l])=>this.namedListMeta(id,l));
    }),
    create:(name)=>this.call('lists.create',()=>{
      const me=this.requireUser();if(!name.trim()||name.trim().length>80)invalid('name','Enter a list name of up to 80 characters.');
      const lists=(this.db.namedLists??={});if(Object.values(lists).filter((l)=>l.userId===me.id).length>=20)invalid('listLimit','Keep up to 20 lists.');
      const id=this.nextId('list');const list={userId:me.id,name:name.trim(),createdAt:this.nowIso(),updatedAt:this.nowIso(),shareToken:null,bevIds:[]};
      lists[id]=list;return this.namedListMeta(id,list);
    },true),
    rename:(id,name)=>this.call('lists.rename',()=>{
      const list=this.namedListRecord(id,undefined,true);if(!name.trim()||name.trim().length>80)invalid('name','Enter a list name of up to 80 characters.');
      list.name=name.trim();list.updatedAt=this.nowIso();return this.namedListMeta(id,list);
    },true),
    remove:(id)=>this.call('lists.remove',()=>{this.namedListRecord(id,undefined,true);delete this.db.namedLists![id];},true),
    get:(id,token)=>this.call('lists.get',()=>{
      const me=this.requireUser();const list=this.namedListRecord(id,token);const seen=new Set<string>();
      const items=list.bevIds.flatMap((raw,position)=>{
        const canonical=this.resolvedBevId(raw);const bev=this.db.bevs.find((b)=>b.id===canonical);
        if(!bev||seen.has(canonical)||!this.visible(bev,me)||(bev.status!==undefined&&bev.status!=='active'))return [];
        seen.add(canonical);return [{bev:this.toSummary(bev),position,ranked:!!this.rankingOf(me.id,canonical),saved:this.db.wantToTry.some((w)=>w.userId===me.id&&w.bevId===canonical)}];
      });return {list:this.namedListMeta(id,list),items};
    }),
    addBev:(id,bevId)=>this.call('lists.addBev',()=>{
      const me=this.requireUser();const list=this.namedListRecord(id,undefined,true);bevId=this.resolvedBevId(bevId);const bev=this.bev(bevId);this.requireVisible(bev,me);
      if(bev.status!==undefined&&bev.status!=='active')fail('not_found','No such Bev');
      if(list.bevIds.some((i)=>this.resolvedBevId(i)===bevId))return;
      if(list.bevIds.length>=200)invalid('itemLimit','Keep up to 200 drinks in a list.');list.bevIds.push(bevId);list.updatedAt=this.nowIso();
    },true),
    removeBev:(id,bevId)=>this.call('lists.removeBev',()=>{
      const list=this.namedListRecord(id,undefined,true);const canonical=this.resolvedBevId(bevId);
      list.bevIds=list.bevIds.filter((i)=>this.resolvedBevId(i)!==canonical);list.updatedAt=this.nowIso();
    },true),
    moveBev:(id,bevId,before)=>this.call('lists.moveBev',()=>{
      const list=this.namedListRecord(id,undefined,true);const canonical=this.resolvedBevId(bevId);const raw=list.bevIds.find((i)=>this.resolvedBevId(i)===canonical);
      if(!raw)fail('not_found','No such list drink');if(before!==null&&this.resolvedBevId(before)===canonical)return;
      const next=list.bevIds.filter((i)=>i!==raw);const at=before===null?next.length:next.findIndex((i)=>this.resolvedBevId(i)===this.resolvedBevId(before));
      if(at<0)fail('conflict','List order changed');next.splice(at,0,raw!);list.bevIds=next;list.updatedAt=this.nowIso();
    },true),
    setSharing:(id,shared)=>this.call('lists.setSharing',()=>{
      const list=this.namedListRecord(id,undefined,true);list.shareToken=shared?(list.shareToken??this.nextId('share')):null;
      list.updatedAt=this.nowIso();return this.namedListMeta(id,list);
    },true),
  };

  recs: RecsApi = {
    setTasteFeedback: (input) => this.call('recs.setTasteFeedback', () => {
      const me = this.requireUser();
      if (!this.appConfig.tasteFeedbackEnabled) fail('unsupported', 'Taste feedback is unavailable');
      if (!isTasteFeedback(input)) invalid('feedback', 'Invalid taste feedback');
      const bevId = this.resolvedBevId(input.bevId);
      const b = this.bev(bevId);
      if (!this.visible(b, me) || (b.status && b.status !== 'active')) fail('not_found', 'No such Bev');
      const ranking = this.rankingOf(me.id, bevId);
      if (input.kind === 'hidden') {
        const hidden = this.db.hiddenRecommendations?.[me.id] ?? [];
        if (ranking || !hidden.some((id) => this.resolvedBevId(id) === bevId)) fail('conflict', 'This suggestion changed');
      } else {
        if (!ranking || ranking.id !== input.rankingId) fail('conflict', 'This ranking changed');
        if ((input.reason && ranking.bucket !== 'DISLIKED') || (input.orderAgain !== null && ranking.bucket === 'DISLIKED')) {
          invalid('feedback', 'This question does not apply to this ranking');
        }
        if (input.orderAgain !== null && !Object.values(this.db.tastingPosts ?? {}).some((post) =>
          post.userId === me.id && post.rankingId === ranking.id && post.record.order)) {
          fail('conflict', 'The order is no longer available');
        }
      }
      const answers = (this.db.tasteAnswers ?? []).filter(({ ownerId, answer }) =>
        ownerId !== me.id || answer.kind !== input.kind || this.resolvedBevId(answer.bevId) !== bevId);
      if (input.reason || (input.kind === 'ranking' && input.orderAgain !== null)) {
        answers.push({ ownerId: me.id, answer: { ...input, bevId } });
      }
      this.db.tasteAnswers = answers;
    }, true),
    dismiss: (bevId) => this.call('recs.dismiss', () => {
      const me = this.requireUser(); bevId = this.resolvedBevId(bevId); const bev = this.bev(bevId); this.requireVisible(bev, me);
      if (bev.status !== undefined && bev.status !== 'active') fail('not_found', 'No such Bev');
      const hidden = (this.db.hiddenRecommendations ??= {});
      hidden[me.id] = [...new Set([...(hidden[me.id] ?? []), bevId])];
    }, true),
    restore: (bevId) => this.call('recs.restore', () => {
      const me = this.requireUser(); const hidden = (this.db.hiddenRecommendations ??= {});
      hidden[me.id] = (hidden[me.id] ?? []).filter((id) => this.resolvedBevId(id) !== this.resolvedBevId(bevId));
      this.db.tasteAnswers = this.db.tasteAnswers?.filter(({ ownerId, answer }) =>
        ownerId !== me.id || answer.kind !== 'hidden' || this.resolvedBevId(answer.bevId) !== this.resolvedBevId(bevId));
    }, true),
    resetHidden: () => this.call('recs.resetHidden', () => {
      const me = this.requireUser(); (this.db.hiddenRecommendations ??= {})[me.id] = [];
      this.db.tasteAnswers = this.db.tasteAnswers?.filter(({ ownerId, answer }) => ownerId !== me.id || answer.kind !== 'hidden');
    }, true),
    recordImpressions: (requestId, rows) => this.call('recs.recordImpressions', () => {
      const me = this.requireUser(); const request = this.db.recommendationRequests?.[requestId];
      if (!request || request.userId !== me.id) fail('not_found', 'No such recommendation request');
      const impressions = (this.db.recommendationImpressions ??= []);
      for (const row of rows) {
        if (!request!.items.some((r) => r.bevId === row.bevId) || !Number.isInteger(row.position) || row.position < 0 || row.position > 49) invalid('rows', 'Invalid impression');
      }
      for (const row of rows) {
        if (!impressions.some((r) => r.requestId === requestId && r.bevId === row.bevId)) impressions.push({ requestId, ...row, at: this.nowIso() });
      }
    }, true),
    // @bevi/ranking's recommend() over the snapshot, seeded with userId + ':' + the local day
    // (profile timezone) so the list is stable within a day (§8.11). The contract's reasons are
    // @bevi/ranking's RecommendationReason values, so they map one to one; the app owns the copy.
    getRecommendations: (params = {}) =>
      this.call('recs.getRecommendations', () => {
        const me = this.requireUser();
        const generatedAt = this.nowIso();
        const basedOnCount = this.db.rankings.filter((r) => r.userId === me.id).length;
        const hiddenIds = [...new Set((this.db.hiddenRecommendations?.[me.id] ?? []).map((id) => this.resolvedBevId(id)))];
        const ineligible = this.db.bevs.filter((b) => b.status !== undefined && b.status !== 'active').map((b) => b.id);
        const base = { generatedAt, basedOnCount, rankingVersion: RANKING_VERSION, hiddenCount: hiddenIds.length };
        if (basedOnCount < MIN_N_USER) return { ...base, items: [] };
        const limit = clamp(Math.floor(params.limit ?? RECOMMEND_N), 1, 50);
        const seed = `${me.id}:${localDayKey(generatedAt, me.timezone)}`;
        const items: Recommendation[] = recommend(this.snapshot(), me.id, { ordering: 'personal', n: limit, seed, categoryId: params.categoryId, excludeBevIds: [...hiddenIds, ...ineligible] }).map((r) => ({
          bev: this.toSummary(this.bev(r.bevId)),
          ...(r.suggestedOrder ? { suggestedOrder: r.suggestedOrder } : {}),
          ...(r.sweetnessMatch ? { sweetnessMatch: r.sweetnessMatch } : {}),
          predictedScore: round2(r.score),
          confidence: r.confidence,
          reason: r.reason,
          isExploration: r.isExploration,
          generatedAt,
        }));
        const requestId = this.nextId('recommendation');
        (this.db.recommendationRequests ??= {})[requestId] = { userId: me.id, items: items.map((r, position) => ({ bevId: r.bev.id, position })), createdAt: generatedAt };
        this.commit();
        return { ...base, items, requestId };
      }),

    refresh: () =>
      this.call('recs.refresh', () => {
        this.requireUser();
      }),
  };

  /**
   * A-08 half 2. The three venue tables have RLS on with no policy in the real
   * backend, so `venues_in_view` / `venue_detail` / `venue_neighborhoods` are
   * the whole surface there -- and the age gate lives in them. These mirror
   * that: the gate is on the ASSORTMENT, so a venue whose every Bev is
   * alcoholic has nothing to show a minor and therefore no pin.
   */
  venues: VenuesApi = {
    nearbySaved: (near, options) => this.call('venues.nearbySaved', () => {
      const me = this.requireUser();
      if (!this.appConfig.venueHighlightsEnabled) return [];
      if (!(Math.abs(near.lat) <= 90 && Math.abs(near.lng) <= 180)) invalid('position', 'Not a position');
      const centre = { lat: Math.round(near.lat * 1000) / 1000, lng: Math.round(near.lng * 1000) / 1000 };
      return this.venueRows()
        .filter((v) => !v.hidden && (v.placeType === 'cafe' || v.placeType === 'store'))
        .flatMap((v) => {
          const distance = distanceMeters(centre, v);
          if (distance > 2100 || (!options?.forMonitoring && v.hoursKnown && openAt(v.hoursOsm, this.now()) === false)) return [];
          const menu = this.savedMenu(v.id, me);
          return menu.savedCount ? [{ venue: this.toVenue(v), distance, ...menu }] : [];
        })
        .sort((a, b) => a.distance - b.distance || compareCodePoints(a.venue.id, b.venue.id))
        .slice(0, 50)
        .map(({ distance, ...row }) => ({ ...row, distanceMeters: Math.round(distance) }));
    }),
    highlights: ids => this.call('venues.highlights', (): VenueHighlight[] => {
      const me = this.requireUser();
      if (!this.appConfig.venueHighlightsEnabled) return [];
      const requested = new Set(ids);
      if (requested.size > MAX_HIGHLIGHT_VENUES) invalid('venueIds', 'Too many venues');
      const hidden = new Set((this.db.hiddenRecommendations?.[me.id] ?? []).map(id=>this.resolvedBevId(id)));
      const savedAt = new Map(this.db.wantToTry.filter(w=>w.userId===me.id).map(w=>[w.bevId, w.savedAt]));
      const loved = this.scopedLocations(me,'friends').filter(l=>l.ranking.bucket==='LOVED');
      const ratings = (b: FakeBev) => this.aggregates().byBev.get(b.id)?.length ?? 0;
      const estimates = new Map<string,BevPrediction|null>();
      const rows: VenueHighlight[] = [];
      for (const venue of this.venueRows()) {
        if (venue.hidden || !requested.has(venue.id)) continue;
        const menu = this.savedMenu(venue.id,me);
        const friends = new Set<string>();
        const counts = new Map<string,{n:number;latest:string}>();
        for (const {ranking: r,venue: spot} of loved) {
          if (spot.id !== venue.id) continue;
          friends.add(r.userId);
          const entry=counts.get(r.bevId);
          counts.set(r.bevId,{n:(entry?.n ?? 0)+1, latest:entry && entry.latest > r.createdAt ? entry.latest : r.createdAt});
        }
        const favorite = [...counts].sort(([a,x],[b,y])=>y.n-x.n || y.latest.localeCompare(x.latest) || compareCodePoints(a,b))[0]?.[0];
        let prediction: VenueHighlight['prediction'] = null;
        const menuCandidates = this.venueAssortment(venue.id,me)
          .filter(b => (!b.status || b.status==='active') && !hidden.has(b.id) && !this.rankingOf(me.id,b.id))
          .sort((a,b) => (savedAt.get(b.id) ?? '').localeCompare(savedAt.get(a.id) ?? '') ||
            ratings(b)-ratings(a) || compareCodePoints(a.id,b.id)).slice(0,12);
        for (const b of menuCandidates) {
          if (!estimates.has(b.id)) estimates.set(b.id,this.predictionFor(b,me,false));
          const p=estimates.get(b.id);
          if (p && p.confidence >= MAP_PREDICTION_MIN_CONFIDENCE && (!prediction || p.score>prediction.score))
            prediction = {...this.menuDrink(b),score:p.score,confidence:p.confidence};
        }
        if (menu.savedCount || friends.size || prediction) rows.push({venueId:venue.id,...menu,prediction,
          friendCount:friends.size,friendFavorite:favorite ? this.menuDrink(this.bev(favorite)) : null});
      }
      return rows;
    }),
    inView: ({ bounds, zoom, filters }) =>
      this.call('venues.inView', () => {
        const me = this.requireUser();
        // Clamped to the city, not rejected: a map gesture routinely drags the
        // viewport past the coast, and the answer there is "what is inside".
        const south = Math.max(bounds.south, NYC_BOUNDS.south);
        const north = Math.min(bounds.north, NYC_BOUNDS.north);
        const west = Math.max(bounds.west, NYC_BOUNDS.west);
        const east = Math.min(bounds.east, NYC_BOUNDS.east);
        if (south >= north || west >= east) return [];

        const kinds = activeFilter(filters?.kinds);
        const neighborhoods = activeFilter(filters?.neighborhoods);
        const categoryIds = activeFilter(filters?.categoryIds);
        const priceTiers = activeFilter(filters?.priceTiers);

        const pins = this.venueRows()
          .filter((v) => !v.hidden)
          .filter((v) => v.lat >= south && v.lat <= north && v.lng >= west && v.lng <= east)
          .filter((v) => !kinds || kinds.includes(v.kind))
          .filter((v) => !neighborhoods || (v.neighborhood !== null && neighborhoods.includes(v.neighborhood)))
          .flatMap((v) => {
            const assortment = this.venueAssortment(v.id, me).filter(
              (b) =>
                (!categoryIds || categoryIds.includes(b.categoryId)) &&
                (!priceTiers || priceTiers.includes(b.priceTier)),
            );
            // D-13: no assortment, no pin.
            if (assortment.length === 0) return [];

            const scores = assortment.map((b) => this.bayes(b.id));
            const best = scores.filter((x): x is number => x !== null);
            // A prediction only fills the gap for a Bev with no Bayesian score
            // yet; it is not a second opinion on one that has it.
            const predictions = assortment
              .filter((b) => this.bayes(b.id) === null)
              .map((b) => this.predictionFor(b, me, false)?.score ?? null)
              .filter((x): x is number => x !== null);

            const pin: VenuePin = {
              venue: this.toVenue(v),
              bestScore: best.length > 0 ? Math.max(...best) : null,
              predictedScore: predictions.length > 0 ? round2(Math.max(...predictions)) : null,
              openNow: v.hoursKnown ? openAt(v.hoursOsm, this.now()) : null,
              bevCount: assortment.length,
            };
            return [pin];
          })
          .filter((pin) => !filters?.openNow || pin.openNow === true)
          // The cap keeps the best venues, with a deterministic tail.
          .sort(
            (a, b) =>
              (b.bestScore ?? -1) - (a.bestScore ?? -1) ||
              (b.predictedScore ?? -1) - (a.predictedScore ?? -1) ||
              b.bevCount - a.bevCount ||
              compareCodePoints(a.venue.name, b.venue.name) ||
              compareCodePoints(a.venue.id, b.venue.id),
          );

        return pins.slice(0, venuePinCap(zoom));
      }),

    get: (venueId) =>
      this.call('venues.get', () => {
        const me = this.requireUser();
        const v = this.venueRows().find((x) => x.id === venueId && !x.hidden);
        if (!v) fail('not_found', 'No such venue');
        const assortment = this.venueAssortment(v.id, me);
        // A venue whose whole assortment this caller may not see is not_found,
        // not an empty sheet: there was no pin to have tapped.
        if (assortment.length === 0) fail('not_found', 'No such venue');

        return {
          venue: this.toVenue(v),
          openNow: v.hoursKnown ? openAt(v.hoursOsm, this.now()) : null,
          bevs: assortment
            .slice()
            .sort(
              (a, b) =>
                (this.bayes(b.id) ?? -1) - (this.bayes(a.id) ?? -1) ||
                compareCodePoints(a.name, b.name) ||
                compareCodePoints(a.id, b.id),
            )
            .map((b) => this.toSummary(b)),
        };
      }),

    neighborhoods: () =>
      this.call('venues.neighborhoods', () => {
        const me = this.requireUser();
        // Only neighbourhoods with a PINNED venue, so the filter can never
        // offer an option that returns nothing.
        const names = new Set<string>();
        for (const v of this.venueRows()) {
          if (v.hidden || v.neighborhood === null) continue;
          if (this.venueAssortment(v.id, me).length > 0) names.add(v.neighborhood);
        }
        return [...names].sort(compareCodePoints);
      }),

    // BEV-22. As `venues_search`: no query answers "what is near", a query matches names in three
    // tiers (it starts a word of the name; every word is in the name, address or neighbourhood;
    // the name is merely similar), the nearest first within the first two.
    search: ({ query, near, limit }) =>
      this.call('venues.search', (): VenueMatch[] => {
        this.requireUser();
        if ((query ?? '').length > 80) invalid('query', 'Search for something shorter');
        const pos = near && Number.isFinite(near.lat) && Number.isFinite(near.lng) ? near : null;
        if (pos && (Math.abs(pos.lat) > 90 || Math.abs(pos.lng) > 180)) invalid('position', 'Not a position');
        const cap = Math.min(Math.max(limit ?? 20, 1), 50);
        const q = foldPlace(query ?? '');
        const tokens = q.split(' ');

        const rows = this.venueRows()
          .filter((v) => !v.hidden)
          .flatMap((v) => {
            const d = pos ? distanceMeters(pos, v) : null;
            if (!q) return pos ? [{ v, d, tier: 0, sim: 0 }] : [];
            const name = foldPlace(v.name);
            const hay = foldPlace(`${v.name} ${v.address ?? ''} ${v.neighborhood ?? ''}`);
            const sim = trigramSimilarity(name, q);
            const tier = ` ${name}`.includes(` ${q}`) ? 0 : tokens.every((t) => hay.includes(t)) ? 1 : 2;
            return tier < 2 || sim >= PLACE_SIMILARITY_MIN ? [{ v, d, tier, sim }] : [];
          })
          .sort(
            (a, z) =>
              a.tier - z.tier ||
              (a.tier === 2 ? z.sim - a.sim : 0) ||
              (a.d ?? Infinity) - (z.d ?? Infinity) ||
              z.sim - a.sim ||
              compareCodePoints(a.v.name, z.v.name) ||
              compareCodePoints(a.v.id, z.v.id),
          );
        return rows.slice(0, cap).map(({ v, d }) => ({ venue: this.toVenue(v), distanceMeters: d === null ? null : Math.round(d) }));
      }),

    // The outside directory is `db.externalPlaces`: a name match, the nearest first.
    searchMore: ({ query, near }) =>
      this.call('venues.searchMore', (): ExternalPlace[] => {
        this.requireUser();
        const q = foldPlace(query ?? '');
        if (!q) invalid('query', 'Type a place to search for');
        if (q.length > 80) invalid('query', 'Search for something shorter');
        const pos = near && Number.isFinite(near.lat) && Number.isFinite(near.lng) ? near : null;
        return (this.db.externalPlaces ?? [])
          .filter((p) => foldPlace(`${p.name} ${p.address ?? ''}`).includes(q))
          .map((p) => ({ ...p, distanceMeters: pos ? Math.round(distanceMeters(pos, p)) : null }))
          .sort((a, z) => (a.distanceMeters ?? Infinity) - (z.distanceMeters ?? Infinity) || compareCodePoints(a.name, z.name));
      }),

    // As `upsert_google_venue`: the venue already made from this place, else one of the same name
    // within 75 m, else a new one.
    addPlace: (placeId: string) =>
      this.call(
        'venues.addPlace',
        (): Venue => {
          this.requireUser();
          const place = (this.db.externalPlaces ?? []).find((p) => p.placeId === placeId) ?? fail('not_found', 'No such place');
          const venues = (this.db.venues ??= []);
          const id = `venue-ext-${place.placeId}`;
          const existing =
            venues.find((v) => v.id === id) ??
            venues.find((v) => foldPlace(v.name) === foldPlace(place.name) && distanceMeters(v, place) <= 75);
          if (existing) return existing.hidden ? fail('not_found', 'No such place') : this.toVenue(existing);
          const made: FakeVenue = {
            id,
            name: place.name,
            kind: 'craft',
            placeType: place.placeType,
            lat: place.lat,
            lng: place.lng,
            address: place.address,
            neighborhood: null,
            borough: null,
            hoursOsm: null,
            hoursKnown: false,
            website: null,
          };
          venues.push(made);
          return this.toVenue(made);
        },
        true,
      ),

    // As `recent_bev_venues`: the caller's own places by when each was set, newest first, each once.
    // `putLocation` appends, so the rows are already in the order they were set.
    recent: (params) =>
      this.call('venues.recent', (): Venue[] => {
        const me = this.requireUser();
        const limit = Math.min(Math.max(Math.trunc(params?.limit ?? 5), 1), 20);
        const seen = new Set<string>();
        const out: Venue[] = [];
        for (const row of [...this.locationRows()].reverse()) {
          if (row.userId !== me.id || seen.has(row.venueId)) continue;
          seen.add(row.venueId);
          const venue = this.venueRows().find((v) => v.id === row.venueId && !v.hidden);
          if (venue) out.push(this.toVenue(venue));
        }
        return out.slice(0, limit);
      }),

    // As `bevd_map`: one pin per venue, the most recent first.
    bevdMap: (params) =>
      this.call('venues.bevdMap', (): BevdPin[] => {
        const me = this.requireUser();
        const scope = params?.scope ?? 'all';
        if (!BEVD_SCOPES.includes(scope)) invalid('scope', 'Unknown scope');
        const pins = new Map<string, BevdPin>();
        const locations = this.scopedLocations(me, scope).sort((a, b) =>
          b.ranking.createdAt.localeCompare(a.ranking.createdAt) || compareCodePoints(a.ranking.userId, b.ranking.userId));
        for (const { ranking, venue } of locations) {
          const pin: BevdPin = pins.get(venue.id) ?? { venue: this.toVenue(venue), bevCount: 0, mineCount: 0, latestAt: ranking.createdAt, people: [] };
          pin.bevCount += 1;
          if (ranking.userId === me.id) pin.mineCount += 1;
          if (ranking.createdAt > pin.latestAt) pin.latestAt = ranking.createdAt;
          if (ranking.userId !== me.id && pin.people.length < 3 && !pin.people.some((p) => p.id === ranking.userId)) {
            const person = this.toProfile(this.user(ranking.userId), me);
            pin.people.push({ id: person.id, handle: person.handle, avatarUrl: person.avatarUrl });
          }
          pins.set(venue.id, pin);
        }
        return [...pins.values()].sort((a, z) => z.latestAt.localeCompare(a.latestAt) || compareCodePoints(a.venue.id, z.venue.id));
      }),

    // As `bevd_at_venue` plus packages/api's join: who had what there, the most recent first.
    bevdAt: (venueId, params) =>
      this.call('venues.bevdAt', (): BevdAtVenue => {
        const me = this.requireUser();
        const scope = params?.scope ?? 'all';
        if (!BEVD_SCOPES.includes(scope)) invalid('scope', 'Unknown scope');
        const venue = this.activeVenue(venueId);
        const items = this.scopedLocations(me, scope)
          .filter((x) => x.venue.id === venue.id)
          .sort((a, z) => z.ranking.createdAt.localeCompare(a.ranking.createdAt) || compareCodePoints(a.ranking.id, z.ranking.id))
          .map(({ ranking }): BevdHere => ({ user: this.toProfile(this.user(ranking.userId), me), ranking: this.toRanked(ranking) }));
        // Nothing in scope: there was no pin to have tapped.
        if (items.length === 0) fail('not_found', 'Nothing was had at this venue');
        return { venue: this.toVenue(venue), items };
      }),
  };

  // -------------------------------------------------------------------------
  // Bugs (the internal reporter). The board is mocked out entirely: the fake
  // mints `T-<n>` the way the board names a ticket, keeps the same
  // idempotency promise, and holds each ticket's state so the UI's success,
  // duplicate, validation, failure and My reports states are all reachable
  // without a tracker.
  // -------------------------------------------------------------------------

  bugs: BugsApi = {
    canReport: () =>
      this.call('bugs.canReport', () => (this.sessionUser() ? this.internalReporter : false)),

    canRank: () =>
      this.call('bugs.canRank', () => (this.sessionUser() ? this.internalReporter && this.bugRanker : false)),

    report: (input) =>
      this.call(
        'bugs.report',
        () => {
          const me = this.requireUser();
          if (!this.internalReporter) fail('unauthorized', 'This account cannot file internal bug reports');
          if (!input.title?.trim()) invalid('title', 'Say what went wrong');
          if (!BUG_KINDS.includes(input.kind)) invalid('kind', 'Say what kind of report this is');
          if (!BUG_SEVERITIES.includes(input.severity)) invalid('severity', 'Say how bad it is');
          if (!UUID_RE.test(input.idempotencyKey ?? '')) invalid('idempotencyKey', 'Missing submission key');
          const evidence = input.evidence ?? [];
          if (evidence.length > 3) invalid('evidence', 'Attach at most 3 screenshots');
          // More than six pointed-at components is not an error: packages/api sends the first six
          // and the function keeps the first six, so the fake (which stores none) has nothing to do.
          for (const item of evidence) {
            if (!BUG_EVIDENCE_MIME_TYPES.includes(item.mimeType)) invalid('evidence', 'Attach a JPEG, PNG or WebP image');
            // Contract 3.3.0: evidence is an UploadPayload, measured like media.upload's file.
            const fileBytes = item.file instanceof ArrayBuffer || ArrayBuffer.isView(item.file) ? item.file.byteLength : item.file?.size;
            if (typeof fileBytes === 'number' && fileBytes > UPLOAD_MAX_BYTES) {
              invalid('evidence', 'That screenshot is too large');
            }
          }

          const key = `${me.id}:${input.idempotencyKey}`;
          const seen = this.bugLedger.get(key);
          if (seen) return { ...seen.result, status: 'duplicate' as const };

          const ticketId = `T-${this.nextTicket++}`;
          const result: BugReportResult = {
            ticketId,
            ticketUrl: `https://board.example/?open=${ticketId}`,
            status: 'created',
          };
          const at = this.now().toISOString();
          const summary: BugReportSummary = {
            ticketId,
            ticketUrl: result.ticketUrl,
            title: input.title.trim(),
            kind: input.kind,
            severity: input.severity,
            createdAt: at,
            state: 'triage',
            stateLabel: 'New',
            priority: BUG_PRIORITY[input.severity],
            updatedAt: at,
            rank: null,
          };
          this.bugLedger.set(key, { userId: me.id, result, summary });
          this.bugOrder.set(me.id, [ticketId, ...(this.bugOrder.get(me.id) ?? [])]);
          return result;
        },
        // Not a `db` write: the ledger is the fake's own, and a bug report
        // changes nothing a screen reads.
        false,
      ),

    listMine: () =>
      this.call('bugs.listMine', () => {
        const me = this.requireUser();
        if (!this.internalReporter) fail('unauthorized', 'This account cannot file internal bug reports');
        return this.bugSummaries(me.id);
      }),

    markVerified: (ticketId) =>
      this.call(
        'bugs.markVerified',
        () => {
          const me = this.requireUser();
          if (!this.internalReporter) fail('unauthorized', 'This account cannot file internal bug reports');
          if (!BUG_TICKET_RE.test(ticketId?.trim() ?? '')) invalid('ticketId', 'That is not a ticket identifier');
          const entry = [...this.bugLedger.values()].find((e) => e.userId === me.id && e.summary.ticketId === ticketId.trim());
          if (!entry) fail('not_found', "That ticket isn't one of yours");
          // Only a ticket in review can be verified, for every caller, as the verify route checks.
          if (entry.summary.state !== 'in_review') {
            fail('conflict', "That report isn't waiting for your check", { reason: 'not_in_review' });
          }
          entry.summary = { ...entry.summary, state: 'done', stateLabel: 'Done', updatedAt: this.now().toISOString(), rank: null };
          return { ...entry.summary };
        },
        false,
      ),

    place: (ticketId, afterTicketId) =>
      this.call(
        'bugs.place',
        () => {
          const me = this.requireUser();
          // Validation before the role check, as packages/api/src/bugs.ts and the function order them.
          const id = ticketId?.trim() ?? '';
          if (!BUG_TICKET_RE.test(id)) invalid('ticketId', 'That is not a ticket identifier');
          const after = afterTicketId === null || afterTicketId === undefined ? null : afterTicketId.trim();
          if (after !== null && !BUG_TICKET_RE.test(after)) invalid('afterTicketId', 'That is not a ticket identifier');
          if (after === id) invalid('afterTicketId', 'A ticket cannot be placed after itself');
          if (!this.internalReporter) fail('unauthorized', 'This account cannot file internal bug reports');
          // Ranking is a founder's act: a tester is refused, as the place route's not_allowed is.
          if (!this.bugRanker) fail('unauthorized', 'This account cannot rank reports', { reason: 'not_allowed' });

          // Both must be the caller's own tickets (else not_found, which says nothing about anyone
          // else's), and both open (else conflict with reason 'not_open'), as the function checks.
          const mine = new Set(
            [...this.bugLedger.values()].filter((e) => e.userId === me.id).map((e) => e.summary.ticketId),
          );
          if (!mine.has(id) || (after !== null && !mine.has(after))) {
            fail('not_found', "That report isn't one of yours", { reason: 'not_found' });
          }
          const open = this.openBugOrder(me.id);
          if (!open.includes(id) || (after !== null && !open.includes(after))) {
            fail('conflict', "That report isn't open any more", { reason: 'not_open' });
          }

          const others = open.filter((t) => t !== id);
          const index = after === null ? 0 : others.indexOf(after) + 1;
          const entry = [...this.bugLedger.values()].find((e) => e.userId === me.id && e.summary.ticketId === id)!;
          entry.summary = {
            ...entry.summary,
            priority: bugPriorityForRank(index, open.length, entry.summary.priority),
            updatedAt: this.now().toISOString(),
          };

          // Rewrite the full order: the moving ticket goes directly below `after` (or above every
          // open ticket); closed ones keep their slots, since they carry no rank.
          const full = (this.bugOrder.get(me.id) ?? []).filter((t) => t !== id);
          const anchor = after === null ? (others[0] ?? null) : after;
          const at = anchor === null ? 0 : full.indexOf(anchor) + (after === null ? 0 : 1);
          full.splice(at, 0, id);
          this.bugOrder.set(me.id, full);
          return this.bugSummaries(me.id);
        },
        false,
      ),
  };

  // -------------------------------------------------------------------------
  // Blocks and content reports (IS-7), as block_user / unblock_user / list_blocked_users /
  // report_content do them (20261118220000). No rate limits, as elsewhere in the fake.
  // -------------------------------------------------------------------------

  blocks: BlocksApi = {
    block: (userId: string) =>
      this.call(
        'blocks.block',
        () => {
          const me = this.requireUser();
          if (userId === me.id) invalid('cannot block self', "You can't block yourself");
          this.user(userId);
          if (!this.blockRows.some((b) => b.blockerId === me.id && b.blockedId === userId)) {
            this.blockRows.push({ blockerId: me.id, blockedId: userId, createdAt: this.nowIso() });
          }
          // Both follow edges go, and unblocking never brings them back.
          this.db.follows = this.db.follows.filter(
            (f) => !(f.followerId === me.id && f.followeeId === userId) && !(f.followerId === userId && f.followeeId === me.id),
          );
          this.dropPostSubscription(me.id, userId);
          this.dropPostSubscription(userId, me.id);
        },
        true,
      ),

    unblock: (userId: string) =>
      this.call(
        'blocks.unblock',
        () => {
          const me = this.requireUser();
          // Only the caller's own block; a block made against them is untouched (and unseen).
          this.blockRows = this.blockRows.filter((b) => !(b.blockerId === me.id && b.blockedId === userId));
        },
        true,
      ),

    list: (page?: PageParams) =>
      this.call('blocks.list', () => {
        const me = this.requireUser();
        // One direction only: the people the caller blocked, newest first, then by id.
        const rows = this.blockRows
          .map((b, written) => ({ b, written }))
          .filter(({ b }) => b.blockerId === me.id)
          .sort((a, z) => z.b.createdAt.localeCompare(a.b.createdAt) || z.written - a.written)
          .flatMap(({ b }): BlockedUser[] => {
            const u = this.db.users.find((x) => x.id === b.blockedId);
            return u ? [{ ...this.toProfile(u, me), birthdate: null, canSeeAlcohol: false, blockedAt: b.createdAt }] : [];
          });
        return paginate(rows, page, 50);
      }),
  };

  reports: ReportsApi = {
    report: (input: ReportContentInput) =>
      this.call(
        'reports.report',
        (): ReportContentResult => {
          const me = this.requireUser();
          if (!REPORT_REASONS.includes(input.reason)) invalid('reason', 'Unknown reason');
          // btrim(note, E' \t\n\r'); blank is no note; at most REPORT_NOTE_MAX code points.
          const note = (input.note ?? '').replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '') || null;
          if (note && Array.from(note).length > REPORT_NOTE_MAX) invalid('note', `A note is at most ${REPORT_NOTE_MAX} characters`);

          // Anything the caller can be shown (20261119100000), or by someone the caller blocked (one
          // direction: so Block then Report works, and a blocked person cannot probe the blocker's
          // content -- every "shown" rule below is false across a block either way).
          const iBlocked = (userId: string) => this.blockRows.some((b) => b.blockerId === me.id && b.blockedId === userId);
          const feedShows = (eventId: string) => {
            try {
              this.visibleFeedEvent(eventId, me);
              return true;
            } catch (e) {
              if (e instanceof ApiError && e.code === 'not_found') return false;
              throw e;
            }
          };
          let subject: string;
          if (input.kind === 'post') {
            const e = this.db.feed.find((x) => x.id === input.id) ?? fail('not_found', 'No such post');
            // The feed's rule (feed, a profile's posts), or Explore's: the same rows getExplore
            // returns. Neither has a recency bound in the fake, matching the SQL's choice.
            const shown = feedShows(e.id) || this.explorePosts(me).some((p) => p.id === e.id);
            if (!iBlocked(e.actorId) && !shown) fail('not_found', 'No such post');
            subject = e.actorId;
          } else if (input.kind === 'comment') {
            const c = (this.db.comments ?? []).find((x) => x.id === input.id && !x.deleted) ?? fail('not_found', 'No such comment');
            // Comments are never in Explore (D-15): a visible post, and an author not across a block.
            const shown = feedShows(c.feedEventId) && !this.blockedBetween(me.id, c.userId);
            if (!iBlocked(c.userId) && !shown) fail('not_found', 'No such comment');
            subject = c.userId;
          } else if (input.kind === 'profile') {
            subject = this.user(input.id).id;
          } else {
            invalid('target', 'Unknown report kind');
          }
          if (subject === me.id) invalid('cannot report own content', "You can't report yourself");

          // One report per (reporter, content): a repeat answers with the first one's id.
          const existing = this.contentReports.find((r) => r.reporterId === me.id && r.kind === input.kind && r.targetId === input.id);
          if (existing) return { reportId: existing.id };
          const id = String(this.nextContentReport++);
          this.contentReports.push({
            id,
            reporterId: me.id,
            kind: input.kind,
            targetId: input.id,
            reportedUserId: subject,
            reason: input.reason,
            note,
            createdAt: this.nowIso(),
          });
          return { reportId: id };
        },
        true,
      ),
  };

  // The notifications inbox (T-31), as get_notifications / get_unread_notification_count /
  // mark_notifications_read answer it (20261126000100). One set of rules (visibleNotifications)
  // behind all three, so the list, the badge and mark-read never disagree.
  notifications: NotificationsApi = {
    list: (page?: PageParams) =>
      this.call('notifications.list', (): Page<Notification> => {
        const me = this.requireUser();
        // Keyset on the row's id (its newest notification), like get_notifications' p_before_id.
        const limit = clamp(Math.floor(page?.limit ?? 20), 1, NOTIFICATIONS_PAGE_MAX);
        let before = Infinity;
        if (page?.cursor) {
          const m = /^n:(\d+)$/.exec(page.cursor);
          if (!m) invalid('cursor', 'Malformed cursor');
          before = Number(m[1]);
        }
        const rows = this.notificationGroups(me)
          .filter((g) => g.head.id < before)
          .slice(0, limit);
        const last = rows[rows.length - 1];
        return {
          items: rows.map((g) => this.toNotification(g, me)),
          nextCursor: rows.length === limit && last ? `n:${last.head.id}` : null,
        };
      }),

    unreadCount: () =>
      this.call('notifications.unreadCount', () => {
        const me = this.requireUser();
        // A row of likes counts once, as it is one row on the screen.
        return this.notificationGroups(me).filter((g) => g.members.some((m) => m.readAt === null)).length;
      }),

    markRead: (upToId?: string) =>
      this.call(
        'notifications.markRead',
        () => {
          const me = this.requireUser();
          if (upToId !== undefined && !NOTIFICATION_ID_RE.test(upToId)) invalid('upToId', 'That is not a notification id');
          const upTo = upToId === undefined ? Infinity : Number(upToId);
          const at = this.nowIso();
          // Only what the caller could have been shown: a hidden row comes back unread.
          for (const n of this.visibleNotifications(me)) if (n.readAt === null && n.id <= upTo) n.readAt = at;
        },
        true,
      ),

    // T-31 Release 2 (20261127000100): push settings, post subscriptions, device tokens.
    getSettings: () =>
      this.call('notifications.getSettings', () => this.notificationSettingsOf(this.requireUser().id)),

    updateSettings: (settings: NotificationSettings) =>
      this.call(
        'notifications.updateSettings',
        (): NotificationSettings => {
          const me = this.requireUser();
          for (const field of NOTIFICATION_SETTING_FIELDS) {
            if (typeof settings?.[field] !== 'boolean') invalid(field, `${field} must be true or false`);
          }
          const stored: NotificationSettings = {
            paused: settings.paused,
            follows: settings.follows,
            likes: settings.likes,
            comments: settings.comments,
            posts: settings.posts,
          };
          this.notificationSettingsRows.set(me.id, stored);
          return { ...stored };
        },
        true,
      ),

    // get_post_notification_people: the people the caller follows, none across a block, chosen
    // first, then by handle in code-point order; `q` a case-insensitive substring of the handle or
    // the display name, a leading '@' ignored.
    listPostNotificationPeople: (params?: PageParams & { q?: string }) =>
      this.call('notifications.listPostNotificationPeople', (): Page<PostNotificationPerson> => {
        const me = this.requireUser();
        const raw = (params?.q ?? '').trim();
        if (raw.length > POST_PEOPLE_QUERY_MAX) invalid('q', `Search is up to ${POST_PEOPLE_QUERY_MAX} characters`);
        const q = raw.replace(/^@+/, '').toLowerCase();
        const subscribed = (id: string) => this.postSubscriptions.some((s) => s.subscriberId === me.id && s.targetId === id);
        const rows = this.db.follows
          .filter((f) => f.followerId === me.id && !this.blockedBetween(me.id, f.followeeId))
          .flatMap((f) => {
            const u = this.db.users.find((x) => x.id === f.followeeId);
            return u ? [u] : [];
          })
          .filter((u) => !q || u.handle.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q))
          .map((u): PostNotificationPerson => ({ ...this.toRow(u, me), subscribed: subscribed(u.id) }))
          .sort(
            (a, z) => Number(z.subscribed) - Number(a.subscribed) || compareCodePoints(a.handle, z.handle) || compareCodePoints(a.id, z.id),
          );
        // packages/api asks for clampLimit's default, 20.
        return paginate(rows, params, 20);
      }),

    setPostNotification: (userId: string, on: boolean) =>
      this.call(
        'notifications.setPostNotification',
        () => {
          const me = this.requireUser();
          if (!on) {
            this.dropPostSubscription(me.id, userId);
            return;
          }
          // No follow edge is always "not following": someone missing, yourself, and someone across
          // a block (a block removes the follow) read the same, so the answer reveals no block.
          if (!this.isFollowing(me.id, userId)) invalid('not following', 'You can only choose people you follow');
          // Only a follow standing beside a block is left, which no API path creates.
          this.visibleUser(userId, me);
          if (!this.postSubscriptions.some((s) => s.subscriberId === me.id && s.targetId === userId)) {
            this.postSubscriptions.push({ subscriberId: me.id, targetId: userId });
          }
        },
        true,
      ),

    registerPushToken: (token: string) =>
      this.call(
        'notifications.registerPushToken',
        () => {
          const me = this.requireUser();
          if (typeof token !== 'string' || token.length > PUSH_TOKEN_MAX || !PUSH_TOKEN_RE.test(token)) {
            invalid('token', 'That is not an Expo push token');
          }
          // One device, one account: a token someone else registered moves to the caller.
          this.pushTokenRows = this.pushTokenRows.filter((t) => t.token !== token);
          this.pushTokenRows.push({ token, userId: me.id, seen: ++this.pushSeq });
          // This one and the nine others seen most recently.
          const keep = new Set(this.pushTokens(me.id).slice(0, PUSH_TOKENS_PER_USER));
          this.pushTokenRows = this.pushTokenRows.filter((t) => t.userId !== me.id || keep.has(t.token));
        },
        true,
      ),

    unregisterPushToken: (token: string) =>
      this.call(
        'notifications.unregisterPushToken',
        () => {
          const me = this.requireUser();
          // Only the caller's own; anything else is a no-op.
          this.pushTokenRows = this.pushTokenRows.filter((t) => !(t.token === token && t.userId === me.id));
        },
        true,
      ),
  };

  meta: MetaApi = {
    // Signed out too, like the server's: no session check.
    getAppConfig: () => this.call('meta.getAppConfig', () => this.appConfig),
  };
}
