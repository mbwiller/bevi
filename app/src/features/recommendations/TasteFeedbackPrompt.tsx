import { ApiError, isApiError, TASTE_REASONS, type TasteFeedback, type TasteReason } from '@bevi/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { useAppConfig } from '@/api/hooks';
import { invalidateAfterTasteChange } from '@/api/hooks/util';
import { Announce } from '@/components/Announce';
import { Button } from '@/components/Button';
import { Pill } from '@/components/Pill';
import { Sheet } from '@/components/Sheet';
import { spacing, type, useTheme } from '@/theme';

const labels: Record<TasteReason, string> = {
  too_sweet: 'Too sweet',
  too_bitter: 'Too bitter',
  too_expensive: 'Too expensive',
  preparation: 'Bad preparation',
  just_this: 'Just this drink',
};

type Props = { ownerId: string; bevId: string } & (
  | { kind: 'hidden'; name: string; disabled?: boolean }
  | { kind: 'disliked' | 'repeat'; rankingId: string }
);

/** A separate optional write after a successful hide or ranking. Never replay the original action. */
export function TasteFeedbackPrompt(props: Props) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const enabled = useAppConfig().data?.tasteFeedbackEnabled === true && !!api.recs.setTasteFeedback;
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<TasteFeedback>();
  const sending = useRef(false);
  const { bevId, ownerId } = props;
  const mutation = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (answer: TasteFeedback) => {
      if (!enabled || !api.recs.setTasteFeedback) throw new ApiError('unsupported', 'Feedback is unavailable');
      if ((await api.getSession())?.userId !== ownerId) throw new ApiError('unauthorized', 'Account changed');
      await api.recs.setTasteFeedback(answer);
    },
    onSuccess: (_, answer) => {
      setSaved(answer);
      void invalidateAfterTasteChange(qc);
    },
    onSettled: () => { sending.current = false; },
  });

  if (!enabled) return null;
  const code = isApiError(mutation.error) ? mutation.error.code : undefined;
  const stale = code === 'conflict' || code === 'unauthorized' || code === 'not_found' || code === 'age_restricted';
  const unavailable = code === 'unsupported' || code === 'validation';
  const disabled = mutation.isPending || stale || unavailable || (props.kind === 'hidden' && props.disabled);
  function send(answer: TasteFeedback) {
    if (sending.current || disabled) return;
    sending.current = true;
    mutation.mutate(answer);
  }
  function choose(reason: TasteReason | null, orderAgain: boolean | null = null) {
    send(props.kind === 'hidden'
      ? { kind: 'hidden', bevId, reason }
      : { kind: 'ranking', bevId, rankingId: props.rankingId, reason, orderAgain });
  }

  const selected = saved?.kind === 'ranking' ? saved.reason ?? saved.orderAgain : saved?.reason;
  const hasAnswer = selected != null;
  let message = 'Optional and private. Helps personalize your suggestions.';
  if (stale) message = 'This activity changed. Your answer wasn’t saved.';
  else if (unavailable) message = 'Feedback is unavailable right now.';
  else if (code === 'rate_limited') message = 'Too many answers. Try again in a few minutes or skip it.';
  else if (mutation.isError) message = 'Couldn’t save your answer. You can try again or skip it.';
  else if (mutation.isPending) message = 'Saving answer…';
  else if (saved) message = hasAnswer ? 'Answer saved privately.' : 'Answer cleared.';
  const body = (
    <View style={styles.body}>
      <Text style={[type.heading, styles.center, { color: colors.text }]}>
        {props.kind === 'repeat' ? 'Would you order it this way again?' : 'What put you off?'}
      </Text>
      <Text
        style={[type.caption, styles.center, { color: mutation.isError ? colors.scoreLow : colors.textSecondary }]}
        accessibilityRole={mutation.isError ? 'alert' : undefined}
        accessibilityLiveRegion="polite"
      >
        {message}
      </Text>
      <Announce text={mutation.isError || mutation.isSuccess ? message : undefined} />
      <View style={styles.choices}>
        {props.kind === 'repeat' ? [true, false].map((answer) => (
          <Pill key={String(answer)} active={selected === answer} disabled={disabled}
            onPress={() => choose(null, answer)}>
            {answer ? 'Yes' : 'No'}
          </Pill>
        )) : TASTE_REASONS.map((reason) => (
          <Pill key={reason} active={selected === reason} disabled={disabled}
            onPress={() => choose(reason)}>
            {labels[reason]}
          </Pill>
        ))}
      </View>
      {mutation.isError && !stale && !unavailable ? (
        <Button block variant="outlined" onPress={() => mutation.variables && send(mutation.variables)}>Retry answer</Button>
      ) : null}
      {hasAnswer ? (
        <Button block variant="ghost" disabled={disabled} onPress={() => choose(null)}>Clear answer</Button>
      ) : null}
    </View>
  );
  if (props.kind !== 'hidden') return body;
  return (
    <>
      <Button variant="ghost" disabled={props.disabled} onPress={() => setOpen(true)}>
        {hasAnswer ? 'Edit reason' : 'Why?'}
      </Button>
      <Sheet open={open} title={props.name} snap={60} onClose={() => setOpen(false)}>
        <View style={styles.sheet}>
          {body}
          <Button block variant="primary" onPress={() => setOpen(false)}>Done</Button>
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.lg, padding: spacing.gutter },
  body: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm },
  center: { textAlign: 'center' },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.sm,
    rowGap: spacing.lg,
    paddingVertical: spacing.sm,
  },
});
