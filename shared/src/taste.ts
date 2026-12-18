import type { DrinkOrder } from './orders.ts';

export const TASTE_REASONS = ['too_sweet', 'too_bitter', 'too_expensive', 'preparation', 'just_this'] as const;
export type TasteReason = (typeof TASTE_REASONS)[number];

export function isTasteReason(value: unknown): value is TasteReason {
  return typeof value === 'string' && TASTE_REASONS.some((reason) => reason === value);
}

/** An existing hide, or the exact current ranking that prompted the question. Null clears the answer. */
export type TasteFeedback =
  | { kind: 'hidden'; bevId: string; reason: TasteReason | null }
  | { kind: 'ranking'; bevId: string; rankingId: string; reason: TasteReason | null; orderAgain: boolean | null };

/** Shared by the real and fake clients. Ownership and current ranking checks happen at the write. */
export function isTasteFeedback(value: unknown): value is TasteFeedback {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  if (typeof input.bevId !== 'string' || !input.bevId.trim()) return false;
  if (input.reason !== null && !isTasteReason(input.reason)) return false;
  if (input.kind === 'hidden') return Object.keys(input).every((k) => ['kind', 'bevId', 'reason'].includes(k));
  return input.kind === 'ranking'
    && typeof input.rankingId === 'string' && !!input.rankingId.trim()
    && (input.orderAgain === null || typeof input.orderAgain === 'boolean')
    && (input.reason === null || input.orderAgain === null)
    && Object.keys(input).every((k) => ['kind', 'bevId', 'rankingId', 'reason', 'orderAgain'].includes(k));
}

/** Viewer-only hints. A suggestion is never evidence of a shop's menu or stock. */
export interface TasteHints {
  sweetnessMatch?: 'less' | 'more';
  suggestedOrder?: {
    order: Pick<DrinkOrder, 'milk' | 'sweetness' | 'ice'>;
    /** Number of distinct current drinks supporting this combination. */
    count: number;
  };
}
