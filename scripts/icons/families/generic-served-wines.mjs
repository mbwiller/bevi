// Four unbranded wine servings. Keep shared primitives frozen: material/stem/foot
// finish follows the approved house-Cabernet recipe in redraw-served.mjs.
// Vessel proportions and liquid colors are based on the inspected sources below.
import { wrap, shadow, ref } from '../style.mjs';

const evidence = (pageUrl,imageUrl,observations) => ({pageUrl,imageUrl,inspectedAt:'2026-12-09',visuallyInspected:true,observations});
const gradient = (id,stops,attrs='') => `<linearGradient id="__ID__${id}" ${attrs}>${stops.map(([offset,color,opacity])=>`<stop offset="${offset}" stop-color="${color}"${opacity===undefined?'':` stop-opacity="${opacity}"`}/>`).join('')}</linearGradient>`;
function wineGlass({slug,title,bowl,rim,rimY,bottom,fillY,fillWidth,colors,topColor,sparkling=false}) {
  const definitions = `<clipPath id="__ID__bowl"><path d="${bowl}"/></clipPath>`
    + gradient('wine',[[0,colors[0]],[.2,colors[1]],[.45,colors[2]],[.78,colors[1]],[1,colors[0]]])
    + gradient('depth',[[0,'#fff',.04],[.4,'#fff',0],[1,colors[3],.28]],'x1="0" y1="0" x2="0" y2="1"')
    + gradient('stem',[[0,'#9fb3a7'],[.35,'#ffffff'],[.7,'#dbe6df'],[1,'#93a99c']])
    + gradient('foot',[[0,'#c6d4cc',.8],[.4,'#fbfffb',.95],[1,'#a9bcb1',.8]]);
  const bubbles = sparkling ? [[96,135,1.1],[103,126,1.3],[97,117,.85],[104,107,1.4],[96,96,1.2],[102,85,.8],[107,74,1.1],[91,66,1.25],[103,57,.9],[94,50,.8],[109,96,.8],[90,110,.7]].map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fffee9" fill-opacity=".65" stroke="#bdc282" stroke-opacity=".55" stroke-width=".4"/>`).join('') : '';
  const body = `${shadow(sparkling?34:41)}
<ellipse cx="100" cy="230" rx="${sparkling?28:34}" ry="5.5" fill="${ref('foot')}" stroke="#8ea398" stroke-opacity=".8" stroke-width="1"/>
<ellipse cx="100" cy="228.8" rx="${sparkling?23:28}" ry="3.3" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width=".9"/>
<path d="M97.7 ${bottom}h4.6l-.4 ${226-bottom}q4 1.5 4.4 2.4H93.7q.4-.9 4.4-2.4Z" fill="${ref('stem')}" stroke="#8ea398" stroke-opacity=".8" stroke-width=".8"/>
<path d="M99 ${bottom+5}V222" stroke="#fff" stroke-opacity=".8" stroke-width=".9"/>
<path d="${bowl}" fill="${ref('glass')}" stroke="#8ea398" stroke-opacity=".85" stroke-width="1.2"/>
<g clip-path="${ref('bowl')}">
<path d="M40 ${fillY}H160V${bottom+2}H40Z" fill="${ref('wine')}" fill-opacity=".85"/>
<path d="M40 ${fillY}H160V${bottom+2}H40Z" fill="${ref('depth')}"/>
<ellipse cx="100" cy="${fillY}" rx="${fillWidth}" ry="${sparkling?4:6}" fill="${topColor}" fill-opacity=".8" stroke="${colors[0]}" stroke-opacity=".66" stroke-width="1"/>
<path d="M${100-fillWidth+3} ${fillY-.5}q${fillWidth-3}-${sparkling?6:9} ${2*fillWidth-6} 0" fill="none" stroke="#fffde0" stroke-opacity=".65" stroke-width="1"/>
${bubbles}
<path d="M${100-rim+3.8} ${rimY+10}C${100-rim-1} ${fillY-12} ${100-fillWidth+3.5} ${fillY+16} ${sparkling?88:77} ${bottom-16}" fill="none" stroke="#fff" stroke-opacity=".72" stroke-width="${sparkling?2:2.8}" stroke-linecap="round"/>
<path d="M${100+rim-3} ${rimY+12}C${100+rim+2} ${fillY-8} ${100+fillWidth-3} ${fillY+12} ${sparkling?112:123} ${bottom-17}" fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1.4" stroke-linecap="round"/>
<path d="M${sparkling?87:75} ${bottom-14}q${sparkling?13:25} 17 ${sparkling?26:50} 0" fill="none" stroke="#fffbe1" stroke-opacity=".52" stroke-width="1.4"/>
</g>
<path d="${bowl}" fill="none" stroke="#91a79b" stroke-opacity=".48" stroke-width=".7"/>
<ellipse cx="100" cy="${rimY}" rx="${rim}" ry="${sparkling?4.6:5.8}" fill="none" stroke="#f6fbf6" stroke-width="1.8"/>
<ellipse cx="100" cy="${rimY}" rx="${rim+.4}" ry="${sparkling?5:6.2}" fill="none" stroke="#8ea398" stroke-opacity=".75" stroke-width=".8"/>`;
  return wrap(slug,title,body,definitions);
}
const choices = [
  {
    slug:'generic-house-white-chardonnay',title:'House White Chardonnay',
    bowl:'M70 25C67 40 55 61 54 83C53 108 68 129 94 138Q100 140 106 138C132 129 147 108 146 83C145 61 133 40 130 25Z',
    rim:30,rimY:25,bottom:139,fillY:91,fillWidth:45,
    colors:['#c4b05c','#e5d28a','#f4e7b7','#a68e47'],topColor:'#f0df9a',
    packageChoice:'Unbranded Chardonnay in a rounded, gently tapered white-wine glass with a modest pale-gold pour. No bottle or label.',
    references:[evidence('https://www.riedel.com/en-us/riedel-vinum-viognier-chardonnay/741600805','https://cdn.riedel.com/media/c1/e1/e4/1768466901/741600805_thumbnail.b89d5fcd.png?ts=1768466901','Manufacturer Chardonnay/Viognier glass photograph: narrowed rim, rounded bowl, long slender stem and round foot; a low pale straw-gold pour. Promotional lettering and grouped glasses are omitted.')],
    uncertainty:'Generic house Chardonnay has no region, vintage, oak level or exact glass specified. This is a representative white-wine serve based on Chardonnay glassware, not a branded wine or an asserted vintage. Highlights and pale gold are made slightly stronger to remain visible at 40 px.'
  },
  {
    slug:'generic-pinot-grigio',title:'Pinot Grigio',
    bowl:'M72 26C69 45 63 66 60 88C59 105 72 120 95 131Q100 133 105 131C128 120 141 105 140 88C137 66 131 45 128 26Z',
    rim:28,rimY:26,bottom:132,fillY:92,fillWidth:39,
    colors:['#c2c18a','#e6e3af','#f5efd0','#9ca36a'],topColor:'#e9e6b9',
    packageChoice:'Unbranded Pinot Grigio in a medium tulip-shaped stemmed glass, pale straw wine below the widest point of the bowl.',
    references:[evidence('https://www.santamargheritawines.com/pinotgrigio','https://static.wixstatic.com/media/ae740a_b4908e08d94a475f94e28b392ef41bbc~mv2.jpg','Winery serving photograph: pale straw-yellow wine, medium tulip glass with a narrower rim and angled lower bowl, slender stem and flat circular foot. The photographed bottle and meal are excluded.')],
    uncertainty:'A representative dry pale Pinot Grigio serving; the generic catalog is not assigned the source winery, vintage or origin. Wine hue varies with light and producer. Glass highlights are simplified for small tiles.'
  },
  {
    slug:'generic-rose',title:'Rosé',
    bowl:'M71 25C68 43 59 65 58 86C57 109 71 125 95 135Q100 137 105 135C129 125 143 109 142 86C141 65 132 43 129 25Z',
    rim:29,rimY:25,bottom:136,fillY:93,fillWidth:41,
    colors:['#d18d79','#e8b4a2','#f5cfba','#ad6b58'],topColor:'#edc3b0',
    packageChoice:'Unbranded still rosé in a clear tulip-shaped wine glass with a pale salmon-pink pour.',
    references:[evidence('https://www.santamargheritawines.com/rose','https://static.wixstatic.com/media/ae740a_4e010f3dd45e400fb98000338a8618ed~mv2.jpg','Winery patio photograph shows slender stemmed tulip glasses beside a bottle of pale salmon-peach still rosé. The bottle supplies the hue reference; the glasses supply the serving shape. Table, pastries and branding are omitted.')],
    uncertainty:'Representative pale still rosé; the catalog names no region, grapes or vintage. Source glasses show little liquid, so the modest pour height is adapted from the approved house-wine treatment. Pink is strengthened slightly for recognition at 40 px, without implying sparkling rosé.'
  },
  {
    slug:'generic-prosecco',title:'Prosecco',
    bowl:'M79 24C77 48 75 77 76 106C77 131 86 148 97 151H103C114 148 123 131 124 106C125 77 123 48 121 24Z',
    rim:21,rimY:24,bottom:152,fillY:49,fillWidth:22,
    colors:['#bec78d','#e1e5b5','#f2f2d0','#a2ad72'],topColor:'#edf0c8',sparkling:true,
    packageChoice:'Unbranded Prosecco in a narrow stemmed flute with pale straw wine and fine rising bubbles.',
    references:[evidence('https://www.lamarcaprosecco.com/prosecco.html','https://social-ejg-dm.s3.us-east-1.amazonaws.com/lamarca/LAM-Redesign/CarouselImgs/FruitCheeseBoardProsecco.png','Winery serving photograph: narrow straight-sided champagne flute, rounded lower bowl, very thin stem and small circular base; the wine is pale straw. Bottle, food and place setting are excluded.')],
    uncertainty:'Representative Prosecco flute serving, not a specific producer or appellation. The reference pour is lower; the illustration uses a normal fuller pour and a few stylized fine bubbles to identify sparkling wine at small sizes. No bubbles are depicted for the other three wines.'
  },
];
export const records = choices.map(choice=>({
  slug:choice.slug,
  family:'generic-served-wine-glass',
  packageChoice:choice.packageChoice,
  references:choice.references,
  uncertainty:choice.uncertainty+' Final human aesthetic approval and native-device review pending.',
  status:'needs-review',
  svg:wineGlass(choice),
}));
