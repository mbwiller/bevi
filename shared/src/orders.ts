import type { VenueMatch } from './types.ts';

/** A preparation, never part of catalog identity or ranking. An empty order means as served. */
export interface DrinkOrder {
  /** Percent, an integer from 0 through 100. Omitted means unspecified, distinct from zero. */
  sweetness?: number;
  milk?: string;
  ice?: 'none' | 'light' | 'regular' | 'extra';
  size?: string;
  toppings?: string;
  extras?: string;
}

export const ORDER_TEXT_LIMITS = { milk: 40, size: 24, toppings: 80, extras: 100 } as const;
export const MAX_USUALS = 30;
export const MAX_HIGHLIGHT_VENUES = 100;
export const MAP_PREDICTION_MIN_CONFIDENCE = 0.25;

/** Shared by the client and test double. The database enforces the same allowlist on writes. */
export function isDrinkOrder(value: unknown): value is DrinkOrder {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  return Object.entries(value).every(([key, item]) => {
    if (key === 'sweetness') return Number.isInteger(item) && item >= 0 && item <= 100;
    if (key === 'ice') return ['none', 'light', 'regular', 'extra'].includes(item);
    if (!Object.prototype.hasOwnProperty.call(ORDER_TEXT_LIMITS, key)) return false;
    return (
      typeof item === 'string' &&
      item.length > 0 &&
      item.trim() === item &&
      !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ud800-\udfff]/u.test(item) &&
      Array.from(item).length <= ORDER_TEXT_LIMITS[key as keyof typeof ORDER_TEXT_LIMITS]
    );
  });
}

export interface MenuDrink {
  bevId: string;
  name: string;
  brand: string | null;
}

/** Private preparation only. No place, media or caption is ever reused. */
export interface Usual extends MenuDrink {
  id: string;
  revision: number;
  order: DrinkOrder;
  /** Current ranking score. Null after unranking until ranked again. */
  score: number | null;
}

export interface UsualsApi {
  /** Up to MAX_USUALS, most recently saved first. Empty on an older backend. */
  list(): Promise<Usual[]>;
  /**
   * Save a ranked drink. A repeated save of the same preparation returns the existing usual.
   * Replacing checks ownership, drink and revision. Stale or duplicate replacements conflict.
   * Writes on an older backend throw 'unsupported', never silently drop the order.
   */
  save(input: { bevId: string; order: DrinkOrder; replace?: Pick<Usual, 'id' | 'revision'> }): Promise<Usual>;
  /** Remove just this preset. A stale revision conflicts. Posts and rankings are untouched. */
  remove(input: Pick<Usual, 'id' | 'revision'>): Promise<void>;
}

export interface SavedMenu {
  /** Exact visible, unranked Want to Try matches on the listed menu, not live inventory. */
  savedCount: number;
  /** Up to three examples, most recently saved first. */
  saved: MenuDrink[];
}

export interface NearbySavedVenue extends VenueMatch, SavedMenu {}

export interface VenueHighlight extends SavedMenu {
  venueId: string;
  /** Distinct people followed by the viewer with a visible Loved ranking at this branch. */
  friendCount: number;
  friendFavorite: MenuDrink | null;
  /** Best supported estimate among sampled unranked, unhidden menu drinks. Never a venue rating. */
  prediction: (MenuDrink & { score: number; confidence: number }) | null;
}
