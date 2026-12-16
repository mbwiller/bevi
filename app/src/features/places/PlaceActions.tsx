import type { Venue } from '@bevi/shared';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { shareProfileLink as shareLink } from '@/features/profile/profileLink';
import { openLabel } from '@/lib/venue';
import { radius, spacing, type, useTheme } from '@/theme';
import { placeLinks } from './placeLinks';
import { PLACE_TYPE_LABEL } from './placeIcon';

export function PlaceActions({ venue, openNow }: { venue: Venue; openNow: boolean | null }) {
  const { colors } = useTheme();
  const [notice, setNotice] = useState<string | null>(null);
  const { directions, listing, website } = placeLinks(venue);
  const address = [...new Set([venue.address, venue.neighborhood, venue.borough].filter(Boolean))].join(' · ');
  const open = (url: string) => {
    setNotice(null);
    void Linking.openURL(url).catch(() => setNotice("Couldn't open this link. Try again."));
  };
  return (
    <View style={styles.info}>
      <Text style={[type.body, { color: colors.textSecondary }]}>
        {[
          venue.placeType === 'other' ? null : PLACE_TYPE_LABEL[venue.placeType].replace(/^./, (c) => c.toUpperCase()),
          openLabel(openNow),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {address ? (
        <Text selectable style={[type.body, styles.address, { color: colors.text }]}>
          {address}
        </Text>
      ) : null}
      <View style={styles.actions}>
        {directions ? (
          <Button
            variant="primary"
            icon="navigation"
            accessibilityLabel="Directions in Google Maps"
            onPress={() => open(directions)}
            style={styles.directions}
          >
            Directions
          </Button>
        ) : null}
        {listing ? (
          <IconButton
            icon="share"
            label="Share place"
            style={[styles.share, { borderColor: colors.borderStrong }]}
            onPress={() => void shareLink(listing).then(setNotice)}
          />
        ) : null}
      </View>
      <View style={styles.links}>
        {website ? (
          <Button icon="globe" variant="ghost" onPress={() => open(website)}>
            Website
          </Button>
        ) : null}
        {listing ? (
          <Button icon="map-pin" variant="ghost" onPress={() => open(listing)}>
            Google Maps
          </Button>
        ) : null}
      </View>
      {notice ? (
        <Text selectable accessibilityRole="alert" style={[type.body, styles.address, { color: colors.textSecondary }]}>
          {notice}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  info: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm },
  address: { textAlign: 'center' },
  actions: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  directions: { flex: 1, paddingHorizontal: spacing.sm },
  share: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.input },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: spacing.sm, marginTop: spacing.xs },
});
