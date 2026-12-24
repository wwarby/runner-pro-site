// Placing and drawing a watch screen. Letters are measured with rough widths here: tests/browser/spacing.spec.js checks the real ones.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import * as S from '../assets/js/setup.js';
import { RUNS, sample } from '../assets/js/run.js';
import { LOOKS, TEMPLATES } from '../assets/js/templates.js';
import icons from '../assets/js/icons.js';
import watches from '../assets/js/watches.js';
import { brightness, drawWatch, escape, paletteOf } from '../assets/js/watch.js';

before(() => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ measureText: text => ({ width: [...String(text)].reduce((sum, c) => sum + (/[:.' ]/.test(c) ? 24 : /[A-Z%]/.test(c) ? 54 : 50), 0) }) }) }) };
});

const FIELDS = Object.keys(S.FIELDS), GRAPHS = Object.keys(S.GRAPHS), sizes = [...new Set(watches.filter(w => w.round).map(w => w.mm))];
const whole = (svg, name) => {
  assert.match(svg, /^<svg [^>]*viewBox="0 0 454 454"/, name);
  assert.ok(!/NaN|undefined|Infinity|\[object/.test(svg), `${name}: ${/.{60}(NaN|undefined|Infinity|\[object).{20}/.exec(svg)?.[0]}`);
  for (const tag of ['svg', 'g', 'text', 'defs', 'clipPath']) assert.equal(svg.split(new RegExp(`<${tag}[ >]`)).length, svg.split(`</${tag}>`).length, `${name}: ${tag}`);
};

test('every field and graph draws on its own', () => {
  for (const f of FIELDS) { const setup = S.newSetup([S.newScreen('ONE' in S.LAYOUTS ? 'ONE' : 'TWO', [f, 'CLOCK'])]); S.fillGoals(setup); whole(drawWatch(setup, 0, sample('hills', setup)).svg, f); }
  for (const f of GRAPHS) for (const at of [3, 40, 3000, 15000]) { const setup = S.newSetup([S.newScreen('THREE_GRAPH', ['PACE', 'TIMER', 'POWER', f])]); whole(drawWatch(setup, 0, sample('hills', setup, at)).svg, `${f} at ${at}`); }
});

test('every layout draws on every size of watch, with every look', () => {
  for (const [key, { kinds }] of Object.entries(S.LAYOUTS)) for (const [name, look] of Object.entries(LOOKS)) for (const mm of sizes) {
    const setup = S.newSetup([S.newScreen(key, [...kinds].map((kind, i) => (kind === 'g' ? 'GRAPH_PACE' : FIELDS[i * 5])), { ring: 'HEART', right: 'DISTANCE' })], { look });
    S.fillGoals(setup);
    const { svg, smallest } = drawWatch(setup, 0, sample('steady', setup), { mm });
    whole(svg, `${key} ${name} ${mm}`);
    assert.ok(smallest > 0, `${key} ${name} ${mm}`);
  }
});

test('every ring and bar draws, from nothing done to finished', () => {
  for (const ring of Object.keys(S.RINGS)) for (const right of Object.keys(S.RINGS)) for (const thick of [false, true]) {
    const setup = S.newSetup([S.newScreen('FOUR', FIELDS.slice(0, 4), { ring, right, thick, bar: S.BARS.at(-1) })]);
    S.fillGoals(setup);
    for (const at of [1, 2000, 19000]) whole(drawWatch(setup, 0, sample('fast', setup, at)).svg, `${ring} ${right}`);
  }
});

test('every icon a field, graph or layout asks for exists, in colour and plain', () => {
  for (const { icon } of [...Object.values(S.FIELDS), ...Object.values(S.GRAPHS)]) for (const kind of 'cp') assert.ok(icons.includes(`id="${kind}-${icon}"`), `${kind}-${icon}`);
});

test('a watch to tap has a button for each place, and says which is chosen', () => {
  const { setup, run } = TEMPLATES[0], { svg } = drawWatch(setup, 0, sample(run, setup), { interactive: true, selected: 2, label: 'A & "B"', describe: p => `Change <${p.f}>` });
  assert.equal(svg.match(/data-place=/g).length, setup.screens[0].places.length);
  assert.equal(svg.match(/aria-pressed="true"/g).length, 1);
  assert.ok(svg.includes('aria-label="A &amp; &quot;B&quot;"') && svg.includes('Change &lt;PACE&gt;'));
  assert.ok(!drawWatch(setup, 0, sample(run, setup), { label: '' }).svg.includes('aria-label='), 'a picture beside its name is silent');
});

test('colours can be read on what they sit on', () => {
  for (const light of [false, true]) for (const safe of [false, true]) {
    const palette = paletteOf({ light, safe });
    for (const [name, hex] of Object.entries(palette)) assert.ok(light ? brightness(hex) < 0.6 : brightness(hex) > 0.18, `${name} ${hex}`);
  }
  assert.equal(escape('<a href="x">&'), '&lt;a href=&quot;x&quot;&gt;&amp;');
  assert.ok(Object.keys(RUNS).length >= 5);
});
