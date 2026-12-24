// The promise the site has to keep for ever: a setup code means the same thing to every version of the site and on every
// watch, older and newer. The frozen files in fixtures/ say what it meant when it was made.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import cat from '../assets/js/catalogue.js';
import { encode, read } from '../assets/js/setup-code.js';
import * as S from '../assets/js/setup.js';
import { TEMPLATES } from '../assets/js/templates.js';
import { frozen, watchReads, watchShows } from './watch-reader.js';
import { random, setups } from './random.js';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const corpora = readdirSync(new URL('.', import.meta.url)).filter(name => /^setup-codes-.*\.json$/.test(name));
const released = corpora.flatMap(name => load(name).codes.map(c => c.code));
const sample = setups(1, 4000);

// What a setup holds, as the watch would name it
function asShown(setup) {
  return setup.screens.map(screen => ({
    layout: screen.layout, ring: screen.ring,
    right: screen.ring === S.NOTHING ? S.NOTHING : screen.right,
    thick: screen.ring !== S.NOTHING && screen.thick,
    bar: screen.bar, places: screen.places,
  }));
}

test('the catalogue only ever grows: nothing the first release knows has moved, changed or gone', () => {
  const now = list => Object.fromEntries(list.map(x => [x.key, x.id]));
  for (const kind of ['fields', 'graphs', 'rings']) {
    for (const [key, id] of Object.entries(frozen[kind])) assert.equal(now(cat[kind])[key], id, `${kind} ${key}`);
    const ids = cat[kind].map(x => x.id);
    assert.equal(new Set(ids).size, ids.length, `two of the ${kind} share an id`);
  }
  for (const [key, { id, kinds }] of Object.entries(frozen.layouts)) {
    const layout = cat.layouts.find(l => l.key === key);
    assert.deepEqual([layout?.id, layout?.kinds], [id, kinds], key);
    assert.equal(layout.rows.reduce((n, row) => n + row.places, 0), kinds.length, `${key}: a place for every kind`);
    assert.equal(layout.rows.reduce((n, row) => n + row.share, 0), 1000, `${key}: rows fill the screen`);
  }
  for (const id of frozen.bars) assert.ok(cat.bars.includes(id), `bar ${id}`);
  const settings = Object.fromEntries([...cat.look, ...cat.run].map(x => [x.key, x]));
  for (const [key, was] of Object.entries(frozen.settings)) {
    assert.equal(settings[key]?.at, was.at, key);
    assert.ok(settings[key].count >= was.count, `${key} has lost a choice`);
    if (was.values) assert.deepEqual(settings[key].values.slice(0, was.values.length), was.values, key);
  }
  for (const [key, was] of Object.entries(frozen.goals)) {
    const { at, max, step } = cat.goals.find(g => g.key === key);
    assert.deepEqual({ at, max, step }, was, key);
  }
  for (const [key, was] of Object.entries(frozen.rules)) {
    const { at, low, high, edges } = cat.rules.find(r => r.key === key);
    assert.deepEqual({ at, low, high, edges }, was, key);
  }
  assert.deepEqual(cat.screen, frozen.screen);
  assert.deepEqual(cat.code[0], frozen.release, 'what the first release packs into a code is frozen');
  assert.ok(cat.longestCode <= 256, 'the longest code still fits the settings box');
});

test('the watch reads every code ever released as the site does', () => {
  assert.ok(released.length >= 30);
  for (const code of released) {
    const watch = watchReads(code), site = read(cat, code);
    assert.ok(watch, code);
    assert.ok(site, code);
    assert.deepEqual(watch.values, site.values.slice(0, watch.values.length), code);
    assert.equal(watch.newer, site.newer, code);
  }
});

test('a code from a later release opens, says it holds more, and survives being edited', () => {
  const later = load('setup-codes-from-later.json').codes.map(c => c.code);
  assert.ok(later.some(code => S.readCode(code).newer));
  for (const code of later) {
    const { setup } = S.readCode(code);
    for (const screen of setup.screens) {
      assert.equal(screen.places.length, S.kindsOf(screen.layout).length, code);
      for (const place of screen.places) assert.ok(S.itemOf(place.f), code);
    }
    S.changeLayout(setup.screens[0], 'TWO');
    assert.deepEqual(watchShows(S.codeOf(setup)).screens, asShown(setup), code);
  }
});

test('the watch shows exactly the setup the site holds, for every template and thousands of random ones', () => {
  for (const setup of [...TEMPLATES.map(t => t.setup), ...sample]) {
    const code = S.codeOf(setup), shows = watchShows(code);
    assert.ok(shows, code);
    assert.deepEqual(shows.screens, asShown(setup), code);
    assert.equal(shows.newer, false, code);
    assert.deepEqual(shows.values, S.toValues(setup).slice(0, shows.values.length), code);
    assert.ok(code.length <= cat.longestCode, `${code.length} characters`);
  }
});

test('a setup comes back from its code just as it went in', () => {
  for (const setup of sample) {
    const code = S.codeOf(setup);
    const { setup: back } = S.readCode(code);
    assert.equal(S.codeOf(back), code);
    assert.deepEqual(asShown(back), asShown(setup), code);
    for (const part of ['look', 'change', 'run', 'goals', 'edges']) assert.deepEqual(back[part], setup[part], `${part} ${code}`);
  }
});

test('the longest setup anyone can make fits the settings box', () => {
  const next = random(5);
  let longest = 0;
  for (const setup of setups(2, 300)) {
    setup.screens = Array.from({ length: S.SCREENS }, () => structuredClone(setup.screens[0]));
    for (const screen of setup.screens) {
      Object.assign(screen, S.newScreen('NINE', Array.from({ length: 9 }, () => ({ f: 'GPS', show: 'none', colour: 1 + Math.floor(next() * 64), auto: 'box' })), { ring: 'CHARGE', right: 'CHARGE', thick: true, bar: 'DISTANCE' }));
    }
    for (const { key, max } of cat.goals) setup.goals[{ GOAL_METRES: 'distance', GOAL_SECONDS: 'time', TARGET_PACE: 'pace', TARGET_POWER: 'power' }[key]] = max;
    for (const rule of cat.rules) setup.edges[rule.key] = rule.edges.map(() => rule.high);
    const code = S.codeOf(setup);
    assert.ok(watchReads(code), code);
    longest = Math.max(longest, code.length);
  }
  assert.ok(longest <= 256, `${longest} characters`);
});

test('a code copied with anything round it still opens', () => {
  for (const setup of sample.slice(0, 200)) {
    const code = S.codeOf(setup), broken = code.match(/.{1,16}/g).join('\n');
    for (const text of [` ${code} `, `\t${code}\r\n`, `“${code}”`, `'${code}'`, `\u200b${code}\u00a0`, broken,
      `https://runner-pro.wwarby.com/setup/#c=${code}`, `https://runner-pro.wwarby.com/setup/#c=${code}&utm=x`, `c=${code}`]) {
      assert.equal(S.codeOf(S.readCode(text).setup), code, JSON.stringify(text));
      assert.deepEqual(watchReads(text), watchReads(code), JSON.stringify(text));
    }
  }
});

test('a damaged code is turned down, by the site and the watch alike', () => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  for (const setup of sample.slice(0, 40)) {
    const code = S.codeOf(setup), original = read(cat, code);
    for (let n = 0; n < code.length; n++) {
      assert.equal(read(cat, code.slice(0, n)), null, `first ${n} of ${code}`);
      assert.equal(watchReads(code.slice(0, n)), null, `first ${n} of ${code}`);
    }
    for (let i = 2; i < code.length; i++) {
      for (const letter of alphabet) {
        if (letter === code[i]) continue;
        const damaged = code.slice(0, i) + letter + code.slice(i + 1), found = read(cat, damaged);
        // The last letter can have bits to spare, which change nothing
        if (found) assert.deepEqual(found, original, damaged);
        assert.equal(Boolean(watchReads(damaged)), Boolean(found), damaged);
      }
    }
  }
});

test('nonsense is refused without an error', () => {
  const next = random(9);
  const junk = 'RPrp0123456789ABCxyz-_=c&#%? \n"<>{}é🏃';
  for (let n = 0; n < 20000; n++) {
    const text = (n % 2 ? 'RP' : '') + Array.from({ length: Math.floor(next() * 90) }, () => junk[Math.floor(next() * junk.length)]).join('');
    assert.doesNotThrow(() => S.readCode(text), text);
  }
  for (const text of ['', ' ', 'RP', 'RP====', 'c=', '#c=', 'null', 'undefined', 'RP'.repeat(5000)]) assert.equal(S.readCode(text), null, text.slice(0, 20));
});

test('a later release can add a field without breaking a code this site makes or reads', () => {
  // A second release as docs/setup-code.md describes it: one new field, with an older one to stand in for it
  const first = cat.code[0], later = { ...cat, code: [first, { fields: [frozen.fields.PACE], size: first.size }] };
  const added = frozen.fields.GPS + 1;
  for (const setup of sample.slice(0, 300)) {
    const values = S.toValues(setup), { countAt, base, stride, at } = cat.screen;
    assert.equal(encode(later, values), S.codeOf(setup), 'using nothing new, the code is the same as before');
    const screen = base + stride * (values[countAt] - 1), kinds = S.kindsOf(setup.screens.at(-1).layout);
    const slot = kinds.indexOf('n');
    if (slot < 0) continue;
    values[screen + at.places + slot] = added;
    const code = encode(later, values);
    const now = read(cat, code);
    assert.ok(now.newer, code);
    assert.equal(now.values[screen + at.places + slot], frozen.fields.PACE, 'the older site shows the stand-in');
    assert.equal(watchReads(code).values[screen + at.places + slot], frozen.fields.PACE, 'so does the older watch');
    assert.ok(watchReads(code).newer);
    assert.equal(read(later, code).values[screen + at.places + slot], added, 'the newer site shows the new field');
  }
});

test('a new setup is what the watch starts with', () => {
  const setup = S.newSetup([S.newScreen('TWO', ['PACE', 'TIMER'])]);
  const shows = watchShows(S.codeOf(setup));
  for (const { key, default: choice, values } of [...cat.look, ...cat.run]) assert.equal(shows.settings[key], values ? values[choice] : choice, key);
  assert.deepEqual(Object.values(shows.goals), [0, 0, 0, 0]);
});
