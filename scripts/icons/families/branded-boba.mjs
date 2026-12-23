import { ref, shadow, text, wrap } from '../style.mjs';
import { kungFuTeaLogo } from './cafe-milk-tea.mjs';

const classicGong = `<rect x="89" y="118" width="22" height="40" rx="4" fill="#bd2736"/>
<g fill="none" stroke="#fff6ea" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
<path d="M94 125h12m-6 0v4m-6 0h12m-10 3h8v8h-8z M96 135h8m-8 3h8m-7 3-4 3m10-3 4 3"/>
<path d="M93 147h14m-10-2v4m6-4v4m-3-1q-4 4-8 5m8-5q4 4 8 5m-12 0h8m-4-1v5m-3-3-3 3m9-3 3 3"/>
</g>${text(100, 169, 'Gong cha', 12, '#382620', 'style="font-family:Georgia,serif"')}`;

const shareLogo = `<g font-weight="bold" letter-spacing="-.7">
<text x="100" y="144" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#252222">Share<tspan fill="#aa292e">Tea</tspan></text>
</g>`;

const chatimeLogo = `<path d="M68 129q1-24 31-25 31 1 33 24 1 32-19 45-19 11-34-7-11-13-11-37Z" fill="#520bac"/>
<path d="M73 129q-10-26-13-9 2-9 7-8 8 3 9 15m-1-4q4-8 15-6-5 7-15 6Z" fill="#82b920"/>
${text(101, 138, 'Cha', 20, '#fff', 'font-style="italic" font-weight="bold"')}
${text(101, 157, 'time', 19, '#fff', 'font-style="italic" font-weight="bold"')}`;

const drinks = [
  {
    slug: 'gong-cha-classic-milk-tea', title: 'Gong Cha Classic Milk Tea',
    cup: 'M48 56 61 218Q64 230 100 232Q136 230 139 218L152 56Z',
    rim: 53, colors: ['#b69a74', '#f7e4bd', '#e4c89c', '#b59870'],
    logo: classicGong, topping: 'upper',
    packageChoice: 'Canadian Pearl Milk Tea presentation, with the red Gong cha seal and a mound of tapioca at the rim.',
    pageUrl: 'https://www.skipthedishes.com/gongcha-port-credit-lakeshore',
    imageUrl: 'https://menu-images-static.skipthedishes.com/images/resized/item-4f90df05492fe5363182.png',
    observations: 'Tan tea, flared clear cup, centered red seal above the dark Gong cha wordmark; the menu serving shows pearls piled at the lip.',
  },
  {
    slug: 'gong-cha-taro-milk-tea', title: 'Gong Cha Taro Milk Tea',
    cup: 'M46 56 59 217Q61 231 100 233Q139 231 141 217L154 56Z',
    rim: 55, colors: ['#9c769d', '#e4c8e6', '#bd9bc8', '#8f7195'],
    logo: classicGong, topping: 'lower', collar: true,
    packageChoice: 'French Gong cha Taro Milk Tea, iced in the café’s red-seal cup with black tapioca.',
    pageUrl: 'https://gongcha-rennes.fr/',
    imageUrl: 'https://gongcha-rennes.fr/images/produits/produit_4.jpg',
    observations: 'Muted purple tea with large ice at the surface, a clear band below the rim, black tapioca at the foot and the red vertically stacked brand seal.',
  },
  {
    slug: 'sharetea-taro-milk-tea', title: 'Sharetea Taro Milk Tea',
    cup: 'M55 56 65 221Q67 232 100 233Q133 232 135 221L145 56Z',
    rim: 46, colors: ['#9a8590', '#e7d4dd', '#ceb9c6', '#ab939f'],
    logo: shareLogo, topping: 'lower',
    packageChoice: 'Canadian Sharetea Taro Pearl Milk Tea, iced in the tall branded cup.',
    pageUrl: 'https://www.skipthedishes.com/sharetea-sunridge',
    imageUrl: 'https://menu-images-static.skipthedishes.com/images/resized/item-cc50c44257f0940b542e.jpg',
    observations: 'Tall narrow cup with subdued gray-lavender milk tea, dense small tapioca at the base and a small black-and-red Sharetea wordmark.',
  },
  {
    slug: 'chatime-peach-oolong-tea', title: 'Chatime Peach Oolong Tea',
    cup: 'M49 56 61 221Q63 232 100 233Q137 232 139 221L151 56Z',
    rim: 52, colors: ['#db9f44', '#fff0c8', '#f9cd7f', '#eab04a'],
    logo: chatimeLogo, topping: 'peach',
    packageChoice: 'Taiwan Peach Light Oolong Tea (蜜桃春芽), with peach pieces and clear konjac pearls in a purple-logo cup.',
    pageUrl: 'https://www.chatime.com.tw/zh/menu/%E8%9C%9C%E6%A1%83%E6%98%A5%E8%8A%BD/',
    imageUrl: 'https://cdn.chatime.com.tw/2025/02/16%E8%9C%9C%E6%A1%83%E5%9B%9B%E5%AD%A3%E6%98%A5-549x1024.png',
    observations: 'Pale gold tea with orange diced peach throughout and at the rim, clear pearls at the top, and a large purple Chatime badge.',
  },
  {
    slug: 'kung-fu-tea-wintermelon-milk-tea', title: 'Kung Fu Tea Wintermelon Milk Tea',
    cup: 'M47 56 52 103Q54 115 59 122L67 225Q70 235 100 235Q130 235 133 225L141 122Q146 115 148 103L153 56Z',
    rim: 54, colors: ['#bda77a', '#fff1c5', '#ebd8a4', '#cdb786'],
    logo: kungFuTeaLogo, logoArc: true,
    packageChoice: 'US Winter Melon Milk Green Tea, iced without add-on toppings, in the stepped Kung Fu Tea cup.',
    pageUrl: 'https://www.kungfutea.com/milk-tea-series/',
    imageUrl: 'https://www.kungfutea.com/wp-content/uploads/2026/10/kung-fu-tea-winter-melon-milk-green-tea.jpg',
    observations: 'Pale golden milk tea with exposed ice and a black round Kung Fu Tea logo on a stepped cup.',
  },
];

const pearl = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${ref('pearl')}"/>`;
const ice = (x, y, angle) => `<rect x="-12" y="-8" width="24" height="16" rx="4" transform="translate(${x} ${y}) rotate(${angle})" fill="${ref('ice')}" stroke="#fff8e4" stroke-opacity=".65"/>`;
const peach = (x, y, angle) => `<path d="M-7-7 5-8 9 2 4 9-8 6Z" transform="translate(${x} ${y}) rotate(${angle})" fill="${ref('fruit')}" stroke="#ffdabc" stroke-opacity=".65"/>`;

function draw(drink) {
  const { slug, title, cup, rim, colors, logo, topping, collar, logoArc } = drink;
  const lower = [[70,211,5],[81,219,5],[92,213,5.5],[102,221,5.7],[114,214,5],[126,216,5],[133,205,4.8],[77,201,5.3],[90,202,5],[106,205,5],[119,201,5],[87,224,4.8],[117,224,4.9]];
  const upper = [[57,59,4],[66,65,4],[77,68,4],[94,69,4],[107,68,4],[123,67,4],[137,62,4],[61,51,5],[76,52,5],[88,47,5],[100,45,5],[113,49,5],[126,54,5],[140,55,4],[72,58,5],[85,59,5],[99,61,5],[113,59,5],[129,60,5]];
  const fruit = [[65,96,-16],[131,85,14],[75,183,16],[116,193,-13],[92,205,14],[126,208,11],[68,214,-10],[105,220,33]];
  const topFruit = [[74,52,-15],[87,43,0],[101,38,22],[114,44,-11],[127,51,20],[103,50,7],[116,56,-12],[86,57,-24]];
  const defs = `<clipPath id="__ID__cup"><path d="${cup}"/></clipPath>
<linearGradient id="__ID__drink">${colors.map((color, i) => `<stop offset="${[0,.23,.65,1][i]}" stop-color="${color}"/>`).join('')}</linearGradient>
<linearGradient id="__ID__ice" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#f7e5c6" stop-opacity=".22"/></linearGradient>
${topping === 'peach' ? '<linearGradient id="__ID__fruit" x2="1" y2=".8"><stop stop-color="#ffbd65"/><stop offset="1" stop-color="#f67627"/></linearGradient>' : ''}
${topping === 'lower' || topping === 'upper' ? '<radialGradient id="__ID__pearl" cx=".3" cy=".25"><stop stop-color="#64504c"/><stop offset="1" stop-color="#2e2025"/></radialGradient>' : ''}
${logoArc ? '<path id="__ID__logoarc" d="M73 151A28 28 0 0 1 129 151"/>' : ''}`;
  const body = `${shadow(56)}
<path d="${cup}" fill="${ref('drink')}"/>
<g clip-path="${ref('cup')}">
  ${ice(69,72,-18)}${ice(104,73,10)}${ice(132,81,-19)}${ice(90,99,19)}
  ${topping === 'lower' ? lower.map(args => pearl(...args)).join('') : ''}
  ${topping === 'peach' ? fruit.map(args => peach(...args)).join('') : ''}
  ${collar ? '<path d="M47 80q53 15 106 0" fill="none" stroke="#755e7b" stroke-opacity=".38"/>' : ''}
  <path d="${cup}" fill="${ref('glass')}" opacity=".45"/>
  <path d="M${108 - rim} 74q4 64 13 136m${2 * rim - 17}-132q-1 55-11 128" fill="none" stroke="#fff" stroke-width="2.7" stroke-opacity=".45" stroke-linecap="round"/>
  ${logo}
</g>
<path d="${cup}" fill="none" stroke="#b7ab9a" stroke-opacity=".65"/>
<ellipse cx="100" cy="56" rx="${rim}" ry="9" fill="${colors[1]}" stroke="#fff9ec" stroke-width="2.4"/>
${topping === 'upper' ? upper.map(args => pearl(...args)).join('') : `${ice(71,51,-21)}${ice(99,49,7)}${ice(127,51,14)}`}
${topping === 'peach' ? topFruit.map(args => peach(...args)).join('') : ''}
<path d="M${100 - rim} 57q${rim} 15 ${2 * rim} 0" fill="none" stroke="#fff" stroke-width="1.55" stroke-opacity=".8"/>
<path d="M72 222q28 10 56 0" fill="none" stroke="#fff" stroke-opacity=".48" stroke-width="1.9"/>`;
  return wrap(slug, title, body, defs);
}

export const records = drinks.map(drink => ({
  slug: drink.slug,
  family: 'cafe-milk-tea-cup',
  packageChoice: drink.packageChoice,
  references: [{
    pageUrl: drink.pageUrl, imageUrl: drink.imageUrl, inspectedAt: '2026-11-19',
    visuallyInspected: true, observations: drink.observations,
  }],
  uncertainty: 'Cup artwork is simplified for small-size legibility. Drink size and optional toppings can vary by location.',
  status: 'needs-review',
  svg: draw(drink),
}));
