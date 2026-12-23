import { ref, shadow, text, wrap } from '../style.mjs';
import { can } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const italic = 'style="font-family:Georgia,serif" font-weight="bold" font-style="italic"';
const gradient = (id, colors) => `<linearGradient id="__ID__${id}">${colors.map(
  (color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`,
).join('')}</linearGradient>`;

const coffeeSlug = 'tim-hortons-coffee';
const coffee = wrap(coffeeSlug,'Tim Hortons Original Blend Coffee',`${shadow(61)}
<path d="M45 63h110l-13 152q-2 18-42 18t-42-18Z" fill="${ref('cup')}" stroke="#932528"/>
<path d="M51 86l14 121m79-122-9 117" fill="none" stroke="#ffb0a1" stroke-opacity=".35" stroke-width="2.5" stroke-linecap="round"/>
<ellipse cx="100" cy="64" rx="56" ry="13" fill="#e6d2a9" stroke="#fff8e8" stroke-width="3"/>
<ellipse cx="100" cy="65" rx="50" ry="9" fill="#392016"/>
<path d="M70 65q22-4 47-1m-36 5q17 1 34-1" fill="none" stroke="#97673d" stroke-width="1.2" opacity=".68"/>
<g transform="rotate(-14 100 141)">
${text(100,134,'Tim',33,'#fff8e9',italic)}
${text(100,158,'Hortons',24,'#fff8e9',italic)}
<path d="M64 118 106 109m-33 51q25-3 52-8" fill="none" stroke="#fff8e9" stroke-linecap="round" stroke-width="1.4"/>
</g>`,gradient('cup',['#ac1f2b','#f44747','#db2433','#a90e25']));

const cran = can(73,['#b2b6b5','#fffefa','#e8e9e5','#aeb2b1'],`
<path d="M61 42h78" stroke="#353737" stroke-width="3"/>
${text(100,56,'CRANBERRY APPLE',5.8,'#922e43',bold)}
<circle cx="79" cy="73" r="4" fill="none" stroke="#8a8d8a" stroke-width="2"/>
<path d="M83 88q0 21 18 26 13 3 23-10-8-7-15-5-10 3-14-4-4-7 1-13Z" fill="#969c9a"/>
<path d="M83 90q2-22 23-23h18q-3 11-14 12-16-1-27 11Z" fill="#9f3246"/>
${text(100,131,'CELSIUS',14,'#242727',bold)}
<path d="M100 156q9-20 24-15 9 3-1 19-12 12-23-4Z" fill="#f3d7a3" stroke="#b75b60" stroke-width="1.4"/>
<path d="m115 143 4-7m-24 26q-11-15-18-8 2 14 18 8" fill="#497c53" stroke="#557744" stroke-width="1.3"/>
<g fill="#ac293d" stroke="#792233" stroke-width=".6"><circle cx="86" cy="165" r="6"/><circle cx="97" cy="170" r="7"/><circle cx="106" cy="163" r="5.5"/></g>
<path d="m84 163 2-1m9 5 2-1m7-5 2-1" stroke="#ffd4c7" stroke-width="1.1" stroke-linecap="round"/>
${text(100,184,'SPARKLING',7,'#292b28')}
${text(100,193,'CRANBERRY APPLE',6.5,'#942b40',bold)}
<path d="M63 198q37 5 74 0v12q-37 5-74 0Z" fill="#343735"/>
<path d="M63 198l8 1v12l-8-1Z" fill="#a53c50"/>
${text(100,207,'ESSENTIAL ENERGY',5,'#faf9f0',bold)}`);

const rambler = can(99,['#cf9406','#ffdc39','#f3c21d','#c99611'],`
<path d="M49 110q51 1 102-5v115H49Z" fill="#e2dc7c"/>
<path d="M48 196q11-13 25-14t23-7q9 3 15-3 14 1 39-12v59H48Z" fill="#5f994f"/>
<path d="M50 197q25-14 43-8l18-1 21 8 18-7v29H50Z" fill="#00a8d0"/>
<path d="m54 203 19-2m6 8 19-3m18-3 15-2m-22 13 22-5m9 1 9-2" stroke="#d9df72" stroke-width="2" fill="none"/>
<path d="M56 187l16-11 15 3 11-6 16 5 10-7 15 1 8-7" fill="none" stroke="#315c3d" stroke-width="2.4"/>
<path d="m58 190 12-4 12 1 12-6 15 5 11-5 13 4 15-3" fill="none" stroke="#e66c25" stroke-width="3"/>
${text(100,62,'LIMESTONE',7,'#315935',bold)}
${text(100,72,'MINERAL BLEND',6,'#315935',bold)}
<g transform="rotate(-9 100 113)">${text(100,119,'Rambler',20,'#cc421d',italic)}</g>
${text(100,139,'SPARKLING WATER',6,'#315935',bold)}
${text(100,153,'Satsuma',12,'#315935',italic)}`);

const rootBeer = can(77,['#bba99b','#fff4e5','#e1d2c3','#b8a79b'],`
<path d="M62 49q20-14 33 0 8 14-34 20Zm76-8q-25 1-29 14 5 16 29 11Z" fill="#d3c0af"/>
<path d="M62 65h76v19H62Z" fill="#ab7262"/>
<path d="M62 92h76v24H62Z" fill="#bca881"/>
<path d="M62 82q14-11 23 3 6 10-1 22-11 11-22 2Z" fill="#e88b70"/>
<path d="M76 88q10-3 16-11 7-6 11-1 5-7 14-10 5-1 2 5l-10 13h17q-9 6-23 5Z" fill="#f8f2e7"/>
<path d="M78 110q-4-5-1-9 8-8 12 1 3 6-5 13Z" fill="#fcf6e9"/>
<path d="M71 140q14-7 21 2t-5 12l-5 13q-10 4-11-6Z" fill="#d4c2b3"/>
${text(100,132,'ayrloom',18,'#553730',italic)}
<path d="M68 174q32 4 64-1v14q-32 6-64-1Z" fill="#ddd0bd"/>
${text(100,183,'root beer',13,'#553730',italic)}
${text(100,196,'Cannabis Infused Beverage',4.2,'#553730',bold)}
<ellipse cx="67" cy="209" rx="10" ry="11" fill="#dc896b"/>
${text(67,211,'10mg',5,'#fff2e6',bold)}`);

const lager = can(96,['#83acc1','#9ad2e7','#6098b4','#3d6e87'],`
<path d="m50 92 11-9 4 5 7-4 7 6 8-5 14 7 14-1 6-7 9 4 5-6 15 7v132H50Z" fill="#314d43"/>
<path d="M49 102q48-4 102 2v116H49Z" fill="#557044"/>
<path d="M49 106q50-6 102 0l-13 9-37-2-51 11Z" fill="#738448"/>
<path d="M47 168 98 128l56 37-49 30Z" fill="#ccaa96"/>
<path d="M53 167 98 132l51 34-44 23Z" fill="#e0d8c4"/>
<path d="m65 166 33-23 38 23-32 17Z" fill="#5d7444"/>
<ellipse cx="98" cy="152" rx="18" ry="3" fill="#d6d4c8"/>
<g fill="#ebe9dc"><path d="M97 122q6-5 8 4l-3 12 4 9-5 4-5-12-6 9-4-3 6-11-3-7Z"/><path d="M120 153q3-8 8-6l4 10 12 3-4 4-15-3-7 13-4-4Z"/><path d="m69 155 8 2 4 11 12 2-1 5-16-2-9-10Z"/></g>
<g fill="#2b3c4b"><circle cx="101" cy="119" r="3"/><circle cx="128" cy="146" r="3"/><circle cx="69" cy="154" r="3"/></g>
<path d="M58 57q12-6 22 0m45-5q8-4 18-1" fill="none" stroke="#dce8e4" stroke-width="1.8" stroke-linecap="round"/>
${text(100,72,'DOUBLE PLAY',12,'#243b45',bold)}
${text(100,84,'LAGER',7,'#a33a28',bold+' letter-spacing="2"')}
${text(100,207,'MBC',12,'#f3ecd5',bold)}
${text(100,215,'MÉTIER BREWING CO.',4.6,'#eee8d7',bold)}`);

const drafts = [
  [coffeeSlug,'Tim Hortons Original Blend Coffee','hot-coffee-paper-cup','Hot Original Blend served in the red Tim Hortons paper cup from the UK café menu.','https://timhortons.co.uk/menu','https://timhortons.co.uk/assets/img/products/yktnaVZQy1oLmlt3OFtev9dhWF26sAQfDoPkp1pR.jpg','Open red cup with a white rim, near-black coffee and diagonal white wordmark.',coffee],
  ['celsius-sparkling-cranberry-apple','CELSIUS Sparkling Cranberry Apple','celsius-slim-can','US 12 fl oz can from the Costco Cheers Pack.','https://www.costcobusinessdelivery.com/p/-/celsius-sparkling-energy-drink-winter-edition-variety-pack-12-fl-oz-18-ct/4201118097','https://gdx-assets.costco.com/adobe/assets/urn:aaid:aem:930da539-17c8-4a4c-90e3-e9bac33a8aa0/as/2109197__1.avif?width=1100','Right-hand can has a black rim, white body, red and silver Celsius mark, cranberry and apple artwork and black lower band.',cran],
  ['rambler-satsuma','Rambler Satsuma Sparkling Water','sparkling-water-standard-can','US 12 fl oz Rambler Satsuma can.','https://www.walmart.com/ip/1019871599','https://i5.walmartimages.com/asr/bf001689-d050-45aa-8c5c-2580a4d72a85.df8a3c96a13b4bad7b6e33feaa58c6f1.png','Yellow can with a red Rambler script, dark green flavor lettering and a river landscape across the lower label.',rambler],
  ['ayrloom-root-beer','Ayrloom Root Beer','infused-root-beer-slim-can','US 12 fl oz Ayrloom Root Beer, the cannabis-infused can shown on the maker’s page.','https://ayrloom.com/products/root-beer','https://ayrloom.com/cdn/shop/files/ayr-12oz-rootbeer-10mg-683116db93bff.png?width=500','Cream slim can with tan and coral panels, a pale graphic above the dark wordmark and a coral 10mg marker.',rootBeer],
  ['metier-double-play-lager','Métier Double Play Lager','beer-standard-can','US 12 fl oz Métier Double Play Lager.','https://metierbrewing.com/beers/double-play-lager/','https://metierbrewing.com/wp-content/uploads/2026/06/Double-Play-Lager_PNG-552x1024.png','The manufacturer image shows pale blue sky, a green baseball field with players, dark blue title and a white MBC mark.',lager],
];

export const records = drafts.map(([slug,title,family,packageChoice,pageUrl,imageUrl,observations,art]) => ({
  slug,family,packageChoice,
  status:'needs-review',
  references:[{pageUrl,imageUrl,observations,inspectedAt:'2026-11-28',visuallyInspected:true}],
  uncertainty:({
    [coffeeSlug]:'The submission says Coffee. The brand’s Original Blend hot serving is used as the representative presentation.',
    'metier-double-play-lager':'The submission repeats the product name in its brand field. Métier is supported by the name and the Seattle Mariners ballpark listing. The ballpark scene is simplified.',
  })[slug] ?? 'Small label and artwork details are simplified.',
  svg:typeof art === 'string' ? art : wrap(slug,title,art.body,art.defs),
}));
