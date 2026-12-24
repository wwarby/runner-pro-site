// The made-up runs and the watch drawings, without a browser: every field has something to show at any moment of any
// run, and every layout, field and choice draws without an error on every size of watch. How it looks is measured with
// real fonts in browser/spacing.spec.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// The drawings measure text on a canvas; here every character is a little over half its size wide
globalThis.document ??= {
  createElement: () => ({ getContext: () => ({ font: '', measureText(text) { return { width: String(text).length * 56 }; } }) }),
};

const S = await import('../assets/js/setup.js');
const { RUNS, sample, labelsOf, paceText } = await import('../assets/js/run.js');
const { drawWatch } = await import('../assets/js/watch.js');
const { TEMPLATES } = await import('../assets/js/templates.js');
const { default: watches } = await import('../assets/js/watches.js');
const { default: icons } = await import('../assets/js/icons.js');
const { default: cat } = await import('../assets/js/catalogue.js');
const { setups } = await import('./random.js');

const symbols = new Set([...icons.matchAll(/<symbol id="([^"]+)"/g)].map(m => m[1]));
const sizes = [...new Set(watches.filter(w => w.round).map(w => w.mm))];
const NONSENSE = /NaN|undefined|Infinity|\[object|="-\d[^"]*" (?:height|rx)=|(?:width|height|r)="-/;
const fieldKeys = Object.keys(S.FIELDS);

const full = (keys, more = {}) => {
  const setup = S.newSetup([S.newScreen('TWO', keys, more)]);
  setup.goals = { distance: 10000, time: 3600, pace: 300, power: 250 };
  return setup;
};

function draw(setup, state, mm, index = 0) {
  const { svg } = drawWatch(setup, index, state, { mm, interactive: true, label: 'screen', describe: place => place.f });
  assert.doesNotMatch(svg, NONSENSE, S.codeOf(setup));
  for (const [, name] of svg.matchAll(/href="#([^"]+)"/g)) assert.ok(symbols.has(name), `no icon ${name}`);
  const places = [...svg.matchAll(/data-place="(\d+)"/g)].map(m => Number(m[1])).sort((a, b) => a - b);
  assert.deepEqual(places, setup.screens[index].places.map((_, i) => i), S.codeOf(setup));
  return svg;
}

test('the catalogue has an icon for everything, in colour and plain', () => {
  for (const item of [...cat.fields, ...cat.graphs]) {
    assert.ok(symbols.has(`c-${item.icon}`) && symbols.has(`p-${item.icon}`), `${item.key}: ${item.icon}`);
    assert.ok(item.name && item.label && item.short && (item.group || item.key.startsWith('GRAPH_')), item.key);
  }
});

test('every field reads something sensible at any moment of every run, in km and miles', () => {
  const setup = full(['PACE', 'TIMER']);
  for (const run of Object.keys(RUNS)) {
    for (const units of ['km', 'miles']) {
      setup.run.units = units;
      for (const seconds of [1, 5, 30, 90, 600, RUNS[run].start, 7200, 20000, 90000]) {
        const state = sample(run, setup, seconds);
        for (const key of fieldKeys) {
          const value = state.fields[key], what = `${key}, ${run}, ${units}, ${seconds} s`;
          assert.ok(value, `${what}: nothing`);
          assert.match(value.text, /^(?!.*(NaN|undefined|Infinity)).+$/, what);
          assert.ok(value.reading === undefined || Number.isFinite(value.reading), `${what}: ${value.reading}`);
          for (const label of labelsOf(key, state)) assert.ok(label, what);
        }
        for (const [name, part] of Object.entries(state.progress)) assert.ok(part >= 0 && part <= 1, `${name} ${part} at ${seconds}`);
        for (const length of [0.1, 0.2, 1]) for (const bar of state.splits(length)) assert.ok(Number.isFinite(bar) && bar > 0, `${run} ${seconds}: split ${bar}`);
        assert.equal(state.fields.DISTANCE.unit, units === 'km' ? ' km' : ' mi');
      }
    }
  }
});

test('goal pace and power move what is measured against them, and nothing is shown without them', () => {
  const setup = full(['PACE', 'TIMER']);
  setup.run.units = 'km';
  const with_ = sample('steady', setup).fields;
  setup.goals = { distance: 0, time: 0, pace: 0, power: 0 };
  const without = sample('steady', setup).fields;
  for (const key of ['AHEAD_TIME', 'AHEAD_DISTANCE', 'TO_GO']) {
    assert.notEqual(with_[key].text, '--', key);
    assert.equal(without[key].text, '--', key);
  }
  assert.equal(paceText(299.6), '5:00');
});

test('every field draws in every kind of place on every size of watch', () => {
  for (const key of fieldKeys) {
    for (const layout of ['TWO', 'NINE', 'LINES']) {
      const name = layout === 'LINES' ? Object.values(S.LAYOUTS).find(l => l.kinds.includes('l')).key : layout;
      const setup = S.newSetup([S.newScreen(name, Array(S.kindsOf(name).length).fill(key))]);
      const state = sample('steady', setup);
      for (const mm of sizes) draw(setup, state, mm);
    }
  }
});

test('every layout draws with every ring, bar, graph and empty reading', () => {
  const graphs = Object.keys(S.GRAPHS);
  for (const { key, kinds } of Object.values(S.LAYOUTS)) {
    for (const ring of Object.keys(S.RINGS)) {
      for (const graph of kinds.includes('g') ? graphs : [null]) {
        const setup = S.newSetup([S.newScreen(key, [...kinds].map((kind, i) => (kind === 'g' ? graph : fieldKeys[i * 7])), { ring, right: ring === 'NOTHING' ? 'NOTHING' : 'HEART', thick: true, bar: S.BARS[1] })]);
        S.fillGoals(setup);
        for (const seconds of [2, RUNS.hills.start]) for (const light of [false, true]) {
          setup.look.light = light;
          for (const mm of [sizes[0], sizes.at(-1)]) draw(setup, sample('hills', setup, seconds), mm);
        }
      }
    }
  }
});

test('thousands of random setups draw, on every screen they have', () => {
  const runs = Object.keys(RUNS);
  setups(7, 1500).forEach((setup, n) => {
    const state = sample(runs[n % runs.length], setup, 20 + (n * 97) % 8000);
    setup.screens.forEach((_, i) => draw(setup, state, sizes[n % sizes.length], i));
  });
});

test('every template draws on every supported watch', () => {
  for (const { setup, run } of TEMPLATES) for (const mm of sizes) setup.screens.forEach((_, i) => draw(setup, sample(run, setup), mm, i));
});

test('the watch list is sound', () => {
  assert.ok(watches.length >= 86, 'watches have gone missing from the list');
  assert.equal(new Set(watches.map(w => w.id)).size, watches.length);
  for (const w of watches) assert.ok(w.name && w.mm > 20 && w.mm < 45 && typeof w.round === 'boolean', w.id);
  // The watch a new visitor starts on
  assert.ok(watches.some(w => w.id === 'epix2' && w.round));
});

test('a row too full to fit is drawn anyway, as on the watch, and never with NaN', () => {
  // Seven across a 27.9 mm watch: once drew NaN positions
  const { setup } = S.readCode('RPB1-ytI_gET9Qcrqx5t6UhOgffRystLcugSwtoCwOJmeMChOd4CSMX_eJpnnV9sRnGzdPUCZvkVAGj2YqgLEOIU2InlgjNHX5tjrgyv-Ul7A');
  S.fillGoals(setup);
  for (const run of Object.keys(RUNS)) setup.screens.forEach((_, i) => draw(setup, sample(run, setup), 27.9, i));
});
