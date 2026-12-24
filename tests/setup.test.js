// What a setup holds, and what the designer does to it
import assert from 'node:assert/strict';
import { test } from 'node:test';
import cat from '../assets/js/catalogue.js';
import * as S from '../assets/js/setup.js';
import { GROUPS, LOOKS, TEMPLATES, templateOf } from '../assets/js/templates.js';

const FIELDS = Object.keys(S.FIELDS), GRAPHS = Object.keys(S.GRAPHS), LAYOUTS = Object.keys(S.LAYOUTS);
const placesFor = (layout, from = 0) => [...S.kindsOf(layout)].map((kind, i) => (kind === 'g' ? GRAPHS[(from + i) % GRAPHS.length] : FIELDS[(from + i) % FIELDS.length]));
const sameAfterCode = setup => assert.deepEqual(S.readCode(S.codeOf(setup)).setup, setup);

test('every layout, field, graph, ring and bar survives a setup code', () => {
  for (const [n, layout] of LAYOUTS.entries()) sameAfterCode(S.newSetup([S.newScreen(layout, placesFor(layout, n * 7))]));
  for (let i = 0; i < FIELDS.length; i += 9) sameAfterCode(S.newSetup([S.newScreen('NINE', placesFor('NINE', i))]));
  for (const f of GRAPHS) sameAfterCode(S.newSetup([S.newScreen('THREE_GRAPH', ['PACE', 'TIMER', 'POWER', f])]));
  for (const ring of Object.keys(S.RINGS)) for (const thick of ring === S.NOTHING ? [false] : [false, true]) sameAfterCode(S.newSetup([S.newScreen('TWO', ['PACE', 'TIMER'], { ring, thick })]));
  for (const bar of S.BARS) sameAfterCode(S.newSetup([S.newScreen('TWO', ['PACE', 'TIMER'], { bar })]));
});

test('every way to show one field survives a setup code', () => {
  for (const show of [undefined, ...S.SHOWS]) for (const auto of [undefined, ...S.AUTOS]) {
    const f = { f: 'PACE', ...(show && { show }), ...(auto && { auto }) };
    sameAfterCode(S.newSetup([S.newScreen('TWO', [f, 'TIMER'])]));
  }
  for (let colour = 1; colour <= 64; colour++) sameAfterCode(S.newSetup([S.newScreen('TWO', [{ f: 'PACE', colour }, { f: 'TIMER', colour, auto: 'box' }])]));
});

test('every shared setting survives a setup code', () => {
  const screens = () => [S.newScreen('TWO', ['PACE', 'TIMER']), S.newScreen('TWO', ['POWER', 'CLOCK'])];
  const ways = { look: { light: [true], show: S.SHOWS, iconColours: [false], lines: S.LINES, width: [0, 1, 2], auto: S.AUTOS, units: [true], safe: [true] },
    change: { seconds: S.SECONDS, tap: [true, false], lap: [0, 1, 2], climb: [0, 1, 2], stop: [true, false] },
    run: { units: S.UNITS, pace: S.SMOOTHING, heart: S.SMOOTHING, cadence: S.SMOOTHING, correct: [true, false] } };
  for (const [part, names] of Object.entries(ways)) for (const [name, values] of Object.entries(names)) for (const value of values) {
    const setup = S.newSetup(screens(), { [part]: { [name]: value } });
    assert.equal(S.readCode(S.codeOf(setup)).setup[part][name], value, `${part}.${name}`);
  }
  for (const rule of cat.rules) {
    const edges = rule.edges.map((edge, i) => (i ? edge : Math.max(rule.low, edge - 1)));
    const found = S.readCode(S.codeOf(Object.assign(S.newSetup(screens()), { edges: { [rule.key]: edges } }))).setup;
    assert.deepEqual(S.edgesOf(found, rule.key), edges, rule.key);
  }
});

test('the most anyone can choose still fits the settings box', () => {
  const places = [...'123456789'].map((_, i) => ({ f: FIELDS[93 - i], show: 'none', auto: 'box', colour: 64 - i }));
  const screens = Array.from({ length: S.SCREENS }, (_, i) => S.newScreen('NINE', [...places.slice(i), ...places.slice(0, i)], { ring: 'HEART', right: 'PACE', bar: 'LAP' }));
  const setup = S.newSetup(screens, { goals: { distance: 327000, time: 163800, pace: 1799, power: 999 }, change: { seconds: S.SECONDS.at(-1), lap: 6, climb: 5 }, run: { pace: 60, heart: 60, cadence: 60 } });
  for (const rule of cat.rules) setup.edges[rule.key] = rule.edges.map(edge => Math.min(rule.high, edge + 1));
  const code = S.codeOf(setup);
  assert.ok(code.length <= S.LONGEST, `${code.length} characters`);
  assert.deepEqual(S.readCode(code).setup.screens, screens);
});

test('nothing but a whole code opens', () => {
  const code = S.codeOf(TEMPLATES[0].setup);
  for (const wrong of ['', ' ', 'hello', 'RP', 'RP1', '#', 'https://example.com/', '🏃', null, undefined, 'RP'.repeat(5000)]) assert.equal(S.readCode(wrong), null, String(wrong).slice(0, 20));
  for (let i = 3; i < code.length; i++) assert.equal(S.readCode(code.slice(0, i)), null, `cut to ${i}`);
  let slipped = 0;
  for (let i = 2; i < code.length; i++) if (S.readCode(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1))) slipped++;
  assert.equal(slipped, 0, 'a wrong letter is noticed');
});

test('a code opens from a link and with spaces round it', () => {
  const { setup } = TEMPLATES[3], code = S.codeOf(setup);
  for (const text of [` ${code}\n`, `c=${code}`, `https://runner-pro.wwarby.com/setup/#c=${code}`]) assert.deepEqual(S.readCode(text)?.setup, setup, text);
});

test('another layout keeps the fields and never repeats one', () => {
  for (const from of LAYOUTS) for (const to of LAYOUTS) {
    const screen = S.newScreen(from, placesFor(from)), before = screen.places.filter(p => !S.isGraph(p.f)).map(p => p.f);
    S.changeLayout(screen, to);
    assert.equal(screen.places.length, S.kindsOf(to).length);
    screen.places.forEach((p, i) => assert.equal(S.isGraph(p.f), S.kindsOf(to)[i] === 'g', `${from} to ${to}`));
    const after = screen.places.filter(p => !S.isGraph(p.f)).map(p => p.f);
    assert.ok(after.every(Boolean), `${from} to ${to} has a field in every place`);
    assert.equal(new Set(after).size, after.length, `${from} to ${to}`);
    assert.deepEqual(after.slice(0, before.length), before.slice(0, after.length));
  }
});

test('the screens for laps and climbs follow their screen about', () => {
  const setup = S.newSetup(['PACE', 'TIMER', 'POWER'].map(f => S.newScreen('TWO', [f, 'CLOCK'])), { change: { lap: 3, climb: 1 } });
  S.reorderScreens(setup, [2, 0, 1]);
  assert.deepEqual(setup.screens.map(s => s.places[0].f), ['POWER', 'PACE', 'TIMER']);
  assert.deepEqual([setup.change.lap, setup.change.climb], [1, 2]);
  S.reorderScreens(setup, [1, 2]);
  assert.deepEqual([setup.change.lap, setup.change.climb], [0, 1], 'a removed screen is no longer chosen');
});

test('goals are filled in only when something shows them', () => {
  const goals = (more, f = 'PACE') => { const setup = S.newSetup([S.newScreen('TWO', [f, 'TIMER'], more)]); S.fillGoals(setup); return setup.goals; };
  assert.deepEqual(goals({}), { distance: 0, time: 0, pace: 0, power: 0 });
  assert.equal(goals({ ring: 'DISTANCE' }).distance, S.FIRST_GOALS.distance);
  assert.equal(goals({ bar: 'TIME' }).time, S.FIRST_GOALS.time);
  assert.equal(goals({ ring: 'HEART', right: 'TIME' }).time, S.FIRST_GOALS.time);
  assert.equal(goals({}, 'TO_GO').distance, S.FIRST_GOALS.distance);
  assert.equal(goals({ right: 'DISTANCE' }).distance, 0, 'a right half without a left one is not shown');
});

test('colours are the 64 every watch can show', () => {
  const all = Array.from({ length: 64 }, (_, i) => S.colourHex(i + 1));
  assert.equal(new Set(all).size, 64);
  assert.deepEqual([all[0], all[3], all[63]], ['#000000', '#0000ff', '#ffffff']);
  for (const hex of all) assert.match(hex, /^#(00|55|aa|ff){3}$/);
});

test('every template is found by its id, has a group and a look, and needs nothing filled in', () => {
  for (const template of TEMPLATES) {
    assert.equal(templateOf(template.id), template);
    assert.ok(GROUPS.includes(template.group), template.id);
    const filled = structuredClone(template.setup);
    S.fillGoals(filled);
    assert.deepEqual(filled, template.setup, template.id);
    for (const { places, layout } of template.setup.screens) {
      assert.equal(new Set(places.map(p => p.f)).size, places.length, `${template.id} shows nothing twice`);
      places.forEach((p, i) => assert.equal(S.isGraph(p.f), S.kindsOf(layout)[i] === 'g', template.id));
    }
  }
  for (const group of GROUPS) assert.ok(TEMPLATES.some(t => t.group === group), group);
  assert.equal(templateOf('no-such'), undefined);
  assert.ok(Object.keys(LOOKS).length >= 6);
});
