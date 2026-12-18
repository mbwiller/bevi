// Hidden preferences for simulation. Only seeded randomness comes from the ranking package.
// No recommendations, predicted scores, category priors or neighbor weights define a label.
import { createPrng, randomInt, type Bucket } from '../../src/index.ts';
import type { Drink } from './catalog.ts';

export const PROFILES = [
  'diet-cola', 'black-coffee', 'sweet-cafe', 'energy', 'unsweetened', 'explorer', 'loyalist', 'social',
] as const;
export type Profile = typeof PROFILES[number];
const BRANDS = ['coca-cola', 'starbucks', 'lacroix', 'celsius', 'pepsi', 'zevia', 'gatorade'];
const LENGTHS = [3, 5, 10, 25, 3, 5, 10, 100];
export const GROUP = PROFILES.length * LENGTHS.length;
export const PROBES = 12;

interface Taste {
  profile: Profile;
  secondary: Profile;
  brand: string;
  sweetness: number;
  caffeine: number;
  fizz: boolean;
  milk: 'Oat' | 'Whole';
  iced: boolean;
  price: number;
  novelty: number;
  generous: number;
}
export interface Person {
  id: string;
  seed: string;
  adult: boolean;
  initial: Taste;
  changed?: Taste;
  noise: number;
  count: number;
}

function taste(profile: Profile, rand: () => number): Taste {
  const others = PROFILES.filter(p => p !== profile);
  const low = profile === 'black-coffee' || profile === 'unsweetened';
  const high = profile === 'sweet-cafe' || profile === 'diet-cola';
  return {
    profile, secondary: others[randomInt(rand, others.length)]!, brand: BRANDS[randomInt(rand, BRANDS.length)]!,
    sweetness: low ? 0.6 * rand() : high ? 2.4 + 0.6 * rand() : 3 * rand(),
    caffeine: profile === 'energy' ? 3 : profile === 'unsweetened' ? 0 : 3 * rand(),
    fizz: rand() < 0.5, milk: rand() < 0.5 ? 'Oat' : 'Whole', iced: rand() < 0.65,
    price: 1 + randomInt(rand, 4), novelty: profile === 'explorer' ? 0.95 : 0.65 * rand(),
    generous: (rand() - 0.5) * 1.4,
  };
}

export function person(seed: string, index: number): Person {
  const id = 'sim-' + index;
  const key = seed + '/' + id;
  const rand = createPrng(key);
  const profile = PROFILES[index % PROFILES.length]!;
  const initial = taste(profile, rand);
  const adult = profile === 'social' || rand() > 0.25;
  // Each complete block covers every combination of primary profile and history length.
  const slot = (Math.floor(index / PROFILES.length) + index) % LENGTHS.length;
  const count = LENGTHS[slot]!;
  const changes = count === 25 && (index + Math.floor(index / GROUP)) % 2 === 0;
  const alternatives = PROFILES.filter(p => p !== profile && (adult || p !== 'social'));
  const changed = changes ? taste(alternatives[randomInt(rand, alternatives.length)]!, rand) : undefined;
  return { id, seed: key, adult, initial, changed, count, noise: 0.02 + 0.16 * rand() };
}

function preference(profile: Profile, d: Drink, t: Taste): number {
  const c = d.categoryId;
  const f = d.taste;
  switch (profile) {
    case 'diet-cola':
      // Perceived sweetness is similar for Diet Coke and Coke. Their styles differ.
      return c === 'diet_soda' ? (f.base === 'cola' ? 2.6 : 1.5) : c === 'soda' ? -2.1 : 0;
    case 'black-coffee':
      return f.base === 'coffee' ? (f.dairy || f.sweetness >= 2 ? -1.3 : 2.6) : f.base === 'tea' ? 0.75 : 0;
    case 'sweet-cafe':
      return ['coffee', 'matcha', 'tea', 'chai'].includes(f.base) || c === 'boba'
        ? (f.sweetness >= 2 ? 2 : -1.4) : c === 'smoothie' ? 1.2 : 0;
    case 'energy':
      return c === 'energy' ? 1.9 : c === 'sports' ? 1.1 : f.caffeine === 0 ? -0.5 : 0;
    case 'unsweetened':
      return f.sweetness >= 2 ? -1.3 : f.sweetness === 0 ? 1.3 : 0.3;
    case 'explorer':
      return f.base === 'other' || ['ginger', 'herbal', 'tropical', 'chai'].includes(f.base) ? 1.3 : 0;
    case 'loyalist':
      return d.brandKey === t.brand ? 3 : d.starter ? -0.5 : 0;
    case 'social':
      return d.isAlcoholic ? 1.9 : c === 'energy' ? -1.3 : c === 'sparkling_water' ? 0.8 : 0;
  }
}

export interface Order { milk: string; sweetness: number; ice: 'light' | 'regular' }
export function usual(t: Taste): Order {
  return { milk: t.milk, sweetness: Math.round(t.sweetness / 0.75) * 25, ice: t.iced ? 'regular' : 'light' };
}

// A stable individual surprise term keeps identical catalog profiles distinguishable.
// Anonymous tastes are expressed on a latent scale unrelated to the displayed 0–10 score.
export function utility(p: Person, t: Taste, d: Drink, order?: Order): number {
  const noise = createPrng(p.seed + '/item/' + d.slug);
  const f = d.taste;
  const sweetness = order ? order.sweetness * 0.03 : f.sweetness;
  const milk = order ? order.milk === t.milk : f.dairy === (t.milk === 'Whole');
  return preference(t.profile, d, t) + 0.42 * preference(t.secondary, d, t)
    + t.generous + 0.77 - 0.43 * Math.abs(sweetness - t.sweetness) - 0.29 * Math.abs(f.caffeine - t.caffeine)
    + (f.carbonated === t.fizz ? 0.19 : -0.19) + (milk ? 0.12 : -0.12)
    + (f.serve === 'either' || (f.serve === 'cold') === t.iced ? 0.12 : -0.12)
    - 0.36 * Math.max(0, d.priceTier - t.price) + (d.starter ? -0.8 : 0.4) * t.novelty
    + (noise() + noise() - 1) * 1.55;
}

export function reaction(value: number): Bucket {
  return value > 0.85 ? 'LOVED' : value < -0.65 ? 'DISLIKED' : 'FINE';
}

export interface Exposure {
  drinks: Drink[];
  probes: Drink[];
  hidden: Drink;
  picks: string[];
}

// A person's first visits favor familiar starters and styles they seek out.
// Set aside uniform probes before choosing visits. No model sees the probe labels.
export function exposure(p: Person, catalog: readonly Drink[]): Exposure {
  const rand = createPrng(p.seed + '/visits');
  const pool = catalog.filter(d => p.adult || !d.isAlcoholic);
  if (pool.length < p.count + PROBES + 21) throw new Error('Not enough eligible catalog drinks');
  for (let i = pool.length - 1; i > 0; i--) {
    const j = randomInt(rand, i + 1);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const probes = pool.splice(0, PROBES);
  const hidden = pool.pop()!;
  const familiar = pool.filter(d => d.starter);
  const sought = (t: Taste) => pool.filter(d => preference(t.profile, d, t) > 0.5);
  const first = sought(p.initial);
  const later = p.changed ? sought(p.changed) : first;
  // Some people skip onboarding picks. Otherwise favor the most sought style
  // before taking a second, weaker one. Keep the encounters independently shuffled.
  const strong = first.filter(d => preference(p.initial.profile, d, p.initial) >= 1.5);
  const picks = createPrng(p.seed + '/picks')() < 0.15 ? [] :
    [...new Set([...strong, ...first].map(d => d.categoryId))].slice(0, 2);
  const drinks: Drink[] = [];
  const used = new Set<string>();
  // Pop through duplicates at most once per pool, even for a very selective person.
  const draw = (items: Drink[]) => {
    while (items.length) {
      const item = items.pop()!;
      if (!used.has(item.id)) return item;
    }
  };
  for (let k = 0; k < p.count; k++) {
    const t = k >= 10 && p.changed ? p.changed : p.initial;
    const target = k >= 10 ? later : first;
    const choice = k < 3 && rand() < 0.38 ? familiar : rand() < 0.65 - 0.45 * t.novelty ? target : pool;
    const d = draw(choice) ?? draw(pool);
    if (!d) throw new Error('Ran out of eligible trials');
    used.add(d.id);
    drinks.push(d);
  }
  return { drinks, probes, hidden, picks };
}
