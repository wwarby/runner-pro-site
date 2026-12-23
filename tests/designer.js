// Presses everything on the setup page, on every tab and for several fields, and checks the code still opens to the same setup
import { createRequire } from 'node:module';
import { serve } from './serve.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
const site = await serve(), browser = await chromium.launch(), faults = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('pageerror', error => faults.push(error.message));
await page.goto(`${site.address}setup/`);
await page.evaluate(() => document.fonts.ready);

const pressed = await page.evaluate(async () => {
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
  const pressAll = (area, where) => {
    const skip = ['part', 'done', 'defaults', 'goto', 'step', 'place', 'group', 'template'];
    const names = $$(`${area} [data-do]`).map(e => [e.dataset.do, e.dataset.v, e.id]).filter(([action]) => !skip.includes(action));
    for (const [action, v, id] of names) {
      const e = id ? document.getElementById(id) : $$(`${area} [data-do="${action}"]`).find(x => x.dataset.v === v);
      if (!e || e.disabled) continue;
      if (e.tagName === 'SELECT') change(e, e.options[e.options.length - 1].value);
      else if (e.type === 'number' || e.type === 'text') change(e, e.dataset.name === 'pace' ? '4:50' : e.dataset.name ? '42' : e.max || '5');
      else e.click();
      check(`${where} ${action} ${v}`);
    }
  };
  for (const template of ['everyday-everything', 'hills-everything']) {
    $$('#groups button').find(b => template.startsWith(b.dataset.v)).click();
    $(`#templates [data-v="${template}"]`).click();
    pressAll('.panels', 'panels');
    $(`#templates [data-v="${template}"]`).click();
    for (const i of [0, 1, 4]) {
      $(`#watch [data-place="${i}"]`).dispatchEvent(new MouseEvent('click', { bubbles: true }));
      for (const part of ['field', 'style']) { $(`#picker [data-do=part][data-v=${part}]`).click(); pressAll('#picker', `place ${i} ${part}`); }
      $('#picker [data-do=done]').click();
    }
  }
  while (!$('#undo').disabled) $('#undo').click();
  check('undo');
  return { count, faults };
});
faults.push(...pressed.faults);

// A link opens its setup, and a reload keeps it
const code = await page.evaluate(async () => {
  const T = await import(new URL('../assets/js/templates.js', location.href)), S = await import(new URL('../assets/js/setup.js', location.href));
  return S.codeOf(T.TEMPLATES.at(-1).setup);
});
for (const address of [`c=${code}`, code]) {
  await page.goto('about:blank');
  await page.goto(`${site.address}setup/#${address}`);
  if (await page.textContent('#code') !== code) faults.push('a link lost the setup');
  await page.reload();
  if (await page.textContent('#code') !== code) faults.push('a reload lost the setup');
}
if (!await page.isVisible('#qr svg')) faults.push('no QR code');

await browser.close();
site.close();
console.log(`${pressed.count} presses, ${faults.length} faults`);
for (const fault of faults.slice(0, 20)) console.log(fault);
process.exit(faults.length ? 1 : 0);
