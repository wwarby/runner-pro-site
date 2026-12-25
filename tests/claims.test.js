// What the pages say and ask for, held to what's really there (the rest of the built site: pages.test.js)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import cat from '../assets/js/catalogue.js';
import icons from '../assets/js/icons.js';
import watches from '../assets/js/watches.js';
import { SCREENS } from '../assets/js/setup.js';

const root = join(import.meta.dirname, '..'), site = join(root, '_site');
const files = readdirSync(site, { recursive: true }).map(String).filter(f => statSync(join(site, f)).isFile());
const html = Object.fromEntries(files.filter(f => f.endsWith('.html')).map(f => [f, readFileSync(join(site, f), 'utf8')]));
const source = f => readFileSync(join(root, f), 'utf8');
const words = parse(source('_data/i18n/en.yml'));
const at = (object, path) => path.split('.').reduce((part, name) => part?.[name], object);
const NOT_PAGES = /<script[\s\S]*?<\/script>/g;

test('every icon a page asks for is in the sprite', () => {
  const ids = new Set([...icons.matchAll(/<symbol id="([^"]+)"/g)].map(m => m[1]));
  assert.ok(ids.size > 50);
  for (const [file, text] of Object.entries(html)) {
    for (const [, id] of text.replace(NOT_PAGES, '').matchAll(/<use href="#([^"]+)"/g)) assert.ok(ids.has(id), `${file} has no icon ${id}`);
  }
});
test('every word a page asks for is in the text file', () => {
  // Liquid leaves a missing word empty without a murmur
  const sources = ['_layouts/default.html', '_layouts/home.html', '_layouts/setup.html', '_layouts/help.html', '404.html'];
  for (const file of sources) {
    const text = source(file);
    const names = Object.fromEntries([...text.matchAll(/assign (\w+) = (?:site\.data\.i18n\[page\.lang\]|text)\.(\w+)/g)].map(m => [m[1], m[2]]));
    for (const [, name, path] of text.matchAll(/\{[{%][^}%]*?\b(t|c|s|h|home|own)\.([\w.]+)/g)) {
      if (!names[name] || (name === 'own' && file === '_layouts/default.html')) continue;
      assert.notEqual(at(words[names[name]], path), undefined, `${file}: ${names[name]}.${path}`);
    }
  }
  for (const page of ['home', 'setup', 'help', 'notfound']) assert.ok(words[page].title, `${page} has no title`);
});
test('the words agree with what the app has', () => {
  const all = JSON.stringify(words);
  for (const [, n] of all.matchAll(/(\d+) fields/g)) assert.equal(Number(n), cat.fields.length, 'fields');
  for (const [, n] of all.matchAll(/(\d+) layouts/g)) assert.equal(Number(n), cat.layouts.length, 'layouts');
  for (const [, n] of all.matchAll(/(\d+) (?:Garmin )?watches/g)) assert.equal(Number(n), watches.length, 'watches');
  const spelled = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
  for (const [, n] of all.matchAll(/\b(\w+) graphs, drawn/gi)) assert.equal(n.toLowerCase(), spelled[cat.graphs.length], 'graphs');
  for (const [, n] of all.matchAll(/up to (\w+) screens/gi)) assert.equal(n.toLowerCase(), spelled[SCREENS], 'screens');
});
