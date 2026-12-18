import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// A dependency-free build: the result also opens directly from the filesystem.
const root = path.dirname(fileURLToPath(import.meta.url));
const design = path.resolve(root, '../..');
const assetFiles = {
  pairPhoto: ['assets/two-drinks.jpg', 'image/jpeg'],
  sodaPhoto: ['assets/soda.jpg', 'image/jpeg'],
  teaPhoto: ['assets/matcha-on-the-go.jpg', 'image/jpeg'],
  bottlePhoto: ['assets/mineral-water.jpg', 'image/jpeg'],
  colaCan: ['assets/cola-can.svg', 'image/svg+xml'],
  topoPhoto: ['assets/topo-chico.jpg', 'image/jpeg'],
  orangePhoto: ['assets/iced-orange.jpg', 'image/jpeg'],
  coffeePhoto: ['assets/iced-coffee.jpg', 'image/jpeg'],
  matchaPhoto: ['assets/matcha.jpg', 'image/jpeg'],
  coffee: [path.join(design, 'beverage-icons/style-reference/coffee.svg'), 'image/svg+xml'],
  matcha: [path.join(design, 'beverage-icons/style-reference/matcha.svg'), 'image/svg+xml'],
  topoLime: [path.join(design, 'beverage-icons/svg/topo-chico-twist-lime.svg'), 'image/svg+xml'],
  topo: [path.join(design, 'beverage-icons/svg/topo-chico-original.svg'), 'image/svg+xml'],
  diet: [path.join(design, 'beverage-icons/svg/diet-coke.svg'), 'image/svg+xml'],
  poppi: [path.join(design, 'beverage-icons/svg/poppi-strawberry-lemon.svg'), 'image/svg+xml'],
  orange: [path.join(design, 'beverage-icons/svg/tropicana-orange-juice-original.svg'), 'image/svg+xml'],
  horchata: [path.join(design, 'beverage-icons/svg/horchata-traditional.svg'), 'image/svg+xml'],
  coldBrew: [path.join(design, 'beverage-icons/svg/stok-cold-brew-black.svg'), 'image/svg+xml'],
  margarita: [path.join(design, 'beverage-icons/svg/generic-margarita.svg'), 'image/svg+xml'],
  guinness: [path.join(design, 'beverage-icons/svg/guinness-draught.svg'), 'image/svg+xml'],
  martini: [path.join(design, 'beverage-icons/svg/generic-espresso-martini.svg'), 'image/svg+xml'],
  sprite: [path.join(design, 'beverage-icons/svg/sprite.svg'), 'image/svg+xml'],
};
const assets = {};
for (const [key, [file, mime]] of Object.entries(assetFiles)) {
  assets[key] = `data:${mime};base64,${(await readFile(path.resolve(root, file))).toString('base64')}`;
}
let fonts = '';
for (const license of ['Inter-OFL.txt', 'DM-Sans-OFL.txt']) {
  fonts += `/* ${license}\n${(await readFile(path.join(root, 'assets', license), 'utf8')).replaceAll('*/', '* /')}\n*/\n`;
}
for (const [family, file, weight] of [
  ['Inter', 'inter-latin.woff2', '400 800'],
  ['DM Sans', 'dm-sans-latin.woff2', '400 700'],
]) {
  const data = (await readFile(path.join(root, 'assets', file))).toString('base64');
  fonts += `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format('woff2')}\n`;
}
const studies = ['common', 'loop', 'detour', 'crush', 'echo', 'pulse', 'flash', 'rounds', 'quest'].map(id => 'apps/' + id);
const mixes = ['shared', 'games', 'maps', 'cards', 'photos', 'gather', 'themes'].map(id => 'apps/fusions/' + id);
const readSource = file => readFile(path.join(root, 'src', file), 'utf8');
const css = (await Promise.all(['styles', 'studies', 'fusion', 'ballot', 'latest', 'everyday', ...studies, ...mixes]
  .map(name => readSource(name + '.css')))).join('\n');
const sources = await Promise.all(['apps/fusions/catalog', 'data', 'screens', 'studies', 'fusion', 'latest', 'everyday', ...studies, ...mixes, 'ballot', 'app']
  .map(name => readSource(name + '.js')));
const script = `(() => {\n'use strict';\nconst assets = ${JSON.stringify(assets)};\n${sources.join('\n')}\n})();`;
const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="theme-color" content="#f5f4f0">
  <meta name="description" content="Explore 60 Bevi designs, including Gather’s photo feed, drink shelves and personal rankings. Standalone prototypes with sample drinks and fictional activity.">
  <title>Bevi — 60 UI directions</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='18' fill='%232d4535'/%3E%3Ctext x='21' y='46' fill='%23fff' font-family='sans-serif' font-weight='700' font-size='44'%3Eb%3C/text%3E%3C/svg%3E">
  <style>${fonts}\n${css}</style>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to content</a>
  <div id="root"></div>
  <div id="toast" role="status" aria-live="polite"></div>
  <noscript><main class="no-script"><h1>Bevi UI explorations</h1><p>Enable JavaScript to explore the 60 interactive prototypes. Static previews are also available in this branch’s README.</p></main></noscript>
  <script>${script.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>\n`;
await writeFile(path.join(root, 'index.html'), html);
console.log(`Built index.html (${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB); all images, fonts, styles and scripts embedded.`);
