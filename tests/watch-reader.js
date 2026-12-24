// The watch's side of a setup code, written again from the app's own source (runner-pro source/SetupCode.mc and
// FieldFormatter.mc), sharing no code with the site. The tests read every code the site makes with this, so a change to
// the site that the watch would read differently fails even when the site still agrees with itself. Never import the
// site's scripts here, and never change it to suit the site: it changes only when the watch app does.
//
// fixtures/watch-table-<n>.json is the watch's own table (resources/tables/setupTable.json) and catalogue-<n>.json the
// ids, both as that release of the app has them.
import { readFileSync } from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
export const table = load('watch-table-1.json');
export const frozen = load('catalogue-1.json');

const [defaults, choices, look, typed, rules, kindsText, bars, counts] = table;
const kinds = kindsText.split('|');
const EDGE_BASE = 23, SCREEN_COUNT = 22, SCREEN_BASE = 56, STRIDE = 23, PLACES = 5, STYLES = 14, AS_BOX = 2, HALF = 256;

function crc16(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

// SetupCode.toBytes: a link is read for its code, then everything that can't be part of a code is dropped
function toBytes(text) {
  const start = text.indexOf('c=');
  if (start >= 0) {
    text = text.slice(start + 2);
    const end = text.indexOf('&');
    if (end >= 0) text = text.slice(0, end);
  }
  const clean = text.replace(/[^A-Za-z0-9_-]/g, '');
  if (!clean.startsWith('RP') || clean.length < 6 || clean.length % 4 === 3) return null;
  return [...Buffer.from(clean.slice(2), 'base64url')];
}

function reader(bytes, size) {
  let at = 0, code = 0, range = 0x1000000;
  const next = () => (at < size ? bytes[at] : 0);
  for (let i = 0; i < 3; i++) { code = code * 256 + next(); at++; }
  return count => {
    const step = Math.floor(range / count);
    const value = Math.min(Math.floor(code / step), count - 1);
    code -= value * step;
    range = value === count - 1 ? range - value * step : step;
    while (range < 0x10000) { range *= 256; code = code * 256 + next(); at++; }
    return value;
  };
}

// SetupCode.decode: { values, newer }, or null for a code the watch turns down
export function watchReads(text) {
  const bytes = toBytes(String(text));
  if (!bytes || bytes.length < 3) return null;
  const size = bytes.length - 2;
  if (crc16(bytes.slice(0, size)) !== ((bytes[size] << 8) | bytes[size + 1])) return null;
  const choice = reader(bytes, size);
  if (choice(64) !== 1) return null;
  const values = [...defaults];
  for (let i = 0; i < look; i++) values[i] = choice(choices[i]);
  if (choice(2) === 1) for (let i = look; i < choices.length; i++) values[i] = choice(choices[i]);
  for (let i = 0; i < typed.length; i += 2) {
    if (choice(2) !== 1) continue;
    let number = choice(Math.trunc(Math.trunc(typed[i] / typed[i + 1]) / HALF) + 1) * HALF;
    number = (number + choice(HALF)) * typed[i + 1];
    values[choices.length + i / 2] = Math.min(number, typed[i]);
  }
  if (choice(2) === 1) {
    let at = EDGE_BASE;
    for (let i = 0; i < rules.length; i += 3) {
      const changed = choice(2) === 1;
      let low = rules[i];
      for (let j = 0; j < rules[i + 2]; j++, at++) {
        if (changed) { low += choice(rules[i + 1] - low + 1); values[at] = low; }
      }
    }
  }
  values[SCREEN_COUNT] = choice(6) + 1;
  for (let n = 0; n < values[SCREEN_COUNT]; n++) {
    const base = SCREEN_BASE + STRIDE * n;
    values[base] = choice(kinds.length);
    values[base + 1] = choice(counts[0]);
    if (values[base + 1] > 0) { values[base + 2] = choice(counts[0]); values[base + 3] = choice(2); }
    values[base + 4] = bars[choice(bars.length)];
    const layout = kinds[values[base]];
    const styled = choice(2) === 1;
    for (let i = 0; i < layout.length; i++) {
      values[base + PLACES + i] = choice(layout[i] === 'g' ? counts[1] : counts[2]) + 1;
      if (styled && choice(2) === 1) {
        const show = choice(5), colour = choice(65);
        const auto = colour > 0 ? choice(2) * (AS_BOX + 1) : choice(5);
        values[base + STYLES + i] = show + 5 * auto + 25 * colour;
      }
    }
  }
  return { values, newer: choice(2) === 1 };
}

const byId = list => Object.fromEntries(Object.entries(list).map(([key, value]) => [typeof value === 'number' ? value : value.id, key]));
const FIELDS = byId(frozen.fields), GRAPHS = byId(frozen.graphs), RINGS = byId(frozen.rings), LAYOUTS = byId(frozen.layouts);
const SHOWS = ['both', 'icon', 'word', 'none'], AUTOS = ['gauge', 'number', 'box', 'off'];

// What the watch puts where, by name: every screen, its layout, what's in each place and how that place is styled
export function watchShows(text) {
  const found = watchReads(text);
  if (!found) return null;
  const { values } = found;
  const setting = key => {
    const { at, values: list } = frozen.settings[key];
    return list ? list[values[at]] : values[at];
  };
  const screens = [];
  for (let n = 0; n < values[SCREEN_COUNT]; n++) {
    const base = SCREEN_BASE + STRIDE * n, key = LAYOUTS[values[base]];
    screens.push({
      layout: key,
      ring: RINGS[values[base + 1]],
      right: values[base + 1] ? RINGS[values[base + 2]] : 'NOTHING',
      thick: values[base + 1] > 0 && values[base + 3] === 1,
      bar: RINGS[values[base + 4]],
      places: [...frozen.layouts[key].kinds].map((kind, i) => {
        const style = values[base + STYLES + i], show = style % 5, auto = Math.floor(style / 5) % 5, colour = Math.floor(style / 25);
        const place = { f: (kind === 'g' ? GRAPHS : FIELDS)[values[base + PLACES + i]] };
        if (show) place.show = SHOWS[show - 1];
        if (auto) place.auto = AUTOS[auto - 1];
        if (colour) place.colour = colour;
        return place;
      }),
    });
  }
  return {
    screens,
    newer: found.newer,
    settings: Object.fromEntries(Object.keys(frozen.settings).map(key => [key, setting(key)])),
    goals: Object.fromEntries(Object.entries(frozen.goals).map(([key, { at }]) => [key, values[at]])),
    edges: Object.fromEntries(Object.entries(frozen.rules).map(([key, { at, edges }]) => [key, edges.map((_, i) => values[at + i])])),
    values,
  };
}
