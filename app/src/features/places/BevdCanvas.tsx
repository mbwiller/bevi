import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useReducedMotion } from 'react-native-reanimated';

import { Icon } from '@/components/Icon';
import { Avatar } from '@/components/Avatar';
import { OSM_ATTRIBUTION } from '@/features/map/attribution';
import { MAX_FONT_SCALE_DENSE, radius, size, spacing, type, useTheme } from '@/theme';

import type { BevdCanvasProps } from './bevdCanvasTypes';
import { badge } from './highlights';
import { usePinGroups } from './usePinGroups';
import { peopleFor, pinLabel } from './mapPlaces';
import { pinText, pinsKey, regionFor } from './mapCamera';
import { placeIcon } from './placeIcon';

export type { BevdCanvasProps } from './bevdCanvasTypes';

/** The disc, and the selected one. No token names a map pin. */
const PIN = 36;
const PIN_SELECTED = 44;
/** The count on a place with more than one Bev: a small disc on the pin's shoulder. */
const BADGE = 18;
/** Room around the disc for the badge to sit in, so it is not clipped by the marker's own bounds. */
const BADGE_OVERHANG = 6;
/** How long the camera takes to move to a new set of places. */
const CAMERA_MS = 350;

export function BevdCanvas({
  pins,
  scope,
  selectedId,
  onSelect,
  onClear,
  camera,
  onMove,
  location,
  onGroup,
  onVisible,
}: BevdCanvasProps) {
  const [width, setWidth] = useState(0);
  const [current, setCurrent] = useState(camera);
  const { colors, scheme, gather } = useTheme();
  // Native markers are snapshots. Two light Gather palettes can have different pin artwork.
  const palette = gather?.id ?? scheme;
  const reduced = useReducedMotion();
  const map = useRef<MapView>(null);
  const key = pinsKey(pins);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the region follows the set of places, which `key` names
  const region = useMemo(() => camera ?? regionFor(pins), [key, camera]);
  const first = useRef(true);

  useEffect(() => {
    // The first set is the map's initialRegion; only a later one moves the camera.
    if (first.current) {
      first.current = false;
      return;
    }
    if (region) map.current?.animateToRegion?.(region, reduced ? 0 : CAMERA_MS);
  }, [region, reduced]);

  const groups = usePinGroups(pins, current ?? region, onGroup ? width : 0, selectedId, onVisible);
  if (!region) return null;

  return (
    <View style={styles.map} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <MapView
        ref={map}
        testID="bevd-map"
        style={styles.map}
        initialRegion={region}
        userInterfaceStyle={scheme}
        showsBuildings
        showsPointsOfInterests
        showsCompass
        rotateEnabled={false}
        pitchEnabled={false}
        onRegionChangeComplete={(next) => {
          setCurrent(next);
          onMove?.(next);
        }}
        toolbarEnabled={false}
        onPress={(e) => {
          // A marker's own press also arrives here; only a tap on the map itself deselects.
          if (e.nativeEvent.action !== 'marker-press') onClear();
        }}
      >
        {location ? (
          <Marker
            coordinate={{ latitude: location.lat, longitude: location.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
            tappable={false}
            accessibilityLabel="You are here"
          >
            <View style={[styles.dot, { backgroundColor: colors.fizz, borderColor: colors.surface }]} />
          </Marker>
        ) : null}
        {groups.map(({ pin, ids }) => {
          if (ids.length > 1)
            return (
              <Marker
                key={'group:' + ids.join(',') + ':' + palette}
                coordinate={{ latitude: pin.venue.lat, longitude: pin.venue.lng }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
                stopPropagation
                onPress={() => onGroup?.(ids)}
                accessibilityRole="button"
                accessibilityLabel={`${ids.length} places, zoom in`}
              >
                <View style={[styles.cluster, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} style={[type.heading, { color: colors.onPrimary }]}>
                    {ids.length}
                  </Text>
                </View>
              </Marker>
            );
          const count = 'bevCount' in pin ? pin.bevCount : 0;
          const selected = pin.venue.id === selectedId;
          const mine = selected || ('mineCount' in pin && pin.mineCount > 0);
          const d = selected ? PIN_SELECTED : PIN;
          const person = peopleFor(pin, scope)[0];
          const personal = badge(pin.highlight);
          const fg = mine ? colors.onPrimary : colors.primary;
          const bg = mine ? colors.primary : colors.surface;
          return (
            <Marker
              // The look is part of the key: a marker is a snapshot (tracksViewChanges off), so a
              // changed disc is a new marker.
              key={`${pin.venue.id}:${pin.venue.placeType}:${count}:${mine}:${selected}:${palette}:${person?.id ?? ''}:${person?.handle ?? ''}:${person?.avatarUrl ?? ''}:${JSON.stringify(personal)}`}
              coordinate={{ latitude: pin.venue.lat, longitude: pin.venue.lng }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
              zIndex={selected ? 10_000 : Math.min(count, 9_999)}
              stopPropagation
              onPress={() => onSelect(pin.venue.id)}
              accessibilityRole="button"
              accessibilityLabel={pinLabel(pin, scope)}
              accessibilityState={{ selected }}
            >
              {personal ? (
                <View style={[styles.personal, { backgroundColor: bg, borderColor: fg }]}>
                  {personal.score ? (
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}
                      style={[type.heading, { color: fg }]}
                    >
                      {personal.score}
                    </Text>
                  ) : null}
                  {personal.saved || personal.loved ? (
                    <View style={styles.counts}>
                      {personal.saved ? (
                        <View style={styles.signal}>
                          <Icon name="bookmark" size={14} strokeWidth={2} color={fg} />
                          <Text maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} style={[type.caption, { color: fg }]}>
                            {personal.saved}
                          </Text>
                        </View>
                      ) : null}
                      {personal.loved ? (
                        <View style={styles.signal}>
                          <Icon name="heart" size={14} strokeWidth={2} color={fg} />
                          <Text maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE} style={[type.caption, { color: fg }]}>
                            {personal.loved}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={{ width: d + BADGE_OVERHANG * 2, height: d + BADGE_OVERHANG * 2 }}>
                  <View
                    style={[
                      styles.pin,
                      {
                        width: d,
                        height: d,
                        backgroundColor: mine ? colors.primary : colors.surface,
                        borderColor: mine ? colors.surface : colors.primary,
                      },
                    ]}
                  >
                    {person ? (
                      <Avatar name={person.handle} src={person.avatarUrl ?? undefined} size={32} />
                    ) : (
                      <Icon
                        name={placeIcon(pin.venue.placeType)}
                        size={selected ? 24 : 20}
                        strokeWidth={2}
                        color={mine ? colors.onPrimary : colors.primary}
                      />
                    )}
                  </View>
                  {count > 1 ? (
                    // The disc's colours the other way round, so the count reads on either kind of pin.
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: mine ? colors.surface : colors.primary,
                          borderColor: mine ? colors.primary : colors.surface,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.count, { color: mine ? colors.primary : colors.onPrimary }]}
                        maxFontSizeMultiplier={MAX_FONT_SCALE_DENSE}
                        numberOfLines={1}
                      >
                        {pinText({ bevCount: count })}
                      </Text>
                    </View>
                  ) : null}
                </View>
              )}
            </Marker>
          );
        })}
      </MapView>
      <Text
        pointerEvents="none"
        style={[type.tabBar, styles.credit, { color: colors.text, backgroundColor: colors.surface }]}
      >
        {OSM_ATTRIBUTION}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  personal: {
    minWidth: size.target,
    minHeight: size.target,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.card,
    borderWidth: 2,
  },
  counts: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  signal: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: spacing.lg, height: spacing.lg, borderRadius: radius.pill, borderWidth: 2 },
  cluster: {
    height: size.target,
    minWidth: size.target,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 2,
  },
  credit: { position: 'absolute', left: spacing.sm, bottom: size.target, paddingHorizontal: spacing.xs },
  pin: {
    position: 'absolute',
    left: BADGE_OVERHANG,
    top: BADGE_OVERHANG,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    right: 0,
    top: 0,
    minWidth: BADGE,
    height: BADGE,
    paddingHorizontal: 3,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Smaller than any named style: it has to fit the badge.
  count: { fontSize: 11, lineHeight: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
