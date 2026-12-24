// Draws a watch screen as SVG. Where everything goes is worked out in layout.js.
import { NOTHING, PROGRESS, RULES, colourHex, edgesOf, isSplit, itemOf } from './setup.js';
import { bandOf, cadenceAt, elevationAt, heartAt, slopeAt } from './run.js';
import { DIGIT, MIDDLE, WIDTH, layOut, numberParts, textWidth } from './layout.js';

// Theme.mc in the app
const NAMES = ['white', 'grey', 'blue', 'green', 'yellow', 'orange', 'red', 'deepred', 'purple'];
const list = (...hex) => Object.fromEntries(NAMES.map((name, i) => [name, '#' + hex[i]]));
const DARK = list('ffffff', 'aaaaaa', '33aaff', '22dd55', 'ffdd33', 'ff9a1f', 'ff3b3b', 'c81e1e', 'c77dff');
const LIGHT = list('000000', '5f5f5f', '0062c4', '007a2b', '8a6a00', 'b35300', 'c81e1e', '8a0f0f', '7a2fc0');
const DARK_SAFE = list('ffffff', 'aaaaaa', '56b4e9', 'f0e442', 'f5b800', 'e69f00', 'ff6a1a', 'd55e00', 'd98cc0');
const LIGHT_SAFE = list('000000', '5f5f5f', '005c99', '7a7000', '8a6a00', '9a5b00', 'b34700', '8f3b00', '99437f');
export const paletteOf = look => (look.light ? (look.safe ? LIGHT_SAFE : LIGHT) : look.safe ? DARK_SAFE : DARK);

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const brightness = hex => { const [r, g, b] = rgb(hex); return (r * 299 + g * 587 + b * 114) / 255000; };
const faded = (hex, light) => '#' + rgb(hex).map(x => Math.floor((x * 2 + (light ? 765 : 0)) / 5).toString(16).padStart(2, '0')).join('');
export const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const at = (radius, angle) => { const a = (angle - 90) * Math.PI / 180; return [MIDDLE + radius * Math.cos(a), MIDDLE + radius * Math.sin(a)]; };
const f = n => n.toFixed(1);

// Where a reading is within its part of a rule, 0 to 1 (Rules.mc)
function through(rule, edges, part, reading) {
  const last = edges.length, span = last > 1 ? Math.trunc((edges[last - 1] - edges[0]) / (last - 1)) : 10;
  const from = part ? edges[part - 1] : Math.max(rule.low, edges[0] - span), to = part < last ? edges[part] : Math.min(rule.high, edges[last - 1] + span);
  return to <= from ? 0.5 : Math.max(0, Math.min(1, (reading - from) / (to - from)));
}

let drawn = 0;

// options: mm (size of the watch), interactive, selected (a place), label, describe (field key to words for a screen reader)
export function drawWatch(setup, index, state, options = {}) {
  const { look } = setup, screen = setup.screens[index], { light } = look, colours = paletteOf(look), id = `w${++drawn}`;
  const back = light ? '#ffffff' : '#000000', ink = light ? '#000000' : '#ffffff', labelInk = light ? '#333333' : '#dddddd', track = light ? '#bbbbbb' : '#444444';
  const lineInk = { grey: light ? '#aaaaaa' : '#555555', white: ink, blue: colours.blue }[look.lines];
  const L = layOut(setup, index, state, options.mm ?? 33, styleOf), { rows, clear, inner } = L;
  const boxes = [], middle = [], front = [], hits = [];

  // The colour chosen for a place wins, then the field's own (FieldFormatter.mc)
  function styleOf(slot, now, kind) {
    const auto = slot.auto ?? look.auto, rule = RULES[itemOf(slot.f).rule];
    let colour, gauge;
    if (slot.colour) colour = colourHex(slot.colour);
    else if (rule && auto !== 'off') {
      const edges = edgesOf(setup, rule.key), reading = now.reading;
      if (auto === 'gauge' && kind === 'n') gauge = { rule, edges, reading };
      if (reading !== undefined) colour = colours[rule.colours[bandOf(edges, reading)]];
    }
    const boxed = colour && kind === 'n' && (slot.colour ? slot.auto === 'box' : auto === 'box');
    return boxed ? { box: colour, ink: brightness(colour) > 0.5 ? '#000000' : '#ffffff' } : { ink: colour ?? ink, gauge };
  }

  const rect = (kind, x, y, w, h, fill, more = '') => `<rect data-k="${kind}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"${more}/>`;
  // Browsers round letter spacing in their own ways, so each text is told how wide the layout took it to be
  const text = (kind, s, x, y, digits, fill, anchor = '') => `<text data-k="${kind}" x="${f(x)}" y="${f(y)}" textLength="${f(textWidth(s, digits))}" font-size="${f(digits / DIGIT)}" fill="${fill}"${anchor}>${escape(s)}</text>`;
  const icon = (name, x, y, size, box, boxInk) => {
    const coloured = look.iconColours && !box && !light;
    return `<use data-k="i" href="#${coloured ? 'c' : 'p'}-${name}" x="${f(x)}" y="${f(y)}" width="${f(size)}" height="${f(size)}" color="${box ? boxInk : ink}" style="--behind:${box ?? back}"/>`;
  };

  for (const row of rows) {
    if (row.kind === 'g') { drawGraph(row, row.cells[0]); hit(row, row.cells[0]); continue; }
    for (const c of row.cells) { drawCell(row, c); hit(row, c); }
  }
  if (L.line) drawLines();
  for (const row of rows) if (row.barAbove) drawBar(row);
  if (screen.ring !== NOTHING) {
    if (isSplit(screen)) { drawArc(screen.ring, 186, 354); drawArc(screen.right, 174, 6); }
    else if (PROGRESS.includes(screen.ring)) drawArc(screen.ring, 0, 359.9);
    else drawArc(screen.ring, -128, 128);
  }
  if (setup.screens.length > 1) drawDots();

  function drawCell(row, c) {
    const { box } = c.style, own = c.style.ink, pieces = numberParts(c.now, row.digits, L.perMm);
    const wide = pieces.reduce((sum, p) => sum + p.space + p.width, 0);
    let x = c.centre - (c.before + wide) / 2;
    if (box) {
      const beside = L.bar / 2 + clear * 0.65, top = row.first ? 0 : row.barAbove ? beside : 1.5, bottom = row.last ? 0 : row.barBelow ? beside : 1.5;
      const left = c.first ? 0 : 1.5, right = c.last ? 0 : 1.5;
      boxes.push(rect('f', c.left + left, row.top + top, c.right - c.left - left - right, row.bottom - row.top - top - bottom, box, ` clip-path="url(#${id})"`));
    }
    if (c.before && c.hasWord) middle.push(text('w', c.label, x, c.baseline, row.size, box ? own : labelInk));
    else if (c.hasIcon) middle.push(icon(c.item.icon, c.before ? x : c.iconX, c.iconY, c.iconSize, box, own));
    if (!c.before && c.hasWord) middle.push(text('w', c.label, c.labelX, c.labelBaseline, row.size, box ? own : labelInk));
    x += c.before;
    for (const p of pieces) { x += p.space; middle.push(text('v', p.text, x, c.baseline - (p.text === '°' ? row.digits - p.digits : 0), p.digits, own)); x += p.width; }
    if (c.hasGauge) drawGauge(c);
  }

  // Every part of a rule, the one in use bright, with a marker at the reading
  function drawGauge(c) {
    const { rule, edges, reading } = c.style.gauge, parts = rule.colours, now = reading === undefined ? -1 : bandOf(edges, reading), out = L.gauge / 4;
    const gap = Math.max(2, L.gauge / 4), each = (c.gaugeWidth - gap * (parts.length - 1)) / parts.length, y = c.gaugeY, tall = L.gauge;
    parts.forEach((name, i) => middle.push(rect('s', c.gaugeX + i * (each + gap), y + out, each, tall - out * 2, i === now ? colours[name] : faded(colours[name], light), ` rx="${f(tall / 4)}"`)));
    if (now < 0) return;
    const wide = Math.max(4, tall / 3), x = c.gaugeX + now * (each + gap) + through(rule, edges, now, reading) * (each - wide);
    middle.push(rect('m', x - 2, y, wide + 4, tall, back), rect('s', x, y, wide, tall, ink, ' rx="2"'));
  }

  // Between every two sections, except along a coloured box
  function drawLines() {
    const boxed = (row, x) => row.kind !== 'g' && row.cells.some(c => c.style.box && x > c.left && x < c.right), wide = L.line;
    rows.forEach((row, i) => {
      if (i && !row.barAbove) {
        const y = row.top, ends = [MIDDLE - inner * 0.33, MIDDLE, MIDDLE + inner * 0.33, MIDDLE + L.acrossRight(y - wide / 2, y + wide / 2)];
        let from = MIDDLE - L.across(y - wide / 2, y + wide / 2), start = null;
        for (const [j, to] of ends.entries()) {
          const x = (from + to) / 2, clearHere = !boxed(rows[i - 1], x) && !boxed(row, x);
          if (clearHere) start ??= from;
          if (start !== null && (!clearHere || j === 3)) { front.push(rect('l', start, y - wide / 2, (clearHere ? to : from) - start, wide, lineInk)); start = null; }
          from = to;
        }
      }
      row.cells.slice(1).forEach((c, j) => {
        if (c.style?.box || row.cells[j].style?.box) return;
        const off = c.left - MIDDLE, rim = Math.sqrt(inner * inner - off * off), beside = L.bar / 2 + clear;
        const top = Math.max(row.top + (row.barAbove ? beside : 0), MIDDLE - rim), bottom = Math.min(row.bottom - (row.barBelow ? beside : 0), MIDDLE + rim);
        front.push(rect('l', c.left - wide / 2, top, wide, bottom - top, lineInk));
      });
    });
  }

  function progressColour(shows) { return colours[shows === 'CHARGE' ? 'green' : shows === 'STEP' ? 'orange' : 'blue']; }

  function drawBar(row) {
    const tall = L.bar, half = L.acrossRight(row.top - tall / 2, row.top + tall / 2), done = half * 2 * state.progress[screen.bar], round = ` rx="${f(tall / 2)}"`;
    front.push(rect('b', MIDDLE - half, row.top - tall / 2, half * 2, tall, track, round));
    if (done >= 1) front.push(rect('m', MIDDLE - half, row.top - tall / 2, Math.max(done, tall), tall, progressColour(screen.bar), round));
  }

  // Angles are degrees clockwise from the top
  function drawArc(shows, from, to) {
    if (shows === NOTHING) return;
    const way = Math.sign(to - from), whole = Math.abs(to - from), radius = MIDDLE - L.ringMargin - L.ring / 2;
    const arc = (a, b, colour) => {
      if (Math.abs(b - a) < 0.5) return;
      const [x0, y0] = at(radius, a), [x1, y1] = at(radius, b);
      front.push(`<path d="M${f(x0)} ${f(y0)}A${f(radius)} ${f(radius)} 0 ${Math.abs(b - a) > 180 ? 1 : 0} ${b > a ? 1 : 0} ${f(x1)} ${f(y1)}" fill="none" stroke="${colour}" stroke-width="${f(L.ring)}"/>`);
    };
    if (PROGRESS.includes(shows)) { arc(from, to, track); arc(from, from + way * whole * Math.min(0.9995, state.progress[shows]), progressColour(shows)); return; }
    if (shows === 'ZONES') {
      const total = state.zones.reduce((a, b) => a + b, 0);
      let a = from;
      state.zones.forEach((time, i) => { const b = a + way * whole * time / total; arc(a, b, colours[RULES.heart.colours[i]]); a = b; });
      return;
    }
    const rule = RULES[shows.toLowerCase()], edges = edgesOf(setup, rule.key), reading = state.readings[shows], now = bandOf(edges, reading), gap = 2.4;
    const each = (whole - gap * (rule.colours.length - 1)) / rule.colours.length;
    rule.colours.forEach((name, i) => { const a = from + way * i * (each + gap); arc(a, a + way * each, i === now ? colours[name] : faded(colours[name], light)); });
    const angle = from + way * (now * (each + gap) + through(rule, edges, now, reading) * each), [x0, y0] = at(radius - L.ring / 2 - L.markerOut + 1, angle), [x1, y1] = at(radius + L.ring / 2, angle);
    for (const [wide, colour] of [[L.ring / 3 + L.ring / 2 + 2, back], [Math.max(4, L.ring / 3 + 1), ink]]) front.push(`<path d="M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}" stroke="${colour}" stroke-width="${f(wide)}"/>`);
  }

  // Which of the runner's screens this is, at 3 o'clock
  function drawDots() {
    const count = setup.screens.length, x = MIDDLE + L.dotsLeft + L.dot * 1.4, top = MIDDLE - (count - 1) / 2 * L.dotStep, big = L.dot * 1.4;
    front.push(rect('d', x - big, top - big, big * 2, (count - 1) * L.dotStep + big * 2, back, ` rx="${f(big)}"`));
    for (let i = 0; i < count; i++) front.push(`<circle cx="${f(x)}" cy="${f(top + i * L.dotStep)}" r="${f(i === index ? big : L.dot)}" fill="${i === index ? ink : colours.grey}"/>`);
  }

  // Its icon, name and latest reading on top, then the graph down to the next line or the rim
  function drawGraph(row, c) {
    const label = row.size, key = c.slot.f, plain = (c.slot.auto ?? look.auto) === 'off', zones = key === 'GRAPH_ZONES';
    // Bars and dots stand on a level floor. Only a filled line follows the rim down.
    const level = key !== 'GRAPH_ELEVATION' && key !== 'GRAPH_HEART';
    const value = c.now.text, size = c.hasIcon ? label * 1.3 : 0, word = c.hasWord ? textWidth(c.label, label) : 0, wide = value ? textWidth(value, label) : 0;
    const parts = [size, word, wide].filter(Boolean), tall = parts.length ? Math.max(size, label) : 0, y = row.top + L.besideLine(row.barAbove), base = y + (tall + label) / 2;
    let x = MIDDLE - (parts.reduce((a, b) => a + b, 0) + clear * (parts.length - 1)) / 2;
    if (size) { middle.push(icon(c.item.icon, x, y, size)); x += size + clear; }
    if (word) { middle.push(text('w', c.label, x, base, label, labelInk)); x += word + clear; }
    if (wide) middle.push(text('v', value, x, base, label, ink));

    const top = y + tall + clear * 1.6, follows = row.last && !level, [bottom, half] = L.floorOf(row, level, top);
    const left = MIDDLE - half, width = half * 2, floor = follows ? WIDTH : bottom;
    const body = [], N = 90, kmAt = i => state.km * i / (N - 1), xAt = i => left + width * i / (N - 1);
    // Room above and below the readings, so small wobbles don't look like mountains
    const scale = (values, least) => {
      let low = Math.min(...values), high = Math.max(...values);
      const spare = Math.max(0, least - (high - low)) / 2;
      low -= spare; high += spare; low -= (high - low) * 0.2;
      return (v, from = bottom) => from - (from - top) * (v - low) / (high - low);
    };
    const each = fn => Array.from({ length: N }, (_, i) => fn(state.r, kmAt(i)));
    const area = (values, readings, rule, single) => {
      const yAt = scale(values, 10), edges = edgesOf(setup, rule), colourAt = i => (plain ? colours[single] : colours[RULES[rule].colours[bandOf(edges, readings[i])]]);
      for (let i = 1; i < N;) {
        const colour = colourAt(i), from = i - 1;
        while (i < N && colourAt(i) === colour) i++;
        const line = values.slice(from, i).map((v, j) => `${f(xAt(from + j))} ${f(yAt(v))}`).join('L');
        body.push(`<path d="M${f(xAt(from))} ${f(floor)}L${line}V${f(floor)}Z" fill="${faded(colour, light)}"/><path d="M${line}" fill="none" stroke="${colour}" stroke-width="4" stroke-linejoin="round"/>`);
      }
      body.push(`<circle cx="${f(xAt(N - 1))}" cy="${f(yAt(values.at(-1)))}" r="5.5" fill="${ink}"/>`);
    };
    if (key === 'GRAPH_ELEVATION') area(each(elevationAt), each(slopeAt), 'slope', 'green');
    if (key === 'GRAPH_HEART') area(each(heartAt), each(heartAt), 'heart', 'green');
    if (key === 'GRAPH_CADENCE') {
      const values = each(cadenceAt), yAt = scale(values, 24), radius = Math.max(3, width / 110), edges = edgesOf(setup, 'cadence');
      values.forEach((v, i) => body.push(`<circle cx="${f(xAt(i))}" cy="${f(yAt(v, bottom - radius))}" r="${f(radius)}" fill="${plain ? colours.blue : colours[RULES.cadence.colours[bandOf(edges, v)]]}"/>`));
    }
    if (key === 'GRAPH_PACE' || key === 'GRAPH_SPLITS') {
      const bars = state.splits(key === 'GRAPH_PACE' ? (state.miles ? 0.201168 : 0.2) : state.miles ? 1.609344 : 1), high = Math.max(...bars), low = Math.min(...bars, high - 1), edges = edgesOf(setup, 'pace');
      const step = width / Math.max(6, bars.length), gap = Math.max(1, step / 5), from = left + (width - step * bars.length) / 2;
      bars.forEach((v, i) => body.push(`<rect x="${f(from + i * step)}" y="${f(bottom - (bottom - top) * (0.4 + 0.6 * (high - v) / (high - low)))}" width="${f(step - gap)}" height="${f(WIDTH)}" fill="${plain ? colours.blue : colours[RULES.pace.colours[bandOf(edges, v - state.target)]]}"/>`));
    }
    if (zones) {
      // The minutes stand in their bar, or on it when it's too short
      const most = Math.max(...state.zones), step = width / 5, digits = Math.min(label, 2 * L.perMm, step * 0.55), room = digits + clear * 1.6, tallest = bottom - top;
      state.zones.forEach((time, i) => {
        const share = tallest * time / most, inside = share >= room, height = Math.max(3, inside ? share : Math.min(share, tallest - room)), x0 = left + i * step;
        const colour = colours[RULES.heart.colours[i]], minutes = String(Math.round(time / 60)), base = inside ? bottom - height + clear * 0.8 + digits : bottom - height - clear * 0.8;
        body.push(`<rect x="${f(x0 + 3)}" y="${f(bottom - height)}" width="${f(step - 6)}" height="${f(height)}" fill="${colour}"/>`);
        if (time >= 30 && textWidth(minutes, digits) < step - 6 && tallest >= room) body.push(text('z', minutes, x0 + step / 2, base, digits, inside ? (brightness(colour) > 0.5 ? '#000000' : '#ffffff') : ink, ' text-anchor="middle"'));
      });
    }
    const clip = `<clipPath id="${id}g"><rect x="0" y="${f(top - 8)}" width="${WIDTH}" height="${f(floor - top + 8)}"/></clipPath>`;
    middle.push(`${clip}<g data-k="g" data-top="${f(top)}" data-floor="${f(floor)}" clip-path="url(#${id})"><g clip-path="url(#${id}g)">${body.join('')}</g></g>`);
  }

  function hit(row, c) {
    if (!options.interactive) return;
    hits.push(`<rect class="place${options.selected === c.place ? ' on' : ''}" data-place="${c.place}" x="${f(c.left + 4)}" y="${f(row.top + 4)}" width="${f(c.right - c.left - 8)}" height="${f(row.bottom - row.top - 8)}" rx="14" tabindex="0" role="button" aria-pressed="${options.selected === c.place}" aria-label="${escape(options.describe(c.slot))}" clip-path="url(#${id})"/>`);
  }

  const smallest = Math.min(...rows.filter(row => row.kind === 'n').map(row => row.digits)) / L.perMm;
  const label = options.label ?? screen.places.map(p => itemOf(p.f).name).join(', ');
  return { smallest, rows, squeezed: L.squeezed, dropped: rows.some(row => row.dropped), inner, perMm: L.perMm,
    svg: `<svg class="face" viewBox="0 0 ${WIDTH} ${WIDTH}" ${label ? `role="${options.interactive ? 'group' : 'img'}" aria-label="${escape(label)}"` : 'aria-hidden="true"'}><defs><clipPath id="${id}"><circle cx="${MIDDLE}" cy="${MIDDLE}" r="${f(screen.ring === NOTHING ? MIDDLE : inner)}"/></clipPath></defs><circle cx="${MIDDLE}" cy="${MIDDLE}" r="${MIDDLE}" fill="${back}"/>${boxes.join('')}${middle.join('')}${front.join('')}${hits.join('')}</svg>` };
}
