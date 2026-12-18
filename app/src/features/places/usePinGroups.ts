import { useEffect } from 'react';
import type { BevdCanvasProps } from './bevdCanvasTypes';
import type { MapRegion } from './mapCamera';
import { groupPins, inRegion } from './mapPlaces';

/** A stable ID set breaks the feedback loop when decorations change. Camera motion
 * and initial layout can settle together before optional data is requested. */
export function usePinGroups(
  pins: BevdCanvasProps['pins'],
  region: MapRegion | null | undefined,
  width: number,
  selected: string | null,
  onVisible: BevdCanvasProps['onVisible'],
) {
  const groups = region ? groupPins(pins, region, width, selected) : [];
  const key = JSON.stringify(
    groups
      .filter((g) => g.ids.length === 1 && region && inRegion(g.pin.venue, region))
      .map((g) => g.pin.venue.id)
      .sort(),
  );
  useEffect(() => {
    if (!onVisible) return;
    const timeout = setTimeout(() => onVisible(JSON.parse(key) as string[]), 120);
    return () => clearTimeout(timeout);
  }, [key, onVisible]);
  return groups;
}
