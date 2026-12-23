// Makes the site's icons and sharing picture: jekyll build && node scripts/pictures.js ../runner-pro/design/icon.svg
// The tab icons get a bright tile, since Safari puts a white plate behind one it finds too dark. Their corners are clear.
// The touch icon has square corners, because iOS rounds it. Everything else shows the app's own icon.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serve } from '../tests/serve.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const SITE = join(import.meta.dirname, '..'), app = await readFile(process.argv[2], 'utf8');
const swap = (svg, pairs) => pairs.reduce((all, [from, to]) => { if (!all.includes(from)) throw new Error(`The icon has no ${from}`); return all.replaceAll(from, to); }, svg);
const bright = swap(app, [
  ['#1d2836', '#6cc4ff'], ['#0d1219', '#2f8cff'], ['#06101c', '#1768f0'],
  ['#d2fbff', '#ffffff'], ['#4ac6ff', '#ffffff'], ['#1a6dff', '#e2f3ff'], ['flood-opacity="0.55"', 'flood-opacity="0.18"'], ['stroke="#5ab8ff"', 'stroke="#ffffff"'],
]);

const browser = await chromium.launch(), page = await browser.newPage();
async function draw(svg, size, rounded = true) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}img{display:block;width:${size}px;height:${size}px;border-radius:${rounded ? 22 : 0}%}</style><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`);
  await page.locator('img').evaluate(img => img.decode());
  return page.screenshot({ omitBackground: true });
}
const save = (path, bytes) => writeFile(join(SITE, path), bytes);

for (const size of [96, 512]) await save(`assets/img/icon-${size}.png`, await draw(app, size));
await save('assets/img/favicon-192.png', await draw(bright, 192));
await save('apple-touch-icon.png', await draw(app, 180, false));

// An .ico is a list of sizes followed by a PNG for each
const sizes = [16, 32, 48], pictures = [];
for (const size of sizes) pictures.push(await draw(bright, size));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let from = head.length;
pictures.forEach((picture, i) => {
  const at = 6 + 16 * i;
  head.set([sizes[i], sizes[i], 0, 0, 1, 0, 32, 0], at);
  head.writeUInt32LE(picture.length, at + 8);
  head.writeUInt32LE(from, at + 12);
  from += picture.length;
});
await save('favicon.ico', Buffer.concat([head, ...pictures]));

// The sharing picture is the top of the home page without its buttons
const site = await serve();
await page.setViewportSize({ width: 1200, height: 630 });
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.goto(site.address);
await page.addStyleTag({ content: '.site-header{background:none!important;border:0!important;backdrop-filter:none!important}.site-header .nav,.site-header .menu-toggle,.hero .cta-row,.hero .facts{display:none!important}.wrap{padding-left:56px!important;padding-right:56px!important}.hero{padding:0!important;height:562px;box-sizing:border-box}.hero-visual{height:520px;margin-top:0}' });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
await save('assets/img/og.jpg', await page.screenshot({ type: 'jpeg', quality: 88 }));
await browser.close();
site.close();
