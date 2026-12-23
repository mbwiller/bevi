import { ref, shadow, text, wrap } from '../style.mjs';
import { bottle } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const script = 'style="font-family:Georgia,serif" font-style="italic" font-weight="bold"';
const white = ['#c8c8bf','#fffef5','#eae9e0','#c9c8c2'];
const dark = ['#1c191a','#393337','#262024','#111011'];

const suja = bottle('M79 44h42v13q0 10 10 19 12 13 12 33v112q0 12-43 12t-43-12V109q0-20 12-33 10-9 10-19Z',
  ['#626126','#a1a24f','#82832c','#585521'],white,44,25,`
<path d="M68 99h64v110H68Z" fill="#4c8e3c"/>
<path d="M56 140q44 5 88 0v11q-44 5-88 0Z" fill="#f4f2cf"/>
<path d="M102 94q-13 10-5 18-14-4-7-14 4-7 12-11 7 9 6 15-2 8-8 10 5-6 2-18Z" fill="#f7f4df"/>
${text(100,131,'suja',25,'#fff9e7',bold)}
${text(100,138,'ORGANIC',5.5,'#fff9e7',bold)}
${text(100,150,'GREEN DELIGHT',6.5,'#295e32',bold)}
${['Apple','Mango','Banana','Cucumber','Lemon','Kale'].map((word,i)=>text(74,162+i*7,word,6.7,'#f7f4d9','style="text-anchor:start"')).join('')}
${text(100,219,'12 FL OZ',5.4,'#ecedcf',bold)}`,false);

const wine = 'M86 40h28v36q1 19 11 42 13 25 13 45v55q0 15-38 15t-38-15v-55q0-20 13-45 10-23 11-42Z';
const molly = bottle(wine,['#242025','#3f373c','#262329','#101116'],dark,29,23,`
<path d="M84 37h32v41l9 42q-25 6-50 0l9-42Z" fill="#282428"/>
<g fill="#a9636c" opacity=".62">${Array.from({length:19},(_,i)=>`<circle cx="${87+i%4*8}" cy="${48+Math.floor(i/4)*14+(i%2)*5}" r="2.2"/>`).join('')}</g>
<path d="M62 145q38-4 76 0v72q-38 7-76 0Z" fill="#e8d0b2"/>
<path d="M62 146h26v73H62Z" fill="#95384d"/>
<path d="M62 164q14-4 26 3v12q-14-2-26 2Z" fill="#f4e0bf"/>
${text(75,173,'Mollydooker',4.9,'#3a2529',script)}
${text(77,193,'Miss Molly',5.1,'#fff1da',script)}
<path d="M116 149q11-8 16 2l-1 7-5 7-8-2-5-9Z" fill="#262833"/>
<path d="M119 154q5-2 8 2l-2 9-5 1-3-5Z" fill="#e1b89e"/>
<path d="M120 166q6-2 10 6l-5 14q1 6 12 12-5 12-25 10l-16-18q12-2 16-11Z" fill="#342c40"/>
<path d="M101 191q13 0 22 9l12 1-8 7q-18 0-26-17Z" fill="#7182a1"/>
<path d="m118 169-8 10-11 3m21 25 11 11m-17-11 9 12" fill="none" stroke="#c78f83" stroke-width="2" stroke-linecap="round"/>`);

const snow = bottle('M88 40h24v58q0 9 9 18 11 10 11 27v78q0 12-32 12t-32-12v-78q0-17 11-27 9-9 9-18Z',
  ['#9f173a','#fb566b','#d8294a','#881c38'],white,27,23,`
<path d="M86 38h28v54l-28 8Z" fill="#fffaf2"/>
<path d="M68 133h64v83H68Z" fill="#f6f1e9"/>
<circle cx="100" cy="165" r="21" fill="none" stroke="#ae5f60" stroke-width="1.6"/>
<circle cx="100" cy="165" r="18.3" fill="#eee6db" stroke="#be7370"/>
<path d="M98 178v-5q-17 0-12-10-5-2 0-7 3-8 14-8 11 0 14 8 5 4 0 8 6 9-12 10v5Z" fill="#9b514d"/>
${text(100,164,'ONE TREE',7,'#fff4e4',bold)}
${text(100,170,'HARD CIDER',4.2,'#fff4e4',bold)}
${text(100,197,'Snowglobe',10,'#a94d51',script)}
<g stroke="#a7a8a5" stroke-width=".65">${[[75,140],[123,143],[76,188],[124,203],[98,208]].map(([x,y])=>`<path d="M${x-3} ${y}h6m-3-3v6m-2-5 4 4m-4 0 4-4"/>`).join('')}</g>`);

const martin = bottle(wine,['#193d27','#62864a','#466b30','#153722'],white,29,23,`
<path d="M85 37h30v40l9 34q-24 9-48 0l9-34Z" fill="#ece9dc"/>
<circle cx="100" cy="101" r="13" fill="#c8a955" stroke="#ebcf83" stroke-width="1.2"/>
<circle cx="100" cy="101" r="9" fill="#b23333"/>
${text(100,104,'M',8,'#ffebaa',script)}
<path d="M62 149q38-3 76 0v65q-38 6-76 0Z" fill="#fff8e5" stroke="#b89b53" stroke-width="1.5"/>
${text(100,162,'Martinelli’s',13,'#211f19',script)}
${text(100,171,'GOLD MEDAL',5.5,'#8d743a',bold)}
<g fill="#ba984a" stroke="#eee0a0" stroke-width=".8"><circle cx="96" cy="181" r="5"/><circle cx="104" cy="181" r="5"/></g>
${text(100,195,'Sparkling',11,'#ad2533',script)}
${text(100,207,'Cider',11,'#ad2533',script)}`);

const freddoSlug = 'cafe-alphabet-freddo-matcha';
const freddoCup = 'M51 68h98l-14 145q-2 19-35 19t-35-19Z';
const freddo = wrap(freddoSlug,'Café Alphabet Freddo Matcha',`${shadow(54)}
<path d="m111 82 20-55" stroke="#e7d19a" stroke-width="5" stroke-linecap="round"/>
<path d="${freddoCup}" fill="${ref('matcha')}" stroke="#80916b"/>
<g clip-path="${ref('cup')}">
<path d="M47 67h106v58q-12 4-24 2-21-4-29 6-19 5-30-3-10 1-23-1Z" fill="${ref('foam')}"/>
<path d="M52 132q18 2 28 6 23 6 40-7 9-6 30-1" fill="none" stroke="#c4c99c" stroke-opacity=".7" stroke-width="4"/>
<path d="m57 89 15 120m70-119-12 118" stroke="#fffbe5" stroke-opacity=".42" stroke-width="2.4" stroke-linecap="round"/>
<path d="m68 164 3 51m9-43 1 49m10-43 1 46m15-46-1 46m13-52-3 48m11-55-4 50" fill="none" stroke="#f6f5d3" stroke-opacity=".29" stroke-width="2"/>
</g>
<ellipse cx="100" cy="68" rx="50" ry="9" fill="#f4f1d9" stroke="#fff8e5" stroke-width="1.9"/>
<path d="M62 69q29-8 64-3" fill="none" stroke="#fffced" stroke-width="1.45"/>
<path d="m116 65 15-38" stroke="#e7d19a" stroke-width="5" stroke-linecap="round"/>`,
`<clipPath id="__ID__cup"><path d="${freddoCup}"/></clipPath>
<linearGradient id="__ID__matcha"><stop stop-color="#243f25"/><stop offset=".29" stop-color="#6a8f51"/><stop offset=".67" stop-color="#41613a"/><stop offset="1" stop-color="#203f2e"/></linearGradient>
<linearGradient id="__ID__foam"><stop stop-color="#c5c7a0"/><stop offset=".31" stop-color="#f0eed0"/><stop offset="1" stop-color="#d2d3aa"/></linearGradient>`);

const drafts = [
  ['suja-green-delight','Suja Green Delight','smoothie-pet-bottle','US 12 fl oz Suja Organic Green Delight fruit and vegetable smoothie.','https://www.smartandfinal.com/product/suja-organic-fruit-%26-vegetable-juice-smoothie-green-delight-id-00854208005035','https://images.cdn.smartandfinal.com/zoom/f65d359b-3477-4e20-9c54-ce69389f8514.jpeg','Olive smoothie, white cap and green label with white Suja lettering and vertical ingredient names.',suja],
  ['mollydooker-miss-molly','Mollydooker Miss Molly Sparkling Shiraz','sparkling-wine-bottle','Representative 750 mL Miss Molly Sparkling Shiraz bottle.','https://www.bswliquor.com/products/mollydooker-miss-molly-sparkling-shiraz','https://www.bswliquor.com/cdn/shop/files/MissMolly.png?v=1753126356&width=500','Dark sparkling-wine bottle, rose pattern on the neck, red and cream label with a dark-haired dancer.',molly],
  ['one-tree-apple-snowglobe','One Tree Snowglobe Hard Cider','hard-cider-longneck','US One Tree Snowglobe longneck shown by the maker.','https://www.onetreehardcider.com/seasonal','https://images.squarespace-cdn.com/content/v1/617335c409dc52510a5e8325/6bed7fc5-03de-4b9c-84ee-34adbbef088d/Snowglobe%2B%283%29.png?format=500w','Ruby-red bottle contents, white neck wrap and snowflake label around the round red tree seal.',snow],
  ['martinellis-sparkling-cider','Martinelli’s Sparkling Cider','sparkling-cider-bottle','US 25.4 fl oz Martinelli’s Gold Medal Sparkling Cider in the flagship green bottle.','https://www.martinellis.com/products/sparkling-cider/','https://www.martinellis.com/wp-content/uploads/2016/11/Sparkling-Cider-750-PDP_750x934-480x0-c-default.png','Green champagne-style bottle with white foil, red and gold neck seal and red script on an ivory label.',martin],
  [freddoSlug,'Café Alphabet Freddo Matcha','served-iced-matcha','Representative Café Alphabet Freddo Matcha from its Montréal café.','https://fr.restaurantguru.com/Cafe-Alphabet-Montreal','https://img02.restaurantguru.com/c069-Restaurant-Cafe-Alphabet-matcha.jpg','The public venue photo shows a dark green drink under a thick pale foam cap, in a small fluted cup with a straw. The café documents Freddo Matcha at https://alphabetcafe.ca/.',freddo],
];

export const records = drafts.map(([slug,title,family,packageChoice,pageUrl,imageUrl,observations,art]) => ({
  slug, family, packageChoice,
  status:'needs-review',
  references:[{pageUrl,imageUrl,observations,inspectedAt:'2026-11-28',visuallyInspected:true}],
  uncertainty:slug === freddoSlug
    ? 'The linked Montréal venue matches the reference. The submission says matcha, so the café’s signature Freddo Matcha is used as a representative serving.'
    : 'Representative documented package. Small label art is simplified. The Shiraz submission gives no vintage.',
  svg:typeof art === 'string' ? art : wrap(slug,title,art.body,art.defs),
}));
