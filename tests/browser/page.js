// A page that fails its test when a script breaks, a file is missing or anything is fetched from somewhere else
import { test as base, expect } from 'playwright/test';

export const test = base.extend({
  allowed: [[], { option: true }],        // faults a test expects, as patterns
  page: async ({ page, allowed, baseURL }, use) => {
    const faults = [], note = text => { if (!allowed.some(pattern => pattern.test(text))) faults.push(text); };
    page.on('pageerror', error => note(`broke: ${error.message}`));
    page.on('console', message => { if (message.type() === 'error') note(`said: ${message.text()}`); });
    page.on('response', response => { if (response.status() >= 400) note(`${response.status()}: ${response.url()}`); });
    page.on('request', request => { const { url } = { url: request.url() }; if (!url.startsWith(baseURL) && !/^(data|blob|about):/.test(url)) note(`left the site: ${url}`); });
    await use(page);
    expect(faults).toEqual([]);
  },
});
export { expect };

// Everything is drawn, including what follows the first screenful
export async function ready(page) {
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('.setup-page').count()) {
    await expect(page.locator('#watch svg')).toBeVisible();
    await settled(page);
  } else await expect(page.locator('main .watch:not(:has(svg))')).toHaveCount(0);
}

// The settings follow a tap a moment later. The QR code is the last of them.
export async function settled(page) {
  // Not waitForFunction: it takes an async function's promise for a yes and never waits
  await expect.poll(() => page.evaluate(async () => {
    const [{ codeOf, readCode }, { qrcode }] = await Promise.all(['setup', 'qrcode'].map(name => import(new URL(`/assets/js/${name}.js`, location.href))));
    const code = document.querySelector('#code').textContent;
    if (codeOf(readCode(code).setup) !== code) throw new Error(`The code changes when it's opened: ${code}`);
    const qr = qrcode(0, 'L');
    qr.addData(`${document.body.dataset.address}#c=${code}`);
    qr.make();
    const box = document.createElement('div');
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
    return document.querySelector('#qr').innerHTML === box.innerHTML;
  }), { message: 'the settings and the QR code catch up', intervals: [20, 40, 80, 160] }).toBe(true);
}

export const setupOn = page => page.evaluate(async () => {
  const { readCode } = await import(new URL('/assets/js/setup.js', location.href));
  return readCode(document.querySelector('#code').textContent).setup;
});

// Nothing makes the page wider than the screen, and no button or heading is cut off
export const spills = page => page.evaluate(() => {
  const wide = document.documentElement.clientWidth, found = [];
  if (document.documentElement.scrollWidth > wide) found.push(`the page is ${document.documentElement.scrollWidth} wide on ${wide}`);
  for (const e of document.querySelectorAll('h1,h2,h3,p,li,a,button,label,select,input,summary,figcaption')) {
    if (!e.checkVisibility()) continue;
    const r = e.getBoundingClientRect(), scrolls = e.closest('.scroller,.screen-tabs,.shelf,.layout-gallery,.field-tabs,.tools,[inert],.skip,.quick-code code');
    if (!scrolls && r.width && (r.left < -1 || r.right > wide + 1)) found.push(`${e.tagName} "${e.textContent.trim().slice(0, 30)}" goes from ${Math.round(r.left)} to ${Math.round(r.right)} of ${wide}`);
    if (['BUTTON', 'A'].includes(e.tagName) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis') found.push(`${e.tagName} "${e.textContent.trim().slice(0, 30)}" is cut off`);
  }
  return found.slice(0, 8);
});

// A new size, once the page has been drawn at it. Safari's engine can take a while to get round to that.
export async function resize(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.evaluate(wanted => new Promise(done => { const look = () => (innerWidth === wanted ? requestAnimationFrame(() => requestAnimationFrame(done)) : requestAnimationFrame(look)); look(); }), width);
}
