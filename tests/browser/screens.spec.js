// Every page at every width people have, from the smallest phone to a very wide screen, and turned on its side
import { expect, ready, spills, test } from './page.js';

const SIZES = [[320, 568], [360, 740], [390, 844], [430, 932], [540, 720], [600, 960], [760, 1000], [768, 1024], [820, 1180], [899, 900], [900, 900], [1024, 768], [1180, 820], [1239, 800], [1240, 800], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160], [568, 320], [844, 390], [932, 430]];

for (const [name, path] of [['home', './'], ['setup', 'setup/'], ['help', 'help/'], ['missing', '404.html']]) {
  test(`${name} fits every size of screen`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    if (name === 'home' || name === 'setup') await ready(page);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(60);
      expect.soft(await spills(page), `${width} by ${height}`).toEqual([]);
    }
  });
}

test('the watch, its settings and the code can all be reached at every size', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('setup/');
  await ready(page);
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    await expect(page.locator('#watch svg')).toBeVisible();      // it may be being drawn again for the new size
    const size = `${width} by ${height}`;
    let face;      // measured again if it's being drawn afresh for the new size just then
    await expect.poll(async () => (face = await page.locator('#watch svg').boundingBox())?.width ?? 0, size).toBeGreaterThan(100);
    expect.soft(Math.abs(face.width - face.height), size).toBeLessThan(2);
    await page.locator('#watch [data-place="1"]').click();
    const list = page.locator('#picker-body');
    await expect(list, size).toBeInViewport();
    expect.soft((await list.boundingBox()).height, `${size}: room for the list`).toBeGreaterThan(90);
    await page.locator('#picker-tabs [data-v=style]').click();
    expect.soft(await spills(page), `${size}, picking`).toEqual([]);
    await page.locator('#picker [data-do=done]').click();
    await expect(page.locator('#picker'), size).toBeHidden();
    await page.locator('#copy').scrollIntoViewIfNeeded();
    await expect(page.locator('#copy'), size).toBeInViewport();
  }
});

test('the pinned watch and code leave room for the settings on small phones', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('setup/');
  await ready(page);
  for (const [width, height, room] of [[320, 568, 170], [375, 667, 220], [390, 664, 220], [390, 844, 280]]) {
    await page.setViewportSize({ width, height });
    await page.locator('#ring').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const [watch, code] = await Promise.all(['.preview', '.quick-code'].map(id => page.locator(id).boundingBox()));
    expect.soft(code.y - watch.y - watch.height, `${width} by ${height}`).toBeGreaterThan(room);
    const button = page.locator('#look [data-do="look.lines"]').first();
    await button.evaluate(e => { document.activeElement.blur(); e.focus(); });
    const at = await button.boundingBox();
    expect.soft(at.y, `${width} by ${height}: focus behind the watch`).toBeGreaterThanOrEqual(watch.y + watch.height);
    expect.soft(at.y + at.height, `${width} by ${height}: focus behind the code`).toBeLessThanOrEqual(code.y);
  }
});

test('turning a phone with the list open keeps the watch and the list in view', async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto('setup/');
  await ready(page);
  await page.locator('#watch [data-place="1"]').click();
  for (const [width, height] of [[932, 430], [430, 932], [844, 390], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('#picker-body'), `${width} by ${height}`).toBeInViewport({ ratio: 0.3 });
    await expect(page.locator('#watch [data-place="1"]'), `${width} by ${height}`).toBeInViewport({ ratio: 0.75 });
    const [watch, list] = await Promise.all(['#watch', '#picker'].map(id => page.locator(id).boundingBox()));
    expect(watch.x + watch.width <= list.x + 1 || watch.y + watch.height <= list.y + 1, `${width} by ${height}: the list covers the watch`).toBe(true);
  }
});

test('things to tap are big enough for a thumb', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['./', 'setup/', 'help/']) {
    await page.goto(path);
    if (path !== 'help/') await ready(page);
    const small = await page.evaluate(() => [...document.querySelectorAll('button,select,summary,input:not([type=range]),nav a')].filter(e => e.checkVisibility() && !e.closest('[inert]'))
      .map(e => [e, (e.closest('label') ?? e).getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 24 || r.width < 24)).map(([e, r]) => `${e.tagName} ${e.textContent.slice(0, 20)} ${Math.round(r.width)} by ${Math.round(r.height)}`));
    expect.soft(small, path).toEqual([]);
  }
});

test('large text still fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['./', 'setup/', 'help/']) {
    await page.goto(path);
    await page.addStyleTag({ content: 'html{font-size:150%!important}' });
    if (path !== 'help/') await ready(page);
    expect.soft(await spills(page), path).toEqual([]);
  }
});
