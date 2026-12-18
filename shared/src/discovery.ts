import type { BevSummary, LatLng, Venue } from './types';

/** Evidence about one drink at one branch. Never a live inventory claim. */
export interface MenuEvidence {
  bevId: string;
  source: 'menu' | 'chain';
  /** Human confirmation time. Missing, invalid or future confirmation means unverified. */
  verifiedAt: string | null;
}

export interface LocalPick extends MenuEvidence {
  venue: Venue;
  bev: BevSummary;
  /** Approximate straight-line distance from a rounded location, never walking time. */
  distanceMeters: number;
  openNow: true | null;
  saved: boolean;
  /** Distinct, visible, followed people who loved THIS drink at THIS branch. */
  friendLoves: number;
  /** Zero means known caffeine-free. Null means insufficient evidence. */
  caffeine: 0 | 1 | 2 | 3 | null;
}

/** Reports enter a moderation queue. No user can directly change the catalog. */
export type CatalogSuggestion =
  | { kind: 'barcode'; bevId: string; barcode: string }
  | { kind: 'not_listed' | 'on_menu'; venueId: string; bevId: string }
  | { kind: 'wrong_link' | 'closed'; venueId: string };

export const MAX_LOCAL_CANDIDATES = 50;
export const MENU_RECHECK_DAYS = 90;

/** UPC-A and zero-prefixed EAN-13 identify the same product. Only submissions
 * of new codes need the check digit. Existing lookup remains backwards compatible. */
export function canonicalRetailCode(value: unknown): string | null {
  if (typeof value !== 'string' || !/^(?:\d{8}|\d{12}|\d{13})$/.test(value)) return null;
  let sum = 0;
  for (let i = value.length - 1; i >= 0; i--) sum += Number(value[i]) * ((value.length - i) % 2 ? 1 : 3);
  if (sum % 10 || /^0+$/.test(value)) return null;
  return value.length === 13 && value.startsWith('0') ? value.slice(1) : value;
}

const id = (v: unknown) => typeof v === 'string' && !!v.trim();

export function isCatalogSuggestion(value: unknown): value is CatalogSuggestion {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const x = value as Record<string, unknown>;
  const only = (...keys: string[]) => Object.keys(x).every(key => keys.includes(key));
  switch (x.kind) {
    case 'barcode':
      return only('kind', 'bevId', 'barcode') && id(x.bevId) && !!canonicalRetailCode(x.barcode);
    case 'on_menu':
    case 'not_listed':
      return only('kind', 'venueId', 'bevId') && id(x.venueId) && id(x.bevId);
    case 'wrong_link':
    case 'closed':
      return only('kind', 'venueId') && id(x.venueId);
    default:
      return false;
  }
}

export interface DiscoveryApi {
  /** Foreground only. Client rounds to 3 decimals. The server recomputes eligibility.
   * Candidate order is advisory, not evidence of availability. Old database returns []. */
  nearby(near: LatLng, candidateIds: readonly string[], signal?: AbortSignal): Promise<LocalPick[]>;
  /** Exact visible menu entries for the selected branch only. Old database returns []. */
  menu(venueId: string, signal?: AbortSignal): Promise<MenuEvidence[]>;
  /** Idempotent pending suggestion. Never include coordinates, links or free text.
   * @throws unsupported on old databases, validation, unauthorized, rate_limited. */
  suggest(input: CatalogSuggestion): Promise<void>;
}
