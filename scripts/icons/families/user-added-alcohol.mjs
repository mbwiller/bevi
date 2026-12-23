import { ref, shadow, text, wrap } from '../style.mjs';
import { can } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const serif = 'style="font-family:Georgia,serif" font-weight="bold"';
const gradient = (id, colors) => `<linearGradient id="__ID__${id}">${colors.map(
  (color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`,
).join('')}</linearGradient>`;

const pint = 'M56 43C43 98 54 135 62 168q7 32 4 60 34 11 68 0-3-28 4-60c8-33 19-70 6-125Z';
const guinness = wrap('guinness-on-tap','Guinness Draught on tap',`${shadow(49)}
<path d="${pint}" fill="${ref('stout')}" stroke="#766152"/>
<g clip-path="${ref('pint')}">
  <path d="M49 42h102v25q-51 8-102 0Z" fill="${ref('foam')}"/>
  <path d="M59 53q-9 44 12 120l2 44" fill="none" stroke="#fff3dc" stroke-opacity=".38" stroke-width="4" stroke-linecap="round"/>
  <path d="M140 54q9 41-8 108" fill="none" stroke="#fff8e8" stroke-opacity=".24" stroke-width="2"/>
  <path d="M62 219q38 10 76 0v12H62Z" fill="${ref('metal')}" opacity=".88"/>
</g>
<ellipse cx="100" cy="43" rx="44" ry="6.4" fill="#f6e7ca" stroke="#fffaeb" stroke-width="1.4"/>
<path d="M93 83q8 4 15-1-2 17-10 21l-5-20Zm1 1 5 17m-2-16 4 13m-1-13 3 10m0-10 2 7" fill="none" stroke="#c5a05a" stroke-width="1.15"/>
${text(100,121,'GUINNESS',16,'#fff7e8',serif)}
${text(100,134,'DRAUGHT',6,'#fff7e8',bold+' letter-spacing="1.3"')}`,
  gradient('stout',['#35241f','#543830','#151617','#251713'])
  + gradient('foam',['#bc955c','#f5e3bc','#dfbf8c','#c0a078'])
  + `<clipPath id="__ID__pint"><path d="${pint}"/></clipPath>`);

const excelsior = can(94,['#162846','#466d9a','#273f67','#15253e'],`
${text(100,54,'HEIRLOOM HARD CIDER',6.2,'#f16c69',bold)}
${text(100,73,'EXCELSIOR',15.5,'#f46561',bold)}
${text(100,85,'IMPERIAL APPLE',8.3,'#fff4db',bold)}
<g fill="#f0d89b"><path d="m61 104 2 4 4 2-4 2-2 4-2-4-4-2 4-2Zm76 10 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><circle cx="64" cy="180" r="1.7"/><circle cx="139" cy="173" r="1.7"/></g>
<ellipse cx="100" cy="139" rx="36" ry="39" fill="#173151" stroke="#e8ede4" stroke-width="2.5"/>
<path d="M69 119q13-25 31-20l-11 20Zm24 0 8-20q20 1 31 20Z" fill="#e97068" stroke="#202e49"/>
<path d="M103 133q-10-9-18 1l-13 15q1 10 14 9l11-7q6 11 6 25l20-7-6-34-5-14-4 7-4-9-4 4Z" fill="#edd487" stroke="#8e673f" stroke-width="1.2"/>
<path d="m111 133 13-5-4 11Zm-14 16 5-6 6 3-2 7Zm16-5 5-1 3 7-6 3Zm-6 15 5-5 5 5-4 7Zm-22-8 4 2-5 5-4-2Z" fill="#c47b39"/>
<circle cx="104" cy="136" r="2" fill="#283442"/><circle cx="80" cy="151" r="1.5" fill="#283442"/>
<ellipse cx="134" cy="140" rx="4" ry="10" fill="#e4e5df" stroke="#8496a5"/>
${text(100,197,'SCHILLING',14,'#f9f4eb',bold+' letter-spacing=".4"')}
${text(100,210,'CIDER HOUSE',8,'#f9f4eb',bold+' letter-spacing="1.2"')}`);

const suntory = can(94,['#a8adac','#faf8f0','#d5d7d5','#a6a9a9'],`
<path d="M50 171l100-38v91H50Z" fill="#222527"/>
${text(100,51,'SUNTORY',10,'#282725',bold+' font-style="italic"')}
<path d="M79 64q-20-5-18 19 1 21 21 15 18 5 21-12 5-26-24-22Z" fill="#f89a58" stroke="#faca83" stroke-width="2"/>
<path d="M81 67q-10 13-6 25" fill="none" stroke="#e46b4d" stroke-width="2"/>
<path d="M108 69q15-12 28 2 12 14-4 30l-24-4q-10-10 0-28Z" fill="#f1ad33" stroke="#ffd460" stroke-width="2"/>
<path d="m108 78 25 10m-23-2 21 11m-11-25-7 24m17-22-7 24" stroke="#7b4a29" stroke-opacity=".30" fill="none"/>
<g transform="rotate(-17 100 138)">
  ${text(100,143,'-196',44,'#151616',bold+' letter-spacing="-2" stroke="#fbf5e9" stroke-width=".8"')}
  <path d="M49 151h102v19H49Z" fill="#f59242"/>
  <path d="M49 170h102v6H49Z" fill="#f4cb59"/>
  ${text(100,164,'PEACH & MANGO',9,'#23201c',bold)}
</g>
${text(100,207,'VODKA SELTZER',8.5,'#fbf5e9',bold)}`);

function martini(slug, title, { rim, top, bowl, level, width, colors, garnish }) {
  return wrap(slug,title,`${shadow(51)}
<ellipse cx="100" cy="229" rx="38" ry="7" fill="${ref('metal')}" fill-opacity=".57" stroke="#87988e"/>
<ellipse cx="100" cy="228" rx="33" ry="4.6" fill="none" stroke="#fff" opacity=".8"/>
<path d="M95 151h10q-5 21-3 69 1 6 9 8-11 3-22 0 8-2 9-8 2-48-3-69Z" fill="${ref('metal')}" opacity=".87" stroke="#a2b0a5"/>
<path d="${bowl}" fill="${ref('glass')}"/>
<g clip-path="${ref('bowl')}">
  <path d="M35 ${level}h130v95H35Z" fill="${ref('drink')}"/>
  <ellipse cx="100" cy="${level}" rx="${width}" ry="10" fill="${colors[1]}" stroke="#fff8e4" stroke-opacity=".64"/>
  <path d="M51 82q15 43 43 68" fill="none" stroke="#fff" stroke-opacity=".64" stroke-width="3" stroke-linecap="round"/>
</g>
<path d="${bowl}" fill="none" stroke="#a2b0a5" stroke-opacity=".8" stroke-width="1.4"/>
<ellipse cx="100" cy="${top}" rx="${rim}" ry="10" fill="none" stroke="#dfe6da" stroke-width="2"/>
${garnish}`,gradient('drink',colors)+`<clipPath id="__ID__bowl"><path d="${bowl}"/></clipPath>`);
}

const apple = martini('sour-apple-martini','Sour Apple Martini',{
  rim:61, top:75, level:85, width:55,
  bowl:'M39 75q10 62 46 78 15 7 30 0 36-16 46-78Z',
  colors:['#91ad59','#dcf1a6','#b3d078','#8fb058'],
  garnish:`<path d="M111 82c-12-9-14-16-8-18 4-1 8 3 13 7 0-8 3-14 8-13 4 2 3 9 2 13 6-7 13-11 16-6 2 4-5 10-10 13 7-3 15-1 15 3-1 5-10 5-16 4 5 6 8 12 4 15-5 2-10-5-12-10-4 8-10 11-13 7-2-3 1-8 5-12-9 3-16 1-16-3s7-5 12 0Z" fill="#f1efb8" stroke="#87a343" stroke-width="1.25"/><path d="m121 81 3 3m-6-2 2 4" stroke="#879342" stroke-width="1.3"/>`,
});

const lychee = martini('lychee-martini','Lychee Martini',{
  rim:65, top:71, level:85, width:54,
  bowl:'M35 71q36 50 57 79 8 10 16 0 21-29 57-79Z',
  colors:['#b9a78e','#fff0d4','#e7d3af','#a79580'],
  garnish:`<path d="m110 83 36-29" stroke="#ad8444" stroke-width="2"/><circle cx="148" cy="52" r="4.4" fill="none" stroke="#bd9957" stroke-width="1.4"/><path d="M100 78q3-16 17-17 15-1 19 12 3 9-9 12-16 5-27-7Z" fill="#f7e2b7" stroke="#c6a46f"/><path d="M118 64q10 1 10 10-1 6-7 5-7-3-3-15Z" fill="#d4a368"/>`,
});

const spiritGuide = 'https://alabcboard.gov/sites/default/files/inline-files/May%202026%20Alabama%20Select%20Spirits_1.pdf#page=25';
const drafts = [
  {
    slug:'guinness-on-tap', svg:guinness, family:'served-stout-pint',
    packageChoice:'Guinness Draught in a branded tulip pint.',
    pageUrl:'https://www.partykungen.se/olglas-guinness-profil-38308.html',
    imageUrl:'https://static.partyking.org/fit-in/1300x0/products/original/olglas-guinness-profil-1.jpg',
    observations:'Near-black stout with a cream head in a tulip glass with the harp and white Guinness name.',
  },
  {
    slug:'schilling-excelsior-imperial-apple', title:'Schilling Excelsior Imperial Apple', artwork:excelsior, family:'hard-cider-can',
    packageChoice:'US 12 fl oz Schilling Excelsior Imperial Apple hard cider.',
    pageUrl:'https://shop.parkplazaliquor.com/products/schilling-excelsior-imperial-apple-12oz-can',
    imageUrl:'https://shop.parkplazaliquor.com/cdn/shop/files/SchillingExcelsiorImperialApple12ozCans.png?v=1769717260',
    observations:'Navy can with red Excelsior lettering and a yellow giraffe in a space helmet, confirmed against the named Schilling Imperial Apple product.',
  },
  {
    slug:'suntory-196-peach-mango', title:'Suntory -196 Peach & Mango', artwork:suntory, family:'vodka-seltzer-can',
    packageChoice:'US -196 Peach & Mango vodka seltzer 355 mL can from the Combo Flavors variety pack.',
    pageUrl:spiritGuide, imageUrl:spiritGuide,
    observations:'Page 25 shows the silver US can with peach and cut mango above the large diagonal black -196 mark, orange and gold flavor sash and dark base.',
  },
  {
    slug:'sour-apple-martini', svg:apple, family:'served-martini',
    packageChoice:'Unbranded sour apple martini in a rounded stemmed glass.',
    pageUrl:'https://www.totalwine.com/cocktail-recipes/sour-apple-martini',
    imageUrl:'https://www.totalwine.com/site/binaries/t1619210189003/content/gallery/cocktail-recipe-images/recipe-detail-images/vodka-images/sour-apple-martini.jpg',
    observations:'Light green drink in a stemmed bowl with a decorative green apple slice.',
  },
  {
    slug:'lychee-martini', svg:lychee, family:'served-martini',
    packageChoice:'Unbranded lychee martini in a V-shaped glass with a peeled lychee on a pick.',
    pageUrl:'https://www.coloradosakeco.com/sake-insights/the-ultimate-guide-to-lychee-martinis-recipes-tips-and-modern-twists',
    imageUrl:'https://images.squarespace-cdn.com/content/v1/6577869aa516271c8d1425ee/0acd14ad-ba1e-4e96-8b50-06686f13b8a8/lychee-martini-hero.jpg?format=750w',
    observations:'Pale translucent drink in a V-shaped glass with a single peeled lychee on a gold pick.',
  },
];

export const records = drafts.map(({ title, artwork, pageUrl, imageUrl, observations, ...record }) => ({
  ...record,
  status:'needs-review',
  svg:record.svg ?? wrap(record.slug,title,artwork.body,artwork.defs),
  references:[{pageUrl,imageUrl,observations,inspectedAt:'2026-11-26',visuallyInspected:true}],
  uncertainty:'Representative documented packaging or serving. Small label and garnish details are simplified.',
}));
