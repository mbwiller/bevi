import { ref, shadow, text, wrap } from '../style.mjs';

const gradient = (id, colors) => `<linearGradient id="__ID__${id}">${colors.map(
  (color, i) => `<stop offset="${[0,.23,.64,1][i]}" stop-color="${color}"/>`,
).join('')}</linearGradient>`;
const serif = 'style="font-family:Georgia,serif" font-weight="bold"';

function lemonElation(slug) {
  const shape = 'M66 30h68q0 11 9 23v166q0 12-43 13-43-1-43-13V53q9-12 9-23Z';
  const ornament = Array.from({length: 11}, (_, i) => {
    const x = 61 + i*7.8;
    const y = 219 - [5,22,8,26,13][i % 5];
    return `<path d="M${x} 221v${y-221}l3-3v-6m-3 9-3-3m3 14 4-3m-5-15 1-3 1 3-1 2Z"/>`;
  }).join('');
  return wrap(slug, 'Guayakí Lemon Elation', `${shadow(52)}
<path d="${shape}" fill="${ref('yellow')}" stroke="#b78a2d" stroke-width="1"/>
<g clip-path="${ref('can')}" fill="none" stroke="#fff1b4" stroke-width=".85" opacity=".8">
${ornament}<g transform="translate(0 251) scale(1 -1)">${ornament}</g>
</g>
<ellipse cx="100" cy="32" rx="34.5" ry="5.7" fill="${ref('metal')}" stroke="#929794"/>
<ellipse cx="100" cy="31" rx="30" ry="3.6" fill="#cbccc3" stroke="#f5f4e8"/>
<ellipse cx="101" cy="31" rx="6" ry="1.8" fill="none" stroke="#7a827d"/>
<path d="M57 216q43 10 86 0v4q-8 11-43 11t-43-11Z" fill="${ref('metal')}"/>
<circle cx="100" cy="74" r="10.5" fill="#187574"/>
<path d="M94 72q6-10 12 0-6 11-12 0Z" fill="#ffe383"/><path d="M100 69v8" stroke="#187574"/>
${text(100,99,'GUAYAKÍ',12,'#8b4840',serif)}
${text(100,110,'ORGANIC BRAND',5,'#814637','letter-spacing="1"')}
${text(100,134,'YERBA',22,'#79383c',serif)}
${text(100,155,'MATE',22,'#79383c',serif)}
<path d="M69 161h62" stroke="#fff1b4"/>
${text(100,173,'LEMON ELATION',8,'#71382b','font-weight="bold" letter-spacing=".7"')}`,
  gradient('yellow',['#b58420','#f9d554','#f5c33d','#bc8b22'])
  + `<clipPath id="__ID__can"><path d="${shape}"/></clipPath>`);
}

function honeyGreen(slug) {
  const bottle = 'M82 48h36v13q0 8 10 19 9 10 9 25v114q0 12-37 13-37-1-37-13V105q0-15 9-25 10-11 10-19Z';
  const honeycomb = [[89,130],[96,130],[103,130],[110,130],[92,136],[99,136],[106,136],[96,142],[103,142],[100,148]];
  return wrap(slug, 'Honest Tea Honey Green Tea', `${shadow(48)}
<path d="${bottle}" fill="${ref('tea')}" stroke="#b5a882" stroke-width="1"/>
<path d="M83 53q17 3 34 0m-34 5q17 3 34 0M66 213q34 9 68 0m-67 6q33 11 66 0" fill="none" stroke="#9b875f" stroke-opacity=".6"/>
<path d="M70 100q0-8 10-20m-9 23v108" fill="none" stroke="#fffdf0" stroke-width="3" opacity=".65"/>
<rect x="79" y="29" width="42" height="21" rx="5" fill="${ref('cap')}"/>
<ellipse cx="100" cy="30.5" rx="20" ry="3.6" fill="#36302c"/>
<path d="M80 45h40m-38 3h36" stroke="#716252" opacity=".7"/>
<path d="M63 99q37 4 74 0v103q-37 6-74 0Z" fill="${ref('paper')}"/>
<path d="M63 99q37 3 74 0v10H63Zm0 91q37 4 74 0v12q-37 5-74 0Z" fill="#508e28"/>
${text(100,106,'JUST A TAD SWEET',4.8,'#fff','font-weight="bold"')}
${text(100,124,'Honest',16,'#181716',serif)}
<path d="M82 129h36v11h-12v33H94v-33H82Z" fill="#ecaa30" stroke="#bb7020" stroke-width=".8"/>
<g fill="none" stroke="#ffe391" stroke-width=".85">${honeycomb.map(([x,y])=>`<path d="M${x} ${y}l3 2v3l-3 2-3-2v-3Z"/>`).join('')}</g>
<path d="M100 171q-13-9-12-23 13 1 16 14 0-8 10-13 3 13-7 21Z" fill="#4b8f29"/>
<path d="m100 170-9-18m11 18 9-15" stroke="#a5ca69" fill="none"/>
${text(100,185,'ORGANIC',7,'#242824','font-weight="bold" letter-spacing="1.3"')}
${text(100,199,'HONEY GREEN TEA',5.8,'#fff','font-weight="bold" letter-spacing=".6"')}`,
  gradient('tea',['#bdab7a','#fff3cc','#eadbb0','#b9a774'])
  + gradient('cap',['#171313','#393432','#27211f','#121111'])
  + gradient('paper',['#c8c8b7','#fffefa','#f0f1e9','#b9bdb1']));
}

function vanillaChai(slug) {
  const bottle = 'M78 39h44v18q3 13 12 25 9 13 9 31l-4 106q0 11-9 12H70q-9-1-9-12l-4-106q0-18 9-31 9-12 12-25Z';
  const leaves = [[72,173,-30],[124,169,29],[77,185,-57],[119,182,51]];
  const petals = Array.from({length: 5}, (_,i) =>
    `<ellipse cx="91" cy="178" rx="3.6" ry="5.8" transform="rotate(${i*72} 91 183)" fill="#fff6d8"/>`);
  return wrap(slug, 'Bolthouse Farms Perfectly Protein Vanilla Chai', `${shadow(52)}
<path d="${bottle}" fill="${ref('bottle')}" stroke="#bbb19c" stroke-width="1.15"/>
<path d="M61 99q39-7 78 0l-4 117q-35 5-70 0Z" fill="${ref('label')}"/>
<path d="M66 108v102m67-106-2 102" stroke="#fffefa" stroke-width="2.8" opacity=".51"/>
<rect x="73" y="25" width="54" height="21" rx="4" fill="${ref('cap')}" stroke="#b3a688"/>
<ellipse cx="100" cy="26" rx="26" ry="3.7" fill="#f0e6c8"/>
<path d="M75 42h50m-49 5h48" stroke="#a99e81" opacity=".75"/>
<path d="M85 62q15-9 30 0v8H85Z" fill="#5e9cb1"/>
<path d="M85 69q13-11 30-4v5H85Z" fill="#638443"/>
<path d="M86 69q14-6 29-2" fill="none" stroke="#c0c56e"/>
${text(100,84,'Bolthouse',14,'#22211d','style="font-family:Georgia,serif" font-style="italic" font-weight="bold"')}
${text(100,95,'FARMS',8,'#282317','letter-spacing="1.3"')}
${text(100,111,'VANILLA CHAI',9,'#7a6747',serif)}
${leaves.map(([x,y,a])=>`<path d="M0 0q-5-13 0-25 9 12 0 25Z" transform="translate(${x} ${y}) rotate(${a})" fill="#426b2c"/>`).join('')}
<path d="M81 138h38l-4 28q-4 10-15 10t-15-10Z" fill="${ref('chai')}" stroke="#f2e8d4" stroke-width="1.2"/>
<ellipse cx="100" cy="138" rx="19" ry="7" fill="#f7e7c9" stroke="#fff8e7" stroke-width="1.2"/>
<path d="M88 139q11-9 23-1-12-1-15 4 6-2 12-1" fill="none" stroke="#d9b88b" stroke-width="1.2"/>
<path d="M77 191q23 8 43 4m-36-9q22 8 38 5" fill="none" stroke="#453428" stroke-width="3.4" stroke-linecap="round"/>
${petals.join('')}<circle cx="91" cy="183" r="3" fill="#efbe46"/>
${text(100,207,'PERFECTLY PROTEIN',5.4,'#756249','font-weight="bold" letter-spacing=".4"')}`,
  gradient('bottle',['#b8b29f','#f9f5e7','#e8e1cc','#b5ad98'])
  + gradient('label',['#d1cdbf','#fffef8','#f5f0e2','#d5cdbb'])
  + gradient('cap',['#c7ba9c','#f1e8ca','#ece1c1','#c4b494'])
  + gradient('chai',['#ac8153','#e4be8c','#cea36f','#b38b61']));
}

export const records = [
  {
    slug: 'guayaki-yerba-mate-lemon-elation', family: 'tea-expansion',
    packageChoice: 'US Guayakí-branded Organic Yerba Mate Lemon Elation 15.5 fl oz tall can.',
    pageUrl: 'https://www.walmart.com/ip/Pack-of-12-Guayaki-Lemon-Elation-Organic-Yerba-Mate-15-5-fl-oz/15209501483',
    imageUrl: 'https://i5.walmartimages.com/seo/Pack-of-12-Guayaki-Lemon-Elation-Organic-Yerba-Mate-15-5-fl-oz_738a7ec7-3a2b-4c25-8353-7391ea748250.a556cb3a5644ccac24a763cfff56fa49.jpeg',
    observations: 'Golden body, turquoise leaf medallion, plum-colored serif type, cream geometric ornament and silver seams.',
    uncertainty: 'The catalog names Guayakí, so the historical branded can is used. Ornament and seal are simplified.',
    draw: lemonElation,
  },
  {
    slug: 'honest-tea-honey-green-tea', family: 'honest-tea-pet',
    packageChoice: 'US 16.9 fl oz Honest Organic Honey Green Tea in the black-cap PET bottle.',
    pageUrl: 'https://www.sayweee.com/ko/product/Honest-Tea-Honey-Green-Tea/46143',
    imageUrl: 'https://img06.weeecdn.com/item/image/353/976/43315D54CB7E0268.jpg',
    observations: 'Pale gold tea with a black cap, white label edged in green, large Honest wordmark and honeycomb-and-leaf T.',
    uncertainty: 'Historical package. Small seals and certification marks omitted.',
    draw: honeyGreen,
  },
  {
    slug: 'bolthouse-farms-perfectly-protein-vanilla-chai', family: 'bolthouse-smoothie-bottle',
    packageChoice: 'US 15.2 fl oz Bolthouse Farms Vanilla Chai bottle with Perfectly Protein printed on its front.',
    pageUrl: 'https://www.walmart.com/ip/Bolthouse-Farms-Perfectly-Protein-Vanilla-Chai-Tea-Drink-15-2-fl-oz-Bottle/10402902',
    imageUrl: 'https://i5.walmartimages.com/asr/d081d8bd-ca52-410e-9135-10e789443329.6d32f778318c8c46367210ea4731f07f.jpeg',
    observations: 'Cream cap, white field, black Bolthouse Farms script, gold Vanilla Chai lettering, chai glass, green leaves, vanilla flower and pods. Perfectly Protein appears above the volume at the bottom.',
    uncertainty: 'The inspected label directly establishes the product-line and flavor match. No equivalence asserted across protein amounts or package revisions.',
    draw: vanillaChai,
  },
].map(({ pageUrl, imageUrl, observations, draw, ...record }) => ({
  ...record, status: 'needs-review',
  references: [{ pageUrl, imageUrl, observations, inspectedAt: '2026-11-19', visuallyInspected: true }],
  svg: draw(record.slug),
}));
