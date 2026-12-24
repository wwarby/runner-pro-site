// Everything a runner can do in the designer, checked in the code it makes and on the watch it draws
import { expect, ready, settled, setupOn, spills, test } from './page.js';

const codeOn = page => page.locator('#code').textContent();
const face = page => page.locator('#watch').innerHTML();
const openPlace = (page, i) => page.locator(`#watch [data-place="${i}"]`).click();
const done = page => page.locator('#picker [data-do=done]').click();
const unfold = async (page, id) => { if (!await page.locator(`#${id}`).isVisible()) await page.locator(`details:has(#${id}) summary`).first().click(); };
const press = (page, area, action, value = '') => page.locator(`${area} [data-do="${action}"][data-v="${value}"]`).first().click();
const start = async (page, address = '') => { await page.goto(`setup/${address}`); await ready(page); };

test.describe('one field', () => {
  test('is tapped on the watch, changed and seen', async ({ page }) => {
    await start(page);
    const before = await face(page);
    await openPlace(page, 1);
    await expect(page.locator('#picker')).toBeVisible();
    await page.locator('#list [data-v=ASCENT]').first().click();
    await expect(page.locator('#picker-title')).toContainText(/ascent/i);
    expect((await setupOn(page)).screens[0].places[1]).toEqual({ f: 'ASCENT' });
    expect(await face(page)).not.toBe(before);
    await done(page);
    await expect(page.locator('#picker')).toBeHidden();
    await settled(page);
    await expect(page.locator('#slots button').nth(1)).toContainText(/ascent/i);
  });

  test('is found by name, whatever the capitals, and a poor search says so', async ({ page }) => {
    await start(page);
    await openPlace(page, 0);
    await expect.poll(() => page.locator('#list button').count()).toBeGreaterThan(90);
    const all = await page.locator('#list button').count();
    await page.locator('#find').fill('  HEART ');
    const some = await page.locator('#list button').count();
    expect(some).toBeGreaterThan(1);
    expect(some).toBeLessThan(all);
    for (const odd of ['zzzz', '<b>', '.*', '\\']) { await page.locator('#find').fill(odd); await expect(page.locator('#list button')).toHaveCount(0); await expect(page.locator('#list .note')).toBeVisible(); }
    await page.locator('#find').fill('');
    await expect.poll(() => page.locator('#list button').count()).toBeGreaterThan(90);
  });

  test('steps round to the next and the one before', async ({ page }) => {
    await start(page);
    const { places } = (await setupOn(page)).screens[0];
    await openPlace(page, 0);
    await press(page, '#picker', 'step', -1);
    await expect(page.locator('#picker-count')).toContainText(`${places.length} of ${places.length}`);
    await press(page, '#picker', 'step', 1);
    await expect(page.locator('#picker-count')).toContainText(`1 of ${places.length}`);
  });

  test('has its own style, and goes back to the usual one', async ({ page }) => {
    await start(page);
    await openPlace(page, 1);
    const plain = (await setupOn(page)).screens[0].places[1];
    await press(page, '#picker', 'part', 'style');
    await press(page, '#picker', 'show', 'word');
    await page.locator('#picker .swatches .swatch').nth(3).click();
    const styled = (await setupOn(page)).screens[0].places[1];
    expect(styled.show).toBe('word');
    expect(styled.colour).toBeGreaterThan(0);
    await done(page);
    await settled(page);
    await expect(page.locator('.own-list')).toBeVisible();
    await page.locator('.own-list [data-do=goto]').first().click();
    await expect(page.locator('#picker .own')).toHaveClass(/on/);
    await press(page, '#picker', 'reset');
    expect((await setupOn(page)).screens[0].places[1]).toEqual({ f: plain.f });
  });

  test('a graph is chosen from the graphs', async ({ page }) => {
    await start(page);
    await press(page, '#layout', 'layout', await page.locator('#layout .tiles').last().locator('button').first().getAttribute('data-v'));
    const { screens: [{ places }] } = await setupOn(page), at = places.findIndex(p => /^GRAPH/.test(p.f));
    expect(at).toBeGreaterThan(-1);
    await openPlace(page, at);
    const other = page.locator('#picker-body [data-do=field][aria-pressed=false]').first(), key = await other.getAttribute('data-v');
    await other.click();
    expect((await setupOn(page)).screens[0].places[at].f).toBe(key);
  });
});

test.describe('screens', () => {
  test('are added up to six, moved, copied and removed', async ({ page }) => {
    await start(page, '#layout-two');
    for (let n = 2; n <= 6; n++) { await press(page, '#screens', 'add'); await expect(page.locator('#screens [data-do=screen]')).toHaveCount(n); }
    await expect(page.locator('#screens [data-do=add]')).toHaveCount(0);
    await unfold(page, 'change');
    await settled(page);
    await expect(page.locator('#change [data-do=duplicate]')).toBeDisabled();
    await expect(page.locator('#change [data-do=move][data-v="1"]')).toBeDisabled();
    await press(page, '#screens', 'screen', 0);
    await press(page, '#change', 'move', 1);
    expect((await setupOn(page)).screens.map(s => s.layout).slice(0, 2)).toEqual(['FOUR', 'TWO']);
    await expect(page.locator('#screens [data-v="1"]')).toHaveAttribute('aria-pressed', 'true');
    for (let n = 5; n >= 1; n--) { await press(page, '#change', 'remove'); await expect(page.locator('#screens [data-do=screen]')).toHaveCount(n); }
    await settled(page);
    await expect(page.locator('#change [data-do=remove]')).toBeDisabled();
    await press(page, '#change', 'duplicate');
    const { screens } = await setupOn(page);
    expect(screens[1]).toEqual(screens[0]);
  });

  test('change by themselves, on a lap or on a climb', async ({ page }) => {
    await start(page, '#layout-two');
    await press(page, '#screens', 'add');
    await unfold(page, 'change');
    await settled(page);
    const every = page.locator('#change [data-do="change.seconds"]').nth(1), seconds = Number(await every.getAttribute('data-v'));
    await every.click();
    await settled(page);
    await page.locator('#pick-change-lap').selectOption('2');
    await settled(page);
    await page.locator('#pick-change-climb').selectOption('1');
    const { change } = await setupOn(page);
    expect(change).toMatchObject({ seconds, lap: 2, climb: 1 });
  });

  test('take any layout, and keep the fields that fit', async ({ page }) => {
    await start(page);
    const tiles = page.locator('#layout [data-do=layout]'), keys = await tiles.evaluateAll(all => all.map(e => e.dataset.v));
    const first = (await setupOn(page)).screens[0].places[0].f;
    for (const key of keys) {
      await press(page, '#layout', 'layout', key);
      const [screen] = (await setupOn(page)).screens;
      expect(screen.layout).toBe(key);
      await expect(page.locator('#watch [data-place]')).toHaveCount(screen.places.length);
    }
    await press(page, '#layout', 'layout', 'TWO');
    expect((await setupOn(page)).screens[0].places[0].f).toBe(first);
  });
});

test.describe('the look, the ring and the goals', () => {
  test('looks change the whole watch', async ({ page }) => {
    await start(page);
    const looks = page.locator('#look [data-do=preset]');
    const seen = new Set();
    for (let i = 0; i < await looks.count(); i++) { await looks.nth(i).click(); await settled(page); await expect(looks.nth(i)).toHaveAttribute('aria-pressed', 'true'); seen.add(await face(page)); }
    expect(seen.size).toBe(await looks.count());
  });

  test('a ring in one piece, in two, thick and gone', async ({ page }) => {
    await start(page, '#layout-four');
    await press(page, '#ring', 'rings', 'two');
    await settled(page);
    await press(page, '#ring', 'right', 'CADENCE');
    await settled(page);
    await page.locator('#tick-thick').click();
    expect((await setupOn(page)).screens[0]).toMatchObject({ right: 'CADENCE', thick: true });
    await press(page, '#ring', 'rings', 'none');
    expect((await setupOn(page)).screens[0]).toMatchObject({ ring: 'NOTHING', right: 'NOTHING' });
  });

  test('goals take sensible numbers and refuse the rest', async ({ page }) => {
    await start(page, '#layout-four');
    await press(page, '#ring', 'rings', 'one');
    await settled(page);
    await press(page, '#ring', 'ring', 'DISTANCE');
    await settled(page);
    const goal = page.locator('#goal-distance');
    const type = async value => { await goal.fill(value); await goal.press('Tab'); await settled(page); return (await setupOn(page)).goals.distance; };
    expect(await type('21.1')).toBe(21100);
    for (const odd of ['0', '-5', '']) { expect(await type(odd), `"${odd}"`).toBe(21100); await expect(goal).toHaveValue('21.1'); }
    expect(await type('99999')).toBe(327000);
    expect(await type('0.0001')).toBe(10);
  });

  test('a number typed straight after another change is kept', async ({ page }) => {
    await start(page, '#layout-four');
    await press(page, '#ring', 'rings', 'one');
    await settled(page);
    await press(page, '#ring', 'ring', 'DISTANCE');
    await settled(page);
    await page.evaluate(() => {
      const box = document.querySelector('#goal-distance');
      box.value = '15';
      box.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelector('#look [data-do="look.lines"][data-v=none]').click();
      const now = document.querySelector('#goal-distance');
      now.focus();
      now.value = '42';
      now.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(400);
    const box = page.locator('#goal-distance');
    await expect(box).toHaveValue('42');
    await expect(box).toBeFocused();
    await box.evaluate(e => e.dispatchEvent(new Event('change', { bubbles: true })));      // as a browser does before moving on
    expect((await setupOn(page)).goals.distance).toBe(42000);
    expect((await setupOn(page)).look.lines).toBe('none');
  });

  test('colours change where the runner says, in order', async ({ page }) => {
    await start(page, '#layout-four');
    await openPlace(page, 0);
    await page.locator('#list [data-v=PACE]').first().click();
    await press(page, '#picker', 'part', 'style');
    await settled(page);      // on a slow machine, what's still being drawn can fold it away again
    await page.locator('#picker details[data-id=limits] summary').click();
    const target = page.locator('#target-pace');
    for (const [typed, pace] of [['4:50', 290], ['5.10', 310], ['fast', 0], ['99:59', 1800], ['4:75', 0], ['', 0]]) {
      await target.fill(typed);
      await target.press('Tab');
      expect((await setupOn(page)).goals.pace, typed).toBe(pace);
    }
    await page.locator('#picker [data-do=done]').click();
    await openPlace(page, 1);
    await press(page, '#picker', 'part', 'field');
    await page.locator('#list [data-v=CADENCE]').first().click();
    await press(page, '#picker', 'part', 'style');
    const edges = page.locator('#picker [data-do=edge]'), count = await edges.count();
    await edges.nth(count - 1).fill('1');
    await edges.nth(count - 1).press('Tab');
    const set = (await setupOn(page)).edges.CADENCE ?? Object.values((await setupOn(page)).edges)[0];
    expect([...set].sort((a, b) => a - b)).toEqual(set);
    await page.locator('#picker [data-do=limits]').click();
    expect((await setupOn(page)).edges).toEqual({});
  });

  test('every fine setting reaches the code', async ({ page }) => {
    await start(page);
    await unfold(page, 'fine');
    for (const id of await page.locator('#fine input[type=checkbox]').evaluateAll(all => all.map(e => e.id))) {
      const before = await codeOn(page);
      await page.locator(`[id="${id}"]`).click();
      expect(await codeOn(page), id).not.toBe(before);
      await settled(page);
    }
    for (const id of ['pace', 'heart', 'cadence']) { await page.locator(`#pick-run-${id}`).selectOption('10'); await settled(page); }
    expect((await setupOn(page)).run).toMatchObject({ pace: 10, heart: 10, cadence: 10 });
    await press(page, '#fine', 'run.units', 'miles');
    expect((await setupOn(page)).run.units).toBe('miles');
    expect(await spills(page)).toEqual([]);
  });
});

test.describe('the preview', () => {
  test('shows other runs and other watches', async ({ page }) => {
    await start(page);
    const code = await codeOn(page);
    for (const run of await page.locator('#run option').evaluateAll(all => all.map(o => o.value))) { await page.locator('#run').selectOption(run); await expect(page.locator('#watch svg')).toBeVisible(); }
    const watches = await page.locator('#device option').evaluateAll(all => all.map(o => o.value));
    expect(watches.length).toBeGreaterThan(50);
    for (const id of [watches[0], watches.at(-1)]) { await page.locator('#device').selectOption(id); await expect(page.locator('#device-note')).toContainText('mm'); }
    expect(await codeOn(page)).toBe(code);
    await page.reload();
    await ready(page);
    await expect(page.locator('#device')).toHaveValue(watches.at(-1));
  });

  test('plays, shakes and shows the actual size', async ({ page }) => {
    await start(page);
    const play = page.locator('#play'), before = await face(page);
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => face(page)).not.toBe(before);
    await play.click();
    await expect(play).toHaveAttribute('aria-pressed', 'false');
    await page.locator('#shake').click();
    await expect(page.locator('#case')).toHaveClass(/shaking/);
    await page.locator('#shake').click();
    await expect(page.locator('#case')).not.toHaveClass(/shaking/);
    await page.locator('#actual').click();
    await expect(page.locator('#sizer')).toBeVisible();
    await page.locator('#pixels').evaluate(e => { e.value = 6; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const { width } = await page.locator('#case').boundingBox();
    await page.reload();
    await ready(page);
    await page.locator('#actual').click();
    await expect.poll(async () => Math.abs((await page.locator('#case').boundingBox()).width - width)).toBeLessThan(1);
  });

  test('playing never takes away what is being typed', async ({ page }) => {
    await page.clock.install();
    await start(page, '#layout-four');
    await press(page, '#screens', 'add');
    await press(page, '#screens', 'screen', 0);
    await press(page, '#ring', 'rings', 'one');
    await page.clock.runFor(500);
    await press(page, '#ring', 'ring', 'DISTANCE');
    await unfold(page, 'change');
    await page.clock.runFor(500);
    await page.locator('#change [data-do="change.seconds"]').nth(1).click();
    await page.clock.runFor(500);
    await page.locator('#play').click();
    await page.locator('#goal-distance').fill('4');
    const box = await page.locator('#goal-distance').elementHandle();
    await page.clock.runFor(70_000);
    await expect(page.locator('#goal-distance')).toHaveValue('4');
    await expect(page.locator('#goal-distance')).toBeFocused();
    expect(await box.evaluate(e => e.isConnected), 'the same box, so the cursor is where it was').toBe(true);
  });
});

test.describe('undo and quick hands', () => {
  test('undo goes back step by step to the start', async ({ page }) => {
    await start(page);
    const codes = [await codeOn(page)];
    await expect(page.locator('#undo')).toBeDisabled();
    for (const [area, action, value] of [['#layout', 'layout', 'TWO'], ['#ring', 'rings', 'two'], ['#screens', 'add', '']]) { await press(page, area, action, value); codes.push(await codeOn(page)); await settled(page); }
    while (codes.length > 1) { codes.pop(); await page.locator('#undo').click(); expect(await codeOn(page)).toBe(codes.at(-1)); }
    await expect(page.locator('#undo')).toBeDisabled();
  });

  test('taps faster than the page can draw all count', async ({ page }) => {
    await start(page, '#layout-two');
    await unfold(page, 'change');
    await settled(page);
    await page.evaluate(() => {
      const tap = selector => document.querySelector(selector)?.click();
      for (let i = 0; i < 3; i++) tap('#change [data-do=duplicate]');
      tap('#ring [data-v=two]');
      tap('#layout [data-v=FOUR]');
    });
    await settled(page);
    const { screens } = await setupOn(page);
    expect(screens.map(s => s.layout)).toEqual(['TWO', 'TWO', 'TWO', 'FOUR']);
    expect(screens[3].right).not.toBe('NOTHING');
  });
});

test.describe('the code', () => {
  test('is copied, as a code and as a link', async ({ page }) => {
    await page.addInitScript(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { copied.push(text); } } }); });
    await start(page);
    const code = await codeOn(page);
    await page.locator('#copy').click();
    await page.locator('#copy-link').click();
    expect(await page.evaluate(() => copied)).toEqual([code, `https://runner-pro.wwarby.com/setup/#c=${code}`]);
    await expect(page.locator('#say')).toHaveClass(/show/);
  });

  test('its button goes back to its own words, however often it is pressed', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} } }); });
    await start(page);
    const button = page.locator('#copy'), words = await button.textContent();
    await button.click();
    await expect(button).not.toHaveText(words);
    await button.click();
    await expect(button).toHaveText(words, { timeout: 4000 });
  });

  test('opens again: typed in, as a link, with spaces and line breaks', async ({ page }) => {
    await start(page, '#intervals-track');
    const code = await codeOn(page), open = async text => { await page.locator('#open-text').fill(text); await page.locator('#open-form button').click(); };
    for (const text of [code, `  ${code}  `, `https://runner-pro.wwarby.com/setup/#c=${code}`]) {
      await press(page, '#layout', 'layout', 'TWO');
      expect(await codeOn(page)).not.toBe(code);
      await open(text);
      expect(await codeOn(page), text).toBe(code);
      await expect(page.locator('#open-text')).toHaveValue('');
    }
    for (const bad of ['', 'hello', code.slice(0, -1), code + code, code.replace(/.$/, c => (c === 'A' ? 'B' : 'A'))]) {
      await open(bad);
      expect(await codeOn(page), bad).toBe(code);
      await expect(page.locator('#say')).toHaveClass(/show/);
    }
  });

  test('comes from a link and survives a reload', async ({ page }) => {
    await start(page, '#hills-everything');
    const code = await codeOn(page);
    await expect(page).toHaveURL(/\/setup\/$/);
    for (const address of [`#c=${code}`, `#${code}`, `?c=${code}`]) {
      await page.goto('about:blank');
      await start(page, address);
      expect(await codeOn(page), address).toBe(code);
      await page.reload();
      await ready(page);
      expect(await codeOn(page)).toBe(code);
    }
  });

  test('the longest setup anyone can make still fits', async ({ page }) => {
    await start(page);
    const [count, most] = (await page.locator('#length').textContent()).match(/\d+/g).map(Number);
    expect(count).toBe((await codeOn(page)).length);
    expect(most).toBe(256);
  });
});
