import { ref, shadow, text, wrap } from '../style.mjs';
import { bottle, can } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const serif = 'style="font-family:Georgia,serif" font-weight="bold"';

const mikes = can(81, ['#141414','#50504a','#242523','#141513'], `
<path d="M59 36h82v17H59Z" fill="#edbf45"/>
<path d="M54 166 117 52 90 132l41-21-61 112 21-74Z" fill="#ecc329"/>
<path d="M63 48q25-15 49 5l-25 17-24-9Z" fill="#292927" stroke="#dbb447"/>
${text(87,59,'mike’s',12,'#fff6e3',serif)}
<g transform="translate(97 135) rotate(-63)">
${text(0,0,'HARDER',23,'#fff9e8',serif)}
<rect x="-54" y="5" width="108" height="15" fill="#eebf24"/>
${text(0,16,'LEMONADE',11,'#20201b',bold)}
</g>
<path d="M67 211q33 8 66 0" fill="none" stroke="#d9b329" stroke-width="1"/>`);

const iceShape = 'M84 42h32v34q1 22 14 35 9 10 9 24v82q0 14-39 15t-39-15v-82q0-14 9-24 13-13 14-35Z';
const ice = bottle(iceShape, ['#9caeac','#f6f7e9','#dce6da','#93a7a6'],
  ['#902b2d','#f25551','#b72936','#7f232e'], 38, 28, `
<path d="M80 58h40v39q-20 5-40 0Z" fill="#e9f0ef"/>
<path d="M82 65h36v7H82Z" fill="#a82b35"/>
<path d="M65 134h70v61q-35 8-70 0Z" fill="#dbe9ed" stroke="#b2c4c7"/>
<path d="M66 135h68v14H66Z" fill="#b62731"/>
${text(100,146,'SMIRNOFF',10,'#fff7ef',bold)}
${text(100,172,'ICE',26,'#fbfffa','font-weight="bold" stroke="#90a8b1" stroke-width=".85" paint-order="stroke"')}
${text(100,185,'ORIGINAL',7,'#ad343b',bold)}
<path d="M119 188q13-19 14-7-3 11-14 7Z" fill="#e0d56e"/>`);

const sojuShape = 'M84 44h32v38q0 13 13 27 12 13 12 32v77q0 13-41 15t-41-15v-77q0-19 12-32 13-14 13-27Z';
const soju = bottle(sojuShape, ['#14452a','#80ad48','#47883c','#173f29'],
  ['#8a1a3f','#e75678','#b72351','#821c41'], 38, 29, `
<path d="M83 62q17 5 34 0m-34 5q17 5 34 0" fill="none" stroke="#1c5530" stroke-opacity=".63"/>
<path d="M61 132q39-6 78 0v67q-39 9-78 0Z" fill="#f5eed4"/>
${text(100,154,'JINRO',19,'#8a2447',serif)}
${text(100,168,'PLUM SOJU',8.2,'#852848',bold)}
<circle cx="91" cy="184" r="10" fill="#b84361"/><circle cx="107" cy="185" r="9" fill="#d96c70"/>
<path d="M96 175q8-11 14-11 4 8-14 11Z" fill="#608848"/>
<path d="M111 180q18 0 10 12-8 7-14 0Z" fill="#f4c578"/>`);

const chaiSlug = 'jahs-chai';
const chai = wrap(chaiSlug, 'Jah’s Chai', `${shadow(64)}
<g transform="translate(-8 27)">
<path d="M145 103q28-17 37 7 10 25-12 43-11 9-29 7l1-12q14 0 22-7 15-13 8-26-5-9-23 0Z" fill="${ref('ceramic')}" stroke="#b6ab98" stroke-width="1.15"/>
<path d="M42 96q2 79 31 103 26 18 52 0 28-25 32-103Z" fill="${ref('ceramic')}" stroke="#b9ad99" stroke-width="1.25"/>
<ellipse cx="99.5" cy="96" rx="58" ry="20.5" fill="#ede0c8" stroke="#fff8e8" stroke-width="2"/>
<ellipse cx="99.5" cy="100" rx="52" ry="14.5" fill="${ref('chai')}"/>
<path d="M49 103q34 12 100 0" stroke="#fff0d4" stroke-opacity=".4" stroke-width="1.2" fill="none"/>
<path d="M42 97q58 39 115 0" fill="none" stroke="#fff9ed" stroke-width="2.2"/>
<path d="M51 118q8 45 24 65" fill="none" stroke="#fff" stroke-opacity=".68" stroke-width="2.9" stroke-linecap="round"/></g>`,
`<linearGradient id="__ID__ceramic"><stop stop-color="#d6c8b1"/><stop offset=".25" stop-color="#fff9eb"/><stop offset=".65" stop-color="#f2e9d9"/><stop offset="1" stop-color="#cec0a8"/></linearGradient>
<linearGradient id="__ID__chai"><stop stop-color="#ac794d"/><stop offset=".35" stop-color="#dfab76"/><stop offset=".75" stop-color="#c99464"/><stop offset="1" stop-color="#a16e49"/></linearGradient>`);

const chaiImage = 'https://tgfyqgqbqxhsxvbelect.supabase.co/storage/v1/object/public/bev-photos/8eb9781f-55e8-4dd8-824b-cbb96b9ede78/9db56474-e586-40a0-b725-882f4ead6163.jpg';

export const records = [
  {
    slug: 'mikes-harder-lemonade', title: 'Mike’s Harder Lemonade', artwork: mikes,
    packageChoice: 'US 23.5 fl oz tall can of Mike’s Harder Original Lemonade.',
    pageUrl: 'https://www.walmart.com/ip/Mike-s-HARDER-Lemonade-Single-23-5oz-Can/50618097',
    imageUrl: 'https://i5.walmartimages.com/asr/3d1fc60e-0c09-408c-acc3-78d34963ca77_1.74f9604670321f8b2049a99a9ea7066a.jpeg',
    observations: 'The catalog photo confirms Original Lemonade. Packshot shows the dark tall can, yellow lightning and angled white HARDER lettering.',
  },
  {
    slug: 'smirnoff-ice-original', title: 'Smirnoff Ice Original', artwork: ice,
    packageChoice: 'US 11.2 fl oz Smirnoff Ice Original clear glass longneck.',
    pageUrl: 'https://sml-uncorked.com/products/smirnoff-ice-original-6-pack-bottles',
    imageUrl: 'https://sml-uncorked.com/cdn/shop/products/3496ef9a4fde87072e8e7c13021cd5f1_1200x1200.png?v=1770247949',
    observations: 'The catalog photo confirms Original. Clear bottle, pale cloudy liquid, red cap, pale silver-blue label and red Smirnoff banner.',
  },
  {
    slug: 'jinro-plum-soju', title: 'Jinro Plum Soju', artwork: soju,
    packageChoice: 'Jinro Plum Soju in its 360 mL green glass bottle.',
    pageUrl: 'https://redbottle.com.au/jinro-plum-soju-360ml/',
    imageUrl: 'https://cdn11.bigcommerce.com/s-x3kq5bcr0e/images/stencil/1280x1280/products/11400/7887/hitejinro-plum-soju-360ml__38532.1740298711.png?c=1',
    observations: 'The catalog photo confirms Jinro Plum. The label layout varies by market, with cream label, plum artwork, green glass and magenta screw cap.',
  },
  {
    slug: chaiSlug, title: 'Jah’s Chai', svg: chai,
    packageChoice: 'Milky chai served in a white ceramic mug.',
    pageUrl: chaiImage, imageUrl: chaiImage,
    observations: 'Catalog photograph shows tan milky chai in a broad white handled mug, with no visible toppings.',
  },
].map(({ title, artwork, packageChoice, pageUrl, imageUrl, observations, ...record }) => ({
  ...record, packageChoice, family: 'catalog-photo-match', status: 'needs-review',
  uncertainty: 'Label details and serving vessel art are simplified. Catalog photography establishes the product or serving.',
  references: [{ pageUrl, imageUrl, observations, inspectedAt: '2026-11-19', visuallyInspected: true }],
  svg: record.svg ?? wrap(record.slug, title, artwork.body, artwork.defs),
}));
