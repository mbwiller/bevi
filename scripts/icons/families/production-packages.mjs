import { ref, shadow, text, wrap } from '../style.mjs';

const serif = 'style="font-family:Georgia,serif" font-weight="bold"';
const bold = 'font-weight="bold"';
const gradient = (name, colors, vertical = false) => `<linearGradient id="__ID__${name}"${vertical ? ' x2="0" y2="1"' : ''}>${colors.map(
  (color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`,
).join('')}</linearGradient>`;

function apple(x, y, color, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
<path d="M0-8C-17-17-23-1-17 14q5 13 17 9 12 4 17-9C23-1 17-17 0-8Z" fill="${color}" stroke="#542f26" stroke-opacity=".24"/>
<path d="M0-8q5-9 14-9-1 8-14 9Z" fill="#286539"/><path d="M0-8q-4-9-1-13m-10 17q-6 3-5 11" fill="none" stroke="#fff7dd" stroke-opacity=".58" stroke-width="2" stroke-linecap="round"/></g>`;
}

function cherries(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M-9 12Q1 3 10-15q-3 11 7 30" fill="none" stroke="#296b33" stroke-width="2"/>
<path d="M10-15q17-4 19 7-14 3-19-7Z" fill="#176037"/>
<circle cx="-9" cy="13" r="10" fill="#981b57"/><circle cx="17" cy="15" r="9" fill="#bd235e"/>
<path d="M-15 11q2-4 6-4m20 5q2-4 5-4" stroke="#f77696" stroke-width="2" stroke-linecap="round" fill="none"/></g>`;
}

function wedge(x,y,outer,inner,rotation = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rotation})"><path d="M-19 0h38A19 19 0 0 1-19 0Z" fill="${outer}"/><path d="M-16 1h32A16 16 0 0 1-16 1Z" fill="${inner}"/><path d="m0 2-12 8m12-8v14m0-14 12 8" stroke="#fff1b9" stroke-width="1.25" opacity=".73"/></g>`;
}

export function can(width, colors, label, artwork = '') {
  const left = 100-width/2;
  const shape = `M${left+6} 30h${width-12}q0 10 6 17v174q-1 12-${width/2} 12t-${width/2}-12V47q6-7 6-17Z`;
  return {
    defs: gradient('body', colors) + `<clipPath id="__ID__can-clip"><path d="${shape}"/></clipPath>`,
    body: `${shadow(width*.63)}<path d="${shape}" fill="${ref('body')}" stroke="#666760" stroke-opacity=".54"/>
<g clip-path="${ref('can-clip')}">${artwork}${label}<path d="${shape}" fill="${ref('shade')}" opacity=".47"/></g>
<ellipse cx="100" cy="30" rx="${width/2-6}" ry="5.4" fill="${ref('metal')}" stroke="#8f9791"/>
<ellipse cx="100" cy="29" rx="${width/2-10}" ry="3.5" fill="none" stroke="#f6f7e9"/>
<ellipse cx="100" cy="29" rx="6" ry="1.8" fill="none" stroke="#777e77"/>
<path d="M${left} 221q${width/2} 10 ${width} 0v4q-${width/2} 15-${width} 0Z" fill="${ref('metal')}"/>`,
  };
}

export function bottle(shape, liquid, cap, capWidth, capTop, label, glass = true) {
  const left = 100-capWidth/2;
  return {
    defs: gradient('liquid', liquid) + gradient('closure', cap) + `<clipPath id="__ID__bottle"><path d="${shape}"/></clipPath>`,
    body: `${shadow(52)}<path d="${shape}" fill="${ref('liquid')}" stroke="#796c58" stroke-opacity=".55"/>
<g clip-path="${ref('bottle')}">${label}<path d="${shape}" fill="${ref('glass')}" opacity="${glass ? '.62' : '.26'}"/>
<path d="M70 97q-4 9-4 22v94" stroke="#fff8e5" stroke-opacity=".48" stroke-width="2.3" fill="none" stroke-linecap="round"/>
<path d="M69 221q31 11 62 0" stroke="#fff4d7" opacity=".44" fill="none"/></g>
<rect x="${left}" y="${capTop}" width="${capWidth}" height="16" rx="4" fill="${ref('closure')}" stroke="#2f2924" stroke-opacity=".48"/>
<ellipse cx="100" cy="${capTop+1}" rx="${capWidth/2-2}" ry="3.3" fill="${cap[1]}"/>
<path d="M${left+2} ${capTop+13}h${capWidth-4}" stroke="#121410" stroke-opacity=".35"/>`,
  };
}

const darkCap = ['#151413','#454541','#272624','#0e0d0e'];
const normalBottle = 'M81 47h38v17q1 11 11 21 10 10 10 27v110q0 11-40 11t-40-11V112q0-17 10-27 10-10 11-21Z';
const longneck = 'M87 35h26v25q0 14 7 27 13 18 13 42v95q0 8-33 9-33-1-33-9v-95q0-24 13-42 7-13 7-27Z';
const branches = '<path d="M54 88q24 0 41-12 9-6 33-6m-27 3q9-11 36-13m-22 14q17 4 31 19M77 85q-4-7-16-10m69-6 10 2 10 7" stroke="#978361" stroke-width="2.1" fill="none" stroke-linecap="round"/>';

const drawings = {
  'bloom-pop': () => can(99, ['#dc9b69','#ffdf9a','#fac490','#cb936f'], `
<path d="M49 31h102v16H49Z" fill="#c22b32"/>
<path d="M50 170q15-25 25-9 13-21 26-3 15-18 24 1 14-7 25 6v68H50Z" fill="#fff0d9"/>
<circle cx="59" cy="173" r="17" fill="#f17e85" opacity=".79"/><circle cx="140" cy="171" r="20" fill="#f17e85" opacity=".79"/>
<circle cx="70" cy="197" r="16" fill="#f49ca1" opacity=".75"/><circle cx="126" cy="199" r="16" fill="#f49ca1" opacity=".75"/>
${text(100,41,'CRISP APPLE',6.8,'#fff5e7',bold)}
${text(100,85,'Bloom',26,'#28572e',serif)}
${text(100,104,'pop',23,'#fff8ed','style="font-family:Georgia,serif" font-weight="bold" font-style="italic"')}
${apple(100,148,'#ba222d',1.62)}
<path d="M119 136v10m-5-5h10" stroke="#fff8dd" stroke-width="1.6" stroke-linecap="round"/>
${text(100,200,'LIMITED EDITION',6.8,'#3d4231',bold)}
${text(100,213,'PREBIOTIC SODA',6.3,'#3d4231',bold)}`),
  celsius: () => can(72, ['#aeb3ad','#fbfcf5','#e7e8df','#919a96'], `
<path d="M114 48q-22-6-30 11 12-6 27-6Z" fill="#75a643"/><path d="M109 56q-20 1-20 13 3 9 20 7-7 12-22 7-13-5-10-15 3-11 14-15Z" fill="#898b83"/>
${text(100,104,'CELSIUS',13,'#20251f',bold)}${apple(91,132,'#75ac37',.75)}${cherries(111,145,.53)}
${text(100,169,'GREEN APPLE',6.3,'#292c28',bold)}${text(100,177,'CHERRY',6.3,'#292c28',bold)}
<path d="M64 183h72v21H64Z" fill="#252c26"/><path d="M66 183h68v3H66Z" fill="#84a839"/>
${text(100,196,'SPARKLING',6,'#f4f0df',bold)}`),
  'bloom-cherry': () => can(72,['#b288bb','#f6e5fb','#d7b9e2','#91679d'], `
<rect x="60" y="33" width="80" height="9" fill="#a5296b"/>${text(100,84,'Bloom',22,'#173d27',serif)}
${text(100,97,'SPARKLING ENERGY',5.7,'#214a31',bold)}
${wedge(90,125,'#5f9b2f','#afcc55',-35)}${cherries(98,145,1.13)}
<rect x="80" y="185" width="40" height="11" rx="2" fill="#ac2f70"/>${text(100,193,'CHERRY LIME',5.6,'#fff7f5',bold)}`),
  'bloom-apple': () => can(72,['#b47729','#fbd46c','#e9a348','#a8622b'], `
<rect x="60" y="33" width="80" height="9" fill="#bf2325"/>
<path d="M64 168q36 15 72 0v60H64Z" fill="#3d622f"/>
${text(100,84,'Bloom',22,'#1a4729',serif)}${text(100,97,'SPARKLING ENERGY',5.7,'#214a31',bold)}
${apple(98,129,'#cf272d',1.15)}${wedge(116,153,'#ba2b2b','#fff0b7',-48)}
<rect x="80" y="184" width="40" height="11" rx="2" fill="#b9292e"/>${text(100,192,'CRISP APPLE',6,'#fff9da',bold)}`),
  redbull: () => {
    const bull = '<path d="M74 64l7-4 10 2 5-4 4 2-2 4 3 4-6 1-4-3-6 3-6 7-5-1 5-7-6-2-4 3-3-2 5-7 3-5 1 3Z" fill="#f9edd4"/>';
    const art = can(72,['#be3533','#f16e4e','#e75537','#a83730'], `
<circle cx="100" cy="64" r="10" fill="#f7c579"/>${bull}<g transform="translate(200) scale(-1 1)">${bull}</g>
${text(100,94,'THE WINTER',8.7,'#fff4d5',bold)}${text(100,109,'EDITION',13,'#fff6d8',bold)}
${text(100,155,'FUJI APPLE',7.5,'#6e211b',bold)}${text(100,167,'& GINGER',7.5,'#6e211b',bold)}
${text(100,206,'Red Bull',10.5,'#a32829',bold)}`, `<path d="M61 63h78v170H61Z" fill="${ref('winter')}"/>`);
    art.defs += gradient('winter',['#da3a37','#f29b42','#f2ce57'],true);
    return art;
  },
  seagrams: () => can(103,['#969c9b','#f4f6ef','#d5dad4','#838b87'], `
<ellipse cx="100" cy="125" rx="47" ry="75" fill="#42a832"/>
<path d="M66 111 95 60l36 15-25 21-17-11Zm-1 68 43-32 23 18-15 21-22-8-19 10Z" fill="#ecd62b"/>
<path d="M91 82q9-11 18 0l-2 8H93Z" fill="none" stroke="#174822" stroke-width="1.2"/>
${text(100,126,'Seagram’s',16,'#162719',serif)}
${text(100,142,'ZERO SUGAR',8,'#192a1e',bold)}${text(100,153,'GINGER ALE',8,'#192a1e',bold)}`),
  orchard: () => can(99,['#17263e','#335574','#142d49','#121c31'], `
<path d="M50 151q14-11 29 9 13 12 23-4t18-5l30-13v91H50Z" fill="#136588"/>
<path d="M50 200q16-19 30-7t22-12q13-6 32 6l16-22v57H50Z" fill="#2785a5" opacity=".65"/>
${branches}${apple(99,88,'#ba3436',.39)}
${text(100,117,'ANGRY',16,'#fff4de',serif)}${text(100,135,'ORCHARD',15,'#fff4de',serif)}
${text(100,151,'IMPERIAL',8,'#edcd66',bold)}
<path d="M57 173q43 5 86 0l-4 17q-39 5-78 0Z" fill="#e9bf52"/>
${text(100,185,'CRISP IMPERIAL',8,'#24364b',bold)}`),
  jarritos: () => bottle(longneck,['#bc751e','#ffd362','#fca91e','#b57221'],darkCap,30,24,`
<path d="M79 36h42v31q-21 4-42 0Z" fill="#fffdf4" opacity=".85"/>
<path d="M76 147q0-14 24-17 24 3 24 17v31H76Z" fill="#ffeec8"/>
<g fill="#2c743b" stroke="#246233" stroke-width=".65">
<path d="M90 145q-7-7 0-11h3q7 4 0 11Zm12-1q-7-7 0-11h3q7 4 0 11Zm-7 4q-6-6 0-9h3q6 3 0 9Z"/></g>
${text(100,158,'JARRITOS',9.5,'#226f3b',bold)}${text(100,170,'ZERO',10,'#22211b',bold)}
${text(100,191,'Mandarin',7.2,'#fff1cf',bold)}`),
  natalie: () => bottle(normalBottle,['#bc7926','#fed265','#e9a943','#b88025'],['#921d33','#e95466','#c12b42','#8e1f2c'],44,31,`
<path d="M75 120q25-7 50 0v98q-25 4-50 0Z" fill="#faf3d5"/>
<circle cx="100" cy="139" r="13" fill="#ddae62" stroke="#8b642a"/>
<path d="M94 144q-4-6 0-13 7-7 13 0 5 7-1 14Z" fill="#775237"/>
<path d="M96 133q5-5 9 0v6q-4 5-9 0Z" fill="#efc685"/>
${text(100,119,'NATALIE’S',7.3,'#855c33',serif)}
${text(100,163,'ORANGE',7.3,'#718437',bold)}${text(100,174,'PINEAPPLE',7.1,'#718437',bold)}
${wedge(100,190,'#e19833','#f7bb5a',-10)}`),
  oikos: () => bottle('M77 46h46v18q-1 9 9 17 10 9 9 28l-5 41q-3 12 2 24l3 37q0 21-41 22t-41-22l3-37q5-12 2-24l-5-41q-1-19 9-28 10-8 9-17Z',['#c8bda8','#fff9e9','#ede3d2','#b6ac9b'],darkCap,49,28,`
<path d="M55 42h90v74q-45-16-90 0Z" fill="#201e1d"/>
${text(100,78,'VANILLA',8,'#e7bc64',bold)}
${text(100,103,'OIKOS',22,'#fffdf4',bold)}
${text(100,122,'PROTEIN SHAKE',8,'#322b24',bold)}
${text(100,154,'30g',24,'#cca74f',bold)}
${text(100,168,'PROTEIN',8,'#b39253',bold)}
<path d="M72 181q6 22 47 34m11-22q-4 17-34 27" stroke="#584434" stroke-width="3" fill="none" stroke-linecap="round"/>
${[0,72,144,216,288].map(a=>`<ellipse cx="100" cy="198" rx="5" ry="10" transform="rotate(${a} 100 209)" fill="#fff8df"/>`).join('')}<circle cx="100" cy="209" r="4.5" fill="#e5bb59"/>`,false),
  bai: () => bottle(normalBottle,['#b84559','#ff99a2','#e96078','#a53951'],['#17622f','#4aab59','#2f853f','#154927'],42,32,`
<path d="M59 98q41 4 82 0v113q-41 8-82 0Z" fill="#fffcf0"/>
${text(100,125,'bai',28,'#1c2922',bold)}${text(100,137,'It’s WonderWater',6.5,'#222a23',bold)}
<path d="M78 159q22-9 44 0l-22 27Z" fill="#3b873d"/><path d="M82 159q18-6 36 0l-18 22Z" fill="#e75e63"/>
<path d="m96 163 1 3m10-5-1 3m-4 5-1 3" stroke="#593c38" stroke-width="1.3" stroke-linecap="round"/>
${text(100,196,'KULA',7.5,'#aa3a51',bold)}${text(100,206,'WATERMELON',7.5,'#aa3a51',bold)}`),
  joe: () => bottle(normalBottle,['#371b13','#a34c26','#682b18','#32190f'],darkCap,40,29,`
<path d="M80 46h40v20q-20 5-40 0Z" fill="#fffdf1" opacity=".83"/>
<path d="M59 106q41 5 82 0v103q-41 7-82 0Z" fill="#69bad1"/>
<path d="M60 143q40-15 80 0v26q-40 17-80 0Z" fill="#e4883a"/>
<path d="M76 154h10l7-8h15l5 8h10v9H76Z" fill="#3b7451" stroke="#2e4e3f"/>
<path d="M94 148h13l4 6H89Z" fill="#b9d1af"/><circle cx="86" cy="164" r="4" fill="#26312c"/><circle cx="113" cy="164" r="4" fill="#26312c"/>
<path d="M73 117h54v16H73Z" fill="#234b50"/>${text(100,130,'JOE’S',15,'#e59555',serif)}
${text(100,190,'UNSWEETENED',6,'#213a3c',bold)}${text(100,202,'BLACK TEA',9.2,'#25383b',bold)}`),
};

const products = [
  {
    key: "bloom-pop",
    slug: "bloom-pop-crisp-apple",
    title: "Bloom Pop Crisp Apple",
    packageChoice: "US 12 fl oz standard can, seasonal Bloom Pop prebiotic soda.",
    pageUrl: "https://www.kroger.com/p/bloom-pop-crisp-apple-prebiotic-soda-can/0084259514230?fulfillment=PICKUP",
    imageUrl: "https://www.kroger.com/product/images/xlarge/front/0084259514230",
    observations: "Red top band, golden upper field and creamy-pink lower field, green Bloom and white Pop lettering, oversized red apple. The package clearly identifies Bloom Pop as prebiotic soda.",
  },
  {
    key: "celsius",
    slug: "celsius-green-apple-cherry",
    packageChoice: "US 12 fl oz slim can",
    pageUrl: "https://www.walmart.com/ip/2339371785",
    imageUrl: "https://i5.walmartimages.com/seo/CELSIUS-Sparkling-Green-Apple-Cherry-Functional-Essential-Energy-Drink-12-fl-oz-Single-Can_d2e0c49e-5b96-453a-b05f-ad52908b9c3c.3e813b3949ac1ed017d942c15c9dc598.jpeg",
    observations: "Silver body, green and gray Celsius mark, green apple and paired red cherries above a black and silver footer.",
    title: "Celsius Green Apple Cherry",
  },
  {
    key: "redbull",
    slug: "red-bull-fuji-apple-ginger",
    packageChoice: "US 12 fl oz slim Winter Edition can",
    pageUrl: "https://www.shipt.com/shop/products/4bf65114-9319-11f0-b250-97e8310bd71f",
    imageUrl: "https://dsom-imager-prod.shipt.com/4bf65114-9319-11f0-b250-97e8310bd71f/09df58d2-0541-448f-ba62-e00c408cc90c.jpeg",
    observations: "Silver rims, red upper panel fading through orange to gold, pale facing bulls and stacked Winter Edition lettering.",
    title: "Red Bull Fuji Apple & Ginger",
  },
  {
    key: "jarritos",
    slug: "jarritos-mandarin-zero",
    packageChoice: "US 12.5 fl oz glass bottle",
    pageUrl: "https://shop.cardenasmarkets.com/store/cardenas-marketplace/products/52931414-jarritos-mandarin-zero-sugar",
    imageUrl: "https://d2lnr5mha7bycj.cloudfront.net/product-image/file/large_b2f85d00-aa0a-41f0-8c46-763bcf0b6b08.png",
    observations: "Clear long-neck glass, dark closure, orange drink, three green jugs and a compact black ZERO below the Jarritos wordmark.",
    title: "Jarritos Zero Mandarin",
  },
  {
    key: "seagrams",
    slug: "seagrams-zero-sugar-ginger-ale",
    packageChoice: "US 12 fl oz standard can",
    pageUrl: "https://www.instacart.com/products/2911347-seagram-s-diet-ginger-ale-soda-soft-drink-12-oza",
    imageUrl: "https://www.instacart.com/image-server/1200x1200/www.instacart.com/assets/domains/product-image/file/large_eaf74d04-e974-4953-abfc-ddc6d37a0fb4.jpg",
    observations: "Silver can and centered green oval with yellow flourishes, dark script and a stacked Zero Sugar Ginger Ale lockup.",
    title: "Seagram’s Zero Sugar Ginger Ale",
  },
  {
    key: "orchard",
    slug: "angry-orchard-crisp-imperial",
    packageChoice: "US 12 fl oz standard can",
    pageUrl: "https://www.smartandfinal.com/product/angry-orchard-crisp-apple-imperial-hard-cider-id-00087692017912",
    imageUrl: "https://images.cdn.smartandfinal.com/zoom/91ed62ef-58b3-419d-aa94-40199275e5e4.jpeg",
    observations: "Dark navy and blue field, gnarled branch with red apple above the white Angry Orchard wordmark, and a yellow Crisp Imperial banner.",
    title: "Angry Orchard Crisp Imperial",
  },
  {
    key: "natalie",
    slug: "natalies-orange-pineapple-juice",
    packageChoice: "US 16 fl oz plastic bottle",
    pageUrl: "https://www.instacart.com/products/2762701-natalie-s-juice-orange-pineapple-16-oz",
    imageUrl: "https://www.instacart.com/image-server/1200x1200/www.instacart.com/assets/domains/product-image/file/large_0a8dc6ff-5772-4967-8bca-0e251b8e7c81.png",
    observations: "Golden juice, red lid and narrow white vertical label with circular Natalie’s portrait and pale green flavor text.",
    title: "Natalie’s Orange and Pineapple Juice",
  },
  {
    key: "oikos",
    slug: "oikos-vanilla-protein-shake",
    packageChoice: "US 12 fl oz bottle",
    pageUrl: "https://www.hy-vee.com/aisles-online/p/4096590/oikos-vanilla-protein-shake-12-fl-oz",
    imageUrl: "https://68136a0cdc4fc8e03144-4f53ad8a42f2ace069a6df50c7ca2a3d.ssl.cf2.rackcdn.com/c1f3abfb-a54c-4319-b4a3-99d9198c0707_large.jpg",
    observations: "Black cap and shoulder, white Oikos lettering, white lower body, gold 30g and vanilla flower graphic.",
    title: "Oikos Vanilla Protein Shake",
  },
  {
    key: "bai",
    slug: "bai-kula-watermelon",
    packageChoice: "US 18 fl oz WonderWater bottle",
    pageUrl: "https://www.gianteagle.com/grocery/search/product/00813694026696",
    imageUrl: "https://images.media.gianteagle.com/00813694026696-c39100ac-9968-4466-b72a-d1a13073c074.jpg?fill=solid&fit=fill&h=512&pad=13&w=512",
    observations: "Pink-red liquid, green screw cap, white wrap label, black bai wordmark and illustrated watermelon slice.",
    title: "Bai Kula Watermelon",
  },
  {
    key: "joe",
    slug: "joes-unsweetened-black-tea",
    packageChoice: "US 20 fl oz bottle",
    pageUrl: "https://www.beverageboyz.com/products/joe-tea-unsweetened-black-tea20oz",
    imageUrl: "https://www.beverageboyz.com/cdn/shop/files/JOETEA_UNSWEETENED_BLACK_TEA_2.webp?v=1739729765",
    observations: "Deep amber tea, black cap, blue label with a green pickup against orange and a dark Black Tea footer.",
    title: "Joe’s Unsweetened Black Tea",
  },
];

export const records = products.map(({ key, slug, title, packageChoice, pageUrl, imageUrl, observations }) => {
  const { body, defs } = drawings[key]();
  return {
    slug,
    family: 'production-packages',
    packageChoice,
    references: [{ pageUrl, imageUrl, observations, inspectedAt: '2026-11-19', visuallyInspected: true }],
    uncertainty: 'Representative package. Brand lettering and decorative details are simplified for tile-size recognition.',
    status: 'needs-review',
    svg: wrap(slug, title, body, defs),
  };
});
