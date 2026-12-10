/** The worker bounds its index to twenty images and selects three per request. */
export const MAX_STYLE_REFS = 20;
export type ReferenceShape = 'stemmed' | 'rocks' | 'tall-glass';
interface ReferenceRecord { slug: string; brand?: string; family?: string }

const STEMMED = new Set([
  'generic-espresso-martini', 'generic-margarita', 'generic-pina-colada',
  'generic-house-red-cabernet-sauvignon', 'generic-house-white-chardonnay',
  'generic-prosecco', 'generic-pinot-grigio', 'generic-rose',
]);
const ROCKS = new Set(['generic-mojito', 'generic-moscow-mule', 'generic-old-fashioned']);

export function referenceShape(record: ReferenceRecord): ReferenceShape {
  if (STEMMED.has(record.slug)) return 'stemmed';
  if (ROCKS.has(record.slug)) return 'rocks';
  return 'tall-glass';
}

/** Stable round-robin selection keeps all vessel shapes as the catalog grows. */
export function selectStyleReferences<T extends ReferenceRecord>(records: T[]): T[] {
  const unbranded = records.filter((r) => r.brand?.trim() === 'Generic')
    .sort((a, b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
  if (unbranded.length < 3) throw new Error('At least three unbranded reference icons are required');
  if (new Set(unbranded.map((r) => r.slug)).size !== unbranded.length) throw new Error('Duplicate reference slug');
  const groups = (['stemmed', 'rocks', 'tall-glass'] as const)
    .map((shape) => unbranded.filter((record) => referenceShape(record) === shape));
  const chosen: T[] = [];
  for (let index = 0; chosen.length < Math.min(MAX_STYLE_REFS, unbranded.length); index++) {
    for (const group of groups) {
      if (group[index] && chosen.length < MAX_STYLE_REFS) chosen.push(group[index]);
    }
  }
  return chosen;
}
