// Every language has every word, with its numbers and blanks, and the menus lead to the same page in each
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { changed, faults, forms, languages, others, pages, translations } from '../scripts/languages.js';

const ROOT = join(import.meta.dirname, '..');

test('every language has every word, with the same blanks, numbers and names', () => {
  for (const language of others) assert.deepEqual(faults(language), [], language.name);
});
test('no English has changed since it was translated', () => {
  assert.deepEqual(changed(), [], 'see Languages in the README');
});
test('every language has its pages', () => {
  for (const [path, text] of pages()) assert.equal(existsSync(join(ROOT, path)) && readFileSync(join(ROOT, path), 'utf8'), text, `${path}: run node scripts/languages.js`);
});
test('numbers get the form of the word that goes with them', () => {
  const { setup } = translations('pl'), rules = new Intl.PluralRules('pl');
  assert.deepEqual([1, 3, 5, 22].map(n => setup.screens[rules.select(n)]), ['{count} ekran', '{count} ekrany', '{count} ekranów', '{count} ekrany']);
  assert.deepEqual(Object.keys(forms(languages.find(l => l.code === 'ja'))), ['other']);
});
test('the menus offer every language, on the page you are on', () => {
  for (const [path] of pages()) {
    const html = readFileSync(join(ROOT, '_site', path), 'utf8'), own = languages.find(l => l.slug && path.startsWith(`${l.slug}/`)) ?? languages[0], at = `https://x/${path.replace('index.html', '')}`;
    const suffix = path.replace('index.html', '').replace(new RegExp(`^${own.slug || '-'}/`), '');
    const wanted = languages.map(l => [`https://x/${l.slug && `${l.slug}/`}${suffix}`, l.code]);
    const menus = [...html.matchAll(/<select data-languages[\s\S]*?<\/select>/g)].map(([menu]) => [...menu.matchAll(/value="([^"]*)" data-language="([^"]*)"/g)].map(([, to, code]) => [new URL(to, at).href, code]));
    assert.deepEqual(menus, [wanted, wanted], path);
    assert.deepEqual([...html.matchAll(/<a href="([^"]*)"[^>]* data-language="([^"]*)"/g)].map(([, to, code]) => [new URL(to, at).href, code]), wanted, path);
    for (const [, code] of html.matchAll(/<option [^>]*data-language="([^"]*)"[^>]* selected>/g)) assert.equal(code, own.code, path);
  }
});
