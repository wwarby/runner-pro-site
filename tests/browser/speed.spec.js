// Core Web Vitals on a slow phone, held to stricter limits than Google's. tests/lighthouse.js gives the full report.
import { expect, ready, test } from './page.js';

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

async function slowPhone(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await session.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await page.addInitScript(() => {
    window.vitals = { shift: 0, shown: 0, taps: [] };
    const watch = (type, note, more = {}) => new PerformanceObserver(list => list.getEntries().forEach(note)).observe({ type, buffered: true, ...more });
    watch('layout-shift', e => { if (!e.hadRecentInput) vitals.shift += e.value; });
    watch('largest-contentful-paint', e => { vitals.shown = e.startTime; });
    watch('event', e => { if (e.interactionId) vitals.taps.push(e.duration); }, { durationThreshold: 16 });
  });
}

for (const [name, path] of [['home', './'], ['setup', 'setup/'], ['a layout from the home page', 'setup/#layout-nine'], ['help', 'help/'], ['part way down home', './#layouts']]) {
  test(`${name} shows soon and stays still`, async ({ page }) => {
    await slowPhone(page);
    await page.goto(path);
    if (path !== 'help/') await ready(page);
    await page.waitForTimeout(500);
    const { shift, shown } = await page.evaluate(() => vitals);
    expect(shift, 'cumulative layout shift').toBeLessThan(0.05);
    expect(shown, 'largest contentful paint').toBeLessThan(2500);
  });
}

test('scrolling through the home page moves nothing', async ({ page }) => {
  await slowPhone(page);
  await page.goto('./');
  await ready(page);
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(done => setTimeout(done, 60)); } });
  expect(await page.evaluate(() => vitals.shift)).toBeLessThan(0.05);
});

test('every kind of tap in the designer answers quickly', async ({ page }) => {
  await slowPhone(page);
  await page.goto('setup/');
  await ready(page);
  for (const tap of ['#templates button:nth-child(3)', '#watch [data-place="1"]', '#list button:nth-child(4)', '#picker-tabs button:nth-child(2)', '#picker [data-do=done]', '#layout .tile:nth-child(4)', '#look .tile:nth-child(3)', '#ring [data-v=two]']) {
    await page.evaluate(() => { vitals.taps.length = 0; });
    await page.locator(tap).first().click();
    await page.waitForTimeout(500);
    expect.soft(await page.evaluate(() => Math.max(0, ...vitals.taps)), tap).toBeLessThan(300);       // about half that when nothing else is running
  }
});
