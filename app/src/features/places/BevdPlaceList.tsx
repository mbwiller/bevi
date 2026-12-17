import { useMemo } from 'react';
import type { BevdScope, LatLng } from '@bevi/shared';
import { FlashList } from '@shopify/flash-list';
import { StyleSheet, Text } from 'react-native';

import { spacing, type, useTheme } from '@/theme';
import { AvatarStack } from '@/components/AvatarStack';
import type { MapPlace } from './bevdCanvasTypes';

import { pinSummary } from './highlights';
import { distanceLabel } from './copy';
import { peopleFor, pinLabel, placeLine, metresFrom } from './mapPlaces';
import { PlaceRow } from './PlaceRow';

export interface BevdPlaceListProps {
  pins: readonly MapPlace[];
  scope: BevdScope;
  selectedId?: string | null;
  onSelect: (venueId: string) => void;
  /** A line above the rows, e.g. why this is a list and not a map. */
  note?: string;
  location?: LatLng | null;
}

/** The same places and tap targets as the map, including when maps cannot load. */
export function BevdPlaceList({ pins, scope, selectedId = null, onSelect, note, location }: BevdPlaceListProps) {
  const { colors } = useTheme();
  const rows = useMemo(() => {
    const result = pins.map((pin) => ({ pin, meters: location ? metresFrom(location, pin.venue) : null }));
    return location ? result.sort((a, b) => (a.meters ?? 0) - (b.meters ?? 0)) : result;
  }, [pins, location]);
  return (
    <FlashList
      testID="bevd-place-list"
      data={rows}
      keyExtractor={({ pin }) => pin.venue.id}
      extraData={{ selectedId, scope }}
      ListHeaderComponent={
        note ? <Text style={[type.body, styles.note, { color: colors.textSecondary }]}>{note}</Text> : null
      }
      renderItem={({ item: { pin: item, meters } }) => {
        const away = distanceLabel(meters);
        const people = peopleFor(item, scope);
        return (
          <PlaceRow
            name={item.venue.name}
            subtitle={[away, placeLine(item)].filter(Boolean).join(' · ')}
            highlight={pinSummary(item.highlight)}
            placeType={item.venue.placeType}
            selected={item.venue.id === selectedId}
            onPress={() => onSelect(item.venue.id)}
            accessibilityLabel={[pinLabel(item, scope, 3), away].filter(Boolean).join(', ')}
            trailing={
              people.length > 0 ? (
                <AvatarStack
                  size={24}
                  max={3}
                  people={people.map((p) => ({ name: p.handle, src: p.avatarUrl ?? undefined }))}
                />
              ) : null
            }
          />
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: spacing.gutter, paddingVertical: spacing.md },
});
