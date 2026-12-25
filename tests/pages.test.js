// The built pages: links, words, search engine details and sizes. Run jekyll build first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { parse } from 'yaml';
import { languages, width } from '../scripts/languages.js';

const SITE = join(import.meta.dirname, '../_site'), ADDRESS = 'https://runner-pro.wwarby.com';
const files = readdirSync(SITE, { recursive: true }).filter(f => statSync(join(SITE, f)).isFile()).map(f => f.replaceAll('\\', '/'));
const read = f => readFileSync(join(SITE, f), 'utf8');
const pages = Object.fromEntries(files.filter(f => f.endsWith('.html')).map(f => [f, read(f)]));
const found = Object.entries(pages).filter(([f]) => f !== '404.html');
const plain = html => html.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const all = (html, pattern) => [...html.matchAll(pattern)].map(m => plain(m[1]));
// Which language a page is in, and its words
const languageOf = f => languages.find(l => l.slug && f.startsWith(`${l.slug}/`)) ?? languages[0];
const words = Object.fromEntries(languages.map(l => [l.code, parse(readFileSync(join(SITE, `../_data/i18n/${l.code}.yml`), 'utf8'))]));
const meta = (html, name) => all(html, new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`, 'g'));

test('the pages are the ones we expect', () => {
  assert.deepEqual(Object.keys(pages).sort(), ['404.html', ...languages.flatMap(({ slug }) => ['', 'help/', 'setup/'].map(path => `${slug && `${slug}/`}${path}index.html`))].sort());
  assert.equal(read('CNAME').trim(), new URL(ADDRESS).hostname);
  for (const f of files) assert.ok(!/node_modules|tests\/|scripts\/|scratch|README|package/.test(f), `${f} is not for visitors`);
});

test('every link, picture, style, script and font leads somewhere', () => {
  const missing = [], exists = path => existsSync(join(SITE, path)) && (statSync(join(SITE, path)).isFile() || existsSync(join(SITE, path, 'index.html')));
  for (const [f, html] of Object.entries(pages)) {
    const links = [...all(html, /(?:href|src)="([^"]*)"/g), ...all(html, /srcset="([^"]*)"/g).flatMap(set => set.split(',').map(x => x.trim().split(' ')[0]))];
    for (const link of links) {
      if (/^https:/.test(link)) { assert.match(link, /^https:\/\/([a-z-]+\.)?wwarby\.com(\/|$)/, `${f} links to ${link}`); continue; }
      const [path, anchor] = link.split('#'), to = path === '' ? f : normalize(join(path.startsWith('/') ? '' : dirname(f), path));
      if (path && !exists(to)) missing.push(`${f}: ${link}`);
      const page = pages[to] ?? pages[normalize(join(to, 'index.html'))];
      // The setup page opens templates, layouts and codes from what follows the #
      if (anchor && page && !page.includes('id="setup-page"') && !/setup/.test(to) && !/^[cp]-/.test(anchor) && !page.includes(`id="${anchor}"`)) missing.push(`${f}: ${link}`);
    }
  }
  for (const f of files.filter(x => x.endsWith('.css'))) for (const url of all(read(f), /url\(["']?([^"')]+)/g)) if (!/^(data:|#)/.test(url) && !exists(normalize(join(dirname(f), url)))) missing.push(`${f}: ${url}`);
  for (const f of files.filter(x => x.endsWith('.js'))) for (const path of all(read(f), /from '(\.[^']+)'/g)) if (!exists(normalize(join(dirname(f), path)))) missing.push(`${f}: ${path}`);
  assert.deepEqual(missing, []);
});

test('everything a page will need is asked for at the start', () => {
  for (const [f, html] of found) {
    const script = /<script type="module" src="([^"]*(?:home|designer)\.js)"/.exec(html)?.[1];
    if (!script) continue;
    const needed = new Set(), walk = path => { for (const next of all(read(path), /from '\.\/([^']+)'/g)) if (!needed.has(next)) { needed.add(next); walk(`assets/js/${next}`); } };
    walk(`assets/js/${script.split('/').pop()}`);
    assert.deepEqual(all(html, /rel="modulepreload" href="[^"]*\/([^"/]+)"/g).sort(), [...needed].sort(), f);
  }
});

test('titles and descriptions fit what search results show, and differ', () => {
  const titles = found.map(([, html]) => all(html, /<title>([^<]*)<\/title>/g)[0]), descriptions = found.map(([, html]) => meta(html, 'description')[0]);
  for (const title of titles) assert.ok(width(title) >= 25 && width(title) <= 60 && /Garmin/.test(title) && /Runner Pro/.test(title), title);
  for (const text of descriptions) assert.ok(width(text) >= 100 && width(text) <= 160 && /Garmin/.test(text), `${width(text)}: ${text}`);
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descriptions).size, descriptions.length);
});

test('each page says which address is its own, and the sitemap lists them all', () => {
  const own = found.map(([f, html]) => {
    const address = `${ADDRESS}/${f.replace('index.html', '')}`;
    assert.deepEqual(all(html, /<link rel="canonical" href="([^"]*)"/g), [address]);
    assert.deepEqual(meta(html, 'og:url'), [address]);
    return address;
  });
  assert.deepEqual(all(read('sitemap.xml'), /<loc>([^<]*)<\/loc>/g).sort(), own.sort());
  // Each page names itself and every other language, in its head and in the sitemap
  for (const [f, html] of found) {
    const path = f.replace('index.html', '').replace(new RegExp(`^${languageOf(f).slug || '-'}/`), '');
    const wanted = [...languages.map(l => [l.hreflang, `${ADDRESS}/${l.slug && `${l.slug}/`}${path}`]), ['x-default', `${ADDRESS}/${path}`]];
    const links = text => [...text.matchAll(/rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map(m => m.slice(1));
    assert.deepEqual(links(html), wanted, f);
    assert.deepEqual(links(read('sitemap.xml').split('<url>').find(x => x.startsWith(`<loc>${ADDRESS}/${f.replace('index.html', '')}</loc>`))), wanted, f);
  }
  assert.match(read('robots.txt'), new RegExp(`Sitemap: ${ADDRESS}/sitemap.xml`));
  assert.ok(!/Disallow: \S/.test(read('robots.txt')));
});

test('search engines may show every page but the missing one', () => {
  for (const [, html] of found) assert.ok(!/noindex/.test(html));
  assert.match(pages['404.html'], /<meta name="robots" content="noindex">/);
  assert.ok(!/rel="canonical"/.test(pages['404.html']));
});

test('sharing a page shows a title, words and a picture', () => {
  for (const [f, html] of found) {
    for (const name of ['og:title', 'og:description', 'og:image', 'og:image:alt', 'og:site_name', 'og:type', 'twitter:card']) assert.ok(meta(html, name)[0], `${f} ${name}`);
    assert.ok(existsSync(join(SITE, new URL(meta(html, 'og:image')[0]).pathname)));
  }
});

test('structured data can be read and matches the page', () => {
  for (const [f, html] of found) {
    const blocks = all(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g).map(JSON.parse), things = blocks.flatMap(b => b['@graph'] ?? [b]);
    assert.ok(blocks.length >= 2, f);
    for (const block of blocks) assert.equal(block['@context'], 'https://schema.org');
    const faq = things.find(x => x['@type'] === 'FAQPage'), body = plain(html.replace(/<script[\s\S]*?<\/script>/g, ''));
    for (const q of faq?.mainEntity ?? []) assert.ok(body.includes(q.name) && body.includes(q.acceptedAnswer.text), `${f}: ${q.name}`);
    const app = things.find(x => x['@type'] === 'SoftwareApplication');
    if (app) assert.ok(!app.offers && !app.aggregateRating, 'no price or rating before there is one');
  }
});

test('headings go down one at a time from a single h1', () => {
  for (const [f, html] of Object.entries(pages)) {
    const levels = all(html, /<h([1-6])[ >]/g).map(Number);
    assert.equal(levels.filter(n => n === 1).length, 1, f);
    assert.equal(levels[0], 1, f);
    levels.reduce((last, n) => { assert.ok(n <= last + 1, `${f}: h${last} then h${n}`); return n; });
  }
});

test('ids are used once, and everything that points at one finds it', () => {
  for (const [f, html] of Object.entries(pages)) {
    const ids = all(html, /<[^>]* id="([^"]+)"/g);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], f);
    for (const id of [...all(html, / for="([^"]+)"/g), ...all(html, /aria-(?:controls|labelledby|describedby)="([^"]+)"/g)]) assert.ok(ids.includes(id), `${f}: ${id}`);
  }
});

test('pictures have words and a size, so nothing jumps', () => {
  for (const [f, html] of Object.entries(pages)) for (const img of all(html, /(<img [^>]*>)/g)) for (const need of ['alt=', 'width=', 'height=']) assert.ok(img.includes(need), `${f}: ${img}`);
});

test('no words are missing, left as they were typed or give away what they should not', () => {
  for (const [f, html] of Object.entries(pages)) {
    assert.ok(!/\{\{|\{%|%\}|Liquid|lorem|undefined/i.test(html.replace(/<script[\s\S]*?<\/script>/g, '')) && !/\bTODO\b/.test(html), f);
    assert.ok(!/<(h[1-6]|p|a|button|title|li|span class="(?:label|name))[^>]*>\s*<\/\1>/.test(html.replace(/<(p|h\d) [^>]*id="[^"]*"[^>]*><\/\1>/g, '').replace(/<button [^>]*aria-label[^>]*><\/button>/g, '')), `${f} has an empty piece of text`);
    assert.ok(html.includes(`<html lang="${languageOf(f).hreflang}" dir="${languageOf(f).dir}">`), f);
  }
});

test('until the app is out every page says so, and none links to a store', () => {
  for (const [f, html] of found) { const { common, help, setup } = words[languageOf(f).code]; assert.ok([common.coming, help.coming, setup.coming].some(text => plain(html).includes(text)), f); assert.ok(!/apps\.garmin\.com/.test(html), f); }
});

test('every word the scripts ask for is in the page', () => {
  const words = JSON.parse(all(pages['setup/index.html'], /<script type="application\/json" id="text">([\s\S]*?)<\/script>/g)[0]);
  const has = key => key.split('.').reduce((part, name) => part?.[name], words) !== undefined;
  const keys = [...all(read('assets/js/designer.js'), /\b(?:t|plural|heading)\('([\w.]+)'/g)];
  assert.ok(keys.length > 60);
  assert.deepEqual(keys.filter(key => !has(key)), []);
});

test('pages stay light', () => {
  const small = f => (['.webp', '.png', '.jpg', '.woff2'].includes(extname(f)) ? statSync(join(SITE, f)).size : gzipSync(readFileSync(join(SITE, f))).length) / 1024;
  const kinds = { '.js': 110, '.css': 24, '.woff2': 75 };
  for (const [kind, most] of Object.entries(kinds)) { const size = files.filter(f => extname(f) === kind).reduce((sum, f) => sum + small(f), 0); assert.ok(size < most, `${kind}: ${size.toFixed(0)} KB of ${most}`); }
  for (const f of files.filter(x => x.endsWith('.webp'))) assert.ok(small(f) < 40, f);
});
