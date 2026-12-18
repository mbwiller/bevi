import { featuresOf, type CatalogFeatures } from '../dataset.ts';
import type { FlavorProfile, PriceTier } from '../../src/index.ts';

export interface Drink extends CatalogFeatures {
  slug: string;
  name: string;
  leafCategoryId: string | null;
  starter: boolean;
  customizable: boolean;
  taste: Omit<FlavorProfile, 'alcohol'> & { serve: 'hot' | 'cold' | 'either' };
}

// The existing CSV loader is checked under scripts/tsconfig.json, with different
// index-access rules. Keep the filesystem boundary here, outside ranking/src.
interface Loader {
  loadBevRows(): Array<{
    slug: string; name: string; brand: string; flavor: string; category: string;
    price_tier: string; leaf: string; is_starter: string; upc: string;
  }>;
  loadFlavorProfileRows(): Array<{
    slug: string; base: string; serve: string; sweetness: string; caffeine: string;
    carbonated: string; dairy: string; alcohol: string;
  }>;
  loadCategories(): Array<{ id: string; isAlcoholic: boolean }>;
  catalogBevId(slug: string): string;
}

function level(raw: string): 0 | 1 | 2 | 3 {
  if (!/^[0-3]$/.test(raw)) throw new Error('Invalid catalog taste level');
  return Number(raw) as 0 | 1 | 2 | 3;
}

function flag(raw: string): boolean {
  if (raw !== 'true' && raw !== 'false') throw new Error('Invalid catalog flag');
  return raw === 'true';
}

export async function loadCatalog(): Promise<Drink[]> {
  const path = new URL('../../../../scripts/catalog/catalog.ts', import.meta.url);
  const loader: Loader = await import(path.href);
  const profiles = loader.loadFlavorProfileRows();
  const bySlug = new Map(profiles.map(row => [row.slug, row]));
  const alcohol = new Map(loader.loadCategories().map(row => [row.id, row.isAlcoholic]));
  const rows = loader.loadBevRows();
  if (rows.length !== profiles.length || bySlug.size !== rows.length ||
      new Set(rows.map(row => row.slug)).size !== rows.length) {
    throw new Error('Expected one flavor profile per catalog slug');
  }
  return rows.map(row => {
    const p = bySlug.get(row.slug);
    const isAlcoholic = alcohol.get(row.category);
    if (!p || !p.base || isAlcoholic === undefined || isAlcoholic !== flag(p.alcohol) ||
        !/^[1-4]$/.test(row.price_tier) || !['hot', 'cold', 'either'].includes(p.serve)) {
      throw new Error('Check catalog data for ' + row.slug);
    }
    const features = featuresOf({
      id: loader.catalogBevId(row.slug), name: row.name, brand: row.brand || null, flavor: row.flavor || null,
      categoryId: row.category, priceTier: Number(row.price_tier) as PriceTier, isAlcoholic,
    });
    return {
      ...features, slug: row.slug, name: row.name, starter: flag(row.is_starter), leafCategoryId: row.leaf || null,
      customizable: !row.upc && !/\b(bottled|canned|rtd)\b/i.test(row.name) && (row.category === 'boba' ||
        (['coffee', 'tea', 'smoothie'].includes(row.category) &&
          (features.brandKey === 'generic' || !features.brandKey || p.serve !== 'cold'))),
      taste: {
        base: p.base, carbonated: flag(p.carbonated), dairy: flag(p.dairy), caffeine: level(p.caffeine),
        sweetness: level(p.sweetness), serve: p.serve as Drink['taste']['serve'],
      },
    };
  }).sort((a, b) => a.id < b.id ? -1 : 1);
}
