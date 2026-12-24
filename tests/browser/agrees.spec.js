// After nearly every step, setup.agrees() reads the code on the page the way the watch does (tests/watch-reader.js) and
// holds every control, name and picture to it. And what an upgrade of the page must never break.
import { readFileSync } from 'node:fs';
import * as S from '../../assets/js/setup.js';
import { TEMPLATES, templateOf } from '../../assets/js/templates.js';
import watches from '../../assets/js/watches.js';
import { random, setups } from '../random.js';
import { expect, test, watchShows } from './agrees.js';

const fieldName = key => S.itemOf(key).name, ROUND = watches.filter(w => w.round);
const FIRST = S.codeOf(TEMPLATES[0].setup);
const codeOfTemplate = id => S.codeOf(templateOf(id).setup);

// ---------- Upgrades: what people already have ----------

test('a setup remembered by the first version of the page still opens', async ({ setup, page }) => {
  // Written out as the page wrote it on 23 December 2026. Never change this: change the page so it still reads it
  await page.addInitScript(() => localStorage.setItem('runner-pro-setup', '{"code":"RPBFAaqp1nYmIxoxJEOR_piacL","template":"everyday","group":"everyday","run":"easy","watch":"fr965"}'));
  await setup.open();
  expect(await setup.code()).toBe('RPBFAaqp1nYmIxoxJEOR_piacL');
  await expect(page.locator('#device')).toHaveValue('fr965');
  await setup.agrees();
});

test('a code from a later release opens, and says it holds more', async ({ setup, page }) => {
  test.slow();      // many codes, each checked against the page
  const later = JSON.parse(readFileSync(new URL('../setup-codes-from-later.json', import.meta.url))).codes;
  await setup.open();
  for (const { code } of later) {
    // The page gives anything that needs a goal one, as it does for its own setups
    const { setup: held } = S.readCode(code);
    S.fillGoals(held);
    const expected = S.codeOf(held);
    await setup.paste(code);
    expect(await setup.code(), code).toBe(expected);
    if (S.readCode(code).newer) await expect(page.locator('#say')).toContainText(/newer|later/i);
    await setup.agrees({ qr: false });
  }
});

for (const [what, saved] of [
  ['is damaged', '{not json'], ['is nothing', 'null'], ['is a number', '7'], ['is empty', '{}'], ['has a broken code', '{"code":"RPnope"}'],
  ['names things that have gone', JSON.stringify({ code: FIRST, template: 'gone', group: 'gone', run: 'gone', watch: 'a-watch-that-went' })],
  ['names what every object has', JSON.stringify({ code: FIRST, template: 'constructor', group: 'constructor', run: 'toString', watch: '__proto__' })],
]) {
  test(`the page opens when what the browser remembers ${what}`, async ({ setup, page }) => {
    await page.addInitScript(value => { localStorage.setItem('runner-pro-setup', value); localStorage.setItem('runner-pro-pixels-per-mm', 'wide'); }, saved);
    await setup.open();
    await setup.agrees();
    await expect(page.locator('#device')).toHaveValue('epix2');
    await page.locator('#actual').click();
    await page.locator('#play').click();
    await page.locator('#play').click();
  });
}

test('a link that picked up spaces on the way still opens', async ({ setup, page }) => {
  const code = codeOfTemplate('hills-route');
  for (const address of [`setup/#c=${code}%20`, `setup/#%20${code}`, `setup/#c=${code}%0A`]) {
    await page.goto('about:blank');
    await setup.open(address);
    expect(await setup.code(), address).toBe(code);
  }
});

// ---------- Page and watch agree ----------

test('choosing what is already chosen changes nothing and leaves nothing to undo', async ({ setup, page }) => {
  // A screen with a two-part ring and a coloured field, opened from a link so there's one step to undo: opening it
  const mine = S.newSetup([S.newScreen('FOUR', [{ f: 'HEART_RATE', colour: 50 }, 'PACE', 'TIMER', 'DISTANCE'], { ring: 'HEART', right: 'CADENCE' })]);
  const code = S.codeOf(mine);
  await setup.open(`setup/#c=${code}`);
  await setup.unfold();
  const same = async () => expect(await setup.code()).toBe(code);
  await page.locator('#layout [data-do="layout"][data-v="FOUR"]').click();
  await page.locator('#look [data-do="look.show"][aria-pressed="true"]').click();
  await page.locator('[data-do="run.units"][aria-pressed="true"]').click();
  await page.locator('#ring [data-do="rings"][data-v="two"]').click();
  await same();
  await setup.openPlace(0);
  await page.locator('#picker-body .option[data-v="HEART_RATE"]').first().click();
  await same();
  await setup.closePicker();
  await setup.paste(code);
  await same();
  await page.locator('#undo').click();
  expect(await setup.code()).toBe(FIRST);
  await expect(page.locator('#undo')).toBeDisabled();
});

test('every watch can be chosen, and the choice never changes the code', async ({ setup, page }) => {
  await setup.open();
  await setup.template('long-everything');
  const code = await setup.code();
  await expect(page.locator('#device option')).toHaveCount(ROUND.length);
  for (const { id, mm } of ROUND) {
    await setup.chooseWatch(id);
    await expect(page.locator('#device-note')).toContainText(mm.toFixed(1));
    await expect(page.locator('#watch svg')).toBeVisible();
    expect(await setup.code(), id).toBe(code);
  }
  await setup.agrees();
});

test('on a phone the watch stays in view and leaves room for the settings', async ({ setup, page }) => {
  for (const [width, height] of [[375, 600], [390, 664], [430, 750]]) {
    await page.setViewportSize({ width, height });
    await setup.open();
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight / 2, behavior: 'instant' }));
    const preview = await page.locator('.composer .preview').boundingBox(), bar = await page.locator('.quick-code').boundingBox();
    expect(preview.y, `stays at the top at ${width}`).toBeLessThanOrEqual(1);
    expect(bar.y - preview.height, `room left at ${width}×${height}`).toBeGreaterThan(150);
    expect(preview.height / height, `share of the screen at ${width}×${height}`).toBeLessThan(0.56);
  }
});

for (let seed = 1; seed <= 6; seed++) {
  test(`pressing things at random never leaves the page and the code apart, walk ${seed}`, async ({ setup, page }, { project }) => {
    test.skip(seed > 2 && project.name !== 'chrome', 'two walks are enough for the other browsers');
    test.setTimeout(240_000);
    const next = random(seed * 101);
    await setup.open(`setup/#c=${S.codeOf(setups(seed, 1)[0])}`);
    const done = [];
    for (let step = 1; step <= 150; step++) {
      const what = await page.evaluate(([choose, value]) => {
        const all = [...document.querySelectorAll('button, select, input, summary, [data-place]')].filter(e => !e.disabled && e.checkVisibility() && !e.closest('[inert], .site-header'));
        const e = all[Math.floor(choose * all.length)];
        const name = `${e.tagName} ${e.id || e.dataset?.do || e.dataset?.place} ${e.dataset?.v ?? ''}`;
        const fire = () => e.dispatchEvent(new Event('change', { bubbles: true }));
        if (e.tagName === 'SELECT') { e.value = e.options[Math.floor(value * e.options.length)].value; fire(); }
        else if (e.type === 'range') { e.value = 2 + value * 7; e.dispatchEvent(new Event('input', { bubbles: true })); }
        else if (e.type === 'search') { e.value = ['', 'pa', 'heart', 'qqq'][Math.floor(value * 4)]; e.dispatchEvent(new Event('input', { bubbles: true })); }
        else if (e.type === 'number' || e.type === 'text') { e.value = ['', '0', '-1', '5:30', '12.5', '200', '99999999', 'abc'][Math.floor(value * 8)]; fire(); }
        else if (e.matches('[data-place]')) e.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        else e.click();
        return name;
      }, [next(), next()]);
      done.push(what);
      if (step % 10 === 0) {
        await test.step(`after ${done.slice(-10).join(' | ')}`, () => setup.agrees({ qr: step % 50 === 0 }));
      }
    }
  });
}

// ---------- Everything, once ----------

test('every field can be picked, and the watch shows that field', async ({ setup, page }) => {
  test.setTimeout(240_000);
  await setup.open();
  // Clicked from inside the page: a hundred fields through the browser's own mouse take minutes
  const picked = await page.evaluate(async keys => {
    const out = [], $ = s => document.querySelector(s);
    // The settings follow a press a moment later: wait for each thing rather than for a time
    const until = async ready => {
      for (let i = 0; i < 500; i++, await new Promise(done => setTimeout(done, 10))) { const found = ready(); if (found) return found; }
      throw new Error(`Never came: ${ready}`);
    };
    for (const key of keys) {
      (await until(() => $('#slots .slot-button[data-v="1"]'))).click();
      (await until(() => !$('#picker').hidden && $(`#picker-body .option[data-v="${key}"]`))).click();
      const name = await until(() => $(`#picker-body .option[data-v="${key}"][aria-pressed="true"]`) && $('#picker-title').textContent);
      $('#picker [data-do="done"]').click();
      await until(() => $('#picker').hidden);
      out.push([$('#code').textContent, name]);
    }
    return out;
  }, Object.keys(S.FIELDS));
  Object.keys(S.FIELDS).forEach((key, i) => {
    const [code, title] = picked[i];
    expect(watchShows(code).screens[0].places[1].f, key).toBe(key);
    expect(title, key).toBe(fieldName(key));
  });
  // And the list of fields names the last one too
  await setup.agrees();
});

for (const layout of Object.values(S.LAYOUTS)) {
  test(`every place on ${layout.key} takes its own field`, async ({ setup, page }, { project }) => {
    test.skip(project.name !== 'chrome', 'one browser is enough to show every place takes its field');
    await setup.open(`setup/#layout-${layout.key.toLowerCase().replaceAll('_', '-')}`);
    const fields = Object.keys(S.FIELDS), graphs = Object.keys(S.GRAPHS);
    const wanted = [...layout.kinds].map((kind, i) => (kind === 'g' ? graphs[i % graphs.length] : fields[(i * 7 + 3) % fields.length]));
    for (const [i, key] of wanted.entries()) await setup.pick(i, key);
    expect((await setup.agrees()).screens[0].places.map(p => p.f)).toEqual(wanted);
  });
}
