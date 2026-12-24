import { expect, ready, setupOn, spills, test } from './page.js';

test.beforeEach(async ({ page }) => { await page.goto('./'); await ready(page); });

test('says what it is and leads to the designer', async ({ page }) => {
  await expect(page).toHaveTitle(/Runner Pro/);
  await expect(page.locator('h1')).toHaveText('Your run.Your screens.');
  await expect(page.locator('.hero .soon')).toContainText('Coming soon');
  await expect(page.locator('.hero-visual img')).toBeVisible();
  expect(await page.locator('.hero-visual img').evaluate(img => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0);
  await page.locator('.hero .button.primary').click();
  await expect(page).toHaveURL(/\/setup\/$/);
  await expect(page.locator('#watch svg')).toBeVisible();
});

test('every group has its templates, and each opens as it looked', async ({ page }) => {
  const groups = await page.locator('#kinds button').count();
  expect(groups).toBeGreaterThan(6);
  const links = [];
  for (let i = 0; i < groups; i++) {
    const tab = page.locator('#kinds button').nth(i);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    await expect(tab).toBeFocused();
    await expect(page.locator('#kinds [aria-pressed=true]')).toHaveCount(1);
    await expect(page.locator('#shelf .watch:not(:has(svg))')).toHaveCount(0);
    links.push(...await page.locator('#shelf a').evaluateAll(all => all.map(a => [a.getAttribute('href'), a.querySelector('b').textContent])));
  }
  expect(new Set(links.map(String)).size).toBe(links.length);
  for (const [href, name] of [links[1], links.at(-1)]) {
    await page.goto(href);
    await ready(page);
    await expect(page.locator('#templates [aria-pressed=true] .name')).toHaveText(name);
    await page.goto('about:blank');
    await page.goto('./');
  }
});

test('every layout opens in the designer', async ({ page }) => {
  const layouts = await page.locator('[data-layout]').evaluateAll(all => all.map(a => [a.getAttribute('href'), a.dataset.layout]));
  expect(layouts.length).toBeGreaterThan(12);
  for (const [href, layout] of layouts) {
    await page.goto('about:blank');
    await page.goto(href);
    await expect(page.locator('#watch svg')).toBeVisible();
    expect((await setupOn(page)).screens.map(s => s.layout)).toEqual([layout]);
  }
});

test('the fields are on tabs, one at a time', async ({ page }) => {
  const tabs = page.locator('#field-tabs button');
  let fields = 0;
  for (let i = 0; i < await tabs.count(); i++) {
    await tabs.nth(i).click();
    await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.field-tab-panel:visible')).toHaveCount(1);
    const chips = await page.locator('.field-tab-panel:visible .field-chip').count();
    await expect(tabs.nth(i).locator('.count')).toHaveText(String(chips));
    fields += chips;
  }
  await expect(page.locator('.facts strong').first()).toHaveText(String(fields));
});

test('the sliders move the colours and the run', async ({ page }) => {
  const slide = (id, value) => page.locator(id).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, value);
  const before = await page.locator('#ways').innerHTML();
  await slide('#beats', 180);
  await expect(page.locator('#beats-out')).toHaveText('180');
  expect(await page.locator('#ways').innerHTML()).not.toBe(before);
  await expect(page.locator('#ways svg')).toHaveCount(4);
  for (const at of [90, 4600]) { await slide('#moment', at); await expect(page.locator('#moment-out')).toHaveText(/^[\d.]+ (km|mi) in [\d:]+$/); await expect(page.locator('#scrub-faces svg')).toHaveCount(3); }
});

test('questions open and close', async ({ page }) => {
  const last = page.locator('#faq details').last();
  await last.locator('summary').click();
  await expect(last.locator('li')).toHaveCount(await page.locator('.facts strong').last().textContent().then(Number));
  await expect(last.locator('li').first()).toBeVisible();
  await last.locator('summary').click();
  await expect(last.locator('li').first()).toBeHidden();
});

test('the menu reaches every section, clear of the header', async ({ page }) => {
  const toggle = page.locator('.menu-toggle'), small = await toggle.isVisible();
  for (const id of ['more', 'fields', 'layouts']) {
    if (small) { await toggle.click(); await expect(toggle).toHaveAttribute('aria-expanded', 'true'); }
    await page.locator(`.site-header .nav a[href$="#${id}"]`).click();
    if (small) await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => page.evaluate(id => {
      const top = document.getElementById(id).getBoundingClientRect().top, header = document.querySelector('.site-header').getBoundingClientRect();
      return top > -5 && top < header.bottom + 120;
    }, id), id).toBe(true);
  }
  if (small) {
    await toggle.click();
    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  }
});

test('everything can be seen after scrolling to it', async ({ page }) => {
  for (const e of await page.locator('[data-reveal]').all()) { await e.scrollIntoViewIfNeeded(); await expect(e).toHaveCSS('opacity', '1'); }
  expect(await spills(page)).toEqual([]);
});

test('the big watch changes by itself, unless less motion is asked for', async ({ page }) => {
  const face = () => page.locator('#hero').innerHTML();
  const first = await face();
  await expect.poll(face, { timeout: 5000 }).not.toBe(first);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await ready(page);
  await page.waitForTimeout(400);
  const still = await face();
  await page.waitForTimeout(2300);
  expect(await face()).toBe(still);
});
