import { ref, shadow, wrap } from '../style.mjs';

const coolGlass = 'stroke="#9da89a" stroke-width="1.1"';
const cocktailSlug = 'verlaine-lychee-martini';
const cocktail = wrap(cocktailSlug, 'Verlaine Lychee Martini', `${shadow(50)}
<ellipse cx="100" cy="225" rx="36" ry="8" fill="${ref('metal')}" fill-opacity=".55" ${coolGlass}/>
<ellipse cx="100" cy="224" rx="30" ry="4.5" fill="none" stroke="#fff9e6"/>
<path d="M96 127h8l-.5 88q1 5 13 9-16 4-33 0 13-4 13-9Z" fill="${ref('metal')}" fill-opacity=".65" ${coolGlass}/>
<path d="M98 141v74" stroke="#fffaf0" stroke-opacity=".75" stroke-width="1.5"/>
<path d="M41 70q0 36 28 52 30 19 62 0 28-16 28-52Z" fill="${ref('glass')}" ${coolGlass}/>
<path d="M43 75q1 30 28 46 29 17 58 0 27-16 28-46Z" fill="${ref('drink')}"/>
<ellipse cx="100" cy="75" rx="57" ry="9" fill="#f6daa0"/>
<path d="M43 73q56 14 114 0" stroke="#fff8dc" stroke-width="2" opacity=".84" fill="none"/>
<path d="M46 82q5 21 21 32m82-32q-2 12-11 21" fill="none" stroke="#fff8e0" opacity=".68" stroke-width="2.6" stroke-linecap="round"/>
<path d="M100 89q17-4 21 8 2 9-11 12-16 0-17-10-1-7 7-10Z" fill="#f4e0b5" fill-opacity=".83" stroke="#cf9b57" stroke-opacity=".55"/>
<path d="M100 97q3-4 8-4" fill="none" stroke="#fff7dc" stroke-width="1.5"/>
<ellipse cx="100" cy="70" rx="59" ry="9.5" fill="none" stroke="#a2ab9d" stroke-width="1.5"/>
<ellipse cx="100" cy="70" rx="59" ry="9.5" fill="none" stroke="#fffdf4" stroke-width=".85"/>`,
  '<linearGradient id="__ID__drink"><stop stop-color="#bf8545"/><stop offset=".24" stop-color="#fff0bc"/><stop offset=".65" stop-color="#f4ce8a"/><stop offset="1" stop-color="#cd9a58"/></linearGradient>');

const frappeSlug = 'nescafe-frappe-caramel';
const tumbler = 'M57 70h86l-5 147q0 14-38 16-38-2-38-16Z';
const facets = [0,1,2,3,4,5].map(row =>
  [0,1,2,3,4].map(col => {
    const x = 61+col*16;
    const y = 103+row*20;
    return `<path d="M${x} ${y}q8 3 16 0l-3 16q-6 3-10 0Z" fill="#fff5d6" fill-opacity=".12" stroke="#fff9e7" stroke-opacity=".29" stroke-width=".8"/>`;
  }).join('')).join('');

const frappe = wrap(frappeSlug, 'Nescafé Caramel Frappé', `${shadow(55)}
<path d="${tumbler}" fill="${ref('coffee')}" stroke="#aa9271" stroke-width="1.15"/>
<g clip-path="${ref('cup')}">${facets}
<path d="M62 83h76v19q-34 7-76 0Z" fill="#ead2a7"/>
<path d="m65 94 4 119m66-119-5 118" stroke="#fff9e6" stroke-opacity=".54" stroke-width="2.5" stroke-linecap="round"/>
<path d="M65 219q35 12 70 0v10q-35 12-70 0Z" fill="#faf0d7" opacity=".64"/>
</g>
<ellipse cx="100" cy="70" rx="43" ry="8.4" fill="#ecd7b0" stroke="#fff7df" stroke-width="1.7"/>
<path d="M62 70q-1-7 10-10-1-9 17-13-3-5 8-10 7-4 6-11 9 10 9 15 11 4 10 10 10 3 11 10 6 4 4 9-39 11-75 0Z" fill="${ref('cream')}" stroke="#dfc7a0" stroke-width=".8"/>
<path d="M93 42q10 2 19-1M82 53q23 4 39-1M71 63q31 8 60-2" fill="none" stroke="#bd752c" stroke-width="2.6" stroke-linecap="round"/>
<path d="M63 72q34 10 74 0" fill="none" stroke="#fff7de" stroke-width="1.7"/>`,
`<clipPath id="__ID__cup"><path d="${tumbler}"/></clipPath>
<linearGradient id="__ID__coffee"><stop stop-color="#af8758"/><stop offset=".27" stop-color="#e2c393"/><stop offset=".62" stop-color="#caa677"/><stop offset="1" stop-color="#a6845c"/></linearGradient>
<linearGradient id="__ID__cream" x2="0" y2="1"><stop stop-color="#fff9e6"/><stop offset=".7" stop-color="#fff1d0"/><stop offset="1" stop-color="#dfc098"/></linearGradient>`);

export const records = [
  {
    slug: cocktailSlug, family: 'unbranded-served-drink', svg: cocktail, status: 'needs-review',
    packageChoice: 'Verlaine’s bar presentation, in a rounded coupe with pale golden liquid and lychee garnish.',
    uncertainty: 'The illustration uses the signature bar serving in the venue photo. The venue also sells a canned version.',
    references: [{
      pageUrl: 'https://www.verlainenyc.com/',
      imageUrl: 'https://static.wixstatic.com/media/e59387_b5fa394c2e8f4f80a3018e8ff778946d~mv2.jpg',
      inspectedAt: '2026-11-19', visuallyInspected: true,
      observations: 'Rounded coupe, long slender stem, a lychee in the bowl and pale, slightly cloudy liquid in warm candlelight.',
    }],
  },
  {
    slug: frappeSlug, family: 'served-blended-coffee', svg: frappe, status: 'needs-review',
    packageChoice: 'Nescafé’s recipe serving in a tall faceted glass with cream and caramel.',
    uncertainty: 'The catalog lists blended coffee. The Nescafé recipe is a representative prepared serving of that formulation.',
    references: [{
      pageUrl: 'https://www.nescafe.com/recipes/caramel-frappe',
      imageUrl: 'https://www.nescafe.com/sites/default/files/styles/image_webp_conversion/public/2023-04/_0021s_0000_4078P_Caramel-Frappe_RecipeAsset_EndStep_770x770.jpg.webp?itok=Y9dMObNt',
      inspectedAt: '2026-11-19', visuallyInspected: true,
      observations: 'Warm tan blended drink in an upright faceted tumbler, topped with white cream and golden caramel.',
    }],
  },
];
