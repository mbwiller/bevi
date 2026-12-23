import { ref, shadow, text, wrap } from '../style.mjs';
import { blended } from './catalog-coffee-and-lemonade.mjs';
import { records as bolthouse } from './redraw-bolthouse-odwalla.mjs';

const bold = 'font-weight="bold"';
const serif = (...args) => text(...args).replace('font-family="Arial,sans-serif"', 'font-family="Georgia,serif"');
const gradient = (id, colors, direction = '') => `<linearGradient id="__ID__${id}" ${direction}>${colors.map((color, index) =>
  `<stop offset="${index / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
const vertical = 'x2="0" y2="1"';

const peetsSlug = 'peets-iced-coffee-classic';
const peetsCup = 'M49 71h102l-12 147q-2 12-39 13-37-1-39-13Z';
const peets = wrap(peetsSlug, "Peet’s Cold Brew Iced Coffee", `${shadow(55)}
<path d="${peetsCup}" fill="${ref('coffee')}" stroke="#785848"/>
<g clip-path="${ref('cup')}">
  <ellipse cx="100" cy="82" rx="51" ry="9" fill="#bc793a"/>
  <g fill="#f7cd91" fill-opacity=".24" stroke="#f6d1a0" stroke-opacity=".42">
    <rect x="61" y="76" width="24" height="23" rx="5" transform="rotate(-14 73 88)"/>
    <rect x="86" y="77" width="24" height="26" rx="5" transform="rotate(12 98 90)"/>
    <rect x="115" y="72" width="24" height="24" rx="5" transform="rotate(18 127 84)"/>
  </g>
  <path d="${peetsCup}" fill="${ref('glass')}" opacity=".44"/>
  <path d="m58 91 12 117m71-114-8 112" stroke="#fff0d8" stroke-opacity=".36" stroke-width="2" stroke-linecap="round"/>
  <path d="M62 188l8-8 8 8-8 8zm15 0 9-9 9 9-9 9zm17 1 9-9 9 9-9 9zm17 0 9-9 9 9-9 9zm17-1 8-8 8 8-8 8z" fill="none" stroke="#e6dbca" stroke-width="1.75"/>
</g>
<ellipse cx="100" cy="71" rx="53" ry="8" fill="#ffead4" fill-opacity=".35" stroke="#f0e0c9" stroke-width="2"/>
<path d="M49 76q51 12 102 0" fill="none" stroke="#e6cbb0" stroke-width="2"/>
<path d="M96 110h8q8 4 0 9h-3v5h-5Zm5 3v3h3q2-2 0-3Z" fill="#f4ebda" fill-rule="evenodd"/>
${serif(100,147,'Peet’s',23,'#f4ebda')}
${text(100,160,'COFFEE',6,'#f4ebda','letter-spacing="2"')}`,
  gradient('coffee',['#67351f','#9b5b32','#62331f','#371c15'])
  + `<clipPath id="__ID__cup"><path d="${peetsCup}"/></clipPath>`);

const tigerSlug = 'tiger-sugar-brown-sugar-boba-milk-tea';
const tigerCup = 'M48 58h104l-15 158q-1 14-37 15-36-1-37-15Z';
const pearls = [[69,210,4],[78,216,4],[87,209,4.5],[97,219,4.5],[106,211,5],[116,219,4],[126,210,4],[83,223,4],[111,225,4],[97,205,4]];
const tiger = wrap(tigerSlug,'Tiger Sugar Brown Sugar Boba Milk Tea',`${shadow(55)}
<path d="${tigerCup}" fill="${ref('tea')}" stroke="#a8754a"/>
<g clip-path="${ref('cup')}">
  <path d="M47 55h106v43q-13-9-27 1-11 8-27-1-13-8-27 1-12 6-25 0Z" fill="${ref('mousse')}"/>
  <path d="M55 111q11 10 24-3m36-1q15 8 29-2" fill="none" stroke="#ffe2a0" opacity=".49" stroke-width="5"/>
  <g fill="#29120e" stroke="#85513c" stroke-width=".65">
    ${pearls.map(([cx,cy,r]) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`).join('')}
  </g>
  <path d="${tigerCup}" fill="${ref('glass')}" opacity=".48"/>
  <path d="m56 79 12 130m75-110-10 105" stroke="#fff3df" stroke-opacity=".48" stroke-width="2" stroke-linecap="round"/>
</g>
<ellipse cx="100" cy="59" rx="54" ry="8" fill="#fff8ec" stroke="#fffdf5" stroke-width="2"/>
<g fill="none" stroke="#48261b" stroke-width="1">
  <path d="M80 161q-11-20 1-36 19-17 38 0 12 16 1 36M85 161q-10-19 1-34 14-12 28 0 11 15 1 34M89 160q-9-17 0-29m22 0q9 12 0 29"/>
  <circle cx="100" cy="136" r="9"/>
  <path d="m94 132 2-2 2 2m4 0 2-2 2 2m-12 4 4 2 2-2 2 2 4-2m-10 5 4 2 4-2"/>
</g>
${text(100,155,'TIGER',8,'#48261b',bold)}
${text(100,163,'SUGAR',7,'#48261b',bold)}
<path d="m80 180 8-10 5 4 7-8 7 8 5-4 8 10Z" fill="#48261b"/>
<g fill="#48261b"><circle cx="91" cy="184" r="1.4"/><circle cx="97" cy="184" r="1.4"/><circle cx="103" cy="184" r="1.4"/><circle cx="109" cy="184" r="1.4"/></g>`,
  gradient('tea',['#f0c68b','#df9c52','#a75b36','#793820','#713621'],vertical)
  + gradient('mousse',['#fff8ed','#fff2d5','#edcd9e'],vertical)
  + `<clipPath id="__ID__cup"><path d="${tigerCup}"/></clipPath>`);

const arizonaSlug = 'arizona-half-and-half';
const bottle = 'M79 49h42v42q0 12 10 20 9 8 9 24v78q0 19-40 20-40-1-40-20v-78q0-16 9-24 10-8 10-20Z';
const arizona = wrap(arizonaSlug,'AriZona Arnold Palmer Half & Half',`${shadow(49)}
<path d="${bottle}" fill="${ref('tea')}" stroke="#79513c"/>
<path d="M79 55h42m-42 5h42" stroke="#fbe6c9" opacity=".52"/>
<rect x="76.5" y="28" width="47" height="23" rx="6" fill="${ref('cap')}"/>
<ellipse cx="100" cy="28" rx="21" ry="3.7" fill="#f8f6ef"/>
<path d="M78 45h44" fill="none" stroke="#cbcbc5"/>
<path d="M60 126q40 7 80 0v85q-40 12-80 0Z" fill="${ref('label')}"/>
<path d="M62 132q8 3 12 2l-2 76-10-3Z" fill="#953b30"/>
<path d="M67 130q-1-13 10-25m-7 29v69m63-88 2 9" fill="none" stroke="#ffe6cc" stroke-opacity=".62" stroke-width="2.1" stroke-linecap="round"/>
<path d="M95 166q3-11 10-12h14q10 4 15 12l-2 17H88Z" fill="#909392"/>
<path d="M104 155l1 9 9 6 8-11-3-14Z" fill="#a4a7a6"/>
<path d="M100 139q1-10 12-12 14-1 15 10l-1 9-5 10q-7 9-14 2l-4-7Z" fill="#c8cac6"/>
<path d="M101 141q-3-8 2-13 8-6 18-2 5 2 6 9-6-6-12-3-6-2-14 9Z" fill="#8e928e"/>
<path d="m106 140 6-1m7 0 4 1m-7 1-2 7 4 1m-8 4q5 3 11-1" fill="none" stroke="#646764" stroke-width=".85" stroke-linecap="round"/>
<path d="m104 161-5 8 7 12 8-11 8 10 7-15-8-5-7 10Z" fill="#e5e5de"/>
${serif(100,181,'Arnold Palmer',8,'#f6f3e8','font-style="italic"')}
<path d="M73 185q28 5 56 0l-2 8q-26 5-52 0Z" fill="#aa3128"/>
${text(101,192,'100% NATURAL',5.5,'#fff4e4',bold)}
${serif(100,204,'HALF & HALF',10,'#f4ca64',bold)}
${text(100,214,'ICED TEA & LEMONADE',4.6,'#f1e2ba',bold)}`,
  gradient('tea',['#75492e','#ba8659','#9a603b','#613a23'])
  + gradient('cap',['#d0cfc7','#faf9f4','#e5e4db','#cfcec7'])
  + gradient('label',['#232522','#4e504b','#282a26','#171917']));

const green = bolthouse.find(({ slug }) => slug === 'bolthouse-farms-green-goodness-smoothie');
const greenSlug = 'bolthouse-farms-green-goodness-juice';

function evidence(pageUrl, imageUrl, observations) {
  return {pageUrl, imageUrl, observations, inspectedAt:'2026-11-26', visuallyInspected:true};
}

export const records = [
  {
    slug: tigerSlug,
    svg: tiger,
    family: 'cafe-milk-tea-cup',
    status: 'needs-review',
    packageChoice: 'US Tiger Sugar T5 Black Tea Latte with cream mousse and brown sugar boba in a clear café cup.',
    references: [evidence('https://www.visithowardcounty.com/listings/tiger-sugar-ellicott-city/8770/', 'https://assets.simpleviewinc.com/simpleview/image/upload/crm/howardcounty/I7RyXqWQ_15A0B0AB-5056-B3A8-495993E03A2B9FF5-15a0b01d5056b3a_15a0b103-5056-b3a8-4921d06112ef90fd.jpg', 'T5 shows a dark tea base, cream mousse and a black Tiger Sugar cup mark. The menu explicitly lists brown sugar boba.')],
    uncertainty: 'The classic milk tea subtype supports the black tea latte interpretation. Tiger Sugar also sells a separate brown sugar fresh-milk drink.',
  },
  {
    slug: peetsSlug,
    svg: peets,
    family: 'cafe-iced-coffee-cup',
    status: 'needs-review',
    packageChoice: 'US Peet’s café Cold Brew Iced Coffee in a clear flat-lid cup.',
    references: [evidence('https://restaurantguru.com/Peets-Coffee-at-the-ARC-Davis/menu', 'https://img3.restaurantguru.com/w550/h367/r3ab-design-Peets-Coffee-2025-03-24.jpg', 'Dark over-ice cold brew, transparent flat lid, white Peet’s lettering and patterned base.')],
    uncertainty: 'The catalog cold brew subtype supports the café Cold Brew Iced Coffee listed at https://www.peets.com/products/cold-brew-iced-coffee. Cup print varies by venue.',
  },
  {
    slug: arizonaSlug,
    svg: arizona,
    family: 'iced-tea-pet-bottle',
    status: 'needs-review',
    packageChoice: 'Documented US full-sugar AriZona Arnold Palmer Half & Half PET bottle with the 100% Natural label.',
    references: [evidence('https://www.thirstydudes.com/review/arizona-arnold-palmer-half-iced-tea-half-lemonade-4814', 'https://www.thirstydudes.com/img/cache/8b88dbc0f117917baeb7b53cf3dc0bf7_1488918651.jpg', 'Dated 2017 review identifies the full-sugar recipe and shows a white closure, clear amber neck, black portrait label and red and yellow lettering.')],
    uncertainty: 'The catalog name has no Lite or Diet qualifier. The artwork uses the documented full-sugar presentation with a simplified portrait.',
  },
  {
    slug: 'starbucks-frappuccino-vanilla',
    svg: blended('starbucks-frappuccino-vanilla','Starbucks Vanilla Bean Crème Frappuccino',['#c3b49f','#fff3dc','#e2d4bf','#b9aa94'],true),
    family: 'catalog-coffee-and-lemonade',
    status: 'needs-review',
    packageChoice: 'Starbucks café Vanilla Bean Crème Frappuccino in a clear dome-lid cup.',
    references: [
      evidence('https://eaten.io/post/a573f02c-f111-4210-a92d-121c24974066', 'https://image.eatencdn.com/image/9c299864-2129-4e07-8140-bf7d7fb404bc/image.jpg', 'Pale vanilla blend, domed whipped cream, green straw and Siren mark.'),
    ],
    uncertainty: 'The shared blended-coffee subtype and frappe aliases support a café serving, and the manufacturer documents Vanilla Bean Crème at https://www.starbucks.com/menu/product/440/iced. The bottle is a separate possible interpretation of the short catalog name.',
  },
  {
    ...green,
    slug: greenSlug,
    svg: green.svg.replaceAll(green.slug, greenSlug),
    references: [
      evidence('https://www.bolthouse.com/product/green-goodness/', green.references[1].imageUrl, 'Brand bottle reads Green Goodness and 100% Juice Smoothie on the same package, supporting shared artwork for the juice and smoothie classifications.'),
      ...green.references.slice(0,1),
    ],
    uncertainty: 'Both Green Goodness rows describe the same documented product. The recipe shares the existing package artwork; the two catalog IDs are retained.',
  },
];
