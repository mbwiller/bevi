import {
  answer as answerPlacement,
  currentPrompt,
  isDone,
  placementResult,
  startPlacement,
  undo as undoPlacement,
  type ComparisonAnswer,
  type PlacementPrompt,
  type PlacementResult,
  type PlacementState,
  type PlacementTier,
} from '@bevi/ranking';
import type { Bucket, Venue } from '@bevi/shared';
import { create } from 'zustand';

/** 'new' calls `submitRanking`; 'rerank' moves an existing ranking with `rerankBev`. */
export type RankingMode = 'new' | 'rerank';

/** Notes are up to 140 characters (`SubmitRankingInput.note`). */
export const NOTE_MAX = 140;

export interface RankingFlowState {
  mode: RankingMode;
  /** The `@bevi/ranking` placement machine; null before `start` and after `reset`. */
  placement: PlacementState | null;
  /** The bucket list as fetched, best first (it may still contain the Bev on a re-rank). */
  orderedIds: readonly string[];
  note: string;
  /**
   * Where the Bev was had, as chosen in this flow (BEV-22). `undefined` until the user touches it,
   * which is not the same as `null`: untouched, a new ranking saves no place and a re-rank keeps
   * the one it has; `null` on a re-rank removes it.
   */
  venue: Venue | null | undefined;

  /**
   * Begin placing `bevId` into `bucket`. An empty list is done at once (insert at 0). Keeps the note.
   * `tiers` (one per entry of `orderedIds`, `loadPlacementList`) makes the search anchored (M-21).
   */
  start: (bevId: string, bucket: Bucket, orderedIds: readonly string[], mode: RankingMode, tiers?: readonly PlacementTier[]) => void;
  /** Same Bev and bucket, a fresh list (after a `conflict`): placement starts over, the note stays. */
  restart: (orderedIds: readonly string[], mode?: RankingMode, tiers?: readonly PlacementTier[]) => void;
  answer: (a: ComparisonAnswer) => void;
  /** "Too close to call". */
  tie: () => void;
  undo: () => void;
  setNote: (note: string) => void;
  setVenue: (venue: Venue | null) => void;
  /** What `submitRanking` / `rerankBev` sends (minus the note), or null until placement is done. */
  result: () => PlacementResult | null;
  reset: () => void;
}

/**
 * Same-bucket re-ranks use the old slot. Other searches are anchored when tiers fit the list.
 * Tiers that don't line up with it (never
 * expected: they're built from the same rows) are dropped for the plain search rather than thrown.
 */
function begin(bevId: string, bucket: Bucket, orderedIds: readonly string[], mode: RankingMode, tiers?: readonly PlacementTier[]): PlacementState {
  const fits = tiers !== undefined && tiers.length === orderedIds.length;
  return startPlacement({ bevId, bucket, orderedBevIds: orderedIds, nearPrevious: mode === 'rerank', ...(fits ? { tiers } : {}) });
}

const INITIAL = {
  mode: 'new' as RankingMode,
  placement: null,
  orderedIds: [] as readonly string[],
  note: '',
  venue: undefined as Venue | null | undefined,
};

/**
 * The ranking flow (the app's second Zustand store, DEVELOPMENT-MATT §3). A thin holder for the
 * `@bevi/ranking` placement machine: every transition is the package's, never reimplemented here.
 */
export const useRankingFlow = create<RankingFlowState>()((set, get) => ({
  ...INITIAL,
  start: (bevId, bucket, orderedIds, mode, tiers) =>
    set({ mode, orderedIds, placement: begin(bevId, bucket, orderedIds, mode, tiers) }),
  restart: (orderedIds, mode, tiers) => {
    const { placement } = get();
    if (!placement) return;
    set((s) => ({
      mode: mode ?? s.mode,
      orderedIds,
      placement: begin(placement.bevId, placement.bucket, orderedIds, mode ?? s.mode, tiers),
    }));
  },
  answer: (a) => {
    const { placement } = get();
    if (placement && !isDone(placement)) set({ placement: answerPlacement(placement, a) });
  },
  tie: () => get().answer('TIE'),
  undo: () => {
    const { placement } = get();
    if (placement) set({ placement: undoPlacement(placement) });
  },
  setNote: (note) => set({ note: note.slice(0, NOTE_MAX) }),
  setVenue: (venue) => set({ venue }),
  result: () => {
    const { placement } = get();
    return placement && isDone(placement) ? placementResult(placement) : null;
  },
  reset: () => set(INITIAL),
}));

/** The question on screen, or null when placement is done (or not started). */
export function selectPrompt(s: Pick<RankingFlowState, 'placement'>): PlacementPrompt | null {
  return s.placement ? currentPrompt(s.placement) : null;
}

export function selectDone(s: Pick<RankingFlowState, 'placement'>): boolean {
  return !!s.placement && isDone(s.placement);
}

/**
 * The two Bevs that could be asked about next (after "new is better" and "existing is better"), so
 * the screen can prefetch them. Uses the package's own transitions.
 */
export function nextCandidates(placement: PlacementState | null): string[] {
  if (!placement || isDone(placement)) return [];
  return (['NEW_BETTER', 'EXISTING_BETTER'] as const)
    .map((a) => currentPrompt(answerPlacement(placement, a))?.comparedBevId)
    .filter((id): id is string => !!id);
}
