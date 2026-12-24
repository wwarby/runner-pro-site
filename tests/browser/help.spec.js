import { expect, spills, test } from './page.js';

test('help has the steps and the answers', async ({ page }) => {
  await page.goto('help/');
  await expect(page.locator('.notice')).toContainText('coming soon');
  expect(await page.locator('.steps li').count()).toBeGreaterThan(6);
  for (const answer of await page.locator('.faq details').all()) { await answer.locator('summary').click(); await expect(answer.locator('p')).toBeVisible(); }
  expect(await spills(page)).toEqual([]);
  await page.locator('main .button.primary').click();
  await expect(page).toHaveURL(/\/setup\/$/);
});

test.describe('an address that is not there', () => {
  test.use({ allowed: [/404/] });
  for (const path of ['nowhere', 'setup/nowhere/deep/']) {
    test(`gets a page with a way back: ${path}`, async ({ page }) => {
      expect((await page.goto(path)).status()).toBe(404);
      await expect(page.locator('h1')).toHaveText('Off course');
      expect(await page.evaluate(() => [...document.styleSheets].length)).toBeGreaterThan(1);
      await page.locator('main .button').click();
      await expect(page.locator('h1')).toContainText('Your run.');
    });
  }
});

test('the keyboard goes straight to the content', async ({ page, browserName }) => {
  await page.goto('help/');
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  await expect(page.locator('.skip')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#content$/);
});
