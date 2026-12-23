import { ref, shadow, text, wrap } from '../style.mjs';

const slug = 'pepsi-max';
const can = 'M53 36H147Q147 48 153 56V217Q152 229 100 231Q48 229 47 217V56Q53 48 53 36Z';
const defs = `<linearGradient id="__ID__black">
  <stop stop-color="#100e11"/><stop offset=".23" stop-color="#575057"/>
  <stop offset=".45" stop-color="#29252b"/><stop offset=".83" stop-color="#100f13"/><stop offset="1" stop-color="#030305"/>
</linearGradient>
<clipPath id="__ID__globe"><circle cx="126" cy="102" r="20"/></clipPath>`;

const body = `${shadow(56)}
<ellipse cx="100" cy="218" rx="49" ry="14" fill="${ref('metal')}"/>
<path d="${can}" fill="${ref('black')}" stroke="#211b20" stroke-width=".8"/>
<path d="M47 215q53 11 106 0v4q-4 11-53 11t-53-11Z" fill="${ref('metal')}"/>
<ellipse cx="100" cy="35" rx="48" ry="7.5" fill="${ref('metal')}" stroke="#969b9c" stroke-width="1.2"/>
<ellipse cx="100" cy="34" rx="43" ry="5.3" fill="#c7c7c4" stroke="#efefea" stroke-width="1.2"/>
<path d="M93 33q-8-4-17 .2 6 4 16 3Z" fill="#90908e"/>
<ellipse cx="101" cy="34" rx="9" ry="2.4" fill="none" stroke="#eee" stroke-width="1.15"/>
<path d="M56 49q42 7 87 0" fill="none" stroke="#a69ba2" stroke-opacity=".2" stroke-width="1.7"/>
<path d="M126 75l5 4 7-4 2 7 8-1-2 7 5 4-3 8 4 7-7 6 1 8-8-2-4 7-8-5-8 4-6-7-8 1 3-9-8-6 5-7-2-8 8-2 1-7 7 3Z" fill="#0d4c80"/>
<g clip-path="${ref('globe')}">
  <circle cx="126" cy="102" r="20" fill="#064d81"/>
  <path d="M105 84h42v6q-12 24-43 25Z" fill="#d40029"/>
  <path d="M104 114q30-9 40-30l4 9q-3 19-43 25Z" fill="#fff"/>
</g>
<circle cx="126" cy="102" r="20" fill="none" stroke="#f4eee9" stroke-width="2"/>
<g transform="translate(101 188) rotate(-90)">
  <path d="M0 4 9-28 20-28 27-11 37-28 49-28 49 4H38l.3-16L32 2H22l-6-16L12 4Z
    M48 4 59-28h13L84 4H72l-2.5-7H58.5L57 4ZM61-11h6.5l-3-10Z
    M77-28h13l6 9 7-9h13l-13 15 14 17h-14L96-6l-7 10H77l13-17Z"
    fill="#e52937" fill-rule="evenodd" stroke="#f7eeee" stroke-width="1.9" stroke-linejoin="round"/>
</g>
${text(65, 165, 'pepsi', 12, '#eee9ed', 'transform="rotate(-90 65 165)"')}
${text(117, 152, 'maximum taste', 7, '#eee9ed', 'transform="rotate(-90 117 152)"')}
${text(126, 167, 'no sugar', 7, '#eee9ed', 'transform="rotate(-90 126 167)"')}`;

export const records = [{
  slug,
  family: 'pepsi-max-can',
  packageChoice: 'UK 330 mL standard can from the vertical red MAX packaging generation.',
  references: [{
    pageUrl: 'https://www.officestationery.co.uk/product/pepsi-max-soft-drink-can-330ml-ref-203387-pack-of-24-815403/',
    imageUrl: 'https://cdn.officestationery.co.uk/products/815403-809004-500/pepsi-max-soft-drink-can-330ml-ref-203387-pack-24-815403.jpg',
    inspectedAt: '2026-11-19',
    visuallyInspected: true,
    observations: 'Gloss black standard can, silver rims, vertical red outlined MAX, small white Pepsi and no-sugar text, and a globe over a blue burst.',
  }],
  uncertainty: 'The catalog does not specify a market or packaging generation. This uses a documented UK Pepsi MAX design.',
  status: 'needs-review',
  svg: wrap(slug, 'Pepsi Max', body, defs),
}];
