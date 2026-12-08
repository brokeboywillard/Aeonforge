import { copyFileSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
if (!html.includes('cdn.jsdelivr.net/npm/pixi.js')) {
  console.error('Built index.html is missing the PixiJS CDN script.');
  process.exit(1);
}
if (html.includes('TODO') || html.includes('placeholder')) {
  console.error('Built index.html contains a stub marker.');
  process.exit(1);
}
writeFileSync(new URL('../index.html', import.meta.url), html);
if (!existsSync(new URL('../.nojekyll', import.meta.url))) {
  writeFileSync(new URL('../.nojekyll', import.meta.url), '');
}
console.log(`Published root index.html (${html.length} bytes)`);
