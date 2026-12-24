// The site when something isn't as it should be: no storage, no clipboard, slow or missing files, no scripts, odd links
import { createRequire } from 'node:module';
import { expect, ready, settled, setupOn, test } from './page.js';

const codeOn = page => page.locator('#code').textContent();

test('storage that is blocked, broken or from something else does no harm', async ({ page }) => {
  await page.goto('setup/');
  await ready(page);
  const fresh = await codeOn(page);
  for (const saved of ['', '{', 'null', '[]', '7', '{"code":"RP"}', '{"code":5,"watch":{}}', JSON.stringify({ code: fresh, template: 'gone', group: 'gone', run: 'gone', watch: 'gone' })]) {
    await page.evaluate(value => { localStorage.setItem('runner-pro-setup', value); localStorage.setItem('runner-pro-pixels-per-mm', value); }, saved);
    await page.reload();
    await ready(page);
    expect(await codeOn(page), saved).toBe(fresh);
  }
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }); });
  await page.reload();
  await ready(page);
  await page.locator('#layout [data-v=TWO]').click();
  expect((await setupOn(page)).screens[0].layout).toBe('TWO');
});

test('odd addresses start the designer as usual', async ({ page }) => {
  await page.goto('setup/');
  await ready(page);
  const fresh = await codeOn(page);
  for (const odd of ['#nothing', '#layout-none', '#%E0%A4%A', '#constructor', '#layout-constructor', '#__proto__', '#c=', '#c=RPnotacode', '#RP', '?utm_source=garmin', '#"><img src=x onerror=alert(1)>']) {
    await page.goto('about:blank');
    await page.goto(`setup/${odd}`);
    await ready(page);
    expect(await codeOn(page), odd).toBe(fresh);
  }
});

test('a second link in the same tab opens too', async ({ page }) => {
  await page.goto('setup/#long-dark');
  await ready(page);
  const first = await codeOn(page);
  await page.evaluate(() => { location.hash = '#intervals-track'; });
  await expect.poll(() => codeOn(page)).not.toBe(first);
  await page.locator('#undo').click();
  expect(await codeOn(page)).toBe(first);
});

test('a refused copy selects the code instead', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); });
  await page.goto('setup/');
  await ready(page);
  await page.locator('#copy').click();
  await expect(page.locator('#say')).toContainText('Couldn’t copy');
  expect(await page.evaluate(() => getSelection().toString().trim())).toBe(await codeOn(page));
});

test('the QR code can be scanned and holds the link', async ({ page }) => {
  await page.goto('setup/#long-everything');
  await ready(page);
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') });
  const found = await page.evaluate(async () => {
    const svg = document.querySelector('#qr svg').cloneNode(true), image = new Image(), size = 600;
    svg.setAttribute('width', size); svg.setAttribute('height', size); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, size, size); pen.drawImage(image, 0, 0, size, size);
    return window.jsQR(pen.getImageData(0, 0, size, size).data, size, size)?.data;
  });
  expect(found).toBe(`https://runner-pro.wwarby.com/setup/#c=${await codeOn(page)}`);
});

test.describe('missing files', () => {
  test.use({ allowed: [/ERR_|Failed to load|NetworkError|downloadable font|Load failed|due to access control/i] });

  test('works without its fonts and pictures', async ({ page }) => {
    await page.route(/\.(woff2|webp|png|ico)$/, route => route.abort());
    for (const path of ['./', 'setup/']) { await page.goto(path); await ready(page); }
    await page.locator('#watch [data-place="2"]').click();
    await expect(page.locator('#picker')).toBeVisible();
  });

  test('works with fonts that take their time', async ({ page }) => {
    let release;
    const held = new Promise(done => { release = done; });
    await page.route(/roboto.*\.woff2$/, async route => { await held; await route.continue(); });
    await page.goto('setup/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#watch svg')).toBeVisible();
    await page.locator('#watch [data-place="2"]').click();
    release();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#picker')).toBeVisible();
    await page.locator('#picker [data-do=done]').click();
    await settled(page);
  });
});

test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('every word can be read and the designer says what it needs', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('h1')).toBeVisible();
    for (const e of await page.locator('.section-head h2, .card h3, .show-card h3').all()) await expect(e).toHaveCSS('opacity', '1');
    await page.goto('help/');
    await expect(page.locator('.steps li').first()).toBeVisible();
    await page.goto('setup/');
    for (const width of [390, 1280]) { await page.setViewportSize({ width, height: 800 }); await expect(page.locator('noscript p')).toBeVisible(); }
  });
});

test('coming back with the back button keeps the setup', async ({ page }) => {
  await page.goto('setup/#hills-everything');
  await ready(page);
  const code = await codeOn(page);
  await page.locator('.site-header .brand').click();
  await expect(page.locator('#hero')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#watch svg')).toBeVisible();
  expect(await codeOn(page)).toBe(code);
});

test('two tabs do not disturb each other', async ({ page, context }) => {
  await page.goto('setup/#everyday-simple');
  await ready(page);
  const code = await codeOn(page), other = await context.newPage();
  await other.goto('setup/#form-power').catch(() => {});
  await other.goto('setup/#hills-everything');
  await other.locator('#watch svg').waitFor();
  expect(await codeOn(page)).toBe(code);
  await other.close();
});

test('colours the browser forces, and more contrast, leave everything visible', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', contrast: 'more' });
  await page.goto('setup/');
  await ready(page);
  await expect(page.locator('#watch svg')).toBeVisible();
  await expect(page.locator('#copy')).toBeVisible();
});
