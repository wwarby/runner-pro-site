// Finding a language, keeping it, and the pages in it. German stands for the languages like it, Japanese for the ones
// without the site's own font, Hebrew for right to left. That every word is there is languages.test.js's job.
import { expect, ready, setupOn, spills, test } from './page.js';

const menuOf = async page => {
  if (!await page.locator('.lang--nav').isVisible()) await page.locator('.menu-toggle').click();
  return page.locator('.lang:visible select');
};
const lang = page => page.locator('html').getAttribute('lang');

test.describe('with a browser in German', () => {
  test.use({ locale: 'de-DE' });
  test('a first visit opens in German, and a setup in the link comes along', async ({ page }) => {
    await page.goto('setup/#layout-nine');
    await expect(page).toHaveURL(/\/de\/setup\/$/);
    await ready(page);
    expect((await setupOn(page)).screens[0].layout).toBe('NINE');
    await expect(page.locator('h1')).toHaveText('Bildschirme gestalten');
  });
  test('English chosen from the menu is kept', async ({ page }) => {
    await page.goto('./');
    await expect(page).toHaveURL(/\/de\/$/);
    await (await menuOf(page)).selectOption({ label: 'English' });
    await expect(page).not.toHaveURL(/\/de\//);
    await page.goto('help/');
    expect(await lang(page)).toBe('en');
    await page.goto('de/help/');
    await expect(page).toHaveURL(/:\d+\/help\/$|\.com\/help\/$/);
  });
  test('without storage it still opens in German and changes', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('off'); } }));
    await page.goto('./');
    await expect(page).toHaveURL(/\/de\/$/);
    await (await menuOf(page)).selectOption({ label: 'Français' });
    await expect(page).toHaveURL(/\/fr\/$/);
  });
});
test.describe('a search engine', () => {
  test.use({ locale: 'de-DE', userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' });
  test('is left on the page it asked for', async ({ page }) => {
    await page.goto('help/');
    await page.waitForTimeout(300);
    expect(await lang(page)).toBe('en');
  });
});
for (const [locale, slug] of [['zh-TW', 'zh-hant'], ['zh-CN', 'zh-hans'], ['nb-NO', 'no'], ['pt-PT', 'pt']]) test.describe(locale, () => {
  test.use({ locale });
  test(`${locale} opens in /${slug}/`, async ({ page }) => { await page.goto('help/'); await expect(page).toHaveURL(new RegExp(`/${slug}/help/$`)); });
});
test('a language the site does not have stays in English', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: 'is-IS', baseURL }), page = await context.newPage();
  await page.goto('help/');
  await page.waitForTimeout(300);
  expect(await lang(page)).toBe('en');
  await context.close();
});

test('a footer link opens this page in that language, and it is kept', async ({ page }) => {
  await page.goto('help/');
  await page.locator('.languages a[data-language=pl]').click();
  await expect(page).toHaveURL(/\/pl\/help\/$/);
  await page.goto('./');
  await expect(page).toHaveURL(/\/pl\/$/);
});
test('the design stays when the language changes, and links open in the new one', async ({ page }) => {
  await page.goto('setup/#layout-nine');
  await ready(page);
  const code = await page.locator('#code').textContent();
  expect(code).toMatch(/^RP/);
  await (await menuOf(page)).selectOption({ label: '日本語' });
  await expect(page).toHaveURL(/\/ja\/setup\/$/);
  await ready(page);
  await expect(page.locator('#code')).toHaveText(code);
  expect(await page.evaluate(() => document.body.dataset.address)).toMatch(/\/ja\/setup\/$/);
});

for (const [slug, field, group, search] of [['de', 'Herzfrequenz', 'Zeit und Runden', 'herz'], ['ja', '心拍数', null, '心拍'], ['he', 'דופק', null, 'דופק']]) {
  test(`the designer speaks ${slug} throughout`, async ({ page }) => {
    await page.addInitScript(code => localStorage.setItem('lang', code), slug);
    await page.goto(`${slug}/setup/`);
    await ready(page);
    await page.locator('#watch [data-place="1"]').click();
    if (group) await expect(page.locator('#list')).toContainText(group);
    await page.locator('#find').fill(search);
    await expect(page.locator('#list [data-v=HEART_RATE]')).toContainText(field);
    await page.locator('#list [data-v=HEART_RATE]').click();
    await expect(page.locator('#picker-title')).toHaveText(field);
    await page.locator('#picker-tabs [data-v=style]').click();
    expect(await spills(page)).toEqual([]);
    await page.locator('#picker [data-do=done]').click();
    // Nothing on the page is still in English
    const english = await page.evaluate(() => [...document.querySelectorAll('main button, main h2, main h3, main p, main label, main option')].filter(e => !e.closest('#device')).map(e => e.textContent.trim()).filter(x => /\b(the|your|screen|colour|field|with|and)\b/i.test(x)));
    expect(english).toEqual([]);
  });
}
for (const [slug, sizes] of [['de', [[320, 568], [390, 844], [768, 1024], [1000, 800], [1240, 800], [1440, 900]]], ['he', [[320, 568], [768, 1024], [1440, 900]]]]) {
  test(`${slug} fits phones, tablets and computers`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(code => localStorage.setItem('lang', code), slug);
    for (const path of ['', 'setup/', 'help/']) {
      await page.goto(`${slug}/${path}`);
      if (path !== 'help/') await ready(page);
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(80);
        expect.soft(await spills(page), `${path} at ${width}`).toEqual([]);
        const row = await page.locator('.site-header .wrap').evaluate(e => e.scrollWidth - e.clientWidth);
        expect.soft(row, `${path} header at ${width}`).toBeLessThanOrEqual(0);
      }
    }
  });
}
test('right to left, the watch and the code still read left to right', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lang', 'he'));
  await page.goto('he/setup/');
  await ready(page);
  expect(await page.locator('html').getAttribute('dir')).toBe('rtl');
  for (const part of ['#watch svg', '#code', '#qr svg']) expect(await page.locator(part).evaluate(e => getComputedStyle(e).direction), part).toBe('ltr');
});
