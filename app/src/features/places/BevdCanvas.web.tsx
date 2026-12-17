import { __iconData as bookmark } from 'lucide-react-native/icons/bookmark';
import { __iconData as heart } from 'lucide-react-native/icons/heart';
import { __iconData as cafe } from 'lucide-react-native/icons/coffee';
import { __iconData as shop } from 'lucide-react-native/icons/store';
import { __iconData as markerIcon } from 'lucide-react-native/icons/map-pin';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { attributionCss } from '@/features/map/attribution';
import { mapConfig } from '@/features/map/config';
import { attach, detach, getMapStatus, loadMap, subscribeMapStatus, type MapSession } from '@/features/map/googleMaps';
import { iconSvg, locationDotHtml, SELECTED_Z } from '@/features/map/pinContent';
import { radius, size, spacing, type, useTheme } from '@/theme';
import type { BevdCanvasProps } from './bevdCanvasTypes';
import { BevdPlaceList } from './BevdPlaceList';
import { badge } from './highlights';
import { usePinGroups } from './usePinGroups';
import { peopleFor, pinLabel, type PinGroup } from './mapPlaces';
import { pinText, pinsKey, regionFor, type MapRegion } from './mapCamera';

export type { BevdCanvasProps } from './bevdCanvasTypes';

/** A failed Google load, including a late referrer rejection, leaves fully usable place rows. */
export function BevdCanvas(props: BevdCanvasProps) {
  const status = useSyncExternalStore(subscribeMapStatus, getMapStatus, getMapStatus);
  const [failed, setFailed] = useState(false);
  const demoOutsideLocalhost =
    mapConfig.ok &&
    mapConfig.demoMapId &&
    (typeof window === 'undefined' || !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
  const unavailable = !mapConfig.ok || demoOutsideLocalhost || status === 'failed' || failed;
  const { onUnavailable } = props;
  useEffect(() => {
    if (unavailable) onUnavailable?.();
  }, [unavailable, onUnavailable]);
  if (unavailable) return <BevdPlaceList {...props} note="Map unavailable. Tap a place for details and directions." />;
  return <GooglePlacesMap {...props} onUnavailable={() => setFailed(true)} />;
}

function GooglePlacesMap(props: BevdCanvasProps) {
  const { colors, elevation } = useTheme();
  // Even a warm session must be attached before creating its markers. Moving
  // Google's div to a new host can detach markers created by child effects.
  const [session, setSession] = useState<MapSession | null>(null);
  const [current, setCurrent] = useState<MapRegion>();
  const host = useRef<View>(null);
  const actions = useRef(props);
  actions.current = props;
  const { pins, camera, selectedId, scope, location } = props;
  const key = pinsKey(pins);
  const region = useMemo(() => camera ?? regionFor(pins), [camera, key]);

  useEffect(() => {
    if (!mapConfig.ok) return;
    const node = host.current as unknown as HTMLElement | null;
    if (node) attach(node);
    let live = true;
    const fail = () => {
      if (live) actions.current.onUnavailable?.();
    };
    const timer = setTimeout(fail, 12000);
    loadMap(mapConfig).then((s) => {
      clearTimeout(timer);
      if (live) setSession(s);
    }, fail);
    return () => {
      live = false;
      clearTimeout(timer);
      if (node) detach(node);
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const { map } = session;
    // The parked catalog view was NYC-only. A user's actual places can be anywhere.
    map.setOptions({ restriction: null, minZoom: 1, zoomControl: true, clickableIcons: true, gestureHandling: 'greedy' });
    const idle = map.addListener('idle', () => {
      if (map.getMapCapabilities().isAdvancedMarkersAvailable === false) {
        actions.current.onUnavailable?.();
        return;
      }
      const b = map.getBounds()?.toJSON();
      if (!b) return;
      const span = b.east >= b.west ? b.east - b.west : 360 + b.east - b.west;
      const next = {
        latitude: (b.south + b.north) / 2,
        longitude: ((b.west + span / 2 + 540) % 360) - 180,
        latitudeDelta: b.north - b.south,
        longitudeDelta: span,
      };
      if (span <= 0 || next.latitudeDelta <= 0) return;
      setCurrent(next);
      actions.current.onMove?.(next);
    });
    const clear = map.addListener('click', () => actions.current.onClear());
    return () => {
      idle.remove();
      clear.remove();
    };
  }, [session]);

  useEffect(() => {
    if (session) session.attribution.style.cssText = attributionCss(colors, true);
  }, [session, colors]);

  // A pan updates the visible region, never the camera command. This avoids snapping back on idle.
  useEffect(() => {
    if (!session || !region) return;
    const { latitude, longitude, latitudeDelta, longitudeDelta } = region;
    session.map.fitBounds(
      {
        south: latitude - latitudeDelta / 2,
        north: latitude + latitudeDelta / 2,
        west: longitude - longitudeDelta / 2,
        east: longitude + longitudeDelta / 2,
      },
      0,
    );
  }, [session, region]);

  useEffect(() => {
    if (!session || !location) return;
    const content = document.createElement('div');
    content.innerHTML = locationDotHtml(colors, elevation.floating);
    const dot = new session.marker.AdvancedMarkerElement({
      map: session.map,
      content,
      position: location,
      title: 'You are here',
      zIndex: SELECTED_Z + 1,
    });
    return () => {
      dot.map = null;
    };
  }, [session, location, colors, elevation]);

  const select = useCallback((ids: string[]) => {
    if (ids.length > 1) actions.current.onGroup?.(ids);
    else actions.current.onSelect(ids[0]!);
  }, []);
  const groups = usePinGroups(
    pins,
    session ? (current ?? region) : null,
    session && props.onGroup ? session.map.getDiv().clientWidth : 0,
    selectedId,
    props.onVisible,
  );
  return (
    <View style={styles.fill}>
      <View style={styles.fill} testID="bevd-web-map" ref={host} />
      {!session ? (
        <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.primary} />
      ) : (
        groups.map((group) => (
          <GooglePlacePin
            key={group.ids.join(',')}
            session={session}
            group={group}
            scope={scope}
            selected={selectedId === group.pin.venue.id}
            select={select}
          />
        ))
      )}
    </View>
  );
}

/** One stable, keyboard-accessible Advanced Marker. Only trusted icon paths are rendered as markup. */
function GooglePlacePin({
  session,
  group,
  scope,
  selected,
  select,
}: {
  session: MapSession;
  group: PinGroup;
  scope: BevdCanvasProps['scope'];
  selected: boolean;
  select: (ids: string[]) => void;
}) {
  const { colors, elevation } = useTheme();
  const { pin, ids } = group;
  const { lat, lng, placeType } = pin.venue;
  const cluster = ids.length > 1;
  const title = cluster ? ids.length + ' places, zoom in' : pinLabel(pin, scope);
  const person = peopleFor(pin, scope)[0]?.handle;
  const count = 'bevCount' in pin && pin.bevCount > 1 ? pinText(pin) : '';
  const members = ids.join(',');
  const personal = cluster ? null : badge(pin.highlight);
  const score = personal?.score,
    saved = personal?.saved,
    loved = personal?.loved;
  useEffect(() => {
    const content = document.createElement('div');
    const fg = selected || cluster ? colors.onPrimary : colors.primary;
    const bg = selected || cluster ? colors.primary : colors.surface;
    Object.assign(content.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs + 'px',
      boxSizing: 'border-box',
      minWidth: size.target + 'px',
      height: size.target + 'px',
      padding: '0 ' + spacing.sm + 'px',
      borderRadius: radius.pill + 'px',
      border: '2px solid ' + fg,
      background: bg,
      color: fg,
      boxShadow: elevation.floating,
      font: 'bold ' + type.body.fontSize + 'px system-ui',
      cursor: 'pointer',
    });
    if (cluster) content.textContent = String(ids.length);
    else if (score || saved || loved) {
      Object.assign(content.style, {
        flexDirection: 'column',
        height: 'auto',
        minHeight: size.target + 'px',
        gap: 0,
        padding: spacing.xs + 'px ' + spacing.sm + 'px',
        borderRadius: radius.card + 'px',
      });
      if (score) content.append(document.createTextNode(score));
      if (saved || loved) {
        const counts = document.createElement('div');
        Object.assign(counts.style, {
          display: 'flex',
          alignItems: 'center',
          gap: spacing.xs + 'px',
          fontSize: type.caption.fontSize + 'px',
        });
        for (const [n, icon] of [
          [saved, bookmark],
          [loved, heart],
        ] as const) {
          if (!n) continue;
          const symbol = document.createElement('span');
          symbol.style.display = 'flex';
          symbol.innerHTML = iconSvg(icon, fg, 14, 2);
          counts.append(symbol, document.createTextNode(n));
        }
        content.append(counts);
      }
    } else {
      if (person) content.textContent = person.slice(0, 1).toUpperCase();
      else content.innerHTML = iconSvg(placeType === 'cafe' ? cafe : placeType === 'store' ? shop : markerIcon, fg, 20, 2);
      if (count) content.append(document.createTextNode(count));
    }
    const marker = new session.marker.AdvancedMarkerElement({
      map: session.map,
      position: { lat, lng },
      title,
      content,
      gmpClickable: true,
      zIndex: selected ? SELECTED_Z : 1,
    });
    const tap = () => select(ids);
    marker.addEventListener('gmp-click', tap);
    return () => {
      marker.removeEventListener('gmp-click', tap);
      marker.map = null;
    };
    // The parent keys the marker by membership, independent of pan events.
  }, [
    session,
    lat,
    lng,
    placeType,
    title,
    cluster,
    count,
    person,
    colors,
    elevation,
    selected,
    select,
    members,
    score,
    saved,
    loved,
  ]);
  return null;
}
const styles = StyleSheet.create({ fill: { flex: 1 } });
