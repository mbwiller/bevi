import { ref, shadow, wrap } from '../style.mjs';
import { siren, sirenDefs } from './redraw-starbucks-doubleshot.mjs';
import { records as odwalla } from './redraw-bolthouse-odwalla.mjs';
import { records as synergy } from './kombucha-batch.mjs';

// The same package appears under two catalog IDs. Preserve its art and
// namespace the SVG separately for the second ID.
function matchedProduct(recipes, from, slug, uncertainty) {
  const original = recipes.find(record => record.slug === from);
  return {
    ...original,
    slug,
    uncertainty,
    status: 'needs-review',
    svg: original.svg.replaceAll(`bev-${from}-`, `bev-${slug}-`),
  };
}

const coffeeSlug = 'grande-starbucks-coffee';
const cup = 'M39 54h122l-17 164q-3 16-44 16t-44-16Z';
const coffee = wrap(coffeeSlug, 'Grande Starbucks Brewed Coffee', `${shadow(62)}
<path d="${cup}" fill="${ref('paper')}" stroke="#a5aba3" stroke-width="1.2"/>
<path d="M49 72l15 138m85-130-13 127" stroke="#fff" stroke-opacity=".72" stroke-width="3" stroke-linecap="round"/>
<path d="M60 215q40 16 80 0" fill="none" stroke="#a3a9a0" stroke-opacity=".45"/>
<ellipse cx="100" cy="54" rx="61" ry="13.5" fill="#e5e4d8" stroke="#aab1a5" stroke-width="1.2"/>
<ellipse cx="100" cy="56" rx="55" ry="9.4" fill="${ref('coffee')}"/>
<path d="M51 54q48-12 99 1" fill="none" stroke="#c9a47a" stroke-width="1.35" opacity=".9"/>
<path d="M39 55q62 24 122 0" fill="none" stroke="#fffef6" stroke-width="2.7"/>
<path d="M76 58q19-4 37-2" fill="none" stroke="#bd9875" stroke-width="1.1" opacity=".45"/>
${siren(100,145,32)}`,
`<linearGradient id="__ID__paper"><stop stop-color="#c9cbc2"/><stop offset=".26" stop-color="#fffef6"/><stop offset=".63" stop-color="#f0f1e8"/><stop offset="1" stop-color="#b6bdb2"/></linearGradient>
<linearGradient id="__ID__coffee"><stop stop-color="#251910"/><stop offset=".27" stop-color="#493021"/><stop offset=".68" stop-color="#38271b"/><stop offset="1" stop-color="#1c140f"/></linearGradient>` + sirenDefs(100,145,32));

export const records = [
  matchedProduct(odwalla, 'odwalla-superfood-smoothie', 'odwalla-superfood-juice',
    'The photographed Original Superfood label calls this product both fruit smoothie and 100% juice smoothie. Reuses the same package artwork across the juice and smoothie catalog rows.'),
  matchedProduct(synergy, 'gts-kombucha-guava-goddess', 'synergy-guava-goddess',
    'Production row lists Synergy Guava Goddess and guava flavor. GT’s identifies this exact product as SYNERGY Guava Goddess. Reuses the package art for the seeded row under the production UUID.'),
  {
    slug: coffeeSlug, family: 'starbucks-brewed-coffee-paper-cup', svg: coffee,
    packageChoice: 'Representative hot brewed Starbucks coffee in an open white café cup.',
    references: [{
      pageUrl: 'https://web.didiglobal.com/mx/food/salamanca-gua/starbucks-salamanca-power-town/5764607697157358099/',
      imageUrl: 'https://img0.didiglobal.com/static/soda_public/img_93188ce36678c8c7e63bfd11b2545a84.jpg',
      inspectedAt: '2026-11-19', visuallyInspected: true,
      observations: 'Black brewed coffee in an open tapered white paper cup with green Siren and visible dark coffee surface.',
    }],
    uncertainty: 'Production specifies Grande and Starbucks Coffee. The illustration uses the standard hot brewed presentation without identifying a specific roast. The reference shows cup styling and contents rather than confirming its volume.',
    status: 'needs-review',
  },
];
