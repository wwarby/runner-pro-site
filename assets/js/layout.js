// Places a screen's fields so that nothing touches anything else, with the numbers as large as that allows. It follows
// source/RunnerLayout.mc in the app step by step, so what the page shows is what the watch does: change them together.
// Sizes are in millimetres on the watch and every part is a box. Drawing is in watch.js.
import { FIELDS, LAYOUTS, NOTHING, itemOf, isSplit } from './setup.js';
import { labelOf } from './run.js';

export const WIDTH = 454, MIDDLE = WIDTH / 2;
const CLEAR = 0.45, SMALL_ICON = 2.7, LARGE_ICON = 4.1, LEAST = 1.2, LARGEST = 12;
export const DIGIT = 0.711;      // height of a digit, as a share of the font size
// What's beside the numbers of a row, from as asked down to nothing
const ASKED = 0, NO_WORD = 1, NO_ICON = 2, BARE = 3;
// Where icons without a word go: in front of the number, against the centre line, or centred above or below it
const IN_FRONT = 0, CORNER = 1, ABOVE = 2;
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

export function layOut(setup, index, state, mm, styleOf) {
  const screen = setup.screens[index], perMm = WIDTH / mm, clear = CLEAR * perMm, count = screen.places.length, dense = count >= 8;
  const target = (dense ? 3.2 : count >= 6 ? 3.4 : 3.9) * perMm, label = (count >= 6 ? 1.35 : 1.5) * perMm;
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
  const acrossRight = (y0, y1) => {
    const far = across(y0, y1);
    return dotsLeft < far + clear && y1 > MIDDLE - dotsHalf - clear && y0 < MIDDLE + dotsHalf + clear ? Math.min(far, dotsLeft - clear) : far;
  };
  const besideLine = isBar => (isBar ? bar : line) / 2 + clear * 1.5;

  // Rows share the whole height. When something won't fit, as on a small watch with a thick ring, they share what's inside the ring.
  let squeezed, rows;
  for (const inset of [0, 0.5, 1]) {
    squeezed = false;
    rows = makeRows(inset * (MIDDLE - inner));
    for (const row of rows) if (row.kind !== 'g') fitRow(row);
    if (!squeezed) break;
  }
  return { rows, perMm, clear, label, small, bar, gauge, line, ring, ringMargin, markerOut, inner, dot, dotStep, dotsLeft, across, acrossRight, besideLine, squeezed };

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
      left: i ? MIDDLE + inner * edges[i - 1] : 0, right: i < across - 1 ? MIDDLE + inner * edges[i] : WIDTH };
    if (kind === 'g') return Object.assign(c, { label: item.label, hasIcon: c.wantsIcon, hasWord: c.wantsWord });
    const now = state.fields[slot.f];
    c.label = labelOf(slot.f, state);
    c.now = { text: now.text, seconds: now.seconds ?? '', unit: setup.look.units || isSign(now.unit) ? now.unit ?? '' : '' };
    // As wide as this field normally gets, or as wide as it is now
    const wider = widthOf(now.text) + widthOf(c.now.seconds) > widthOf(item.template);
    c.keep = wider ? c.now : { text: item.template, seconds: '', unit: c.now.unit };
    c.numeric = isNumeric(c.keep.text) && isNumeric(now.text);
    c.bare = kind === 'l' && !slot.show && show !== 'icon' && FIELDS[slot.f].bare;
    c.style = styleOf(slot, now, kind);
    return c;
  }

  // Finds the largest way to show a row. The gauge gives way first, then the word, and the icon only as a last resort.
  function fitRow(row) {
    const isLine = row.kind === 'l', gauges = row.cells.some(c => c.style.gauge), words = row.cells.some(c => c.wantsWord);
    let best = 0, bestLevel = BARE, bestGauge = false, bestMode = IN_FRONT;
    search: for (let level = row.cells.some(c => c.show !== 'none') ? ASKED : BARE; level <= BARE; level++) {
      if ((level === NO_WORD && (isLine || !words)) || (level === NO_ICON && !isLine) || (level === BARE && best >= (isLine ? 1.2 : 1.7) * perMm)) continue;
      for (let withGauge = gauges && level !== BARE ? 1 : 0; withGauge >= 0; withGauge--) {
        setLevel(row, level, withGauge === 1);
        let mode = IN_FRONT, found = largest(row, mode, best * 1.06);
        if (!isLine && row.cells.some(isAlone)) {
          let other = largest(row, CORNER, (found ? found * 1.02 : best * 1.06) / 1.1);
          if (other) { found = other; mode = CORNER; }
          if (row.cells.length > 1) {
            other = largest(row, ABOVE, found ? found * (mode === CORNER ? 1.12 : 1.02) : best * 1.06);
            if (other) { found = other; mode = ABOVE; }
          }
        }
        if (found) { best = found; bestLevel = level; bestGauge = withGauge === 1; bestMode = mode; }
        const enough = isLine ? 1.5 * perMm : level === NO_WORD && !withGauge ? 1.7 * perMm : target;
        if (best >= enough) break search;
      }
    }
    setLevel(row, bestLevel, bestGauge);
    row.dropped = !isLine && (bestLevel !== ASKED && row.cells.some(c => c.show !== 'none') || (gauges && !bestGauge));
    if (!best) { squeezed = true; best = perMm; }
    if (!isLine && row.cells.some(isAlone) && fitLargeIcons(row, best, bestMode)) return;
    fit(row, best, bestMode, small);
  }

  // The large icon is worth a twentieth of the numbers' size, or a quarter against the centre line while they stay easy to read
  function fitLargeIcons(row, best, mode) {
    const least = mode === CORNER ? Math.min(best * 0.95, Math.max(3.2 * perMm, best * 0.77)) : best * 0.95;
    for (let digits = best; digits >= least; digits *= 0.97) if (fit(row, digits, mode, large)) return true;
    return false;
  }

  function isAlone(c) { return c.hasIcon && !c.hasWord; }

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
    if (mode === CORNER && !(row.cells.length === 2 && (row.first || row.last))) return 0;
    let low = Math.max(floor, perMm), high = Math.min(row.bottom - row.top, LARGEST * perMm);
    if (low >= high || !fit(row, low, mode, small)) return 0;
    while (high - low > 0.7 && high - low > high * 0.02) {
      const digits = (low + high) / 2;
      if (fit(row, digits, mode, small)) low = digits; else high = digits;
    }
    return low;
  }

  // Lays a row out with digits this tall. False when anything won't fit.
  function fit(row, digits, mode, icon) {
    const isLine = row.kind === 'l', { cells } = row, alone = cells.some(isAlone), above = alone && mode !== IN_FRONT;
    const start = row.first ? 0 : row.top + besideLine(row.barAbove), end = row.last ? WIDTH : row.bottom - besideLine(row.barBelow);
    const below = (row.top + row.bottom) / 2 > MIDDLE + perMm;
    // The line of icons and words, then what's tallest beside the digits, then the gauge
    const head = isLine ? 0 : Math.max(cells.some(c => c.hasWord) ? label : 0, cells.some(c => c.hasWord && c.hasIcon) ? small : 0, above ? icon : 0);
    const drop = cells.every(c => c.numeric) ? 0 : digits * 0.26;       // the tail of a y
    const core = alone && !above ? Math.max(digits + drop, icon) : digits + drop, headGap = head ? clear * 1.35 : 0;
    const foot = cells.some(c => c.hasGauge) ? clear + gauge : 0, spare = end - start - (head + headGap + core + foot);
    if (spare < 0) return false;
    row.digits = digits;

    // Rows start in the middle of their height and move towards the middle of the screen, where it's wider
    const moves = row.first !== row.last || row.bottom <= MIDDLE || row.top >= MIDDLE, down = row.first || (row.top < MIDDLE && !row.last);
    for (let lean = 0.5; lean < 1.01; lean += 0.166) {
      const y = start + spare * (down ? lean : 1 - lean), coreTop = below ? y : y + head + headGap;
      const headTop = below ? coreTop + core + foot + headGap : y;
      if (cells.every(c => placeNumber(c, coreTop) && (!c.hasGauge || placeGauge(c, coreTop + core + clear)) && (!head || placeHead(c, headTop)))) return true;
      if (!moves) return false;
    }
    return false;

    function room(c, y0, y1) {
      const side = line / 2 + clear * 1.3;
      return [c.first ? MIDDLE - (c.last ? acrossRight(y0, y1) : across(y0, y1)) : c.left + side, c.last ? MIDDLE + acrossRight(y0, y1) : c.right - side];
    }

    function placeNumber(c, y) {
      c.baseline = y + (core - digits - drop) / 2 + digits;
      c.width = numberParts(c.keep, digits, perMm).reduce((sum, p) => sum + p.space + p.width, 0);
      c.before = 0;
      let y0 = c.baseline - digits, y1 = c.baseline + drop;
      if (isLine && c.hasWord) c.before = textWidth(c.label, label) + clear * 1.3;
      else if (isAlone(c) && !above) {
        c.before = icon + clear * 1.3;
        c.iconSize = icon;
        c.iconY = y + (core - icon) / 2;
        y0 = Math.min(y0, c.iconY);
        y1 = Math.max(y1, c.iconY + icon);
      }
      const [from, to] = room(c, y0, y1);
      c.centre = (from + to) / 2;
      return c.before + c.width <= to - from;
    }

    function placeGauge(c, y) {
      const [from, to] = room(c, y, y + gauge);
      c.gaugeWidth = Math.min(to - from, Math.max(c.width, WIDTH * 0.2));
      c.gaugeY = y;
      c.gaugeX = Math.max(from, Math.min(to - c.gaugeWidth, c.centre - c.gaugeWidth / 2));
      return c.gaugeWidth >= 4.3 * perMm;
    }

    // The word and icon above the number, or below it in the lower half
    function placeHead(c, y) {
      if ((!c.hasIcon && !c.hasWord) || (isAlone(c) && !above)) return true;
      const size = c.hasWord ? small : icon, tall = Math.max(c.hasIcon ? size : 0, c.hasWord ? label : 0);
      const wide = (c.hasIcon ? size : 0) + (c.hasWord ? textWidth(c.label, label) + (c.hasIcon ? clear : 0) : 0);
      const y0 = y + (head - tall) / 2, [from, to] = room(c, y0, y0 + tall);
      if (wide > to - from) return false;
      let x = Math.max(from, Math.min(to - wide, c.centre - wide / 2));
      if (mode === CORNER && !c.hasWord) x = c.first ? to - wide : from;
      if (c.hasIcon) { c.iconX = x; c.iconY = y0 + (tall - size) / 2; c.iconSize = size; }
      c.labelX = x + (c.hasIcon ? size + clear : 0);
      c.labelBaseline = y0 + (tall + label) / 2;
      return true;
    }
  }

}

// The pieces of a number: itself, its seconds and its unit
export function numberParts(now, digits, perMm) {
  // Seconds and units are smaller than the number, but not so small that they can't be read
  const smaller = share => Math.max(digits * share, Math.min(LEAST * perMm, digits * 0.8)), mark = now.text === '--' ? '' : now.unit.trim();
  const list = [{ text: now.text, digits, space: 0 }];
  if (now.seconds) list.push({ text: now.seconds, digits: smaller(0.56), space: 0 });
  if (mark) list.push({ text: mark, digits: smaller(isSign(mark) ? 0.6 : 0.42), space: digits * (isSign(mark) ? 0.08 : 0.16) });
  return list.map(p => ({ ...p, width: textWidth(p.text, p.digits) }));
}
