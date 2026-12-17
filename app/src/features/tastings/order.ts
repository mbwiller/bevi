import { isDrinkOrder, type DrinkOrder } from '@bevi/shared';

export const ICE_LABELS = { none: 'No ice', light: 'Light ice', regular: 'Regular ice', extra: 'Extra ice' } as const;
export const MILKS = ['Whole milk', 'Skim milk', 'Oat milk', 'Almond milk', 'Soy milk', 'Coconut milk', 'No milk'];
export const SIZES = ['Small', 'Medium', 'Large'];
export const SWEETNESS = [0, 25, 50, 75, 100];

/** Only the selected fields. Zero and "none" carry meaning and must survive. */
export function orderLine(order: DrinkOrder | undefined) {
  if (!isDrinkOrder(order)) return '';
  return [
    order.size,
    order.milk,
    order.sweetness === undefined ? null : order.sweetness + '% sweet',
    order.ice ? ICE_LABELS[order.ice] : null,
    order.toppings,
    order.extras,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** A partial text field stays in the editor until the user applies it. */
export function readOrder(fields: DrinkOrder, sweetness: string): DrinkOrder | null {
  const result: DrinkOrder = {};
  for (const key of ['size', 'milk', 'toppings', 'extras'] as const) {
    const value = fields[key]?.trim();
    if (value) result[key] = value;
  }
  if (fields.ice) result.ice = fields.ice;
  if (sweetness.trim()) {
    if (!/^\d{1,3}$/.test(sweetness.trim())) return null;
    result.sweetness = Number(sweetness);
  }
  return isDrinkOrder(result) ? result : null;
}
