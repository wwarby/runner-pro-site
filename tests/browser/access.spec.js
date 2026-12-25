// WCAG 2.2 AA, in every state a page has, and the whole designer by keyboard
import AxeBuilder from '@axe-core/playwright';
import { expect, ready, setupOn, test } from './page.js';

// The rules read the same page in any engine: one is enough for them. The keyboard does differ, and runs in Safari too
const rules = browserName => test.skip(browserName !== 'chromium', 'checked in Chrome');
const faultsOn = async page => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(', ')}`);

for (const [name, path] of [['home', './'], ['setup', 'setup/'], ['help', 'help/'], ['missing', '404.html']]) {
  test(`${name} has no accessibility faults`, async ({ page, browserName }) => {
    rules(browserName);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    if (name === 'home' || name === 'setup') await ready(page);
    for (const e of await page.locator('details').all()) await e.evaluate(d => { d.open = true; });
    expect(await faultsOn(page)).toEqual([]);
  });
}

test('choosing a field has no accessibility faults', async ({ page, browserName }) => {
  rules(browserName);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('setup/');
  await ready(page);
  await page.locator('#watch [data-place="1"]').click();
  await expect(page.locator('#list button').nth(60)).toBeAttached();
  expect(await faultsOn(page)).toEqual([]);
  await page.locator('#picker-tabs [data-v=style]').click();
  for (const e of await page.locator('#picker details').all()) await e.locator('summary').click();
  expect(await faultsOn(page)).toEqual([]);
});

test('the designer works by keyboard alone, and focus is never lost', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones and tablets have no Tab key');
  await page.goto('setup/');
  await ready(page);
  const focus = () => page.evaluate(() => { const e = document.activeElement; return e === document.body ? 'nothing' : e.dataset.place ?? e.dataset.v ?? e.id; });
  await page.locator('#watch [data-place="1"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#picker')).toBeVisible();
  await page.locator('#find').focus();
  await page.keyboard.type('cadence');
  await expect(page.locator('#list button').first()).toContainText(/cadence/i);
  await page.locator('#list button').first().focus();
  const chosen = await focus();
  await page.keyboard.press('Space');
  expect((await setupOn(page)).screens[0].places[1].f).toBe(chosen);
  expect(await focus()).toBe(chosen);
  await page.keyboard.press('Escape');
  await expect(page.locator('#picker')).toBeHidden();
  expect(await focus()).toBe('1');
  await page.locator('#look [data-do="look.lines"][data-v=none]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await focus()).toBe('none');
  expect((await setupOn(page)).look.lines).toBe('none');
});
