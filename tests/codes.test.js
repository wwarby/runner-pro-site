// The site reads and makes the same codes as the app, whichever release made them
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import cat from '../assets/js/catalogue.js';
import { encode, read } from '../assets/js/setup-code.js';
import * as S from '../assets/js/setup.js';
import { TEMPLATES } from '../assets/js/templates.js';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url)));

test('makes the reference codes, through its own kind of setup too', () => {
  for (const [name, { code, values }] of Object.entries(load('codes.json'))) {
    assert.equal(encode(cat, values), code, name);
    assert.equal(S.codeOf(S.readCode(code).setup), code, name);
  }
});

for (const file of ['setup-codes-1.json', 'setup-codes-from-later.json']) {
  test(`opens every code in ${file}`, () => {
    const { codes } = load(file);
    assert.ok(codes.length);
    for (const { code, values } of codes) {
      const found = read(cat, code);
      if (values) assert.deepEqual(found.values.slice(0, values.length), values, code);
      const again = S.codeOf(S.readCode(code).setup);
      assert.deepEqual(read(cat, again).values, found.values, code);
    }
  });
}

test('templates survive the trip and fit', () => {
  assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length);
  for (const { id, setup } of TEMPLATES) {
    const code = S.codeOf(setup);
    assert.ok(code.length < 100, id);
    assert.deepEqual(S.readCode(code).setup, setup, id);
    for (const screen of setup.screens) assert.equal(screen.places.length, S.kindsOf(screen.layout).length, id);
  }
});

test('says no to anything that is not a whole code', () => {
  const code = S.codeOf(TEMPLATES[0].setup);
  const swapped = code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A');
  for (const text of ['', 'RP', 'hello', code.slice(0, -1), code.slice(1), code + code, swapped]) assert.equal(S.readCode(text), null, text);
  assert.ok(S.readCode(`https://runner-pro.wwarby.com/setup/#c=${code}`));
  assert.ok(S.readCode(` ${code}\n`));
});

test('moving and removing screens keeps the ones chosen for laps and climbs', () => {
  const setup = structuredClone(TEMPLATES.find(t => t.id === 'long-everything').setup);
  Object.assign(setup.change, { lap: 3, climb: 2 });
  S.reorderScreens(setup, [2, 0]);
  assert.deepEqual([setup.change.lap, setup.change.climb, setup.screens.length], [1, 0, 2]);
});
