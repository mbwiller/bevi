import { text, wrap } from '../style.mjs';
import { can } from './production-packages.mjs';

const bold = 'font-weight="bold"';
const serif = 'style="font-family:Georgia,serif" font-weight="bold"';
const coastal = can(96,['#18191e','#383a40','#24272e','#15171d'],`
<path d="M51 30h98v22H51Z" fill="#d5d8d8"/>
<path d="M51 49q49 5 98 0v8q-49 5-98 0Zm0 163q49 7 98 0v11H51Z" fill="#b43b40"/>
<path d="M51 123l98-40v48l-98 41Z" fill="#947451"/>
<path d="M51 128l98-40v38l-98 41Z" fill="#f8ead0"/>
<path d="M51 132l98-40m-98 71 98-40" stroke="#af8b62" stroke-width=".9"/>
<path d="M91 82q9-9 18 0v8q-3 8-9 11-6-3-9-11Z" fill="none" stroke="#aa895d" stroke-width="1.15"/>
<path d="m96 85 2 2h4l2-2-1 6-3 2-3-2Z" fill="#b2956b"/>
<g transform="rotate(-23 100 128)">
${text(100,115,'Aslan',8.5,'#a62c37',serif+' font-style="italic"')}
${text(100,132,'COASTAL PILS',13,'#6a5038',serif)}
${text(100,143,'GERMAN-STYLE PILSNER',4.9,'#a62c37',bold+' letter-spacing=".7"')}
</g>
${text(100,188,'4.8% ALC. BY VOL.',5.4,'#dbc39d',bold)}
${text(100,198,'12 FL OZ',5,'#dbc39d',bold)}`);

const petals = Array.from({length:8}, (_,i) => `<ellipse cx="0" cy="-5" rx="1.6" ry="4" transform="rotate(${45*i})"/>`).join('');
const flowers = [[61,93,1],[62,128,.83],[65,157,.66],[137,144,1],[137,168,.85],[133,190,.71]];
const leaves = Array.from({length:10}, (_,i) => `<path d="M0 ${i*4}q-7-2-8-8 6 1 8 8m0 0q7-2 8-8-6 1-8 8"/>`).join('');
const reel = can(84,['#cbc6a8','#fcf7dc','#ebe5c4','#bcb592'],`
<path d="M56 30h88v24H56Z" fill="#d4d6cb"/>
<path d="M56 50q44-7 88 0v15q-44-6-88 0Zm0 142q44 12 88 0v32H56Z" fill="#32392a"/>
<g fill="#456043" transform="translate(131 80) rotate(-15)">${leaves}</g>
<g fill="#42573b" transform="translate(66 153) rotate(19)">${leaves}</g>
${flowers.map(([x,y,size]) => `<g transform="translate(${x} ${y}) scale(${size})" fill="#74688a" stroke="#4c465d" stroke-width=".4">${petals}<circle r="2.4" fill="#d4aa51"/></g>`).join('')}
<circle cx="100" cy="94" r="24" fill="#ede8cd" stroke="#292d25" stroke-width="1.9"/>
<circle cx="100" cy="94" r="18.5" fill="none" stroke="#292d25" stroke-width=".7" stroke-dasharray="1 1"/>
${text(100,85,'RIVER MILE',6.3,'#272d23',bold)}
<path d="M87 100q3-6 6 0t6 0 6 0 6 0m-21 3q3-6 6 0t6 0 6 0" fill="none" stroke="#3a4132" stroke-width="1"/>
${text(100,96,'38',11,'#303627',serif)}
${text(100,110,'BREWING CO.',4,'#272d23',bold)}
${text(100,179,'1',65,'#23261e',serif)}
${text(100,209,'REEL LOGGER',10,'#f8f0d3',bold)}
${text(100,220,'PILSNER-STYLE LAGER',4.9,'#e9ddbf',bold)}`);

const beers = [
  {
    slug:'aslan-coastal-pils',
    title:'Aslan Coastal Pils',
    packageChoice:'US 12 fl oz Aslan Coastal Pils German-style pilsner in the black, cream and red can.',
    pageUrl:'https://www.aslanbrewing.com/beers/coastal-pils',
    imageUrl:'https://static1.squarespace.com/static/65f1f587468b29084f89121a/t/6696f23fbbd10e72b8d2aded/1721168447296/Copy_of_coastalpils.jpg?format=750w',
    observations:'The brewery photo shows the black can with gold top, diagonal cream and gold sash, red borders and a small shield.',
    uncertainty:'The submission gives no brewery. Aslan is supported by the exact product name and the brewery’s Washington listing.',
    art:coastal,
  },
  {
    slug:'river-mile-reel-logger',
    title:'River Mile 38 Reel Logger',
    packageChoice:'US 16 fl oz River Mile 38 Reel Logger Pilsner-Style Lager can.',
    pageUrl:'https://untappd.com/Rivermile/photos',
    imageUrl:'https://assets.untappd.com/photos/2025_11_21/ff96b8ad852878c29299c366f53c4278_c_1529765391_raw.jpg',
    observations:'The public product photo shows an ivory tall can with a black numeral 1, the River Mile 38 round seal, purple flowers and dark green label bands.',
    uncertainty:'The submission spells the brand River Mike. The brewery lists the exact product at https://www.rivermile38.com/beers. The small seal and botanical label art are simplified.',
    art:reel,
  },
];

export const records = beers.map(({ title, pageUrl, imageUrl, observations, art, ...record }) => ({
  ...record,
  family:'beer-standard-can',
  status:'needs-review',
  references:[{ pageUrl, imageUrl, observations, inspectedAt:'2026-11-28', visuallyInspected:true }],
  svg:wrap(record.slug,title,art.body,art.defs),
}));
