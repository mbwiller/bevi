// Packaged drinks people added or ranked without artwork, 2026-12-23.
// Each package was checked against the photo attached to its Bev (never cited
// here: the repo is public and those photos are people's own) and against the
// public product page and image recorded in its reference.
import { ref, shadow, text, wrap } from '../style.mjs';
import { bottle, can } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const serif = 'style="font-family:Georgia,serif" font-weight="bold"';
const italic = 'style="font-family:Georgia,serif" font-weight="bold" font-style="italic"';
const gradient = (name, colors, vertical = false) => `<linearGradient id="__ID__${name}"${vertical ? ' x2="0" y2="1"' : ''}>${colors.map(
  (color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`,
).join('')}</linearGradient>`;

const pet = 'M84 50h32v10q12 10 16 26v130q0 13-32 14-32-1-32-14V86q4-16 16-26Z';
const dairy = 'M80 52h40v8q16 12 18 34v112q0 18-38 20-38-2-38-20V94q2-22 18-34Z';
const longneck = 'M87 35h26v25q0 14 7 27 13 18 13 42v95q0 8-33 9-33-1-33-9v-95q0-24 13-42 7-13 7-27Z';
const squareShoulder = 'M82 46h36v14q20 6 22 24v130q0 12-40 13-40-1-40-13V84q2-18 22-24Z';
const frappBottle = 'M82 40h36v16q4 8 14 20 10 13 10 33v100q0 18-42 20-42-2-42-20V109q0-20 10-33 10-12 14-20Z';
const straightBottle = 'M88 32h24v30q0 12 9 22 9 11 9 26v108q0 10-30 11-30-1-30-11V110q0-15 9-26 9-10 9-22Z';

const darkCap = ['#151413', '#454541', '#272624', '#0e0d0e'];
const cap = (dark, light) => [dark, light, dark, dark];

/** A word set along the top of an arc, as Olipop letters its cans. */
function arc(word, cy, r, size, fill, spread = 70) {
  const letters = [...word];
  return letters.map((letter, i) => {
    const a = letters.length === 1 ? 0 : -spread / 2 + (spread * i) / (letters.length - 1);
    const rad = (a * Math.PI) / 180;
    const x = (100 + r * Math.sin(rad)).toFixed(1);
    const y = (cy - r * Math.cos(rad)).toFixed(1);
    return `<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="bold" fill="${fill}" transform="rotate(${a.toFixed(1)} ${x} ${y})">${letter}</text>`;
  }).join('');
}

const vertical = (x, y, label, size, fill, attrs = bold) => `<g transform="rotate(-90 ${x} ${y})">${text(x, y, label, size, fill, attrs)}</g>`;

function cherries(x, y, s = 1, light = '#c42a45', dark = '#8e1430') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M-9 10Q0 0 6-16q2 12 12 26" fill="none" stroke="#3f5f22" stroke-width="2.2"/>
<path d="M6-16q15-5 18 6-12 3-18-6Z" fill="#3d7a2c"/>
<circle cx="-9" cy="13" r="10" fill="${light}"/><circle cx="17" cy="14" r="9.5" fill="${dark}"/>
<path d="M-15 10q2-4 6-4m20 4q2-4 5-4" stroke="#ffd4dc" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" fill="none"/></g>`;
}

function apple(x, y, s = 1, color = '#d42a2f') {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M0-8C-17-17-23-1-17 14q5 13 17 9 12 4 17-9C23-1 17-17 0-8Z" fill="${color}" stroke="#542f26" stroke-opacity=".24"/>
<path d="M0-8q5-9 14-9-1 8-14 9Z" fill="#2f7a3a"/><path d="M0-8q-4-9-1-13" stroke="#5a3a22" stroke-width="2" fill="none"/>
<path d="M-11 -2q-6 4-5 12" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/></g>`;
}

function peach(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<circle cx="0" cy="4" r="17" fill="#f39a6b"/><path d="M0-12q-6 14 0 33" stroke="#d9704a" stroke-width="1.6" fill="none"/>
<circle cx="-6" cy="-1" r="9" fill="#ffc09a" opacity=".7"/><path d="M1-12q7-10 17-7-6 9-17 7Z" fill="#4f8f3a"/></g>`;
}

function strawberry(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M-12-6q12-6 24 0 2 14-12 26-14-12-12-26Z" fill="#d8263a"/>
<path d="M-11-7q5-7 11-2 6-5 11 2-6 0-11 2-5-2-11-2Z" fill="#3d8a2f"/>
${[[-5, 0], [4, 1], [-1, 7], [5, 9], [-6, 9], [0, 14]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="1" ry="1.5" fill="#ffe08a"/>`).join('')}</g>`;
}

function watermelon(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M-20 0h40A20 20 0 0 1-20 0Z" fill="#3e8a3a"/><path d="M-17 0h34A17 17 0 0 1-17 0Z" fill="#f04a5a"/>
${[[-8, 5], [0, 9], [8, 5], [-3, 3], [4, 3]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="1.2" ry="2" fill="#2a1a1a"/>`).join('')}</g>`;
}

function citrusSlice(x, y, r, rind, flesh) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${rind}"/><circle r="${r - 2.5}" fill="${flesh}"/>
${[0, 45, 90, 135].map((a) => `<path d="M0 0L${((r - 3) * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${((r - 3) * Math.sin((a * Math.PI) / 180)).toFixed(1)}" stroke="#fff7dc" stroke-width="1.2" transform="rotate(0)"/><path d="M0 0L${(-(r - 3) * Math.cos((a * Math.PI) / 180)).toFixed(1)} ${(-(r - 3) * Math.sin((a * Math.PI) / 180)).toFixed(1)}" stroke="#fff7dc" stroke-width="1.2"/>`).join('')}</g>`;
}

function mango(x, y, s = 1, rotate = 0) {
  return `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${s})">
<path d="M-12-14q22-8 24 14 2 20-16 20-14-2-14-16 0-12 6-18Z" fill="#f6c330"/>
<path d="M-6-10q10-2 13 8" stroke="#fff4b0" stroke-opacity=".7" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M-12-14q-4-6 2-10" stroke="#4f7a22" stroke-width="2" fill="none"/></g>`;
}

function siren(x, y, r) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#006241" stroke="#fff" stroke-width="${r * 0.12}"/>
<circle r="${r * 0.55}" fill="#fff"/><circle r="${r * 0.4}" fill="#006241"/>
<path d="M${-r * 0.3} ${-r * 0.1}q${r * 0.3} ${-r * 0.35} ${r * 0.6} 0" stroke="#fff" stroke-width="${r * 0.08}" fill="none"/>
<path d="M${-r * 0.32} ${-r * 0.45}l${r * 0.16} ${r * 0.14} ${r * 0.16}-${r * 0.2} ${r * 0.16} ${r * 0.2} ${r * 0.16}-${r * 0.14}" stroke="#fff" stroke-width="${r * 0.07}" fill="none"/></g>`;
}

const drawings = {
  founders: () => can(99, ['#173523', '#3f7a4e', '#2a5a3a', '#122a1b'], `
${text(100, 56, 'Founders', 9, '#f3e2b6', italic)}
${text(100, 86, 'ALL DAY', 21, '#f6ead0', bold)}${text(100, 103, 'IPA', 14, '#f6ead0', bold)}
<path d="M50 168q25-14 50-4t50-6v70H50Z" fill="#5f9b4a"/><path d="M50 182q30-10 60-2t40-4v60H50Z" fill="#3f7a35"/>
<rect x="72" y="126" width="56" height="30" rx="7" fill="#c8362e"/><rect x="72" y="126" width="56" height="12" rx="6" fill="#f2e7cf"/>
<rect x="80" y="129" width="12" height="8" rx="2" fill="#7fb7c9"/><rect x="96" y="129" width="12" height="8" rx="2" fill="#7fb7c9"/><rect x="112" y="129" width="10" height="8" rx="2" fill="#7fb7c9"/>
<circle cx="84" cy="157" r="5" fill="#1c1c1a"/><circle cx="116" cy="157" r="5" fill="#1c1c1a"/>
${text(100, 205, 'SESSION IPA', 7, '#f6ead0', bold)}`),
  sambazon: () => can(72, ['#3d1757', '#8a3fb0', '#64278a', '#311247'], `
${text(100, 46, 'ORGANIC', 5.2, '#f2d5ff', bold)}${text(100, 58, 'ORIGINAL', 6, '#ffffff', bold)}
<path d="M70 64q30-10 60 0l-4 34q-26 10-52 0Z" fill="#5a2a7a" opacity=".6"/>
<circle cx="100" cy="88" r="15" fill="#18301f" stroke="#3aa05a" stroke-width="2.4"/>
<path d="M91 84q9-8 18 0-2 12-9 14-7-2-9-14Z" fill="#e7d9c3"/><path d="M93 86h5m4 0h5" stroke="#18301f" stroke-width="1.6"/>
<rect x="66" y="106" width="68" height="11" fill="#1d1030"/>${text(100, 114.5, 'SAMBAZON', 7.4, '#ffffff', bold)}
<rect x="76" y="126" width="48" height="10" rx="5" fill="#e06fb8"/>${text(100, 133.5, 'AÇAÍ BERRY', 5.8, '#ffffff', bold)}
${text(100, 160, 'AMAZON', 12, '#f6e7ff', bold)}${text(100, 176, 'ENERGY', 12, '#f6e7ff', bold)}
${text(100, 198, '12 FL OZ', 5, '#e9cff7', bold)}`),
  flashiv: () => bottle(pet, ['#e89aa8', '#f8d3da', '#f0b6c1', '#d9899a'], darkCap, 32, 34, `
<rect x="66" y="104" width="68" height="104" rx="4" fill="#ffffff"/>
<rect x="66" y="104" width="14" height="104" fill="#151515"/>${vertical(75, 156, 'BODYARMOR', 8, '#ffffff')}
<rect x="80" y="104" width="54" height="104" fill="${ref('fiv')}"/>
${text(107, 128, 'FLASH', 12, '#151515', bold)}${text(107, 142, 'I.V.', 12, '#151515', bold)}
${text(107, 158, 'STRAWBERRY', 5.4, '#2a2a2a', bold)}${text(107, 165, 'KIWI', 5.4, '#2a2a2a', bold)}
${text(107, 184, 'RAPID', 5.6, '#151515', bold)}${text(107, 191, 'REHYDRATION', 5.6, '#151515', bold)}`),
  celsius: () => can(72, ['#a9aea8', '#fbfcf5', '#e5e6dd', '#8e9792'], `
${text(100, 45, 'WATERMELON LEMONADE', 3.8, '#c4302b', bold)}
<path d="M114 64a20 20 0 1 0 0 30" fill="none" stroke="#1d1d1d" stroke-width="9"/><path d="M114 64l8-6" stroke="#d6312d" stroke-width="5" stroke-linecap="round"/>
${text(100, 112, 'CELSIUS', 11, '#1d1d1d', bold)}${text(120, 119, 'LIVE FIT', 3.6, '#c4302b', bold)}
${watermelon(96, 128, 0.8)}${citrusSlice(116, 136, 8, '#f2c21b', '#ffe27a')}
${text(100, 160, 'SPARKLING', 6.4, '#1d1d1d', bold)}${text(100, 168, 'WATERMELON LEMONADE', 4.1, '#c4302b', bold)}
<rect x="64" y="176" width="72" height="34" fill="#151515"/>${text(100, 189, 'ESSENTIAL ENERGY', 4.6, '#ffffff', bold)}${text(100, 199, 'ACCELERATES METABOLISM', 3.6, '#ffffff', bold)}`),
  olipopCherryVanilla: () => can(99, ['#e5a4b9', '#fce3ec', '#f6c8d6', '#d690a8'], `
${arc('OLIPOP', 150, 84, 16, '#d8283d', 44)}
${cherries(94, 108, 1.3, '#e0343f', '#c22233')}
<g transform="translate(78 98)">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-6" rx="3.4" ry="6" fill="#ffffff" transform="rotate(${a})"/>`).join('')}<circle r="2.5" fill="#f2c14a"/></g>
${text(100, 160, 'Cherry', 15, '#8f1d2c', serif)}${text(100, 177, 'Vanilla', 15, '#8f1d2c', serif)}
${text(100, 194, 'A New Kind of Soda', 6, '#a9263a', italic)}`),
  coors: () => can(99, ['#c9961a', '#ffe466', '#f6cf3a', '#b68414'], `
${text(100, 82, 'Coors', 27, '#c8202c', italic)}
<path d="M66 92h68l-5 8 5 8H66l5-8Z" fill="#c8202c"/>${text(100, 104, 'Banquet', 10, '#fff3d8', italic)}
<ellipse cx="100" cy="148" rx="26" ry="22" fill="#f5f2e8" stroke="#8a6a1e" stroke-width="1.6"/>
<path d="M78 158l12-18 8 9 9-15 15 24Z" fill="#6f8fa8"/><path d="M90 140l4 6-4-1-3 2Zm17-6 5 9-5-2-3 3Z" fill="#ffffff"/>
${text(100, 194, 'BREWED WITH PURE', 5.2, '#5a3a10', bold)}${text(100, 201, 'ROCKY MOUNTAIN WATER', 5.2, '#5a3a10', bold)}`),
  corePower: () => bottle(dairy, ['#2e1c18', '#6a4639', '#4a302a', '#231512'], ['#8d9296', '#e6e9eb', '#b9bec2', '#7c8186'], 42, 36, `
${text(100, 96, 'fairlife', 9, '#f3ebe6', bold)}
<circle cx="100" cy="126" r="22" fill="none" stroke="#f3ebe6" stroke-width="2"/>
${text(100, 124, 'CORE', 12, '#ffffff', bold)}${text(100, 137, 'POWER', 12, '#ffffff', bold)}
${text(100, 162, 'CHOCOLATE', 6.6, '#e9d3c3', bold)}
${text(100, 194, '26g', 22, '#ffffff', bold)}${text(100, 205, 'HIGH QUALITY PROTEIN', 4.8, '#e9d3c3', bold)}`),
  roar: () => bottle(pet, ['#d9541a', '#ff9a3c', '#f07020', '#c4460f'], cap('#3fb2b8', '#8fe2e6'), 32, 34, `
<rect x="66" y="98" width="68" height="114" fill="#ef6b1f"/>
${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${66 + i * 13} 212l10-40 5 0-8 40Z" fill="#ffcc2f" opacity=".85"/>`).join('')}
<rect x="66" y="104" width="68" height="9" fill="#3aa7ae"/>${text(100, 110.5, 'COMPLETE HYDRATION', 4.6, '#ffffff', bold)}
${text(100, 136, 'ROAR', 20, '#ffffff', bold)}${text(100, 149, 'Organic', 9, '#ffffff', italic)}
${text(100, 161, 'MANGO CLEMENTINE', 5.2, '#ffffff', bold)}
<rect x="66" y="166" width="68" height="7" fill="#3aa7ae"/>${text(100, 171.5, 'ANTIOXIDANTS · VITAMINS', 3.8, '#ffffff', bold)}`),
  angryOrchard: () => bottle(longneck, ['#2c1a0c', '#7a4a1e', '#55331a', '#24150a'], ['#2f6a2a', '#6fbf4a', '#4b9a3a', '#245020'], 30, 24, `
<path d="M86 42h28v24q-14 4-28 0Z" fill="#5c9a3a"/>
<path d="M70 126q30-8 60 0v70q-30 8-60 0Z" fill="#5c9a3a"/>
<path d="M100 186v-22m0 0q-10-6-14-18m14 18q12-6 16-20m-16 6q-4-12-12-16m12 10q6-10 14-12" stroke="#5a3a1c" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<circle cx="88" cy="146" r="9" fill="#2f6a2a" opacity=".55"/><circle cx="112" cy="144" r="10" fill="#2f6a2a" opacity=".55"/>
${text(100, 138, 'ANGRY', 10, '#ffffff', serif)}${text(100, 150, 'ORCHARD', 9, '#ffffff', serif)}
<rect x="74" y="178" width="52" height="11" rx="2" fill="#2f6a2a"/>${text(100, 186.5, 'GREEN APPLE', 6.2, '#ffffff', bold)}`, true),
  chobani: () => bottle(dairy, ['#121a37', '#2d3c70', '#1e2a54', '#0e1430'], ['#e88a10', '#ffc04a', '#f5a020', '#d67808'], 42, 36, `
${mango(78, 104, 0.8, -20)}${mango(122, 150, 0.7, 30)}
${text(100, 102, '30G', 19, '#ffffff', bold)}${text(100, 116, 'Protein', 10, '#ffffff', serif)}
${text(100, 128, 'Zero Added Sugar', 5.4, '#ffffff', bold)}${text(100, 138, 'Mango', 7, '#f5a020', italic)}
${text(100, 198, 'Chobani', 15, '#ffffff', serif)}`),
  nitro: () => can(99, ['#0b0b0b', '#3a3a3a', '#1f1f1f', '#080808'], `
${text(100, 46, 'UNSWEETENED · BLACK · UNSWEETENED', 4.2, '#e9e4d8', bold)}
<path d="M100 66l34 18v42l-34 18-34-18V84Z" fill="none" stroke="#c9a34a" stroke-width="2.2"/>
${siren(100, 92, 13)}
${text(100, 116, 'STARBUCKS', 5, '#c9a34a', bold)}${text(100, 132, 'NITRO', 15, '#ffffff', bold)}${text(100, 143, 'COLD BREW', 6.4, '#ffffff', bold)}
${text(100, 186, 'PREMIUM COFFEE DRINK', 5.2, '#e9e4d8', bold)}${text(100, 195, '9.6 FL OZ', 4.6, '#c9c4b8', bold)}`),
  olipopCherryCola: () => can(99, ['#b82a17', '#f26a4b', '#dc4429', '#9e2210'], `
${arc('OLIPOP', 150, 84, 16, '#fff3e6', 44)}
${cherries(96, 110, 1.4, '#7a1420', '#5c0d18')}
${text(100, 162, 'Cherry', 15, '#fff1dd', serif)}${text(100, 179, 'Cola', 15, '#fff1dd', serif)}
${text(100, 196, 'A New Kind of Soda', 6, '#ffe1cc', italic)}`),
  olipopCrispApple: () => can(99, ['#d4a012', '#fbe36a', '#f1cb34', '#c18d0e'], `
${arc('OLIPOP', 150, 84, 16, '#1f6f5c', 44)}
${apple(100, 114, 1.5, '#d8262c')}
${text(100, 162, 'crisp', 15, '#c8222a', serif)}${text(100, 179, 'apple', 15, '#c8222a', serif)}
${text(100, 196, 'A new kind of soda', 6, '#1f6f5c', italic)}`),
  olipopPeaches: () => can(99, ['#e59a7d', '#fde4d6', '#f6c3a9', '#d68a6c'], `
${arc('OLIPOP', 150, 84, 16, '#fff6ef', 44)}
${peach(100, 112, 1.3)}
${text(100, 160, 'Peaches', 14, '#9a2a26', serif)}${text(100, 176, '& Cream', 14, '#9a2a26', serif)}
${text(100, 193, 'A New Kind of Soda', 6, '#b0432f', italic)}`),
  pepsi: () => can(99, ['#0c0c10', '#3a3a44', '#1c1c24', '#08080b'], `
<circle cx="100" cy="88" r="24" fill="#1a4ba8"/><path d="M76 88a24 24 0 0 1 48 0q-24-11-48 0Z" fill="#d7192a"/>
<path d="M76 88q24-11 48 0-24 6-48 0Z" fill="#ffffff"/>
${text(100, 134, 'PEPSI', 17, '#ffffff', bold)}
${text(100, 154, 'ZERO SUGAR', 9, '#ffffff', bold)}${text(100, 166, 'WILD CHERRY & CREAM', 6.4, '#e2283a', bold)}
${cherries(98, 184, 1.1, '#c41f34', '#8e1426')}`),
  polar: () => can(99, ['#b52a52', '#f07d98', '#de4f74', '#9c2045'], `
${text(100, 50, 'REFRESHINGLY NATURAL', 5, '#ffffff', bold)}
${text(100, 94, 'POLAR', 28, '#ffffff', 'font-weight="bold" style="font-family:Arial Narrow,Arial,sans-serif"')}
${text(100, 112, 'SELTZER', 10, '#ffffff', bold)}
<rect x="50" y="120" width="100" height="12" fill="#ffffff"/>${text(100, 129.5, 'STRAWBERRY WATERMELON', 6.4, '#c32d58', bold)}
${strawberry(78, 160, 1.1)}${watermelon(112, 170, 1.1)}${strawberry(126, 150, 0.8)}
<circle cx="138" cy="196" r="9" fill="#ffffff"/><path d="M133 199q2-7 8-6 3 1 3 4l-3 3Z" fill="#c32d58"/>`),
  mtnDewBaja: () => {
    const stripes = `<path d="M50 30h100v58l-100 22Z" fill="#14233a"/>
<path d="M50 62l100-26v12L50 74Zm0 20 100-26v10L50 92Z" fill="#2fb3a3"/><path d="M50 72l100-26v6L50 78Z" fill="#f0782a"/><path d="M50 88l100-26v5L50 93Z" fill="#f4e2c0"/>`;
    return can(99, ['#e7dcc2', '#fbf4e2', '#f0e6cc', '#d9cdb0'], `
${text(88, 104, 'ZERO', 12, '#ffffff', 'font-weight="bold" stroke="#14233a" stroke-width="2.4" paint-order="stroke"')}${text(120, 104, 'SUGAR', 7, '#14233a', bold)}
${text(100, 134, 'MTN', 24, '#ee6a22', 'font-weight="bold" stroke="#14233a" stroke-width="1.2"')}${text(100, 160, 'DEW', 26, '#ee6a22', 'font-weight="bold" stroke="#14233a" stroke-width="1.2"')}
<path d="M62 168h76v18H62Z" fill="#1f8e86"/>${text(100, 181, 'Baja', 12, '#ffffff', italic)}
${text(100, 196, 'CABO CITRUS', 7.4, '#ee6a22', bold)}${text(100, 206, 'TROPICAL CITRUS PUNCH', 4.8, '#14233a', bold)}
<path d="M50 212q25-8 50 0t50 0v20H50Z" fill="#2fb3a3"/>`, stripes);
  },
  schilling: () => can(99, ['#3f2569', '#8a63c0', '#6646a0', '#331d57'], `
${text(100, 72, 'SCHILLING', 14, '#ffffff', bold)}${text(100, 86, 'HARD · CIDER', 7, '#f3e6ff', bold)}
<path d="M86 104a28 28 0 1 0 26 40 22 22 0 1 1-26-40Z" fill="#f6e3a8"/>
<ellipse cx="108" cy="138" rx="12" ry="10" fill="#ffffff"/><circle cx="116" cy="126" r="7" fill="#ffffff"/>
<path d="M114 120l-2-12m6 12 2-11" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/><circle cx="118" cy="125" r="1.2" fill="#3f2569"/>
${text(100, 176, 'MOON', 16, '#f6e3a8', bold)}${text(100, 193, 'BERRIES', 13, '#f7b6d8', bold)}
${text(100, 205, 'SEMI-SWEET & FRUITED', 4.8, '#f3e6ff', bold)}`),
  flrt: () => can(72, ['#1f7f80', '#6fd0cc', '#44b0ae', '#196a6b'], `
${text(100, 46, 'ZERO SUGAR', 4.4, '#d9f4f2', bold)}
${vertical(94, 104, 'FLRT', 22, '#3fae5a')}
<g transform="translate(112 114)">${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="-8" rx="5" ry="8" fill="#ffffff" transform="rotate(${a})"/>`).join('')}<circle r="4" fill="#f2c94a"/></g>
${text(100, 160, 'Sunset', 8.4, '#e9fffd', italic)}${text(100, 171, 'Squeeze', 8.4, '#e9fffd', italic)}
<rect x="64" y="182" width="72" height="10" fill="#3fae5a"/>${text(100, 189.5, 'VIBRANT ENERGY', 5.4, '#ffffff', bold)}`),
  poppi: () => can(99, ['#cc3018', '#ff7a52', '#ee4a2a', '#b2260f'], `
${text(120, 50, 'Shirley Temple', 6.4, '#ffe9dc', italic)}
${vertical(72, 130, 'poppi', 26, '#ffffff', 'font-weight="bold" style="font-family:Georgia,serif"')}
${cherries(112, 120, 2, '#b81d16', '#9a150f')}
<circle cx="120" cy="76" r="9" fill="#ffffff"/>${text(120, 76, '5g', 6, '#d5361f', bold)}${text(120, 82, 'Sugar', 3.6, '#d5361f', bold)}
${text(110, 196, 'Soda’s Back, but Better', 5.2, '#ffe9dc', italic)}`),
  soco: () => {
    const carton = 'M64 72 L100 44 L136 72 V226 H64Z';
    return {
      defs: `<clipPath id="__ID__carton"><path d="${carton}"/></clipPath>`,
      body: `${shadow(48)}<path d="M92 36h16v12h-16Z" fill="#e8e1d4" stroke="#9a8f7c" stroke-opacity=".5"/>
<path d="${carton}" fill="#f1ead8" stroke="#6b5a4a" stroke-opacity=".55"/>
<g clip-path="${ref('carton')}"><rect x="64" y="122" width="72" height="104" fill="#7a1f24"/>
<rect x="70" y="80" width="60" height="30" fill="#f6efdc" stroke="#2a1c14" stroke-width="1.6"/>
${text(100, 93, 'SOUTHERN', 8.4, '#1f1410', serif)}${text(100, 105, 'COMFORT', 8.4, '#1f1410', serif)}
${text(100, 133, 'VANILLA SPICE', 5.6, '#f6e7c8', bold)}${text(100, 149, 'EGGNOG', 14, '#f6e7c8', bold)}
${text(100, 160, 'Ultra-Pasteurized', 5.6, '#f2c6a0', italic)}
<path d="M86 172h28l-3 40q-11 4-22 0Z" fill="#fff6e2" stroke="#d8c9a6" stroke-width="1"/><path d="M86 176h28" stroke="#f3e6c6" stroke-width="4"/>
<path d="M108 168l10-14" stroke="#8a4a22" stroke-width="3" stroke-linecap="round"/>
<path d="M64 72h72v154H64Z" fill="${ref('shade')}" opacity=".45"/></g>`,
    };
  },
  sapporo: () => can(99, ['#a7aeb0', '#f7f8f4', '#d8dcd9', '#929a9c'], `
${text(100, 60, 'SINCE 1876', 6, '#545a5e', bold)}
<path d="M100 74l7 16 17 1-13 11 4 17-15-9-15 9 4-17-13-11 17-1Z" fill="#d6a640" stroke="#a07a24"/>
${text(100, 140, 'SAPPORO', 18, '#151515', bold)}${text(100, 154, 'PREMIUM BEER', 8, '#c8202c', bold)}
<path d="M56 176q20-6 32 4 8-12 22-6 12-10 32 0v6q-20-6-32 0-14-6-22 6-12-10-32-4Z" fill="#c8202c" opacity=".55"/>
${text(100, 206, '12 FL. OZ.', 5.6, '#545a5e', bold)}`),
  frapp: () => bottle(frappBottle, ['#4e301e', '#9c6b4b', '#73492f', '#3e2516'], ['#4a2e1e', '#8a5e40', '#6a4228', '#3a2214'], 40, 26, `
<rect x="62" y="56" width="76" height="14" fill="#efe2cc"/>${text(100, 66, 'Mocha Light', 6.6, '#4a2e1e', italic)}
<rect x="58" y="118" width="84" height="96" fill="#f6efe2"/>
${siren(100, 140, 13)}
${text(100, 172, 'frappuccino', 13, '#3e2516', italic)}${text(100, 184, 'chilled coffee drink', 5.2, '#5a3a22', bold)}
<rect x="76" y="192" width="48" height="11" fill="#5a3a22"/>${text(100, 200, 'MOCHA LIGHT', 6.2, '#f6efe2', bold)}`, true),
  spark: () => {
    const zig = `<path d="M50 30h100v203H50Z" fill="#f6f1e4"/>
<path d="M50 60l20-14 20 14 20-14 20 14 20-14v14l-20 14-20-14-20 14-20-14-20 14Z" fill="#e8337a"/>
<path d="M50 190l20-14 20 14 20-14 20 14 20-14v14l-20 14-20-14-20 14-20-14-20 14Z" fill="#2fc1d6"/>
<path d="M50 214l25-10 25 10 25-10 25 10v19H50Z" fill="#f7d838"/>`;
    return can(99, ['#d9d2bf', '#ffffff', '#efe9da', '#cbc4b0'], `
${text(100, 112, 'mtn', 22, '#1f6e3a', 'font-weight="bold" font-style="italic"')}${text(100, 140, 'dew', 28, '#1f6e3a', 'font-weight="bold" font-style="italic"')}
<path d="M64 150h72l-6 18H58Z" fill="#c2185b"/>${text(97, 164, 'SPARK', 13, '#ffffff', 'font-weight="bold" font-style="italic"')}
${text(100, 182, 'RASPBERRY LEMONADE', 6, '#7a1040', bold)}`, zig);
  },
  lipton: () => bottle(pet, ['#a8961c', '#f1e47a', '#d6c544', '#988818'], ['#e9e9e6', '#ffffff', '#f2f2ef', '#dcdcd8'], 32, 34, `
<rect x="66" y="104" width="68" height="62" fill="#5aa62e"/><path d="M66 150q34-10 68 0v16H66Z" fill="#f2d32a"/>
<circle cx="82" cy="122" r="13" fill="#f6d12a" stroke="#d8261c" stroke-width="2"/>${text(82, 125, 'Lipton', 6.4, '#d8261c', bold)}
${text(113, 118, 'DIET', 9, '#ffffff', bold)}${text(113, 130, 'GREEN TEA', 6.4, '#ffffff', bold)}${text(113, 141, 'CITRUS', 7.4, '#fbe680', bold)}
${citrusSlice(116, 158, 7, '#f2c21b', '#ffe68a')}`),
  gina: () => can(72, ['#183f98', '#4f8ff0', '#2c66d0', '#12347e'], `
${text(100, 76, 'Gina', 24, '#ffffff', 'font-weight="bold" stroke="#d8261c" stroke-width=".8"')}
<rect x="64" y="86" width="72" height="13" fill="#ffd23a"/>${text(100, 96, 'MANGO NECTAR', 7.4, '#d8261c', bold)}
${mango(88, 146, 1.2, -15)}${mango(96, 172, 1.1, 10)}
<path d="M112 136h18l-3 34q-6 3-12 0Z" fill="#ffffff" opacity=".6"/><path d="M113 146h16l-2 23q-6 3-12 0Z" fill="#f6b21f"/>
${text(100, 208, 'NET CONTENTS 240mL', 4.2, '#ffffff', bold)}`),
  fairlife: () => bottle(dairy, ['#e7848d', '#fcd0d4', '#f3a9b0', '#d46f79'], ['#f0a0a8', '#ffd8dc', '#f7bcc2', '#e48e97'], 42, 36, `
${text(100, 96, 'fairlife', 11, '#ffffff', bold)}
<ellipse cx="100" cy="124" rx="15" ry="13" fill="#ffffff"/><ellipse cx="95" cy="120" rx="6" ry="7" fill="#1f1f1f"/><circle cx="94" cy="121" r="2" fill="#ffffff"/><circle cx="106" cy="121" r="2" fill="#1f1f1f"/>
<path d="M85 114l-8-5m38 5 8-5" stroke="#1f1f1f" stroke-width="3" stroke-linecap="round"/><ellipse cx="100" cy="131" rx="9" ry="5" fill="#f6b8bf"/>
${text(100, 156, '50% MORE PROTEIN', 5, '#9a2a34', bold)}
<path d="M64 174q36-8 72 0v36q-36 10-72 0Z" fill="#d42a3a"/>
${strawberry(86, 180, 0.7)}${strawberry(116, 182, 0.6)}${text(100, 200, 'STRAWBERRY', 6.6, '#ffffff', bold)}`),
  schweppes: () => bottle(pet, ['#6f9e22', '#d8f07a', '#a6cd44', '#5f8a1a'], cap('#2f7a22', '#6fbf4a'), 32, 34, `
<rect x="66" y="102" width="68" height="64" fill="#f6f4e8"/>
<path d="M92 112q8-8 16 0m-8-6v8" stroke="#3f8a3a" stroke-width="1.6" fill="none"/>
${text(100, 132, 'Schweppes', 12, '#c8202c', italic)}
<rect x="74" y="138" width="52" height="9" fill="#c8202c"/>${text(100, 145, 'ZERO SUGAR', 6, '#ffffff', bold)}
${text(100, 158, 'GINGER ALE', 7.6, '#3f8a3a', bold)}`),
  fresca: () => can(72, ['#2f86c4', '#a8dbf7', '#68b8e8', '#2a78b2'], `
<path d="M64 140h72v93H64Z" fill="#f7fbff"/>
${text(100, 56, 'EST. 1966', 4.6, '#ffffff', bold)}
${text(100, 88, 'FRESCA', 15, '#ffffff', 'font-weight="bold" style="font-family:Arial Narrow,Arial,sans-serif"')}
<rect x="64" y="96" width="72" height="13" fill="#f6c51f"/>${text(100, 106, 'PREBIOTIC', 8, '#1a4c8a', bold)}
${text(100, 120, 'GRAPEFRUIT CITRUS', 4.8, '#ffffff', bold)}
<circle cx="78" cy="152" r="9" fill="#1a3c7a"/>${text(78, 155, '6g', 7, '#ffffff', bold)}
${citrusSlice(108, 166, 17, '#f6c51f', '#f2665a')}`),
  hiyo: () => can(72, ['#c22a2a', '#f26a4a', '#e0402f', '#a82222'], `
<rect x="64" y="30" width="72" height="203" fill="${ref('hiyo')}"/>
${text(100, 78, 'hiyo', 18, '#ffffff', bold)}
${text(100, 178, 'ORGANIC', 4.6, '#7a3a2a', bold)}${text(100, 188, 'strawberry', 7.4, '#7a2a22', 'style="font-family:Georgia,serif"')}
${text(100, 197, 'guava', 7.4, '#7a2a22', 'style="font-family:Georgia,serif"')}${text(100, 207, 'SOCIAL TONIC', 4.6, '#7a3a2a', bold)}`),
  wet: () => can(72, ['#7fb11c', '#d6f05a', '#a9d43a', '#6c9a14'], `
<path d="M64 150h72v83H64Z" fill="#ffffff"/>
${vertical(112, 120, 'hydration', 15, '#ffffff')}${vertical(84, 192, 'wet', 18, '#151515')}
<g transform="translate(80 104)"><ellipse rx="9" ry="13" fill="#f6c330"/><path d="M-6-8l12 16m0-16-12 16" stroke="#d99a1a" stroke-width="1"/><path d="M-4-14l4-10 4 10" fill="#4f8f3a"/></g>
${peach(80, 136, 0.6)}${vertical(124, 196, 'peach pineapple', 5, '#4f6a14')}`),
  traderJoes: () => bottle(squareShoulder, ['#33480f', '#7d9a2c', '#57741c', '#2a3c0c'], cap('#2f8a3a', '#6fcf5a'), 36, 30, `
<rect x="64" y="100" width="72" height="104" fill="#c9df52"/>
<rect x="64" y="100" width="72" height="12" fill="#c8202c"/>${text(100, 109, 'TRADER JOE’S', 6.4, '#ffffff', bold)}
${text(100, 128, 'VERY', 12, '#2a4a1a', bold)}${text(100, 142, 'GREEN', 12, '#2a4a1a', bold)}
${text(100, 155, '100% JUICE', 6.6, '#2a4a1a', bold)}${text(100, 164, 'SMOOTHIE', 6.6, '#2a4a1a', bold)}
<path d="M70 178h60M70 184h60M70 190h40" stroke="#3f5a22" stroke-width="1.2" opacity=".6"/>`),
  samAdams: () => can(99, ['#2c0a0c', '#7a2a2c', '#541a1d', '#220709'], `
${text(100, 70, 'SAMUEL', 14, '#f3e2c4', serif)}${text(100, 86, 'ADAMS', 14, '#f3e2c4', serif)}
${text(100, 118, 'CHERRY', 13, '#e2283a', bold)}${text(100, 136, 'Chocolate', 13, '#f3e2c4', italic)}
${text(100, 150, 'STOUT', 7, '#f3e2c4', bold)}
${cherries(98, 172, 1.3, '#c41f34', '#8e1426')}
${text(100, 210, 'WINTER BREAK', 5.4, '#d8b98a', bold)}`),
  turia: () => bottle(longneck, ['#2c1608', '#7a3e1a', '#55290f', '#231105'], ['#1f1f1f', '#8a7a50', '#4a3e22', '#151515'], 30, 24, `
<path d="M86 42h28v22q-14 4-28 0Z" fill="#1f1f1f"/>${text(100, 56, 'TURIA', 6.4, '#e9d9a8', bold)}
<ellipse cx="100" cy="158" rx="30" ry="34" fill="#f3ecdc" stroke="#c8a44a" stroke-width="1.4"/>
<path d="M88 140v-14h4v4h4v-4h8v4h4v-4h4v14Z" fill="#c8a44a"/><rect x="96" y="132" width="8" height="8" fill="#f3ecdc"/>
${text(100, 160, 'TURIA', 13, '#1f1f1f', serif)}${text(100, 173, 'Märzen', 9, '#c8202c', italic)}
${text(100, 184, 'VALENCIA 1935', 4.8, '#5a4a2a', bold)}`, true),
  uludag: () => bottle(straightBottle, ['#c95f08', '#ffb347', '#f5901f', '#b55406'], ['#c8202c', '#ff6a5a', '#e23a3a', '#a8181f'], 26, 20, `
<ellipse cx="100" cy="144" rx="27" ry="21" fill="#d8202c" stroke="#ffffff" stroke-width="1.6"/>
<path d="M82 146l10-12 6 6 8-11 12 17Z" fill="#ffffff"/>
${text(100, 160, 'ULUDAĞ', 9, '#ffffff', bold)}${text(100, 124, 'LEGENDARY', 4.6, '#ffe9c8', bold)}
${text(100, 182, 'GAZOZ', 7, '#ffffff', bold)}`, true),
  einstok: () => can(99, ['#d4d1c6', '#fbfaf4', '#ebe9e1', '#c3c0b4'], `
${text(100, 54, 'ALE BREWED WITH CORIANDER & ORANGE PEEL', 3.8, '#2a3a5a', bold)}
<path d="M84 76q16-14 32 0l2 18q-4 18-18 22-14-4-18-22Z" fill="#2a3a5a"/>
<path d="M84 80q-10-4-12-14 8 2 14 8m30 6q10-4 12-14-8 2-14 8" fill="#2a3a5a"/>
<path d="M90 96q10 6 20 0v10q-10 8-20 0Z" fill="#fbfaf4" opacity=".85"/><path d="M93 88h5m4 0h5" stroke="#fbfaf4" stroke-width="2"/>
${text(100, 140, 'EINSTÖK', 15, '#2a3a5a', bold)}${text(100, 151, 'Ö L G E R Ð', 5.6, '#2a3a5a', bold)}
${text(100, 172, 'WHITE ALE', 12, '#2a3a5a', bold)}
<path d="M88 190l24 14m0-14-24 14" stroke="#7a8a5a" stroke-width="2.4" stroke-linecap="round"/>`),
};

/** Extra defs some drawings fill with. */
const extraDefs = {
  flashiv: gradient('fiv', ['#bfe36a', '#f4f7e6', '#f3a6bd'], true),
  hiyo: gradient('hiyo', ['#d8282a', '#f2683a', '#f8b07a', '#fbecd8', '#fbecd8'], true),
};

const kroger = (upc) => `https://www.kroger.com/product/images/large/front/${upc}`;

// slug: new for a live-only Bev, the catalog slug for a seeded one.
const products = [
  { key: 'founders', slug: 'founders-all-day-ipa', title: 'Founders All Day IPA', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/founders-brewing-all-day-ipa-craft-beer-cans/0064286090024', imageUrl: kroger('0064286090024'), observations: 'Deep green can, cream ALL DAY IPA lettering over a red and cream camper in green hills, Session IPA footer.' },
  { key: 'sambazon', slug: 'sambazon-amazon-energy-acai-berry', title: 'Sambazon Amazon Energy Açaí Berry', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://www.kroger.com/p/sambazon-amazon-energy-original-acai-berry-energy-drink/0081841100070', imageUrl: kroger('0081841100070'), observations: 'Purple slim can, Organic and Original at the top, masked emblem in a green ring, SAMBAZON band, pink Açaí Berry pill and AMAZON ENERGY.' },
  { key: 'flashiv', slug: 'bodyarmor-flash-iv-strawberry-kiwi', title: 'BODYARMOR Flash I.V. Strawberry Kiwi', packageChoice: 'US 20 fl oz bottle', pageUrl: 'https://www.kroger.com/p/p/0081011383058', imageUrl: kroger('0081011383058'), observations: 'Clear bottle of pink drink, black cap, white wrap with a black vertical BODYARMOR band and a green-to-pink panel lettered FLASH I.V.' },
  { key: 'celsius', slug: 'celsius-sparkling-watermelon-lemonade', title: 'Celsius Sparkling Watermelon Lemonade', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://www.kroger.com/p/p/0088939200156', imageUrl: kroger('0088939200156'), observations: 'Silver slim can, black C with a red flick, CELSIUS, watermelon slice and lemon, red Watermelon Lemonade and a black claims footer.' },
  { key: 'olipopCherryVanilla', slug: 'olipop-cherry-vanilla', title: 'Olipop Cherry Vanilla', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.ralphs.com/p/olipop-cherry-vanilla-prebiotic-soda-can-refrigerated/0086000322330', imageUrl: kroger('0086000322330'), observations: 'Pale pink can, red OLIPOP arc, red cherries with a white flower and dark red Cherry Vanilla serif lettering.' },
  { key: 'coors', slug: 'coors-banquet', title: 'Coors Banquet', packageChoice: 'US 12 fl oz can, the standard yellow Banquet can', pageUrl: 'https://www.marianos.com/p/coors-banquet-beer/0007199017020', imageUrl: kroger('0007199017020'), observations: 'Gold Coors script and red Banquet banner. The page shows the 150th-anniversary bottle; the drawing follows the standard yellow can with the mountain oval.' },
  { key: 'corePower', slug: 'core-power-chocolate-26g', title: 'Core Power Chocolate 26g Protein Shake', packageChoice: 'US 14 fl oz bottle', pageUrl: 'https://www.kroger.com/p/core-power-protein-chocolate-26g-bottle-14-fl-oz/0081162002195', imageUrl: kroger('0081162002195'), observations: 'Dark chocolate-brown bottle, silver cap, fairlife wordmark, CORE POWER in a ring, Chocolate and a large 26g.' },
  { key: 'roar', slug: 'roar-organic-mango-clementine', title: 'Roar Organic Mango Clementine', packageChoice: 'US 18 fl oz bottle', pageUrl: 'https://www.kroger.com/p/roar-organic-mango-clementine-flavored-water-bottle/0085194900433', imageUrl: kroger('0085194900433'), observations: 'Orange bottle with yellow sunburst stripes, teal cap and teal Complete Hydration band, white ROAR and Organic script.' },
  { key: 'angryOrchard', slug: 'angry-orchard-green-apple', title: 'Angry Orchard Green Apple', packageChoice: 'US 12 fl oz brown glass bottle', pageUrl: 'https://www.kroger.com/p/angry-orchard-green-apple-hard-cider-beer/0008769200149', imageUrl: kroger('0008769200149'), observations: 'Brown longneck, green cap and neck label, green body label with the gnarled tree, white ANGRY ORCHARD and a Green Apple panel.' },
  { key: 'chobani', slug: 'chobani-30g-protein-mango', title: 'Chobani 30g Protein Drink Mango', packageChoice: 'US 14 fl oz bottle', pageUrl: 'https://www.kroger.com/p/chobani-30g-protein-lowfat-greek-yogurt-drink-mango-14-fl-oz/0081829001565', imageUrl: kroger('0081829001565'), observations: 'Navy bottle, orange cap, white 30G Protein and Zero Added Sugar, mango illustrations and a white Chobani wordmark.' },
  { key: 'nitro', slug: 'starbucks-nitro-cold-brew-black', title: 'Starbucks Nitro Cold Brew Black Unsweetened', packageChoice: 'US 9.6 fl oz can', pageUrl: 'https://www.kroger.com/p/starbucks-premium-unsweetened-black-nitro-cold-brew-iced-coffee-can/0001200019286', imageUrl: kroger('0001200019286'), observations: 'Black can, gold hexagon outline around the green siren, white NITRO COLD BREW, Unsweetened Black band at the top.' },
  { key: 'olipopCherryCola', slug: 'olipop-cherry-cola', title: 'Olipop Cherry Cola', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/olipop-cherry-cola-soda-can/0085002770226', imageUrl: kroger('0085002770226'), observations: 'Red-orange can, cream OLIPOP arc, dark cherries and cream Cherry Cola serif lettering.' },
  { key: 'olipopCrispApple', slug: 'olipop-crisp-apple', title: 'Olipop Crisp Apple', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/olipop-crisp-apple-prebiotic-soda-can/0085002770219', imageUrl: kroger('0085002770219'), observations: 'Yellow can, teal-green OLIPOP arc, red apple and red crisp apple lettering.' },
  { key: 'olipopPeaches', slug: 'olipop-peaches-and-cream', title: 'Olipop Peaches & Cream', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/olipop-peaches-cream-prebiotic-soda-can-refrigerated/0085002770257', imageUrl: kroger('0085002770257'), observations: 'Peach-cream can, pale OLIPOP arc, a peach and dark red Peaches & Cream lettering.' },
  { key: 'pepsi', slug: 'pepsi-zero-sugar-wild-cherry-cream', title: 'Pepsi Zero Sugar Wild Cherry & Cream', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/pepsi-zero-sugar-wild-cherry-cream-soda-cans/0001200024058', imageUrl: kroger('0001200024058'), observations: 'Black can, red white and blue Pepsi globe with PEPSI across it, Zero Sugar and red Wild Cherry & Cream with cherries.' },
  { key: 'polar', slug: 'polar-strawberry-watermelon-seltzer', title: 'Polar Strawberry Watermelon Seltzer', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/polar-strawberry-watermelon-seltzer/0007153730389', imageUrl: kroger('0007153730389'), observations: 'Pink can, tall white POLAR and SELTZER, white Strawberry Watermelon band, strawberries and watermelon wedges, polar bear badge.' },
  { key: 'mtnDewBaja', slug: 'mountain-dew-zero-sugar-baja-cabo-citrus', title: 'Mountain Dew Zero Sugar Baja Cabo Citrus', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/mountain-dew-baja-cabo-citrus-zero-sugar-tropical-punch-soda-cans/0001200025065', imageUrl: kroger('0001200025065'), observations: 'Retro can with navy, teal, orange and cream stripes, ZERO SUGAR, orange MTN DEW letters, Baja on teal and Cabo Citrus.' },
  { key: 'schilling', slug: 'schilling-moon-berries', title: 'Schilling Moon Berries', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/schilling-moon-berries-blackberry-blueberry-craft-cider/0085679300472', imageUrl: kroger('0085679300472'), observations: 'Purple can, white SCHILLING HARD CIDER, cream crescent moon with a white rabbit, Moon Berries lettering.' },
  { key: 'flrt', slug: 'flrt-sunset-squeeze', title: 'FLRT Sunset Squeeze', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://www.kroger.com/p/flrt-zero-sugar-sunset-squeeze-energy-drink-can/0081515402741', imageUrl: kroger('0081515402741'), observations: 'Teal slim can, green FLRT set vertically, a white flower, Sunset Squeeze and a green Vibrant Energy band.' },
  { key: 'poppi', slug: 'poppi-shirley-temple', title: 'Poppi Shirley Temple', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.qfc.com/p/poppi-shirley-temple-prebiotic-soda-can/0081006371247', imageUrl: kroger('0081006371247'), observations: 'Red-orange can, white poppi set vertically, large tonal cherries, a white 5g Sugar badge and Shirley Temple at the top.' },
  { key: 'soco', slug: 'southern-comfort-vanilla-spice-eggnog', title: 'Southern Comfort Vanilla Spice Eggnog', packageChoice: 'US 1 qt gable-top carton', pageUrl: 'https://www.kroger.com/p/southern-comfort-vanilla-spice-flavored-egg-nog/0085225100002', imageUrl: kroger('0085225100002'), observations: 'Gable-top carton, cream upper panel with the boxed SOUTHERN COMFORT mark, maroon lower panel with Vanilla Spice EGGNOG and a glass with a cinnamon stick.' },
  { key: 'sapporo', slug: 'sapporo-premium-beer', title: 'Sapporo Premium Beer', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/sapporo-premium-beer-cans/0008797503350', imageUrl: kroger('0008797503350'), observations: 'Silver can, gold star, black SAPPORO and red Premium Beer, Since 1876.' },
  { key: 'frapp', slug: 'starbucks-frappuccino-mocha-light', title: 'Starbucks Frappuccino Mocha Light', packageChoice: 'US 9.5 fl oz glass bottle', pageUrl: 'https://www.kroger.com/p/starbucks-frappuccino-mocha-light-iced-coffee-drink/0001200010950', imageUrl: kroger('0001200010950'), observations: 'Glass bottle of light mocha, brown cap, cream neck band reading Mocha Light, cream wrap with the green siren and Frappuccino script.' },
  { key: 'spark', slug: 'mountain-dew-spark', title: 'Mountain Dew Spark', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.kroger.com/p/mountain-dew-spark-soda/0001200021172', imageUrl: kroger('0001200021172'), observations: 'Bright pop-art can with pink, teal and yellow zigzags, green mtn dew lettering and a raspberry SPARK panel.' },
  { key: 'lipton', slug: 'lipton-diet-green-tea', title: 'Lipton Diet Green Tea Citrus', packageChoice: 'US 20 fl oz bottle', pageUrl: 'https://www.kroger.com/p/lipton-diet-iced-green-tea-with-citrus-bottle/0001200001278', imageUrl: kroger('0001200001278'), observations: 'Clear bottle of pale yellow-green tea, white cap, green and yellow label with the red and yellow Lipton badge, DIET Green Tea Citrus and a lemon slice.' },
  { key: 'gina', slug: 'gina-mango-nectar', title: 'Gina Mango Nectar', packageChoice: '240 mL tall slim can', pageUrl: 'https://www.food4less.com/p/gina-mango-nectar/0003374800012', imageUrl: kroger('0003374800012'), observations: 'Blue tall can, white Gina with red outline, yellow Mango Nectar band, two mangoes and a glass of nectar.' },
  { key: 'fairlife', slug: 'fairlife-strawberry-2-percent-milk', title: 'fairlife Strawberry 2% Milk', packageChoice: 'US 14 fl oz bottle', pageUrl: 'https://www.shoprite.com/sm/pickup/rsid/260/product/fairlife-yup-very-strawberry-2-reduced-fat-ultrafiltered-milk-14-fl-oz-id-00811620020404', imageUrl: kroger('0081162002040'), observations: 'Pink bottle and cap, white fairlife wordmark, black and white cow face, 50% more protein and a red Strawberry band with berries.' },
  { key: 'schweppes', slug: 'schweppes-zero-sugar-ginger-ale', title: 'Schweppes Zero Sugar Ginger Ale', packageChoice: '20 fl oz green PET bottle', pageUrl: 'https://www.kingsoopers.com/p/schweppes-zero-sugar-ginger-ale-mini-cans/0007800002965', imageUrl: kroger('0007800002965'), observations: 'Zero Sugar Ginger Ale branding: red Schweppes script, red ZERO SUGAR band, green GINGER ALE. The page shows mini cans; the drawing follows the 20 fl oz green bottle with a cream label.' },
  { key: 'fresca', slug: 'fresca-prebiotic-grapefruit-citrus', title: 'Fresca Prebiotic Grapefruit Citrus', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://www.coca-cola.com/us/en/brands/fresca-sparkling-soda/prebiotic', imageUrl: 'https://www.coca-cola.com/content/dam/onexp/us/en/offerings/prebiotic-soda/fresca-plp-prod-prebiotic-desktop.jpg', observations: 'Sky blue upper can with white FRESCA, yellow PREBIOTIC band, white lower half with a grapefruit slice and a navy 6g fiber badge.' },
  { key: 'hiyo', slug: 'hiyo-strawberry-guava', title: 'Hiyo Strawberry Guava Social Tonic', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://thrivemarket.com/p/hiyo-organic-social-tonic-strawberry-guava', imageUrl: 'https://img.thrivemarket.com/store/full/h/i/hiyo-organic-social-tonic-strawberry-guava-860005332311-front-of-pack_3.jpg?w=256&jpg_quality=80', observations: 'Slim can fading from red through orange to cream, white hiyo wordmark, organic strawberry guava social tonic in small serif type.' },
  { key: 'wet', slug: 'wet-hydration-peach-pineapple', title: 'Wet Hydration Peach Pineapple', packageChoice: 'US 12 fl oz slim can', pageUrl: 'https://www.vitaminshoppe.com/p/wellness-water-peach-pineapple-12-drink-s/wet-16795', imageUrl: 'https://s7d2.scene7.com/is/image/VitaminShoppe/2708576_set', observations: 'Lime-green slim can with a white base, white hydration and black wet set vertically, pineapple and peach slices.' },
  { key: 'traderJoes', slug: 'trader-joes-very-green-smoothie', title: 'Trader Joe’s Very Green 100% Juice Smoothie', packageChoice: '16 fl oz square-shouldered bottle', pageUrl: 'https://world.openfoodfacts.org/product/00161954', imageUrl: 'https://images.openfoodfacts.org/images/products/000/000/016/1954/front_en.39.full.jpg', observations: 'Dark green smoothie, green cap, red TRADER JOE’S strip over a yellow-green label reading VERY GREEN 100% Juice Smoothie.' },
  { key: 'samAdams', slug: 'samuel-adams-cherry-chocolate-stout', title: 'Samuel Adams Cherry Chocolate Stout', packageChoice: 'US 12 fl oz can', pageUrl: 'https://www.tastingtable.com/2294885/samuel-adams-cherry-chocolate-stout-review/', imageUrl: 'https://www.tastingtable.com/img/gallery/review-samuel-adams-new-holiday-stout-gives-both-beer-and-chocolate-lovers-a-reason-to-celebrate/intro-1792704293.jpg', observations: 'Dark maroon can, cream SAMUEL ADAMS serif, red CHERRY and cream Chocolate script, Stout.' },
  { key: 'turia', slug: 'turia-marzen', title: 'Turia Märzen', packageChoice: 'Brown glass bottle', pageUrl: 'https://thedieline.com/turia-marzen-html-2/', imageUrl: 'https://thedieline.com/wp-content/uploads/2018/10/9d0309b9-b76d-43ee-af30-ea67bc7deb25_08_29_13_turiamarzen_1.jpg', observations: 'Brown bottle, black neck foil, cream oval label with a gold castle, black TURIA, red Märzen script and Valencia 1935.' },
  { key: 'uludag', slug: 'uludag-gazoz-orange', title: 'Uludağ Gazoz Orange', packageChoice: '250 mL glass bottle', pageUrl: 'https://world.openfoodfacts.org/product/4262505160023', imageUrl: 'https://images.openfoodfacts.org/images/products/426/250/516/0023/front_de.25.400.jpg', observations: 'Clear glass bottle of orange soda, red crown cap, red oval label with a white mountain and ULUDAĞ. The reference shows the can; the drawing follows the 250 mL bottle.' },
  { key: 'einstok', slug: 'einstok-icelandic-white-ale', title: 'Einstök Icelandic White Ale', packageChoice: '330 mL can', pageUrl: 'https://world.openfoodfacts.org/product/0856222006234', imageUrl: 'https://images.openfoodfacts.org/images/products/085/622/200/6234/front_en.9.400.jpg', observations: 'White can, navy Viking head, EINSTÖK ÖLGERÐ and WHITE ALE in navy, crossed wheat. The reference shows the bottle; the drawing follows the can.' },
];

export const records = products.map(({ key, slug, title, packageChoice, pageUrl, imageUrl, observations }) => {
  const { body, defs } = drawings[key]();
  return {
    slug,
    family: 'packaged-user-drinks',
    packageChoice,
    references: [{ pageUrl, imageUrl, observations, inspectedAt: '2026-12-23', visuallyInspected: true }],
    uncertainty: 'Representative package. Brand lettering and decorative details are simplified for tile-size recognition.',
    status: 'needs-review',
    svg: wrap(slug, title, body, defs + (extraDefs[key] ?? '')),
  };
});
