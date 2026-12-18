import { storedScore } from '@bevi/ranking';
import { ApiError, isApiError, type Bucket, type DrinkOrder, type SubmitRankingInput, type SubmitRankingResult, type ValidationErrorDetail } from '@bevi/shared';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppConfig, useBev, useMe, useMyVenue, usePlacementList, useRerankBev, useSubmitRanking } from '@/api/hooks';
import { ErrorState } from '@/components/ErrorState';
import { Header } from '@/components/Header';
import { Skeleton } from '@/components/Skeleton';
import { PlacePicker } from '@/features/places/PlacePicker';
import { useNearbySuggestion } from '@/features/places/useNearbySuggestion';
import { TasteFeedbackPrompt } from '@/features/recommendations/TasteFeedbackPrompt';
import { categoryById } from '@/lib/categories';
import { useBack } from '@/lib/useBack';
import { nextCandidates, selectDone, selectPrompt, useRankingFlow, type RankingMode } from '@/state/rankingFlow';
import { motion, spacing, useTheme } from '@/theme';

import { Compare } from './Compare';
import { CONFLICT_NOTICE, VALIDATION_NOTICE } from './copy';
import { DiscardSheet } from './DiscardSheet';
import { GutCheck } from './GutCheck';
import { NoteStep } from './NoteStep';
import { Notice } from './Notice';
import { SaveUsual } from '@/features/tastings/UsualActions';
import { RankResult } from './RankResult';
import { DraftPrompt } from '@/features/drafts/DraftPrompt';
import { draftEpoch, loadRankingDraft, removeRankingDraft, saveRankingDraft, type RankingDraft } from '@/features/drafts/storage';
import { beginUsage, captureUsage, usageId } from '@/features/usage/events';
import { usePhotoUpload } from '@/features/create-bev/usePhotoUpload';

type Phase = 'gut' | 'loading' | 'compare' | 'note' | 'result';

export interface RankFlowProps {
  bevId: string;
  /** `?mode=rerank`. Also on when the Bev already has `myRanking`. */
  rerank?: boolean;
  /**
   * `?entry=search`: opened by tapping a search result before its ranked state was known. A Bev
   * you've already ranked opens its detail instead (§6.8: detail, with Bev it again there).
   */
  detailIfRanked?: boolean;
  /** New Bevs go to their detail after their first ranking so creation-time status is visible. */
  returnToDetail?: boolean;
}

const flow = () => useRankingFlow.getState();

/**
 * The ranking flow (DEVELOPMENT-MATT §6.9): gut check → comparisons → note → result. Placement runs
 * locally in the `rankingFlow` store (`@bevi/ranking`); the bucket list is fetched once when the
 * bucket is chosen and again only to restart after a `conflict`. Re-ranking within a bucket
 * starts beside the current slot. Other placements prefer like-for-like anchors (M-21).
 */
export function RankFlow({ bevId, rerank = false, detailIfRanked = false, returnToDetail = false }: RankFlowProps) {
  const back = useBack();
  const router = useRouter();
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const bevQ = useBev(bevId);
  const appConfig = useAppConfig();
  const ordersEnabled = appConfig.data?.drinkOrdersEnabled === true;
  const [order, setOrder] = useState<DrinkOrder>();
  const photosEnabled = appConfig.data?.rankingPhotosEnabled === true;
  const me = useMe();
  const submit = useSubmitRanking();
  const rerankBev = useRerankBev();
  const photo = usePhotoUpload('bev-photo');
  const saving = useRef(false);
  const lastSaveWithNote = useRef(true);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const placement = useRankingFlow((s) => s.placement);
  const orderedIds = useRankingFlow((s) => s.orderedIds);
  const note = useRankingFlow((s) => s.note);
  const pickedVenue = useRankingFlow((s) => s.venue);
  const prompt = useMemo(() => selectPrompt({ placement }), [placement]);
  const upcoming = useMemo(() => nextCandidates(placement), [placement]);
  // Prefetch both Bevs the next question could show, so the swap doesn't wait on the network.
  useBev(upcoming[0]);
  useBev(upcoming[1]);

  const [phase, setPhase] = useState<Phase>('gut');
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [noteError, setNoteError] = useState<string | undefined>();
  const [fatal, setFatal] = useState<unknown>(null);
  const [outcome, setOutcome] = useState<SubmitRankingResult | null>(null);
  const [confirm, setConfirm] = useState(false);
  // The list to search, with its anchoring tiers when the catalog has them (M-21; never blocks).
  const bucketQ = usePlacementList(bucket ?? undefined, bevQ.data);
  const mode: RankingMode = rerank || !!bevQ.data?.myRanking ? 'rerank' : 'new';
  const owner = me.data?.id;
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const currentBev = useRef(bevId);
  currentBev.current = bevId;
  const [draft, setDraft] = useState<RankingDraft | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const draftGeneration = useRef(draftEpoch());
  const draftStopped = useRef(false);
  const loadedOwner = useRef<string | undefined>(undefined);
  const loadedBev = useRef(bevId);
  const usageFlow = useMemo(() => usageId(), [owner, bevId]);
  const usageComparison = useRef({ flow: '', started: false, complete: false });
  const resumedDraft = useRef(false);
  useEffect(() => {
    if (usageComparison.current.flow !== usageFlow) { usageComparison.current = { flow: usageFlow, started: false, complete: false }; resumedDraft.current = false; }
    if (!owner || loadedOwner.current !== owner) return;
    if (phase === 'compare' && !usageComparison.current.started) {
      captureUsage('comparison_start', { bevId }, usageFlow); usageComparison.current.started = true;
    }
    if (phase === 'note' && usageComparison.current.started && !usageComparison.current.complete) {
      captureUsage('comparison_complete', { bevId, resultCount: Math.min(10000, placement?.history.length ?? 0) }, usageFlow);
      usageComparison.current.complete = true;
    }
  }, [phase, usageFlow, owner, bevId, placement]);
  useEffect(() => {
    if (!owner) return;
    let active = true;
    if (loadedBev.current !== bevId || (loadedOwner.current && loadedOwner.current !== owner)) {
      // Block the previous render's autosave before reading a different order.
      loadedOwner.current = undefined;
      loadedBev.current = bevId;
      prefilled.current = false;
      clearTimeout(pour.current);
      setOutcome(null); setSaveError(null); setDraftError(null); setNotice(null);
      flow().reset(); setPhase('gut'); setBucket(null); setDraft(null); setDraftReady(false); setOrder(undefined);
      photo.clear();
    }
    draftStopped.current = false;
    void loadRankingDraft(owner, bevId).then((saved) => {
      if (!active) return;
      draftGeneration.current = draftEpoch();
      loadedOwner.current = owner;
      setDraft(saved); setDraftReady(true);
    }).catch(() => { if (active) { setDraftReady(true); setDraftError('Could not read drafts on this device.'); } });
    return () => { active = false; };
  }, [owner, bevId]);
  const prefilled = useRef(false);
  const changedDraft = !!bucket || !!order || (prefilled.current && note !== (bevQ.data?.myRanking?.note ?? '')) || pickedVenue !== undefined || photo.phase !== 'empty';
  const persistDraft = async () => {
    if (!owner || loadedOwner.current !== owner || draftStopped.current || !draftReady || draft || !changedDraft) return false;
    const generation = draftGeneration.current;
    const saved = await saveRankingDraft(owner, bevId, { note, bucket, order, ...(pickedVenue === undefined ? {} : { venue: pickedVenue }) }, generation, photo.photo);
    if (currentOwner.current !== owner || currentBev.current !== bevId || draftEpoch() !== generation) return false;
    if (!saved) setDraftError('Your caption is saved. The photo is not kept with this draft; choose it again when you resume.');
    return saved;
  };
  useEffect(() => {
    if (!draftReady || draft || !owner || draftStopped.current || phase === 'result' || !changedDraft) return;
    void persistDraft().catch(() => setDraftError('Could not save this draft on your device. Try Save for later again.'));
  }, [owner, bevId, draftReady, draft, phase, note, bucket, order, pickedVenue, photo.photo, changedDraft]);

  // Where it was had (BEV-22). A re-rank shows the place the Bev already has, which it keeps unless
  // the user changes or removes it here; `pickedVenue` is undefined until they do.
  const [picking, setPicking] = useState(false);
  const keptVenue = useMyVenue(bevId, mode === 'rerank');
  const venue = pickedVenue !== undefined ? pickedVenue : mode === 'rerank' ? (keptVenue.data ?? null) : null;
  const venueSuggestion = useNearbySuggestion(phase === 'note' && venue === null && pickedVenue === undefined);

  // Only redirect on entry. The save refetch also supplies myRanking, before the result is shown.
  const toDetail = detailIfRanked && !rerank && phase === 'gut' && !bucket && !!bevQ.data?.myRanking;
  useEffect(() => {
    if (toDetail) router.replace({ pathname: '/bev/[id]', params: { id: bevId } });
  }, [toDetail, router, bevId]);

  // Placement always starts fresh; a draft may restore post details and drink options.
  useEffect(() => {
    flow().reset();
    setOrder(undefined);
    photo.clear();
    return () => flow().reset();
  }, [bevId]);

  // Re-rank: start from the note already there (Save replaces it, Skip keeps it).
  useEffect(() => {
    if (prefilled.current || !bevQ.data || !draftReady || draft) return;
    prefilled.current = true;
    const existing = bevQ.data.myRanking?.note;
    if (existing) flow().setNote(existing);
  }, [bevQ.data, draftReady, draft]);

  // Choosing a bucket pours it, then moves on.
  const pour = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(pour.current), []);
  const choose = (b: Bucket) => {
    setBucket(b);
    clearTimeout(pour.current);
    pour.current = setTimeout(() => setPhase('loading'), reduced ? 0 : motion.pour);
  };

  // Start placement on a list fetched after the bucket was chosen (never a stale cached one).
  useEffect(() => {
    if (phase !== 'loading' || !bucket || !bevQ.data) return;
    if (!bucketQ.data || !bucketQ.isFetchedAfterMount || bucketQ.isFetching) return;
    flow().start(bevId, bucket, bucketQ.data.orderedIds, mode, bucketQ.data.tiers);
    setPhase(selectDone(flow()) ? 'note' : 'compare');
  }, [phase, bucket, bevId, bevQ.data, bucketQ.data, bucketQ.isFetchedAfterMount, bucketQ.isFetching, mode]);

  // The score the server will store, computed the moment placement finishes (the note step reveals it).
  // Recomputed for every finished placement: after Undo and forward again, and after a conflict restart.
  const placed = useMemo(() => {
    if (phase !== 'note' || !placement) return null;
    const r = flow().result();
    if (!r) return null;
    const bucketSize = r.expectedBucketSize + 1;
    return { bucket: r.bucket, position: r.insertIndex, bucketSize, score: storedScore(r.insertIndex, bucketSize, r.bucket) };
  }, [phase, placement]);

  // The last answer finishes placement: on to the note.
  useEffect(() => {
    if (phase === 'compare' && selectDone({ placement })) setPhase('note');
  }, [phase, placement]);

  const answerNew = useCallback(() => flow().answer('NEW_BETTER'), []);
  const answerExisting = useCallback(() => flow().answer('EXISTING_BETTER'), []);
  const tie = useCallback(() => flow().tie(), []);
  /** Pops one comparison; with none left, back to the gut check (the note and the place are kept). */
  const undo = useCallback(() => {
    const p = flow().placement;
    if (p && p.history.length > 0) {
      flow().undo();
      setPhase('compare');
      return;
    }
    const { note: kept, venue: keptPlace } = flow();
    flow().reset();
    flow().setNote(kept);
    // Only a place the user chose: `undefined` has to stay "untouched".
    if (keptPlace !== undefined) flow().setVenue(keptPlace);
    setNotice(null);
    setPhase('gut');
  }, []);

  /** After a conflict (or an invalid placement): the latest list, placement from the top. */
  const restart = async (message: string, nextMode?: RankingMode) => {
    const fresh = await bucketQ.refetch();
    // A failed refetch keeps the old (stale) list in `data`: never restart on it.
    if (fresh.isError || !fresh.data) {
      setSaveError(fresh.error ?? new ApiError('unknown', 'Could not reload the list'));
      return;
    }
    flow().restart(fresh.data.orderedIds, nextMode, fresh.data.tiers);
    setNotice(message);
    setPhase(selectDone(flow()) ? 'note' : 'compare');
  };

  const onSaveError = async (e: unknown) => {
    if (!isApiError(e)) return setSaveError(e);
    switch (e.code) {
      case 'conflict': {
        // The bucket changed elsewhere, or the Bev was ranked elsewhere (then move it instead).
        // `detail.reason` is only a fast path (the FakeApi sends it; the contract doesn't promise it):
        // otherwise a new ranking re-reads the Bev and switches to re-rank if it now has myRanking.
        const reason = (e.detail as { reason?: string } | undefined)?.reason;
        if (reason === 'already_ranked') return restart(CONFLICT_NOTICE, 'rerank');
        if (flow().mode === 'new') {
          const bevNow = await bevQ.refetch();
          if (!bevNow.isError && bevNow.data?.myRanking) return restart(CONFLICT_NOTICE, 'rerank');
        }
        return restart(CONFLICT_NOTICE);
      }
      case 'validation':
        if ((e.detail as ValidationErrorDetail | undefined)?.field === 'order') return setSaveError(e);
        if ((e.detail as ValidationErrorDetail | undefined)?.field === 'note') return setNoteError(e.message);
        if ((e.detail as ValidationErrorDetail | undefined)?.field === 'photoAssetIds') {
          photo.invalidate();
          return setSaveError(e);
        }
        // An index out of range is a client bug: log it and place again on a fresh list.
        console.warn('[rank] placement rejected as invalid, restarting', e.detail);
        return restart(VALIDATION_NOTICE);
      case 'unauthorized':
      case 'not_found':
      case 'age_restricted':
        return setFatal(e);
      default:
        // Offline, rate limited, unknown: keep the placement and the note; Retry sends it again.
        return setSaveError(e);
    }
  };

  const save = async (withNote: boolean) => {
    const emit = beginUsage();
    const r = flow().result();
    if (!r || saving.current) return;
    if (order && !ordersEnabled) return setSaveError(new ApiError('unsupported', 'Drink options are unavailable'));
    lastSaveWithNote.current = withNote;
    saving.current = true;
    setSavingPhoto(true);
    const generation = draftEpoch();
    const isCurrent = () => currentOwner.current === owner && currentBev.current === bevId && draftEpoch() === generation;
    const { mode: m, note: n, venue: v } = flow();
    const text = n.trim();
    const input: SubmitRankingInput = {
      bevId: r.bevId,
      bucket: r.bucket,
      insertIndex: r.insertIndex,
      expectedBucketSize: r.expectedBucketSize,
      comparisons: r.comparisons,
      ...(order ? { order } : {}),
      // A new ranking sends a note only when there is one; a re-rank sends it to replace (or clear) the old one.
      ...(withNote && (text || m === 'rerank') ? { note: text } : {}),
      // Untouched (undefined), nothing is sent: a new ranking has no place and a re-rank keeps its
      // own. Skip skips the note only, so a place that was chosen is saved either way.
      ...(v === undefined ? {} : m === 'rerank' ? { venueId: v?.id ?? null } : v ? { venueId: v.id } : {}),
    };
    setSaveError(null);
    setNoteError(undefined);
    try {
      if (photosEnabled && photo.phase !== 'empty') input.photoAssetIds = [await photo.ensureUploaded()];
      if (!isCurrent()) return;
      const res = await (m === 'rerank' ? rerankBev : submit).mutateAsync(input);
      if (!isCurrent()) return;
      if (resumedDraft.current) { emit('draft_complete', { kind: 'ranking' }, usageFlow); resumedDraft.current = false; }
      draftStopped.current = true;
      if (owner) await removeRankingDraft(owner, bevId).catch(() => setDraftError('Ranking saved. Could not clear its local draft.'));
      if (!isCurrent()) return;
      setOutcome(res);
      setNotice(null);
      setPhase('result');
    } catch (e) {
      if (isCurrent()) await onSaveError(e);
    } finally {
      saving.current = false;
      setSavingPhoto(false);
    }
  };

  const leave = () => {
    setConfirm(false);
    flow().reset();
    if ((returnToDetail || detailIfRanked) && phase === 'result') router.replace({ pathname: '/bev/[id]', params: { id: bevId } });
    else back();
  };
  // Discard closes its sheet first and leaves once that sheet is gone: popping the screen under a
  // Modal that is still presented leaves iOS with a stuck or blank screen.
  const discarding = useRef(false);
  const discard = async () => {
    draftStopped.current = true;
    try { if (owner) await removeRankingDraft(owner, bevId); }
    catch { draftStopped.current = false; setConfirm(false); setDraftError('Could not discard this draft. Try again.'); return; }
    discarding.current = true;
    setConfirm(false);
  };
  const discardClosed = () => {
    if (!discarding.current) return;
    discarding.current = false;
    leave();
  };
  const close = () => (changedDraft && phase !== 'result' && !fatal ? setConfirm(true) : leave());
  const saveLater = async () => {
    const emit = beginUsage();
    try { if (!await persistDraft()) { setConfirm(false); return; } emit('draft_save', { kind: 'ranking' }, usageFlow); discarding.current = true; setConfirm(false); }
    catch { setConfirm(false); setDraftError('Could not save this draft on your device. Try Save for later again.'); }
  };
  const resumeDraft = () => {
    if (!draft) return;
    resumedDraft.current = true; captureUsage('draft_resume', { kind: 'ranking' }, usageFlow);
    prefilled.current = true;
    flow().setNote(draft.note);
    setOrder(draft.order && Object.keys(draft.order).length ? draft.order : undefined);
    if (draft.venue !== undefined) flow().setVenue(draft.venue);
    if (photosEnabled && draft.photo) photo.restore(draft.photo);
    if (photosEnabled && draft.missingPhoto) setDraftError('Your caption is restored. Choose your photo again before saving.');
    setNotice('Draft restored. Compare again using your current list.');
    setDraft(null);
    // Even the bucket is chosen anew: no stored comparisons or submit payload is replayed.
    setBucket(null); setPhase('gut');
  };
  const discardSavedDraft = async () => {
    if (!owner) return;
    try { await removeRankingDraft(owner, bevId); setDraft(null); }
    catch { setDraftError('Could not discard this draft. Try again.'); }
  };

  const bev = bevQ.data;
  const restricted = !!bev && !!me.data && !me.data.canSeeAlcohol && !!categoryById(bev.categoryId)?.isAlcoholic;
  const blocking = fatal ?? bevQ.error ?? (restricted ? new ApiError('age_restricted', 'Not available') : null);

  if (draft && !blocking && !toDetail) return <Screen>
    <DraftPrompt ranking onResume={resumeDraft} onDiscard={() => void discardSavedDraft()} onClose={back} />
    {draftError ? <Notice>{draftError}</Notice> : null}
  </Screen>;

  let content;
  if (blocking) {
    content = (
      <Screen>
        <Header actions={[{ icon: 'x', label: 'Close', variant: 'filled', onPress: leave }]} />
        <ErrorState error={blocking} onRetry={fatal ? undefined : () => void bevQ.refetch()} />
      </Screen>
    );
  } else if (!bev || toDetail) {
    content = (
      <Screen>
        <Header actions={[{ icon: 'x', label: 'Close', variant: 'filled', onPress: leave }]} />
        <View style={styles.loading} accessibilityLabel="Loading" aria-busy>
          <Skeleton variant="circle" width={200} height={200} />
          <Skeleton variant="text" lines={2} width="60%" />
        </View>
      </Screen>
    );
  } else if (phase === 'gut' || phase === 'loading') {
    content =
      phase === 'loading' && bucketQ.isError ? (
        <Screen>
          <Header actions={[{ icon: 'x', label: 'Close', variant: 'filled', onPress: close }]} />
          <ErrorState error={bucketQ.error} onRetry={() => void bucketQ.refetch()} />
        </Screen>
      ) : (
        <View style={[styles.fill, { backgroundColor: colors.surface }]}>
          <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.fill}>
            <GutCheck bev={bev} chosen={bucket} onChoose={choose} onClose={close} />
          </SafeAreaView>
        </View>
      );
  } else if (phase === 'compare' && prompt && bucket) {
    content = (
      <Screen>
        <Compare
          bev={bev}
          bucket={bucket}
          prompt={prompt}
          orderedIds={orderedIds}
          notice={notice}
          keysEnabled={!confirm}
          onNewBetter={answerNew}
          onExistingBetter={answerExisting}
          onTie={tie}
          onUndo={undo}
          onClose={close}
        />
      </Screen>
    );
  } else if (phase === 'note' && placement && placed) {
    content = (
      <Screen>
        <NoteStep
          bucket={placed.bucket}
          score={placed.score}
          position={placed.position}
          bucketSize={placed.bucketSize}
          note={note}
          onNoteChange={(v) => flow().setNote(v)}
          onSave={() => void save(true)}
          onSkip={() => void save(false)}
          onRetry={() => void save(lastSaveWithNote.current)}
          onUndo={placement.history.length > 0 ? undo : undefined}
          onClose={close}
          saving={savingPhoto || submit.isPending || rerankBev.isPending}
          photo={photo}
          photosEnabled={photosEnabled}
          order={order}
          ordersEnabled={ordersEnabled}
          suggestedOrder={mode === 'new' && appConfig.data?.tasteFeedbackEnabled ? bev.prediction?.suggestedOrder : undefined}
          onOrderChange={(value) => {
            setOrder(Object.keys(value).length ? value : undefined);
            setSaveError(null);
          }}
          error={saveError}
          noteError={noteError}
          notice={notice}
          venue={venue}
          venueSuggestion={venueSuggestion}
          onPickVenue={() => {
            // The note field takes focus on this step. Left up, its keyboard would sit over the
            // picker's Recent and Nearby rows and keep typing into the note behind the sheet.
            Keyboard.dismiss();
            setPicking(true);
          }}
          onAcceptVenue={venueSuggestion ? () => flow().setVenue(venueSuggestion.venue) : undefined}
        />
      </Screen>
    );
  } else if (phase === 'result' && outcome) {
    const { ranking } = outcome;
    const custom = ordersEnabled && (order?.milk || order?.ice || order?.sweetness !== undefined);
    const question = ranking.bucket === 'DISLIKED' ? 'disliked' : custom ? 'repeat' : null;
    content = (
      <Screen>
        <RankResult bevName={bev.name} result={outcome} onDone={leave}>
          {ordersEnabled && owner === outcome.ranking.userId ? <SaveUsual ownerId={owner} bevId={bevId} order={order} /> : null}
          {question && owner === ranking.userId ? (
            <TasteFeedbackPrompt key={ranking.id} ownerId={owner} bevId={ranking.bevId} rankingId={ranking.id} kind={question} />
          ) : null}
        </RankResult>
      </Screen>
    );
  }

  return (
    <>
      {content}
      {draftError ? <Notice>{draftError}</Notice> : null}
      <DiscardSheet open={confirm} onDiscard={() => void discard()} onKeep={() => setConfirm(false)} onClosed={discardClosed} onSaveLater={() => void saveLater()} />
      <PlacePicker
        open={picking && phase === 'note'}
        onClose={() => setPicking(false)}
        selected={venue}
        onSelect={(v) => {
          flow().setVenue(v);
          setPicking(false);
        }}
        onRemove={() => {
          flow().setVenue(null);
          setPicking(false);
        }}
      />
    </>
  );
}

function Screen({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.surface }]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  loading: { alignItems: 'center', gap: spacing.lg, padding: spacing.gutter },
});
