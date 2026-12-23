import { ref, shadow, text, wrap } from '../style.mjs';
import { siren, sirenDefs } from './redraw-starbucks-doubleshot.mjs';

const gradient = (id, colors) => `<linearGradient id="__ID__${id}">${colors.map((color,i) =>
  `<stop offset="${i/(colors.length-1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
const bold = 'font-weight="bold"';

export function blended(slug, title, colors, cream, caramel = false) {
  const cup = 'M47 80h106l-15 139q-2 12-38 13-36-1-38-13Z';
  const whip = 'M51 80q0-9 15-12-3-7 13-12-3-7 11-10-1-7 10-10 6-3 6-8 12 8 9 16 13 5 11 11 11 4 11 12 13 4 12 13-48 16-98 0Z';
  const texture = [[63,109],[74,118],[69,146],[123,108],[132,134],[126,173],[82,191],[111,200],[90,111],[115,137]]
    .map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%2 ? 1.4 : 2}" fill="#fff2d6" opacity=".27"/>`).join('');
  return wrap(slug, title, `${shadow(55)}
<path d="${cup}" fill="${ref('coffee')}" stroke="#b6a088"/>
<ellipse cx="100" cy="80" rx="52" ry="9" fill="${colors[1]}"/>
<path d="${cup}" fill="${ref('glass')}" opacity=".43"/>
${texture}
<path d="m56 93 13 111m73-106-11 105" stroke="#fff1db" stroke-opacity=".49" stroke-width="2.7" stroke-linecap="round"/>
<path d="M68 217q32 11 64 0" stroke="#fff1dc" stroke-opacity=".55" stroke-width="2.5" fill="none"/>
${cream ? `<path d="M51 79q5-40 49-43 43 4 49 43" fill="#fffdf2" fill-opacity=".17" stroke="#dfd8c7"/>
<path d="M110 49l2-34h5l-3 34Z" fill="#1b7548"/>
<path d="${whip}" fill="${ref('whip')}" stroke="#e1d2b7"/>
<path d="M82 56q20 5 40-3M68 69q37 8 62-2" stroke="${caramel ? '#b06a2f' : '#d8c7a9'}" opacity=".87" fill="none" stroke-width="${caramel ? 3 : 1.5}" stroke-linecap="round"/>` : '<path d="M52 80q48-14 96 0-50 15-96 0Z" fill="#e4c191"/><path d="M59 80q37-8 74-1" stroke="#f8e1bd" fill="none" stroke-width="1.4"/>'}
<ellipse cx="100" cy="81" rx="53" ry="9" fill="none" stroke="#fff6e4" stroke-width="2"/>
${siren(100,148,22)}`, gradient('coffee',colors)
  + (cream ? gradient('whip',['#ded1b5','#fffdf1','#f5ecd7','#ded0b7']) : '') + sirenDefs(100,148,22));
}

const pinkShape = 'M81 47h38v12q1 9 11 19 11 12 11 37v85l-4 19q-2 13-10 13-7 0-10-4-6 5-17 5t-17-5q-4 4-10 4-8 0-10-13l-4-19v-85q0-25 11-37 10-10 11-19Z';
const pink = wrap('tropicana-pink-lemonade', 'Tropicana Pink Lemonade', `${shadow(53)}
<path d="${pinkShape}" fill="${ref('pink')}" stroke="#c78998"/>
<rect x="78" y="30" width="44" height="20" rx="4" fill="${ref('green')}" stroke="#28673d"/>
<ellipse cx="100" cy="31" rx="21" ry="3" fill="#4aa46b"/>
<path d="M79 46h42M81 53h38" stroke="#287148" opacity=".7"/>
<path d="M74 76q-8 14-8 31m67-19 2 18m-67 89 9 25m8-26 6 25m26-25-8 25m22-23-6 24" fill="none" stroke="#fff0eb" stroke-width="2.2" opacity=".66"/>
<path d="M59 111q41 4 82 0v80q-41 7-82 0Z" fill="#fff4d9"/>
<path d="M59 111h82v6H59Zm0 75q41 7 82 0v6q-41 7-82 0Z" fill="#208566"/>
${text(100,128,'Tropicana',13,'#258352',bold)}
${text(100,143,'PINK',8,'#aa416b',bold)}
${text(100,154,'LEMONADE',8,'#a73d65',bold)}
<path d="M74 164h51q-5 17-25 17t-26-17Z" fill="#e1b23b"/>
<path d="M78 166h43q-4 12-21 12t-22-12Z" fill="#f8d862"/>
<path d="m100 166-13 8m13-8v12m0-12 13 8" fill="none" stroke="#fff2b7"/>
<path d="M119 164q5-9 12-6-3 8-12 6Z" fill="#458944"/>`,
  gradient('pink',['#c97794','#ffd2dc','#ef9db7','#c07894']) + gradient('green',['#216744','#54a66b','#23774a']));

const coffeeShape = 'M79 51h42v15q2 12 13 24 9 12 7 32l-6 35 7 50q3 25-42 26t-42-26l7-50-6-35q-2-20 7-32 11-12 13-24Z';
const califia = wrap('califia-farms-cold-brew-almond-milk', 'Califia Farms Cold Brew with Almondmilk', `${shadow(52)}
<path d="${coffeeShape}" fill="${ref('coffee')}" stroke="#ad9079"/>
<rect x="76" y="29" width="48" height="24" rx="4" fill="${ref('cap')}"/>
<ellipse cx="100" cy="30" rx="23" ry="4.2" fill="#35342e"/>
<path d="M78 48h44M80 57h40" stroke="#816e5a"/>
<path d="M61 125q39-12 78 0l-5 32 5 47q-39 10-78 0l5-47Z" fill="#26211e"/>
<path d="M66 99q0-7 9-17m-6 115 7-44" fill="none" stroke="#fff0dc" stroke-width="2.2" opacity=".54"/>
<circle cx="100" cy="78" r="9.5" fill="#ede1ce" stroke="#59463b"/>
<path d="M95 84q-4-9 4-13 8 1 6 12l-4-2-2 4Z" fill="#5c463a"/>
${text(100,104,'CALIFIA',12,'#332820',bold)}
<path d="M70 113q30-4 60 0v13H70Z" fill="#a28265"/>
${text(100,122,'BLACK & WHITE',6.3,'#fff1da',bold)}
${text(100,148,'COLD BREW',11,'#fff5e1',bold)}
<path d="M75 159h50l-6 16-19 5-19-5Z" fill="#b59575" stroke="#f3d9b9" stroke-width=".7"/>
${text(100,170,'Coffee',10,'#fff4db','font-style="italic"')}
${text(100,196,'ALMONDMILK',7,'#fff3dc',bold)}`,
  gradient('coffee',['#ab8b71','#f2ddc6','#c7a88c','#9f7f66']) + gradient('cap',['#11110f','#434038','#171715']));

const recipes = [
  {
    slug:'starbucks-frappuccino-mocha',
    packageChoice:'Starbucks café Mocha Frappuccino blended beverage, with whipped cream in a clear domed cup.',
    pageUrl:'https://freighthouse-106805.square.site/product/mocha-frappuccino-blended-coffee/76',
    imageUrl:'https://131138561.cdn6.editmysite.com/uploads/1/3/1/1/131138561/YVS2SV22MOYWP65DD32SIRK7.png',
    observations:'Dark chocolate-brown blended coffee, whipped cream, green straw and Siren on a clear cup.',
    svg:blended('starbucks-frappuccino-mocha','Starbucks Mocha Frappuccino',['#764230','#bc876d','#9e6650','#6d4434'],true),
  },
  {
    slug:'starbucks-frappuccino-caramel',
    packageChoice:'Starbucks café Caramel Frappuccino blended beverage with whipped cream and caramel drizzle.',
    pageUrl:'https://www.ranker.com/list/best-starbucks-frappuccinos/ranker-food',
    imageUrl:'https://imgix.ranker.com/user_node_img/50098/1001940826/original/caramel-frappuccino-blended-coffee-photo-u4?auto=format&w=650',
    observations:'Warm tan blended base with caramel over the whipped cream and green Siren on the cup.',
    svg:blended('starbucks-frappuccino-caramel','Starbucks Caramel Frappuccino',['#9e6848','#e5b587','#bb8c62','#97613f'],true,true),
  },
  {
    slug:'starbucks-frappuccino-coffee',
    packageChoice:'Starbucks café Coffee Frappuccino blended beverage, without whipped cream.',
    pageUrl:'https://ichioshi.smt.docomo.ne.jp/articles/common/502870',
    imageUrl:'https://imgcp.aacdn.jp/img-a/1200/auto/aa/gm/article/5/0/2/7/1/4/202403271038/orig__Medium_5028703.jpg',
    observations:'Plain café blend with a light tan foamy surface, no whipped cream and the Siren on the clear vessel.',
    svg:blended('starbucks-frappuccino-coffee','Starbucks Coffee Frappuccino',['#9a754f','#dcc398','#c0a479','#9c794d'],false),
  },
  {
    slug:'tropicana-pink-lemonade',
    packageChoice:'US 20 fl oz Tropicana Pink Lemonade, pink liquid in a green-cap PET bottle.',
    pageUrl:'https://www.instacart.com/products/2807705-tropicana-pink-lemonade-flavored-juice-drink-20-fl-oz',
    imageUrl:'https://www.instacart.com/image-server/1864x1864/www.instacart.com/assets/domains/product-image/file/large_690f9db5-681e-4dbc-961d-f317b68020aa.JPG',
    observations:'Green lid, molded PET base, pink liquid, pale label with green stripes and lemon illustration.',
    svg:pink,
  },
  {
    slug:'califia-farms-cold-brew-almond-milk',
    packageChoice:'US 10.5 fl oz Califia Farms Black & White Cold Brew Coffee with Almondmilk.',
    pageUrl:'https://www.instacart.com/products/3196933-califia-farms-black-white-cold-brew-coffee-with-almondmilk-10-5-oz',
    imageUrl:'https://www.instacart.com/image-server/1864x1864/www.instacart.com/assets/domains/product-image/file/large_a38aee5c-5ec5-4a22-945d-2744fd53510d.png',
    observations:'Tan drink, short black cap, curving bottle waist, cream shoulder and black label with white Cold Brew lettering.',
    svg:califia,
  },
];

export const records = recipes.map(({ pageUrl, imageUrl, observations, ...recipe }) => ({
  ...recipe,
  family:'catalog-coffee-and-lemonade',
  status:'needs-review',
  references:[{pageUrl,imageUrl,observations,inspectedAt:'2026-11-19',visuallyInspected:true}],
  uncertainty: recipe.slug.startsWith('starbucks-')
    ? 'The catalog subtype is blended coffee, so the icon depicts the named café recipe. Cup and presentation can vary by venue.'
    : 'Representative documented US package. Fine print and small artwork are simplified.',
}));
