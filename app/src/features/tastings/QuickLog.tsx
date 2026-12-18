import { isApiError, type LogTastingInput, type Usual } from '@bevi/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { useAppConfig, useMe } from '@/api/hooks';
import { useLogTasting, useRemoveTasting } from '@/api/hooks/tastings';
import { keys } from '@/api/keys';
import { Announce } from '@/components/Announce';
import { Pill } from '@/components/Pill';
import { actionErrorMessage, errorCopy } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';

type Receipt =
  | { phase: 'sending' | 'retry'; input: LogTastingInput; error?: unknown }
  | { phase: 'posted' | 'removing' | 'removeError'; id: string; at: number; error?: unknown }
  | null;

const UNDO_MS = 15_000;

export function useCanQuickLog() {
  // Both capabilities depend on the existing tasting/post migration.
  const config = useAppConfig().data;
  return !!api.tastings && (config?.rankingPhotosEnabled === true || config?.drinkOrdersEnabled === true);
}

interface QuickLogProps {
  bevId: string;
  name: string;
  ownerId: string;
  usual?: Usual;
  children?: ReactNode;
  onOpenPost?: (postId: string) => void;
}

/**
 * The receipt is memory-only and scoped to the account. Reading it synchronously
 * guards two taps in one frame, recycled cells, and another copy of the same
 * action. A lost response retries exactly one request across screen changes.
 */
export function QuickLog({ bevId, name, ownerId, usual, children, onOpenPost }: QuickLogProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const log = useLogTasting(ownerId);
  const remove = useRemoveTasting();
  // Distinguish saved variations without putting option text into cache keys.
  const variation = usual ? usual.id + '/' + usual.revision : '';
  const key = keys.quickLog(ownerId, bevId, variation);
  const current = () => qc.getQueryData<Receipt>(key) ?? null;
  const set = (value: Receipt) => qc.setQueryData<Receipt>(key, value);
  const receipt = useQuery<Receipt>({ queryKey: key, queryFn: () => null, enabled: false, gcTime: 30 * 60_000 }).data;
  const active = useMe().data?.id === ownerId;

  useEffect(() => {
    if (receipt?.phase !== 'posted') return;
    const timeout = setTimeout(
      () => {
        const latest = qc.getQueryData<Receipt>(keys.quickLog(ownerId, bevId, variation));
        if (latest?.phase === 'posted' && latest.id === receipt.id)
          qc.setQueryData(keys.quickLog(ownerId, bevId, variation), null);
      },
      Math.max(0, receipt.at + UNDO_MS - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [qc, ownerId, bevId, variation, receipt]);

  async function send() {
    const previous = current();
    if (!active || (previous && previous.phase !== 'retry')) return;
    const input = previous?.input ?? {
      bevId,
      ...(usual && Object.keys(usual.order).length ? { order: { ...usual.order } } : {}),
      requestId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-quick',
    };
    set({ phase: 'sending', input });
    try {
      const post = await log.mutateAsync(input);
      const latest = current();
      if (latest?.phase === 'sending' && latest.input.requestId === input.requestId)
        set({ phase: 'posted', id: post.id, at: Date.now() });
    } catch (error) {
      const latest = current();
      if (latest?.phase === 'sending' && latest.input.requestId === input.requestId) set({ phase: 'retry', input, error });
    }
  }

  async function undo() {
    const previous = current();
    if (!active || (previous?.phase !== 'posted' && previous?.phase !== 'removeError')) return;
    set({ ...previous, phase: 'removing', error: undefined });
    try {
      await remove.mutateAsync(previous.id);
      if (current()?.phase === 'removing') set(null);
    } catch (error) {
      if (current()?.phase === 'removing')
        set(isApiError(error) && error.code === 'not_found' ? null : { ...previous, phase: 'removeError', error });
    }
  }

  if (!active || (usual && (usual.bevId !== bevId || usual.score === null))) return null;
  if (receipt && 'id' in receipt) {
    const removing = receipt.phase === 'removing';
    const status =
      receipt.phase === 'removeError'
        ? actionErrorMessage(receipt.error)
        : removing
          ? 'Removing post…'
          : 'Logged with your current score';
    return (
      <View>
        <Announce text={status} />
        <Text style={[type.caption, { color: colors.textSecondary }]}>{status}</Text>
        <View style={styles.actions}>
          <Pill
            disabled={removing}
            accessibilityLabel={'View new post for ' + name}
            onPress={() => {
              if (onOpenPost) onOpenPost(receipt.id);
              else router.push({ pathname: '/post/[id]', params: { id: receipt.id } });
            }}
          >
            View post
          </Pill>
          <Pill disabled={removing} accessibilityLabel={'Undo log for ' + name} onPress={() => void undo()}>
            {receipt.phase === 'removeError' ? 'Retry undo' : 'Undo'}
          </Pill>
        </View>
      </View>
    );
  }
  const failed = receipt?.phase === 'retry';
  const busy = receipt?.phase === 'sending';
  const uncertain = failed && (!isApiError(receipt.error) || ['network', 'unknown'].includes(receipt.error.code));
  return (
    <View>
      {failed ? (
        <Text accessibilityRole="alert" style={[type.caption, { color: colors.scoreLow }]}>
          {isApiError(receipt.error) && receipt.error.code === 'not_found'
            ? 'Rank this Bev once before logging it.'
            : uncertain
              ? 'Post unconfirmed. Retry checks the same post. Check your history before starting another.'
              : actionErrorMessage(receipt.error)}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {!failed || errorCopy(receipt.error).retry ? (
          <Pill
            variant="filled"
            disabled={busy}
            accessibilityLabel={(failed ? 'Retry logging ' : 'Log again, ') + name + ', post with your current score'}
            onPress={() => void send()}
          >
            {busy ? 'Posting…' : failed ? 'Retry' : 'Log again'}
          </Pill>
        ) : null}
        {failed ? (
          <Pill accessibilityLabel={'Dismiss log error for ' + name} onPress={() => set(null)}>
            Dismiss
          </Pill>
        ) : !busy ? (
          children
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm,
    rowGap: spacing.lg,
    paddingVertical: spacing.sm,
  },
});
