// Places a screen's fields so that nothing touches anything else, with the numbers as large as that allows. It follows
// source/RunnerLayout.mc in the app step by step, so what the page shows is what the watch does: change them together.
// Sizes are in millimetres on the watch and every part is a box. Drawing is in watch.js.
import { FIELDS, LAYOUTS, NOTHING, itemOf, isSplit } from './setup.js';
import { labelsOf } from './run.js';

export const WIDTH = 454, MIDDLE = WIDTH / 2;
const CLEAR = 0.45, SMALL_ICON = 2.7, LARGE_ICON = 4.8, LEAST = 1.4, LARGEST = 12;
// Capitals of the words beside the numbers
const LABEL = 1.8, LABEL_MOST = 3.2, HEADING_MOST = 2.8;
export const DIGIT = 0.711;      // height of a digit, as a share of the font size
// What's beside the numbers of a row, from as asked down to nothing
const ASKED = 0, NO_WORD = 1, NO_ICON = 2, BARE = 3;
const GAUGE_RINGS = ['HEART', 'CADENCE', 'PACE', 'SLOPE'];

let pen;
const widths = new Map();
export const forgetWidths = () => widths.clear();
// Width of some text whose digits are one unit tall
function widthOf(text) {
  if (!widths.has(text)) {
    pen ??= document.createElement('canvas').getContext('2d');
    pen.font = '700 100px "Roboto Condensed", "Arial Narrow", sans-serif';
    widths.set(text, pen.measureText(text).width / 100 / DIGIT);
  }
  return widths.get(text);
}
export const textWidth = (text, digits) => widthOf(text) * digits;
const isSign = unit => unit === '%' || unit === '°';
const isNumeric = text => /^[\d:.-]*$/.test(text);

// How a row is arranged. STACK: icon and word above the number, or below it in the lower half. An icon alone goes in front of
// the number, against the rim beside it (pairs), against the centre line above or below it (the first and last pair), or
// centred above or below it.
const STACK = 0, FRONT = 1, RIM = 2, CORNER = 3, ABOVE = 4;

export function layOut(setup, index, state, mm, styleOf) {
  const screen = setup.screens[index], perMm = WIDTH / mm, clear = CLEAR * perMm, count = screen.places.length, dense = count >= 8;
  const target = (dense ? 2.8 : count >= 6 ? 3 : 3.3) * perMm, least = LABEL * perMm, most = LABEL_MOST * perMm;
  const small = SMALL_ICON * perMm, large = LARGE_ICON * perMm, bar = 0.73 * perMm, gauge = 1.1 * perMm;
  const line = setup.look.lines === 'none' ? 0 : 0.145 * (setup.look.width + 1) * perMm;

  // The ring owns the edge, then the page dots at 3 o'clock. Everything else stays inside `inner`.
  const hasRing = screen.ring !== NOTHING, ringMargin = 0.2 * perMm, markerOut = 0.44 * perMm;
  const ring = hasRing ? (screen.thick && !dense ? 1.6 : 0.87) * perMm : 0;
  const hasMarker = GAUGE_RINGS.includes(screen.ring) || (isSplit(screen) && GAUGE_RINGS.includes(screen.right));
  const inner = MIDDLE - (hasRing ? ringMargin + ring + (hasMarker ? markerOut : 0) + clear : 0.36 * perMm);
  const dot = 0.32 * perMm, dotStep = 1.15 * perMm, screens = setup.screens.length;
  const dotsLeft = screens > 1 ? inner - dot * 2.8 : Infinity, dotsHalf = (screens - 1) / 2 * dotStep + dot * 1.4;

  // From the middle to the free edge, for something from y0 to y1
  const across = (y0, y1) => { const far = Math.max(MIDDLE - y0, y1 - MIDDLE); return far < inner ? Math.sqrt(inner * inner - far * far) : 0; };
  // On the right, where the page dots are. beside: how far from them, more than usual for a number so they don't read as a colon
  const acrossRight = (y0, y1, beside = clear) => {
    const far = across(y0, y1);
    return dotsLeft < far + beside && y1 > MIDDLE - dotsHalf - beside && y0 < MIDDLE + dotsHalf + beside ? Math.min(far, dotsLeft - beside) : far;
  };
  const besideLine = isBar => (isBar ? bar : line) / 2 + clear * 1.3;
  const side = line / 2 + clear * 1.3;

  let squeezed = false;
  // The rows share the height inside the ring
  const rows = makeRows(hasRing ? MIDDLE - inner - clear : 0);
  for (const row of rows) if (row.kind === 'g') fitHeading(row); else fitRow(row);
  return { rows, perMm, clear, label: least, bar, gauge, line, ring, ringMargin, markerOut, inner, dot, dotStep, dotsLeft, across, acrossRight, besideLine, floorOf, squeezed };

  function makeRows(inset) {
    const list = [];
    const height = WIDTH - 2 * inset;
    let y = inset, place = 0;
    for (const { share, places, kind } of LAYOUTS[screen.layout].rows) {
      const row = { kind, top: y, bottom: y + share / 1000 * height, first: !list.length, last: false, cells: [] };
      for (let i = 0; i < places; i++) row.cells.push(makeCell(kind, place++, i, places));
      list.push(row);
      y = row.bottom;
    }
    list.at(-1).last = true;
    if (screen.bar !== NOTHING) {
      const off = row => Math.abs(row.top / WIDTH - 0.5);
      const at = list.slice(1).reduce((best, row) => (off(row) < off(best) - 0.001 ? row : best));
      at.barAbove = true;
      list[list.indexOf(at) - 1].barBelow = true;
    }
    return list;
  }

  function makeCell(kind, place, i, across) {
    const slot = screen.places[place], item = itemOf(slot.f), show = slot.show ?? setup.look.show;
    const edges = across === 1 ? [] : across === 2 ? [0] : [-0.33, 0.33];
    const c = { place, slot, item, show, first: i === 0, last: i === across - 1, wantsIcon: show === 'both' || show === 'icon', wantsWord: show === 'both' || show === 'word',
      left: i ? MIDDLE + inner * edges[i - 1] : 0, right: i < across - 1 ? MIDDLE + inner * edges[i] : WIDTH, width: 0 };      // width: as in Section.mc, until it's measured
    [c.long, c.label] = labelsOf(slot.f, state);
    if (kind === 'g') return Object.assign(c, { short: c.label, hasIcon: c.wantsIcon, hasWord: c.wantsWord, now: state.fields[BESIDE_GRAPH[slot.f]] ?? { text: '' } });
    const now = state.fields[slot.f];
    c.now = { text: now.text, seconds: now.seconds ?? '', unit: setup.look.units || isSign(now.unit) ? now.unit ?? '' : '' };
    // As wide as this field normally gets, or as wide as it is now
    const wider = widthOf(now.text) + widthOf(c.now.seconds) > widthOf(item.template);
    c.keep = wider ? c.now : { text: item.template, seconds: '', unit: c.now.unit };
    c.numeric = isNumeric(c.keep.text) && isNumeric(now.text);
    c.bare = kind === 'l' && !slot.show && show !== 'icon' && FIELDS[slot.f].bare;
    c.style = styleOf(slot, now, kind);
    return c;
  }

  // Tries the ways to show a row, best first. The gauge gives way before the word, the word before the icon.
  function fitRow(row) {
    const isLine = row.kind === 'l', gauges = row.cells.some(c => c.style.gauge), words = row.cells.some(c => c.wantsWord);
    const asked = row.cells.some(c => c.show !== 'none');
    let best = search();
    if (!best.digits) { loosen(row); best = search(); }
    if (!best.digits) { squeezed = row.forced = true; best = { digits: perMm, mode: FRONT, level: BARE, withGauge: false }; }      // shown anyway, as on the watch
    setLevel(row, best.level, best.withGauge);
    row.dropped = !isLine && ((best.level !== ASKED && asked) || (gauges && !best.withGauge));
    fit(row, best.digits, best.mode);
    grow(row);
    lengthen(row);
    place(row, row.digits, row.mode, row.size, true);

    function search() {
      let best = { digits: 0 };
      for (let level = asked ? ASKED : BARE; level <= BARE; level++) {
        if ((level === NO_WORD && (isLine || !words)) || (level === NO_ICON && !isLine) || (level === BARE && best.digits >= (isLine ? 1.2 : 1.5) * perMm)) continue;
        for (let withGauge = gauges && level !== BARE ? 1 : 0; withGauge >= 0; withGauge--) {
          setLevel(row, level, withGauge === 1);
          let found = { digits: 0 };
          for (const [mode, worth] of modesOf(row)) {
            const digits = largest(row, mode, Math.max(found.digits * (found.worth ?? 1) / worth, best.digits * 1.06));
            if (digits) found = { digits, mode, worth, level, withGauge: withGauge === 1 };
          }
          if (found.digits) best = found;
          const enough = isLine ? 1.5 * perMm : level === NO_WORD && !withGauge ? 1.5 * perMm : target + (withGauge ? 0.4 * perMm : 0);
          if (best.digits >= enough) return best;
        }
      }
      return best;
    }
  }

  // For a row that doesn't fit: the sections of three across get as much room as each needs, times lose their seconds if
  // even that's too little, and the tail of a y may reach into the space below
  function loosen(row) {
    row.tight = true;
    const [a, b, c] = row.cells;
    if (row.cells.length !== 3) return;
    // The widths are those of the smallest size, which was tried last
    const from = MIDDLE - inner, to = MIDDLE + Math.min(dotsLeft, inner);
    const left = () => (to - from - a.width - b.width - c.width - side * 4 - clear) / 3;
    for (const cell of row.cells) {
      if (left() >= 0) break;
      const whole = cell.keep;
      cell.now = { ...cell.now, seconds: '' };
      cell.keep = { ...whole, seconds: '' };
      cell.width *= widthOf(whole.text) / (widthOf(whole.text) + widthOf(whole.seconds) * 0.7);
    }
    const spare = left();
    a.right = b.left = from + a.width + side + spare;
    b.right = c.left = to - c.width - side - clear - spare;
  }

  // The arrangements a row can have, and how much each is worth: another has to give a number that much larger
  function modesOf(row) {
    const { cells } = row, isPair = cells.length === 2;
    if (row.kind === 'l' || !cells.some(c => c.hasIcon || c.hasWord)) return [[FRONT, 1]];
    if (cells.some(c => c.hasWord)) return [[STACK, 1]];
    if (cells.length === 1) return [[FRONT, 1], [ABOVE, 1.05]];
    if (!isPair) return [[ABOVE, 1]];
    return row.first || row.last ? [[CORNER, 1.12], [RIM, 1]] : [[RIM, 1.05], [ABOVE, 1]];
  }

  function setLevel(row, level, withGauge) {
    const isLine = row.kind === 'l';
    for (const c of row.cells) {
      if (isLine) {       // only one of them beside the number, the icon first
        c.hasIcon = c.wantsIcon && (level === ASKED || (level === NO_ICON && !c.wantsWord));
        c.hasWord = c.wantsWord && !c.hasIcon && level !== BARE;
      } else {
        c.hasIcon = level !== BARE && (c.wantsIcon || (c.wantsWord && level === NO_WORD));
        c.hasWord = level === ASKED && c.wantsWord;
      }
      if (c.bare) c.hasIcon = c.hasWord = false;
      c.hasGauge = withGauge && Boolean(c.style.gauge);
    }
  }

  // The largest digits that fit and are larger than floor, or 0
  function largest(row, mode, floor) {
    let low = Math.max(floor, row.kind === 'l' && row.cells.some(c => c.hasWord) ? least : perMm), high = Math.min(row.bottom - row.top, LARGEST * perMm);
    if (low >= high || !fit(row, low, mode)) return 0;
    while (high - low > 0.7 && high - low > high * 0.02) {
      const digits = (low + high) / 2;
      if (fit(row, digits, mode)) low = digits; else high = digits;
    }
    return low;
  }

  // What's beside the number grows with it. A word too wide for that gets as small as words may be before the number does.
  function fit(row, digits, mode) {
    const words = row.cells.some(c => c.hasWord);
    if (!words) return place(row, digits, mode, between(digits * 0.85, small, large));
    const label = between(digits * (row.kind === 'l' ? 0.66 : 0.48), least, most);
    return place(row, digits, mode, label) || (label > least && row.tooWide && row.cells.length > 1 && place(row, digits, mode, least));
  }

  // Then it takes the room the number couldn't use
  function grow(row) {
    const words = row.cells.some(c => c.hasWord), { digits, mode } = row;
    if (!words && !row.cells.some(c => c.hasIcon)) return;
    let low = row.size, high = words ? Math.min(most, digits * 0.75) : Math.min(large, digits * 1.15);
    while (high - low > 0.7) {
      const size = (low + high) / 2;
      if (place(row, digits, mode, size)) low = size; else high = size;
    }
    place(row, digits, mode, low);
  }

  // The long words, when they all fit as large as the short ones
  function lengthen(row) {
    if (!row.cells.some(c => c.hasWord && c.long !== c.label)) return;
    const { digits, mode, size } = row, short = row.cells.map(c => c.label);
    for (const c of row.cells) c.label = c.long;
    if (place(row, digits, mode, size)) return;
    row.cells.forEach((c, i) => { c.label = short[i]; });
    place(row, digits, mode, size);
  }

  // Lays a row out with digits this tall and words, or icons without a word, of this size. False when anything won't fit.
  function place(row, digits, mode, size, settling) {
    const isLine = row.kind === 'l', { cells } = row, words = cells.some(c => c.hasWord);
    const start = row.first ? MIDDLE - inner : row.top + besideLine(row.barAbove), end = row.last ? MIDDLE + inner : row.bottom - besideLine(row.barBelow);
    const below = (row.top + row.bottom) / 2 > MIDDLE + perMm, stacked = mode === STACK || mode === CORNER || mode === ABOVE;
    const icon = words ? Math.max(small, size * 1.3) : size;
    // The line of icons and words, then what's tallest beside the digits, then the gauge
    const head = !stacked ? 0 : Math.max(words ? size : 0, cells.some(c => c.hasIcon) ? icon : 0);
    const drop = row.tight || cells.every(c => c.numeric) ? 0 : digits * 0.26;       // the tail of a y
    const core = (mode === FRONT || (mode === RIM && cells.some(c => c.hasGauge))) && cells.some(c => c.hasIcon) ? Math.max(digits + drop, icon) : digits + drop, headGap = head ? clear * 1.2 : 0;
    const foot = cells.some(c => c.hasGauge) ? clear + gauge : 0, spare = end - start - (head + headGap + core + foot);
    row.tooWide = false;
    // A word on a small line is no taller than its number
    if (!row.forced && (spare < 0 || (isLine && words && size > digits))) return false;

    // A row starts in the middle of its height and moves towards the middle of the screen, where it's wider. While it looks for
    // a size it's enough to try the far end, or a little before it when the page dots are in the way there.
    const moves = row.first !== row.last || row.bottom <= MIDDLE || row.top >= MIDDLE, down = row.first || (row.top < MIDDLE && !row.last);
    for (const lean of !moves ? [0.5] : settling ? [0.5, 0.625, 0.75, 0.875, 1] : screens > 1 ? [1, 0.75] : [1]) {
      const y = start + spare * (down ? lean : 1 - lean), coreTop = below ? y : y + head + headGap;
      const headTop = below ? coreTop + core + foot + headGap : y;
      if (cells.every(c => placeCell(c, coreTop, headTop))) { Object.assign(row, { digits, mode, size }); return true; }
    }
    return false;

    function room(c, y0, y1, beside) {
      return [c.first ? MIDDLE - (c.last ? acrossRight(y0, y1, beside) : across(y0, y1)) : c.left + side, c.last ? MIDDLE + acrossRight(y0, y1, beside) : c.right - side];
    }

    function placeCell(c, y, headTop) {
      c.baseline = y + (core - digits - drop) / 2 + digits;
      c.width = numberParts(c.keep, digits, perMm).reduce((sum, p) => sum + p.space + p.width, 0);
      c.before = 0;
      let y0 = c.baseline - digits, y1 = c.baseline + drop;
      if (isLine && c.hasWord) c.before = textWidth(c.label, size) + clear * 1.3;
      else if (c.hasIcon && !c.hasWord && mode === FRONT) {
        c.before = icon + clear * 1.3;
        c.iconSize = icon;
        c.iconY = y + (core - icon) / 2;
        y0 = Math.min(y0, c.iconY);
        y1 = Math.max(y1, c.iconY + icon);
      }
      const [from, to] = room(c, y0, y1, row.tight ? clear : clear * 2.2), wide = c.before + c.width;
      if (wide > to - from && !row.forced) return false;
      c.centre = (from + to) / 2;
      const hasHead = stacked && (c.hasIcon || c.hasWord);
      if (hasHead && !placeHead(c, headTop, from, to, wide) && !row.forced) return false;
      if (mode === RIM && c.hasIcon && !placeAtRim(c, y, y0, from, to) && !row.forced) return false;
      return !c.hasGauge || placeGauge(c, y + core + clear) || row.forced;
    }

    // The icon goes on the side of the rim, and up or down to where the screen is widest
    function placeAtRim(c, y, y0, from, to) {
      const high = start, low = (foot ? y + core : end) - icon, level = between(y0 + (digits - icon) / 2, high, low), toward = down ? low : high, gap = clear * 1.3;
      for (let i = 0; i < 3; i++) {
        const at = moves ? level + (toward - level) * i / 2 : level, [a, b] = room(c, at, at + icon), left = c.first ? Math.max(a, 0) : from, right = c.first ? to : b;
        const free = right - left - icon - gap - c.width;
        if (free < 0 && !(row.forced && i === 2)) { if (moves || row.forced) continue; return false; }
        // What's left over goes evenly to both sides of the number and to the rim, as far as the number's own corners allow
        const beside = free / 3, x = c.first ? to - beside - c.width / 2 : from + beside + c.width / 2;
        c.centre = between(x, from + c.width / 2, to - c.width / 2);
        c.iconX = c.first ? Math.min(left + beside, c.centre - c.width / 2 - gap - icon) : Math.max(right - beside - icon, c.centre + c.width / 2 + gap);
        c.iconY = at;
        c.iconSize = icon;
        return true;
      }
      return false;
    }

    function placeGauge(c, y) {
      const [from, to] = room(c, y, y + gauge);
      c.gaugeWidth = Math.min(to - from, Math.max(c.width, WIDTH * 0.2));
      c.gaugeY = y;
      c.gaugeX = between(c.centre - c.gaugeWidth / 2, from, to - c.gaugeWidth);
      return c.gaugeWidth >= 4.3 * perMm;
    }

    // The word and icon above the number, or below it in the lower half. Both sit on one centre line where they can.
    function placeHead(c, y, from, to, numberWide) {
      const tall = Math.max(c.hasIcon ? icon : 0, c.hasWord ? size : 0);
      const wide = (c.hasIcon ? icon : 0) + (c.hasWord ? textWidth(c.label, size) + (c.hasIcon ? clear : 0) : 0);
      const y0 = y + (head - tall) / 2, [a, b] = room(c, y0, y0 + tall);
      if (wide > b - a) { row.tooWide = true; if (!row.forced) return false; }
      const centre = (from + to + a + b) / 4;
      c.centre = between(centre, from + numberWide / 2, to - numberWide / 2);
      let x = between(c.centre - wide / 2, a, b - wide);
      if (mode === CORNER) x = c.first ? b - wide : a;
      if (c.hasIcon) { c.iconX = x; c.iconY = y0 + (tall - icon) / 2; c.iconSize = icon; }
      c.labelX = x + (c.hasIcon ? icon + clear : 0);
      c.labelBaseline = y0 + (tall + size) / 2;
      return true;
    }
  }

  // Where a graph that starts at top ends, and how far it reaches from the middle. In the last row a filled line runs on down to
  // the rim. Bars and dots stand on a level floor that all of them reach, wherever that leaves them the most room.
  function floorOf(row, level, top) {
    const reach = y => acrossRight(top, y) - clear;
    if (!row.last) { const y = row.bottom - besideLine(row.barBelow); return [y, reach(y)]; }
    const rim = MIDDLE + inner;
    if (!level) return [rim - 1.4 * perMm, reach((row.top + row.bottom) / 2)];
    let best = top;
    for (let i = 1; i < 12; i++) {
      const y = top + (rim - top) * i / 12;
      if ((y - top) * reach(y) > (best - top) * reach(best)) best = y;
    }
    return [best, reach(best)];
  }

  // The line over a graph, its size a share of the row's height, or less where the screen is too narrow for that. As a last
  // resort the word goes, when there's an icon.
  function fitHeading(row) {
    const [c] = row.cells, y = row.top + besideLine(row.barAbove);
    let value = c.now.text;
    if (value && value.length < 4) value = '8888';      // it can grow
    for (let size = between((row.bottom - row.top) * 0.28, least, HEADING_MOST * perMm); ; size *= 0.92) {
      row.size = Math.max(size, least);
      const icon = c.hasIcon ? row.size * 1.3 : 0;
      const free = 2 * (acrossRight(y, y + Math.max(icon, row.size)) - clear) - (icon ? icon + clear : 0) - (value ? textWidth(value, row.size) + clear : 0);
      const long = textWidth(c.long, row.size);
      c.label = long > free || long > WIDTH * 0.3 ? c.short : c.long;
      if (!c.hasWord || textWidth(c.label, row.size) <= free) return;
      if (size < least) { c.hasWord = !c.hasIcon; return; }
    }
  }
}

// The field whose value stands over a graph
const BESIDE_GRAPH = { GRAPH_ELEVATION: 'ELEVATION', GRAPH_HEART: 'HEART_RATE', GRAPH_PACE: 'PACE', GRAPH_SPLITS: 'LAST_LAP_PACE', GRAPH_CADENCE: 'CADENCE' };

const between = (x, low, high) => Math.max(low, Math.min(high, x));

// The pieces of a number: itself, its seconds and its unit
export function numberParts(now, digits, perMm) {
  // Seconds and units are smaller than the number, but not so small that they can't be read
  const smaller = share => Math.max(digits * share, Math.min(LEAST * perMm, digits * 0.8)), mark = now.text === '--' ? '' : now.unit.trim();
  const list = [{ text: now.text, digits, space: 0 }];
  if (now.seconds) list.push({ text: now.seconds, digits: smaller(0.56), space: 0 });
  if (mark) list.push({ text: mark, digits: smaller(isSign(mark) ? 0.6 : 0.42), space: digits * (isSign(mark) ? 0.08 : 0.16) });
  return list.map(p => ({ ...p, width: textWidth(p.text, p.digits) }));
}
