// The FakeApi's in-memory database and its optional persistence. TEST-ONLY (src/testing/**).

import type {
  Borough,
  Bucket,
  CategoryId,
  FeedEventKind,
  IconStatus,
  PriceTier,
  PlaceType,
  VenueKind,
} from '@bevi/shared';

export interface FakeUser {
  id: string;
  handle: string;
  /** Plain text: an in-memory test double, never a real credential store. */
  password: string;
  displayName: string;
  avatarUrl: string | null;
  timezone: string;
  createdAt: string;
  birthdate: string | null;
  onboarded: boolean;
}

export interface FakeBev {
  id: string;
  name: string;
  brand: string | null;
  flavor: string | null;
  categoryId: CategoryId;
  /**
   * A-13: the Bev's leaf under `categoryId`, or null when it sits on the parent
   * -- the state of the two unsplit roots and of every Bev `bevs.create` makes,
   * since the wizard only offers the 15.
   */
  leafCategoryId: string | null;
  priceTier: PriceTier;
  priceEstimated: boolean;
  isStarter: boolean;
  aliases: string[];
  /** Asset ids from `media.upload`; null for seeded Bevs (the UI falls back to BevArt). */
  photoAssetId: string | null;
  labelAssetId: string | null;
  /**
   * When this Bev's generated icon "finishes", mirroring how `FakeAsset.readyAt`
   * models background removal.
   *
   * **null means the Bev was never ELIGIBLE** for generation -- a seeded catalog
   * row, or one `bevs.create` made without a photo -- and its `iconStatus` is
   * `'none'` for good. Only `bevs.create` with a photo ever sets it, which is
   * the fake's whole model of the trigger.
   */
  iconReadyAt: string | null;
  /** Forced by `controls.setIconStatus`, so a suite can render any state (incl. 'failed'). */
  iconStatusOverride: IconStatus | null;
  nutrition?: import('@bevi/shared').NutritionPreview;
  barcode?: string;
  status?: 'active' | 'pending_photo' | 'merged' | 'hidden';
  mergedInto?: string;
  createdById: string | null;
  createdAt: string;
}

export interface FakeRanking {
  id: string;
  userId: string;
  bevId: string;
  bucket: Bucket;
  position: number;
  score: number;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FakeComparison {
  rankingId: string;
  userId: string;
  winnerBevId: string;
  loserBevId: string;
  tie: boolean;
  createdAt: string;
}

export interface FakeFollow {
  followerId: string;
  followeeId: string;
  createdAt: string;
}

export interface FakeWantToTry {
  userId: string;
  bevId: string;
  savedAt: string;
  viaUserId: string | null;
}

export interface FakeFeedEvent {
  id: string;
  type: FeedEventKind;
  actorId: string;
  bevId: string;
  createdAt: string;
}

/**
 * DELIVERABLE-44: a submission made before the user onboarded. `submit_ranking` writes no feed
 * event for it but still writes its `ranking_events` row, which is what the streak is computed
 * from; the fake keeps that day here, as RANKING feed events keep it for every other submission.
 */
export interface FakeUnpostedRanking {
  userId: string;
  bevId: string;
  createdAt: string;
}

export interface FakeLike {
  userId: string;
  feedEventId: string;
}

export interface FakeComment {
  /** `comment-<seq>`: the seq orders comments and keys `comments.list`'s cursor. */
  id: string;
  feedEventId: string;
  userId: string;
  body: string;
  createdAt: string;
  /** Soft delete, as `delete_comment` does: a removed comment stays so a second remove is a no-op. */
  deleted?: boolean;
  /** 3.30.0: the top-level comment a reply sits under. Absent on a top-level comment. */
  parentId?: string;
  /** 3.30.0: whom a reply answers (`Comment.replyTo`). Absent on a top-level comment and a reply to yourself. */
  replyToUserId?: string;
}

/** 3.30.0: one like on a comment (`comment_likes`). */
export interface FakeCommentLike {
  commentId: string;
  userId: string;
}

export interface FakeFeatured {
  bevId: string;
  heroImageUrl: string;
  tagline: string | null;
  startsAt: string;
  endsAt: string | null;
}

export interface FakeAsset {
  id: string;
  userId: string;
  kind: 'bev-photo' | 'label' | 'avatar';
  url: string;
  mimeType: string;
  /** Background removal "finishes" at this time (status flips to 'ready'). */
  readyAt: string;
}

export interface FakeReport {
  bevId: string;
  userId: string;
  reason: string;
  /** S-13: the Bev this one duplicates, when the report names one. Missing on older stored dbs. */
  duplicateOfId?: string | null;
  createdAt: string;
}

/** A-08: a venue, mirroring `public.venues`. */
export interface FakeVenue {
  id: string;
  name: string;
  kind: VenueKind;
  /** `venues.place_type`; a fixture that leaves it out is 'other', as an untyped row is. */
  placeType?: PlaceType;
  lat: number;
  lng: number;
  address: string | null;
  /**
   * Null for every imported venue today: OSM has no `addr:suburb` in New York,
   * so the column is ours to fill. The seeds below set it, because the app
   * needs a populated "Neighborhood" filter to be developable at all -- a
   * deliberate difference from prod, noted in `venues.neighborhoods`.
   */
  neighborhood: string | null;
  borough: Borough | null;
  hoursOsm: string | null;
  hoursKnown: boolean;
  website: string | null;
  hidden?: boolean;
}

/** A-08: one Bev a venue carries, mirroring `public.venue_bevs`. */
export interface FakeVenueBev {
  venueId: string;
  bevId: string;
  source: 'menu' | 'chain';
}

/** BEV-22: where a user had a Bev, mirroring `public.bev_locations` (one per user and Bev). */
export interface FakeBevLocation {
  userId: string;
  bevId: string;
  venueId: string;
}

/**
 * BEV-22: a place `venues.searchMore` can find and `venues.addPlace` can turn into a venue. It
 * stands in for the outside directory the real backend asks, so it is fixture data, not state.
 */
export interface FakeExternalPlace {
  placeId: string;
  name: string;
  placeType: PlaceType;
  address: string | null;
  lat: number;
  lng: number;
}

export interface FakeDb {
  /** Test-double credentials, like FakeUser.password; never a production credential store. */
  recoveryCodes?: Record<string,{code:string;expiresAt:string;used:boolean;requestId?:string;newPassword?:string;retryUntil?:string}>;
  usuals?: Array<{ id: string; ownerId: string; bevId: string; revision: number; order: import('@bevi/shared').DrinkOrder }>;
  tastingPosts?: Record<string,{userId:string;record:import('@bevi/shared').TastingRecord;requestId?:string;rankingId?:string}>;
  tasteAnswers?: { ownerId: string; answer: import('@bevi/shared').TasteFeedback }[];
  appErrorReports?: Record<string, { userId: string; report: import('@bevi/shared').AppErrorReport }>;
  namedLists?: Record<string,{userId:string;name:string;createdAt:string;updatedAt:string;shareToken:string|null;bevIds:string[]}>;
  hiddenRecommendations?: Record<string, string[]>;
  recommendationRequests?: Record<string, { userId: string; items: { bevId: string; position: number }[]; createdAt: string }>;
  recommendationImpressions?: { requestId: string; bevId: string; position: number; at: string }[];
  recommendationOutcomes?: { userId: string; bevId: string; requestId: string | null; kind: string; at: string }[];
  schema: number;
  users: FakeUser[];
  bevs: FakeBev[];
  rankings: FakeRanking[];
  comparisons: FakeComparison[];
  follows: FakeFollow[];
  wantToTry: FakeWantToTry[];
  feed: FakeFeedEvent[];
  /** Optional so a db stored before it existed still loads. */
  unpostedRankings?: FakeUnpostedRanking[];
  /** Optional so a db stored before likes existed still loads. */
  likes?: FakeLike[];
  /** Optional so a db stored before comments existed still loads. */
  comments?: FakeComment[];
  /** Optional so a db stored before comment likes existed still loads. */
  commentLikes?: FakeCommentLike[];
  featured: FakeFeatured[];
  assets: FakeAsset[];
  reports: FakeReport[];
  /** Optional so a db stored before venues existed still loads. */
  venues?: FakeVenue[];
  /** Optional, as `venues`. */
  venueBevs?: FakeVenueBev[];
  /** Optional so a db stored before places existed still loads. */
  bevLocations?: FakeBevLocation[];
  /** Optional, as `bevLocations`. */
  externalPlaces?: FakeExternalPlace[];
  /**
   * DELIVERABLE-44: each user's go-to categories, favourite first, mirroring
   * `public.user_category_picks` (one row per rank). Keyed by user id. Optional so a db stored
   * before picks existed still loads, with nobody's picks set.
   */
  categoryPicks?: Record<string, CategoryId[]>;
  /** The signed-in user, persisted like a real session. */
  sessionUserId: string | null;
  /** Monotonic id counter. */
  seq: number;
  /**
   * false while the data is exactly the seeded fixtures (signing in or out doesn't count). A clean
   * stored db is re-seeded relative to "now" on load, so streaks and recent activity stay current
   * on later days; once anything is written it is kept as is. Missing = dirty.
   */
  dirty?: boolean;
}

/**
 * Bump when FakeDb's shape (or its seeded fixtures, when an older stored db would hide them)
 * changes; a stored db with another schema is discarded. 2: venues (A-08), so a db persisted
 * before them reloads with the venue fixtures instead of an empty map.
 */
export const FAKE_DB_SCHEMA = 2;

export const STORAGE_KEY = 'bevi.fake.db';

/** The subset of the Web Storage API the FakeApi uses. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function loadDb(storage: StorageLike | null): FakeDb | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const db = JSON.parse(raw) as FakeDb;
    return db && db.schema === FAKE_DB_SCHEMA ? db : null;
  } catch {
    return null;
  }
}

/** Best effort: a full or blocked storage leaves the in-memory state authoritative. */
export function saveDb(storage: StorageLike | null, db: FakeDb): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Quota exceeded or storage blocked: keep going in memory.
  }
}

export function clearDb(storage: StorageLike | null): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Deep copy of plain JSON data, so callers can never mutate the fake's state. */
export function clone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}
