// Reads and writes setup codes, for the website. The same as scripts/setup_code.py, which describes the format;
// scripts/test_setup_code.py checks that the two agree. `cat` is docs/catalogue.json, and only its `code` part is used:
// what each release of the app added to codes. Codes from any other version, older or newer, always open.

const MARKER = 'RP', VERSION = 1;
// Where things are within a screen
const LAYOUT = 0, RING = 1, RING_RIGHT = 2, RING_THICK = 3, BAR = 4, PLACES = 5, STYLES = 14, MAX_PLACES = 9, BOX = 3;

export function crc16(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

class Writer {
  low = 0n; range = 1 << 24; size = 3;
  choice(value, count) {
    if (!Number.isInteger(value) || value < 0 || value >= count) throw new RangeError(`${value} isn't one of ${count}`);
    const step = Math.floor(this.range / count);
    this.low += BigInt(value * step);
    this.range = value === count - 1 ? this.range - value * step : step;
    while (this.range < 65536) { this.range *= 256; this.low *= 256n; this.size++; }
    return value;
  }
  bytes() {
    for (let spare = this.size; spare >= 0; spare--) {
      const unit = 1n << BigInt(8 * spare);
      let number = (this.low + unit - 1n) / unit;
      if (number * unit < this.low + BigInt(this.range)) {
        const out = new Uint8Array(this.size - spare);
        for (let i = out.length - 1; i >= 0; i--) { out[i] = Number(number & 255n); number >>= 8n; }
        return out;
      }
    }
  }
}

class Reader {
  code = 0; range = 1 << 24; at = 0;
  constructor(bytes) { this.bytes = bytes; for (let i = 0; i < 3; i++) this.next(); }
  next() { this.code = this.code * 256 + (this.bytes[this.at++] ?? 0); }
  choice(_, count) {
    const step = Math.floor(this.range / count), value = Math.min(Math.floor(this.code / step), count - 1);
    this.code -= value * step;
    this.range = value === count - 1 ? this.range - value * step : step;
    while (this.range < 65536) { this.range *= 256; this.next(); }
    return value;
  }
}

const changed = (coder, is) => coder.choice(is ? 1 : 0, 2) === 1;
const places = [...Array(MAX_PLACES).keys()];

// Visits every choice of the first release in order, reading it from values and putting back what the coder answers
function walk(coder, values, form) {
  const put = (at, count, first = 0) => (values[at] = coder.choice(values[at] - first, count) + first);
  for (const [at, count] of form.look) put(at, count);
  if (changed(coder, form.run.some(([at, , absent]) => values[at] !== absent))) for (const [at, count] of form.run) put(at, count);
  for (const [at, max, step] of form.goals) if (changed(coder, values[at] !== 0)) {
    const number = Math.floor(values[at] / step), high = coder.choice(number >> 8, (Math.floor(max / step) >> 8) + 1);
    values[at] = Math.min((high * 256 + coder.choice(number & 255, 256)) * step, max);
  }
  walkRules(coder, values, form.rules);
  put(form.countAt, form.screens, 1);
  for (let n = 0; n < values[form.countAt]; n++) {
    const base = form.first + form.stride * n, kinds = [...form.kinds[put(base + LAYOUT, form.kinds.length)]];
    if (put(base + RING, form.rings)) { put(base + RING_RIGHT, form.rings); put(base + RING_THICK, 2); }
    values[base + BAR] = form.bars[coder.choice(form.bars.indexOf(values[base + BAR]), form.bars.length)];
    const styles = base + STYLES, anyStyle = changed(coder, kinds.some((_, i) => values[styles + i]));
    kinds.forEach((kind, i) => {
      put(base + PLACES + i, kind === 'g' ? form.graphs : form.fields, 1);
      if (anyStyle) walkStyle(coder, values, styles + i);
    });
  }
}

function walkRules(coder, values, rules) {
  const differs = ([at, , , edges]) => edges.some((edge, i) => values[at + i] !== edge);
  const any = changed(coder, rules.some(differs));
  for (const rule of rules) if (any && changed(coder, differs(rule))) {
    let [at, low, high, edges] = rule;
    edges.forEach((_, i) => { low = values[at + i] = coder.choice(values[at + i] - low, high - low + 1) + low; });
  }
}

function walkStyle(coder, values, at) {
  if (!changed(coder, values[at] !== 0)) return;
  const style = values[at], show = coder.choice(style % 5, 5), colour = coder.choice(Math.floor(style / 25), 65);
  let auto = Math.floor(style / 5) % 5;
  // A chosen colour is on the number unless it's asked to fill the box
  auto = colour ? coder.choice(auto === BOX ? 1 : 0, 2) * BOX : coder.choice(auto, 5);
  values[at] = show + 5 * auto + 25 * colour;
}

// ---------- Later releases ----------

const known = (releases, what) => releases.slice(1).reduce((n, r) => n + (r[what] ?? []).length,
  what === 'layouts' ? releases[0].kinds.length : releases[0][what]);
const kindsOf = (releases, layout) => [...releases[0].kinds, ...releases.slice(1).flatMap(r => (r.layouts ?? []).map(l => l.kinds))][layout];

// A setup as the release before the last of these understands it: new ids become their stand-ins, new settings go
function without(values, releases) {
  const first = releases[0], next = releases.at(-1), before = releases.slice(0, -1), out = [...values];
  const older = (at, what, start) => { const count = known(before, what) + start; if (out[at] >= count) out[at] = next[what][out[at] - count]; };
  for (const [at, count, standIns] of next.options ?? []) if (out[at] >= count) out[at] = standIns[out[at] - count];
  for (const [at, , absent] of next.settings ?? []) out[at] = absent;
  for (const [at, , , edges] of next.rules ?? []) edges.forEach((edge, i) => { out[at + i] = edge; });
  for (let n = 0; n < first.screens; n++) {
    const base = first.first + first.stride * n;
    for (const [at, stride, , absent] of next.screenSettings ?? []) out[at + stride * n] = absent;
    if (n >= values[first.countAt]) continue;
    const layout = out[base + LAYOUT] - known(before, 'layouts');
    if (layout >= 0) {
      const swap = next.layouts[layout];
      out[base + LAYOUT] = swap.standIn;
      for (const part of [PLACES, STYLES]) {
        const old = out.slice(base + part, base + part + MAX_PLACES);
        for (const i of places) out[base + part + i] = i < swap.from.length ? old[swap.from[i]] : 0;
      }
    }
    older(base + RING, 'rings', 0);
    older(base + RING_RIGHT, 'rings', 0);
    const bar = (next.bars ?? []).find(([id]) => id === out[base + BAR]);
    if (bar) out[base + BAR] = bar[1];
    [...kindsOf(before, out[base + LAYOUT])].forEach((kind, i) => older(base + PLACES + i, kind === 'g' ? 'graphs' : 'fields', 1));
  }
  return out;
}

// Visits what the last of these releases added. When writing, old is the setup without it; when reading, values start
// as the older parts left them.
function walkRelease(coder, values, releases, old) {
  const first = releases[0], next = releases.at(-1), before = releases.slice(0, -1), size = what => (next[what] ?? []).length;
  const extra = (at, count, added) => {
    if (!added) return;
    const pick = coder.choice(Math.max(values[at] - count + 1, 0), added + 1);
    if (pick) values[at] = count + pick - 1;
  };
  const settings = next.settings ?? [], options = next.options ?? [];
  if (settings.length || options.length) {
    if (changed(coder, [...settings, ...options].some(([at]) => values[at] !== old[at]))) {
      for (const [at, count, standIns] of options) extra(at, count, standIns.length);
      for (const [at, count] of settings) values[at] = coder.choice(values[at], count);
    }
  }
  if (size('rules')) walkRules(coder, values, next.rules);
  if (!['layouts', 'rings', 'bars', 'fields', 'graphs', 'screenSettings'].some(size)) return;
  const perScreen = next.screenSettings ?? [];
  for (let n = 0; n < values[first.countAt]; n++) {
    const base = first.first + first.stride * n;
    const mine = [...Array(first.stride).keys()].map(i => base + i).concat(perScreen.map(([at, stride]) => at + stride * n));
    if (!changed(coder, mine.some(at => values[at] !== old[at]))) continue;
    let covered = places;
    extra(base + LAYOUT, known(before, 'layouts'), size('layouts'));
    const layout = values[base + LAYOUT] - known(before, 'layouts');
    if (layout >= 0) {
      // The stand-in's places go where the new layout has them. The new layout's other places come in full.
      covered = next.layouts[layout].from;
      if (coder instanceof Reader) for (const part of [PLACES, STYLES]) {
        const had = values.slice(base + part, base + part + MAX_PLACES);
        for (const i of places) values[base + part + i] = covered.includes(i) ? had[covered.indexOf(i)] : 0;
      }
    }
    for (const at of [RING, RING_RIGHT]) if (values[base + RING]) extra(base + at, known(before, 'rings'), size('rings'));
    if (size('bars')) {
      const bars = next.bars.map(([id]) => id), pick = coder.choice(bars.indexOf(values[base + BAR]) + 1, bars.length + 1);
      if (pick) values[base + BAR] = bars[pick - 1];
    }
    [...kindsOf(releases, values[base + LAYOUT])].forEach((kind, i) => {
      const what = kind === 'g' ? 'graphs' : 'fields', at = base + PLACES + i;
      if (covered.includes(i)) extra(at, known(before, what) + 1, size(what));
      else { values[at] = coder.choice(values[at] - 1, known(releases, what)) + 1; walkStyle(coder, values, base + STYLES + i); }
    });
    for (const [at, stride, count] of perScreen) values[at + stride * n] = coder.choice(values[at + stride * n], count);
  }
}

// What a reader starts from: every setting as if its code never mentioned it
function blank(releases) {
  const first = releases[0], values = Array(Math.max(...releases.map(r => r.size))).fill(0), rest = releases.slice(1);
  for (const [at, , absent] of [...first.look, ...first.run, ...rest.flatMap(r => r.settings ?? [])]) values[at] = absent;
  for (const [at, , , edges] of [...first.rules, ...rest.flatMap(r => r.rules ?? [])]) edges.forEach((edge, i) => { values[at + i] = edge; });
  for (const [at, stride, , absent] of rest.flatMap(r => r.screenSettings ?? [])) for (let n = 0; n < first.screens; n++) values[at + stride * n] = absent;
  values[first.countAt] = 1;
  return values;
}

export function encode(cat, values) {
  const releases = cat.code, steps = [[...values]];
  for (let i = releases.length; i > 1; i--) steps.unshift(without(steps[0], releases.slice(0, i)));
  let needed = 0;
  for (let i = 1; i < steps.length; i++) if (steps[i].some((value, at) => value !== steps[i - 1][at])) needed = i;
  const writer = new Writer();
  writer.choice(VERSION, 64);
  walk(writer, steps[0], releases[0]);
  for (let i = 1; i <= needed; i++) {
    changed(writer, true);
    walkRelease(writer, steps[i], releases.slice(0, i + 1), steps[i - 1]);
  }
  changed(writer, false);
  const data = writer.bytes(), crc = crc16(data);
  return MARKER + btoa(String.fromCharCode(...data, crc >> 8, crc & 255)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// { values, newer }: every value of the setup, and whether the code also says things only a later version knows. Null when
// the text isn't a whole, undamaged code.
export function read(cat, text) {
  const link = /c=([^&]*)/.exec(text), releases = cat.code;
  text = (link ? link[1] : text).replace(/[^A-Za-z0-9_-]/g, '');
  if (!text.startsWith(MARKER) || text.length < 6 || text.length % 4 === 3) return null;
  const bytes = Uint8Array.from(atob(text.slice(2).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const data = bytes.slice(0, -2);
  if (crc16(data) !== (bytes.at(-2) << 8 | bytes.at(-1))) return null;
  const reader = new Reader(data);
  if (reader.choice(0, 64) !== VERSION) return null;
  const values = blank(releases);
  walk(reader, values, releases[0]);
  for (let i = 1; i < releases.length; i++) {
    if (!changed(reader, false)) return { values, newer: false };
    walkRelease(reader, values, releases.slice(0, i + 1), values);
  }
  return { values, newer: changed(reader, false) };
}

export const decode = (cat, text) => read(cat, text)?.values ?? null;
