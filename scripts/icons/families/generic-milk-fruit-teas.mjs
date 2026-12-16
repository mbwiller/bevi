// Generic served drinks, December 2026. Original vector recipes; no café marks.
// The approved Matcha Latte with Boba and the frozen boba/matcha style masters
// set the material, scale, pearl highlights and ice treatment. Real references
// below establish each liquid; the catalog names explicitly call for boba.
import { wrap, shadow, ref } from '../style.mjs';

const DATE = '2026-12-09';
const evidence = (pageUrl, imageUrl, observations) => ({ pageUrl, imageUrl, inspectedAt: DATE, visuallyInspected: true, observations });
const servingReference = evidence(
  'https://monin.us/products/matcha-latte-with-boba',
  'https://gorecipe.monin.com/images/fc7c5fd2-b542-4e15-9f73-abf99cfc8ec4-2.png',
  'Unbranded tall glass, slight taper, clear heavy base, irregular ice, and small dark tapioca pearls visible through milky liquid. Used for the shared generic serving geometry and pearls, not the flavor color.'
);
const kft = (file, observations) => evidence('https://www.kungfutea.com/our-drinks/', `https://www.kungfutea.com/wp-content/uploads/${file}`, observations);
const glass = 'M52 67Q100 58 148 67L138 221Q100 234 62 221Z';
const inner = 'M54 69Q100 61 146 69L136 218Q100 230 64 218Z';
const pearlPositions = [[71,193,5.1],[86,188,5.7],[101,193,5.3],[116,190,5.5],[130,196,5.1],[67,205,5.5],[82,202,5.8],[97,204,5.4],[113,203,5.8],[128,207,5.3],[74,217,5.4],[90,216,5.7],[106,217,5.5],[121,218,5.3],[78,182,4.5],[121,179,4.3],[98,181,4.8]];
function pearls() {
  return pearlPositions.map(([x,y,r],i)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${ref('pearl')}" opacity="${i>13?.55:.94}"/><ellipse cx="${x-1.4}" cy="${y-1.8}" rx="${r*.38}" ry="${r*.2}" fill="#c29c80" opacity=".4"/>`).join('');
}
function ice(x, y, angle, w=27, h=22) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})"><rect width="${w}" height="${h}" rx="4" fill="${ref('ice')}" stroke="#fff9ee" stroke-opacity=".7" stroke-width=".9"/><path d="M4 ${h-4}V7Q4 4 7 4h${w-13}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.2"/><path d="M5 ${h-3}l${w-10}-2" stroke="#e6e7d4" stroke-opacity=".55" stroke-width=".8"/></g>`;
}
function tea({slug,title,colors,surface,fruit=false,straw=false}) {
  const [base,mid,top] = colors;
  const definitions = `<clipPath id="__ID__cup"><path d="${inner}"/></clipPath>
<linearGradient id="__ID__liquid" x1="0" y1="1" x2=".18" y2="0"><stop stop-color="${base}"/><stop offset=".48" stop-color="${mid}"/><stop offset="1" stop-color="${top}"/></linearGradient>
<radialGradient id="__ID__pearl" cx=".28" cy=".2" r=".85"><stop stop-color="#70513d"/><stop offset=".48" stop-color="#3d2922"/><stop offset="1" stop-color="#241b18"/></radialGradient>
<linearGradient id="__ID__ice" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".5" stop-color="#fffef7" stop-opacity=".2"/><stop offset="1" stop-color="#e6efea" stop-opacity=".4"/></linearGradient>`;
  const body = `${shadow(57)}
${straw?'<path d="M117 113 137 28" stroke="#aaa796" stroke-width="8.4" stroke-linecap="round"/><path d="M115.8 112 135.8 28" stroke="#f7f5e9" stroke-width="5.4" stroke-linecap="round"/>':''}
<path d="${glass}" fill="#edf2e9" fill-opacity=".38"/>
<g clip-path="${ref('cup')}">
<path d="${inner}" fill="${ref('liquid')}"/>
${fruit?'<path d="M57 155q22-13 43 1t43-4v76H57Z" fill="'+base+'" opacity=".12"/>':'<path d="M58 131q23-17 41 1t44-4v98H58Z" fill="#fff7de" opacity=".08"/>'}
${pearls()}
${ice(62,76,-13)}${ice(104,74,15,29,24)}${ice(80,103,8,25,23)}${ice(122,104,-12,23,23)}
${fruit?ice(66,135,-8,24,23)+ice(108,151,12,22,24):''}
<path d="${glass}" fill="${ref('glass')}"/>
<path d="M62 82 71 210" stroke="#fff" stroke-opacity=".57" stroke-width="3.2" stroke-linecap="round"/>
<path d="M137 88 129 207" stroke="#fff" stroke-opacity=".27" stroke-width="1.8" stroke-linecap="round"/>
<g fill="#fff" opacity=".25"><ellipse cx="69" cy="132" rx="1.3" ry="2.1"/><ellipse cx="129" cy="149" rx="1.4" ry="2.3"/><ellipse cx="75" cy="164" rx="1.1" ry="1.8"/><ellipse cx="136" cy="121" rx="1.1" ry="1.7"/></g>
</g>
<path d="M52 67 62 221Q100 234 138 221L148 67" fill="none" stroke="#c3cbb8" stroke-opacity=".8" stroke-width="1.1"/>
<ellipse cx="100" cy="67" rx="47" ry="8" fill="${surface}" fill-opacity=".66"/>
${ice(69,52,10,27,20)}${ice(105,50,-14,26,21)}
<path d="M52 67A48 8 0 0 0 148 67" fill="none" stroke="#fffdef" stroke-opacity=".9" stroke-width="2.5"/>
<path d="M52 67A48 8 0 0 1 148 67" fill="none" stroke="#f7f6e6" stroke-opacity=".6" stroke-width="1.4"/>
<path d="M65 221q35 11 70 0" fill="none" stroke="#fff" stroke-opacity=".66" stroke-width="2.4"/>`;
  return wrap(slug,title,body,definitions);
}
const choices = [
  {
    slug:'thai-milk-tea-boba', title:'Thai Milk Tea (Boba)',
    colors:['#e3b079','#dc8e59','#bd633b'], surface:'#d78854',
    references:[kft('2026/10/kung-fu-tea-thai-milk-tea.jpg','Milk tea is saturated orange-caramel, lighter where ice and light meet; large clear ice pieces sit above the lip. Café logo is deliberately omitted from this generic serve.')],
    detail:'Orange Thai milk tea, ice and dark tapioca pearls in an unbranded tall glass.'
  },
  {
    slug:'wintermelon-milk-tea-boba', title:'Wintermelon Milk Tea (Boba)',
    colors:['#e4d6ad','#d7c799','#cbb985'], surface:'#dbd0ac',
    references:[kft('2026/10/kung-fu-tea-winter-melon-milk-green-tea.jpg','Winter melon milk tea is pale cream with a subdued yellow-tan tint and visible clear ice. This is color evidence for a generic preparation; no café logo or package is copied.')],
    detail:'Pale cream wintermelon milk tea with ice and dark tapioca pearls in an unbranded tall glass.'
  },
  {
    slug:'honeydew-milk-tea-with-boba', title:'Honeydew Milk Tea with Boba',
    colors:['#e6e3b7','#d8dfa3','#c3d38c'], surface:'#dbe5b8', straw:true,
    references:[evidence('https://pickyeaterblog.com/honeydew-milk-tea/','https://pickyeaterblog.com/wp-content/uploads/2022/08/honeydew-milk-tea-with-boba.jpg','Unbranded glass with pale yellow-green milky tea, irregular amber-tinted ice, dark pearls below and a wide white straw. The fresh-melon wedge and background props are omitted.')],
    detail:'Pale yellow-green honeydew milk tea with ice, tapioca pearls and a white straw in an unbranded glass.'
  },
  {
    slug:'strawberry-fruit-tea-with-boba', title:'Strawberry Fruit Tea with Boba',
    colors:['#b64642','#e78a5c','#d7b25d'], surface:'#e5c57e', fruit:true,
    references:[evidence('https://www.drinkspotoftea.com/product/strawberry-fruit-tea/223','https://131869382.cdn6.editmysite.com/uploads/1/3/1/8/131869382/ESDJZQOISER6WKXQIVIZYFF3.jpeg','Cafe serving photo shows transparent golden tea over a red strawberry-puree layer with clear ice. The menu offers brown sugar boba as an add-in; pearls follow the catalog name. No milk or cafe mark in the illustration.')],
    detail:'Strawberry fruit tea with a red puree-to-gold tea gradient, clear ice and tapioca pearls in an unbranded glass.'
  },
  {
    slug:'mango-green-tea-with-boba', title:'Mango Green Tea with Boba',
    colors:['#dca32d','#edbc42','#e5c867'], surface:'#edcf73', fruit:true,
    references:[kft('2026/11/kung-fu-tea-mango-green-tea.jpg','Mango green tea has a vivid golden-yellow/orange body and irregular icy pieces above a clear lip. The cafe photograph includes mango jelly; the generic catalog serve instead specifies boba pearls.')],
    detail:'Golden mango green tea with clear ice and dark tapioca pearls in an unbranded tall glass.'
  },
  {
    slug:'oolong-milk-tea-boba', title:'Oolong Milk Tea (Boba)',
    colors:['#d6bb94','#c4a47d','#b18a65'], surface:'#c8ad88',
    references:[kft('2026/10/kung-fu-tea-oolong-milk-tea.jpg','Oolong milk tea has a milky tan body, distinctly warmer and darker than the winter melon photo, with clear ice above the rim. Branded cup and printed marks are not used.')],
    detail:'Toasty tan oolong milk tea with ice and dark tapioca pearls in an unbranded tall glass.'
  },
];
export const records = choices.map(choice => ({
  slug:choice.slug,
  family:choice.fruit?'generic-served-fruit-tea':'served-boba-glass',
  packageChoice:choice.detail,
  references:[...choice.references,servingReference],
  uncertainty:'Generic catalog entry with no fixed recipe, serving size or cafe. Liquid evidence and the approved unbranded boba-glass treatment inform this representative iced preparation; cup branding and staging are omitted. Tapioca follows the catalog boba identity, not a claim that the source cafe includes it by default. Milk ratio, ice and tea strength vary. Final human aesthetic approval and native-device review pending.',
  status:'needs-review',
  svg:tea(choice),
}));
