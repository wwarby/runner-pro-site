// What scripts/sync_app.py copies from the app is up to date and unedited. Needs a checkout of the app beside this one
// (or RUNNER_PRO set to one). It's private, so where it isn't there, as on GitHub, these are skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cat from '../assets/js/catalogue.js';
import watches from '../assets/js/watches.js';
import { table } from './watch-reader.js';

const site = fileURLToPath(new URL('../', import.meta.url));
const app = resolve(process.env.RUNNER_PRO ?? resolve(site, '../runner-pro'));
const skip = existsSync(resolve(app, 'docs/catalogue.json')) ? false : 'no checkout of the app here';
const read = (root, path) => readFileSync(resolve(root, path), 'utf8');

test('the code writer and the catalogue are the app\'s own', { skip }, () => {
  assert.equal(read(site, 'assets/js/setup-code.js'), read(app, 'web/setup-code.js'));
  assert.deepEqual(cat, JSON.parse(read(app, 'docs/catalogue.json')));
  assert.deepEqual(JSON.parse(read(site, '_data/catalogue.json')), cat);
});

test('the watches are the ones the app is built for', { skip }, () => {
  const built = [...read(app, 'manifest.xml').matchAll(/<iq:product id="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(watches.map(w => w.id).sort(), built.sort());
  assert.deepEqual(JSON.parse(read(site, '_data/watches.json')), watches);
});

test('the frozen codes here are the ones the app has', { skip }, () => {
  for (const name of readdirSync(resolve(app, 'tests/fixtures')).filter(n => n.endsWith('.json'))) {
    assert.equal(read(site, `tests/${name}`), read(app, `tests/fixtures/${name}`), name);
  }
});

test('the watch the tests read codes with is the one the app has', { skip }, () => {
  assert.deepEqual(table, JSON.parse(read(app, 'resources/tables/setupTable.json')));
});

test('the home page\'s colours are the watch\'s', { skip }, () => {
  const theme = read(app, 'source/Theme.mc').toLowerCase();
  const script = read(site, 'assets/js/watch.js');
  for (const [, list] of script.matchAll(/const (?:DARK|LIGHT|DARK_SAFE|LIGHT_SAFE) = list\(([^)]+)\);/g)) {
    for (const [, hex] of list.matchAll(/'([0-9a-f]{6})'/g)) assert.ok(theme.includes(`0x${hex}`), `Theme.mc has no ${hex}`);
  }
});
