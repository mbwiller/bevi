import { ApiError, isApiError, type BevSummary, type CatalogSuggestion, type Venue } from '@bevi/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { useAppConfig, useMe } from '@/api/hooks';
import { BevRow } from '@/components/BevRow';
import { Button } from '@/components/Button';
import { SearchBar } from '@/components/SearchBar';
import { visibleCategories } from '@/lib/categories';
import { actionErrorMessage } from '@/lib/errorCopy';
import { spacing, type, useTheme } from '@/theme';

import { CatalogDrinkPicker } from './CatalogDrinkPicker';

type Target =
  | { kind: 'barcode'; code: string; open: (bev: BevSummary) => void }
  | { kind: 'venue'; venue: Venue; listed: readonly BevSummary[] };

interface Choice {
  input: CatalogSuggestion;
  title: string;
  bev?: BevSummary;
}

export function useCanSuggest() {
  const enabled = useAppConfig().data?.catalogSuggestionsEnabled === true;
  return enabled && !!api.discovery?.suggest;
}

function correctionError(error: unknown) {
  if (isApiError(error)) {
    if (error.code === 'unauthorized') return 'Check your account and start the suggestion again.';
    if (error.code === 'unsupported') return 'Catalog review isn’t available yet. Nothing was sent.';
    if (error.code === 'rate_limited') return 'You’ve reached today’s suggestion limit. Try again later.';
    if (error.code === 'validation' || error.code === 'not_found')
      return 'This listing may have changed. Check the latest menu or drink.';
  }
  return actionErrorMessage(error);
}

/** Selecting an item never sends a report. Only the explicit final button writes. */
export function CatalogCorrection({ target, onClose }: { target: Target; onClose: () => void }) {
  const { colors } = useTheme();
  const me = useMe().data;
  const enabled = useCanSuggest();
  const [owner, setOwner] = useState(me?.id);
  const [mode, setMode] = useState<'choices' | 'add' | 'remove'>(target.kind === 'barcode' ? 'add' : 'choices');
  const [choice, setChoice] = useState<Choice>();
  const [text, setText] = useState('');
  const allowed = new Set(visibleCategories(me?.canSeeAlcohol === true).map((c) => c.id));
  const write = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async (input: CatalogSuggestion) => {
      if (!owner || (await api.getSession())?.userId !== owner)
        throw new ApiError('unauthorized', 'Account changed');
      if (!enabled || !api.discovery) throw new ApiError('unsupported', 'Review unavailable');
      await api.discovery.suggest(input);
    },
  });

  function back() {
    if (write.isPending) return;
    write.reset();
    setText('');
    if (choice) setChoice(undefined);
    else if (mode !== 'choices' && target.kind === 'venue') setMode('choices');
    else onClose();
  }

  if (!enabled || (owner && owner !== me?.id) || (choice?.bev && !allowed.has(choice.bev.categoryId))) {
    return (
      <View style={styles.pad}>
        <Text style={[type.body, { color: colors.text }]}>This suggestion is no longer available.</Text>
        <Button onPress={onClose}>Go back</Button>
      </View>
    );
  }

  if (choice) {
    return (
      <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={[type.screenTitle, { color: colors.text }]}>
          {write.isSuccess ? 'Sent for review' : choice.title}
        </Text>
        <Text style={[type.bodyLarge, { color: colors.text }]}>
          {target.kind === 'barcode'
            ? `Barcode ${target.code}`
            : [target.venue.name, target.venue.address].filter(Boolean).join(' · ')}
        </Text>
        {choice.bev ? <BevRow bev={choice.bev} actions={false} showImage divider={false} /> : null}
        {write.isSuccess ? (
          <>
            <Text accessibilityLiveRegion="polite" style={[type.body, { color: colors.textSecondary }]}>
              Thanks for the suggestion. The listing stays the same until the team checks it.
            </Text>
            {target.kind === 'barcode' && choice.bev ? (
              <Button variant="primary" block onPress={() => target.open(choice.bev!)}>
                Open this drink
              </Button>
            ) : null}
            <Button variant="ghost" block onPress={onClose}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Bevi will send this suggestion with your account ID for review. Only the team can change the listing.
            </Text>
            {write.error ? (
              <Text role="alert" style={[type.body, { color: colors.text }]}>
                {correctionError(write.error)}
              </Text>
            ) : null}
            <Button
              variant="primary"
              block
              loading={write.isPending}
              disabled={!owner}
              onPress={() => write.mutate(choice.input)}
            >
              Send for review
            </Button>
            <Button variant="ghost" block disabled={write.isPending} onPress={back}>
              Go back
            </Button>
          </>
        )}
      </ScrollView>
    );
  }

  function choose(bev: BevSummary) {
    setOwner(me?.id);
    if (target.kind === 'barcode') {
      setChoice({
        title: 'Does the package match?',
        bev,
        input: { kind: 'barcode', bevId: bev.id, barcode: target.code },
      });
    } else {
      setChoice({
        title: mode === 'remove' ? 'No longer on the menu?' : 'Offered at this branch?',
        bev,
        input: { kind: mode === 'remove' ? 'not_listed' : 'on_menu', venueId: target.venue.id, bevId: bev.id },
      });
    }
  }

  if (mode === 'add' || target.kind === 'barcode') {
    return (
      <View style={styles.fill}>
        <Button variant="ghost" onPress={back}>
          Cancel
        </Button>
        <CatalogDrinkPicker
          hint={
            target.kind === 'barcode'
              ? 'Match the brand and flavor on your package.'
              : 'Choose a drink offered at this branch.'
          }
          onSelect={choose}
          exclude={target.kind === 'venue' ? new Set(target.listed.map((bev) => bev.id)) : undefined}
        />
      </View>
    );
  }

  const { venue, listed } = target;
  const options = listed.filter(
    (b) =>
      allowed.has(b.categoryId) &&
      [b.name, b.brand, b.flavor].join(' ').toLowerCase().includes(text.trim().toLowerCase()),
  );
  function report(kind: 'closed' | 'wrong_link') {
    setOwner(me?.id);
    setChoice({
      title: kind === 'closed' ? 'Permanently closed?' : 'Incorrect or broken website?',
      input: { kind, venueId: venue.id },
    });
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.pad}>
      <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
        {mode === 'remove' ? 'Which drink is no longer listed?' : 'Suggest a correction'}
      </Text>
      {mode === 'remove' ? (
        <>
          <SearchBar placeholder="Filter listed drinks" value={text} onChange={setText} />
          {options.map((bev) => (
            <BevRow key={bev.id} bev={bev} showImage actions={false} onPress={() => choose(bev)} />
          ))}
          {!options.length ? (
            <Text style={[type.body, { color: colors.textSecondary }]}>No matching drinks.</Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={[type.body, { color: colors.textSecondary }]}>
            Report a lasting change at this branch. A drink may just be sold out today.
          </Text>
          <Button variant="outlined" block onPress={() => setMode('add')}>
            A drink is missing
          </Button>
          {listed.length > 0 ? (
            <Button variant="outlined" block onPress={() => setMode('remove')}>
              A drink is no longer offered
            </Button>
          ) : null}
          {venue.website?.trim() ? (
            <Button variant="outlined" block onPress={() => report('wrong_link')}>
              Website is wrong or broken
            </Button>
          ) : null}
          <Button variant="outlined" block onPress={() => report('closed')}>
            This place closed
          </Button>
        </>
      )}
      <Button variant="ghost" block onPress={back}>
        {mode === 'remove' ? 'Go back' : 'Cancel'}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { padding: spacing.gutter, gap: spacing.md },
});
