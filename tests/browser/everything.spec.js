// Presses everything on the setup page, on every tab and for several fields, and checks the code still opens to the same setup
import { expect, ready, test } from './page.js';

test('every control does its work and leaves a good code', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('setup/');
  await ready(page);
  const { count, faults } = await page.evaluate(async () => {
    const S = await import(new URL('../assets/js/setup.js', location.href));
    const faults = [], $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    let count = 0;
    const check = what => {
      count++;
      const code = $('#code').textContent, found = S.readCode(code);
      if (!found) faults.push(`${what}: bad code`);
      else if (S.codeOf(found.setup) !== code) faults.push(`${what}: the code changed`);
      if (!$('#watch svg')) faults.push(`${what}: no watch`);
    };
    const change = (e, value) => { e.value = value; e.dispatchEvent(new Event('change', { bubbles: true })); };
    const quiet = () => new Promise(done => setTimeout(done, 60));      // the settings follow a press a moment later
    const pressAll = async (area, where) => {
      const skip = ['part', 'done', 'defaults', 'goto', 'step', 'place', 'group', 'template'];
      const names = $$(`${area} [data-do]`).map(e => [e.dataset.do, e.dataset.v, e.id]).filter(([action]) => !skip.includes(action));
      for (const [action, v, id] of names) {
        const e = id ? document.getElementById(id) : $$(`${area} [data-do="${action}"]`).find(x => x.dataset.v === v);
        if (!e || e.disabled) continue;
        if (e.tagName === 'SELECT') change(e, e.options[e.options.length - 1].value);
        else if (e.type === 'number' || e.type === 'text') change(e, e.dataset.name === 'pace' ? '4:50' : e.dataset.name ? '42' : e.max || '5');
        else e.click();
        check(`${where} ${action} ${v}`);
        if (area === '.panels') await quiet();
      }
    };
    for (const template of ['everyday-everything', 'hills-everything']) {
      $$('#groups button').find(b => template.startsWith(b.dataset.v)).click();
      $(`#templates [data-v="${template}"]`).click();
      await quiet();
      await pressAll('.panels', 'panels');
      $(`#templates [data-v="${template}"]`).click();
      for (const i of [0, 1, 4]) {
        $(`#watch [data-place="${i}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
        for (const part of ['field', 'style']) { $(`#picker [data-do=part][data-v=${part}]`).click(); await quiet(); await pressAll('#picker', `place ${i} ${part}`); }
        $('#picker [data-do=done]').click();
      }
    }
    while (!$('#undo').disabled) $('#undo').click();
    check('undo');
    return { count, faults };
  });
  expect(faults).toEqual([]);
  expect(count).toBeGreaterThan(1100);
});
