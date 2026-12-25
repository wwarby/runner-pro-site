// Keeps the site's languages in step with the English: npm ci once, then
//   node scripts/languages.js                    makes each language's pages and says what's missing or wrong
//   node scripts/languages.js --todo de          what German still needs, as JSON { key: English }
//   node scripts/languages.js --add de words.json   puts translations, { key: words }, into _data/i18n/de.yml
//   node scripts/languages.js --translated       when every language is right: remembers the English they were made from
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';

const SITE = join(import.meta.dirname, '..'), SEEN = 'scripts/translated-from.json';
const PAGES = { home: '', setup: 'setup/', help: 'help/' };
const read = path => readFileSync(join(SITE, path), 'utf8');
export const languages = parse(read('_data/languages.yml')), others = languages.filter(l => l.code !== 'en');

// { a: { b: 'x' }, c: ['y'] } as { 'a.b': 'x', 'c.0': 'y' } and back
export const flat = (value, key = '') => (typeof value === 'object' && value ? Object.assign({}, ...Object.entries(value).map(([name, part]) => flat(part, key ? `${key}.${name}` : name))) : { [key]: value });
function deep(words, like) {
  const build = (part, key) => {
    if (typeof part !== 'object') return words[key];
    if (Array.isArray(part)) return part.map((x, i) => build(x, `${key}.${i}`));
    const own = isPlural(part) ? Object.keys(words).filter(k => k.startsWith(`${key}.`)).map(k => k.slice(key.length + 1)) : Object.keys(part);
    return Object.fromEntries(own.map(name => [name, build(part[name] ?? '', key ? `${key}.${name}` : name)]));
  };
  return build(like, '');
}

const isPlural = part => typeof part === 'object' && !Array.isArray(part) && 'other' in part && Object.keys(part).every(k => ['zero', 'one', 'two', 'few', 'many', 'other'].includes(k));
// The forms a language uses with whole numbers, and the ones that stand for a single number, whose words may leave it out
const counts = [...Array(101).keys()];
export function forms(language) {
  const rules = new Intl.PluralRules(language.hreflang), uses = Object.groupBy(counts, n => rules.select(n));
  return Object.fromEntries(Object.entries(uses).map(([form, numbers]) => [form, numbers.length === 1]));
}

// Everything to translate: the pages' words (404.html is only in English) and the catalogue's names
export function english() {
  const { notfound, ...pages } = parse(read('_data/i18n/en.yml')), cat = JSON.parse(read('_data/catalogue.json'));
  const named = list => Object.fromEntries(list.map(x => [x.key, x.name]));
  return { ...pages, names: { groups: Object.fromEntries(cat.fields.map(f => [f.group, f.group])), fields: named(cat.fields), layouts: named(cat.layouts), graphs: named(cat.graphs), rings: named(cat.rings) } };
}
// The same, key by key, with the plural forms a language needs
export function needed(language) {
  const all = flat(english()), out = {};
  for (const [key, words] of Object.entries(all)) {
    const stem = key.replace(/\.[^.]+$/, '');
    if (!(`${stem}.other` in all && `${stem}.one` in all)) out[key] = words;
    else if (key.endsWith('.other')) for (const [form, single] of Object.entries(forms(language))) out[`${stem}.${form}`] = single && form === 'one' ? all[`${stem}.one`] : words;
  }
  return out;
}
export const translations = code => (existsSync(join(SITE, `_data/i18n/${code}.yml`)) ? parse(read(`_data/i18n/${code}.yml`)) : {});

const holes = words => (words.match(/\{\w+\}/g) ?? []).sort().join(' ');
const numbers = words => (words.replace(/\{\w+\}/g, '').match(/\d+/g) ?? []).sort().join(' ');
const BRANDS = ['Runner Pro', 'Walker Pro', 'Garmin', 'Connect IQ', 'Body Battery', 'Forerunner', 'fēnix', 'Venu'];
// Wide letters take two places in search results
export const width = words => [...words].reduce((sum, c) => sum + (/[\u1100-\u11ff\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/.test(c) ? 2 : /\p{M}/u.test(c) ? 0 : 1), 0);

// What's wrong with a language's words
export function faults(language, have = flat(translations(language.code))) {
  const want = needed(language), found = [];
  for (const [key, words] of Object.entries(want)) {
    const ours = have[key];
    if (typeof ours !== 'string' || !ours.trim()) { found.push(`${key} is missing`); continue; }
    // A form for one number alone, such as Hebrew's "two screens", can say it in words
    const single = forms(language)[key.split('.').at(-1)] === true;
    if (holes(ours) !== holes(words) && !(single && !holes(ours))) found.push(`${key} has ${holes(ours) || 'nothing'} to fill in, not ${holes(words) || 'nothing'}: ${ours}`);
    if (numbers(ours) !== numbers(words) && !single) found.push(`${key} has the numbers ${numbers(ours) || 'none'}, not ${numbers(words) || 'none'}: ${ours}`);
    for (const brand of BRANDS) if (words.includes(brand) && !ours.includes(brand)) found.push(`${key} doesn't say ${brand}: ${ours}`);
    if (/[<>]|&\w+;/.test(ours)) found.push(`${key} has HTML: ${ours}`);
    if (/—| - /.test(ours)) found.push(`${key} has a dash for a pause: ${ours}`);
    if (ours !== ours.trim() || /  /.test(ours)) found.push(`${key} has a stray space: ${ours}`);
    if (/(^|\.)title$/.test(key) && key.split('.').length === 2 && (width(ours) > 60 || width(ours) < 25)) found.push(`${key} is ${width(ours)} wide, not 25 to 60: ${ours}`);
    if (/^(home|setup|help)\.description$/.test(key) && (width(ours) > 160 || width(ours) < 100)) found.push(`${key} is ${width(ours)} wide, not 100 to 160: ${ours}`);
  }
  for (const key of Object.keys(have)) if (!(key in want)) found.push(`${key} isn't used`);
  return found;
}
// The keys whose English has changed since it was translated
export function changed() {
  const seen = existsSync(join(SITE, SEEN)) ? JSON.parse(read(SEEN)) : {}, now = flat(english());
  return Object.keys(now).filter(key => seen[key] !== now[key]);
}
export const pageOf = (language, name) => `---\nlayout: ${name}\nlang: "${language.code}"\nstrings: ${name}\nroot: "${'../'.repeat((language.slug ? 1 : 0) + (PAGES[name] ? 1 : 0))}"\n---\n`;
export const pages = () => languages.flatMap(l => Object.entries(PAGES).map(([name, path]) => [`${l.slug ? `${l.slug}/` : ''}${path}index.html`, pageOf(l, name)]));

function add(code, file) {
  const language = languages.find(l => l.code === code), words = { ...flat(translations(code)), ...JSON.parse(readFileSync(file, 'utf8')) }, want = needed(language);
  const kept = Object.fromEntries(Object.entries(words).filter(([key]) => key in want));
  writeFileSync(join(SITE, `_data/i18n/${code}.yml`), `# ${language.name}, from en.yml: see Languages in the README\n${stringify(deep(kept, english()), { lineWidth: 0, version: '1.1' })}`);
}

if (process.argv[1] === import.meta.filename) {
  const [what, code, file] = process.argv.slice(2);
  if (what === '--todo') {
    const language = languages.find(l => l.code === code), have = flat(translations(code)), old = changed();
    console.log(JSON.stringify(Object.fromEntries(Object.entries(needed(language)).filter(([key]) => !(key in have) || old.includes(key))), null, 1));
  } else if (what === '--add') {
    add(code, file);
    console.log(faults(languages.find(l => l.code === code)).join('\n') || 'All there');
  } else {
    for (const [path, text] of pages()) { mkdirSync(dirname(join(SITE, path)), { recursive: true }); writeFileSync(join(SITE, path), text); }
    const wrong = others.map(l => [l.code, faults(l)]).filter(([, list]) => list.length);
    for (const [name, list] of wrong) console.log(`${name}: ${list.length} to put right\n  ${list.slice(0, 12).join('\n  ')}`);
    if (what === '--translated' && !wrong.length) writeFileSync(join(SITE, SEEN), `${JSON.stringify(flat(english()), null, 1)}\n`);
    const old = changed();
    console.log(old.length ? `The English has changed since it was translated: ${old.slice(0, 20).join(', ')}` : 'Every language is up to date');
  }
}
