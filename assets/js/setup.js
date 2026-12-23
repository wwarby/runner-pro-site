// A setup as the site works with it, and to and from the list of values a setup code holds (setup-code.js).
// Everything goes by the names in the catalogue, never by a number written here, so the code's format can change.
import cat from './catalogue.js';
import { encode, read } from './setup-code.js';

export const SHOWS = ['both', 'icon', 'word', 'none'];
export const AUTOS = ['gauge', 'number', 'box', 'off'];
export const LINES = ['none', 'grey', 'white', 'blue'];
export const UNITS = ['watch', 'km', 'miles'];
export const SCREENS = cat.screen.screens;
export const LONGEST = cat.longestCode;

const byKey = list => Object.fromEntries(list.map(item => [item.key, item]));
export const FIELDS = byKey(cat.fields), GRAPHS = byKey(cat.graphs), LAYOUTS = byKey(cat.layouts);
export const RINGS = byKey(cat.rings), RULES = byKey(cat.rules);
export const BARS = cat.bars.map(id => cat.rings[id].key);
export const NOTHING = 'NOTHING';
const SETTINGS = byKey([...cat.look, ...cat.run]), GOALS = byKey(cat.goals);
export const SECONDS = SETTINGS.CYCLE.values, SMOOTHING = SETTINGS.PACE_SECONDS.values;
export const PROGRESS = ['DISTANCE', 'TIME', 'LAP', 'STEP', 'CHARGE'];

// [part of the setup, name in it, the setting it is, its choices when they aren't plain numbers]
const YES_NO = [false, true];
const MAP = [
  ['look', 'light', 'LIGHT', YES_NO], ['look', 'show', 'SHOW', SHOWS], ['look', 'iconColours', 'ICON_COLOURS', YES_NO],
  ['look', 'lines', 'LINES', LINES], ['look', 'width', 'LINE_WIDTH'], ['look', 'auto', 'AUTO_COLOUR', AUTOS],
  ['look', 'units', 'SHOW_UNITS', YES_NO], ['look', 'safe', 'SAFE_COLOURS', YES_NO],
  ['change', 'seconds', 'CYCLE', SECONDS], ['change', 'tap', 'TAP', YES_NO], ['change', 'lap', 'LAP_SCREEN'],
  ['change', 'climb', 'CLIMB_SCREEN'], ['change', 'stop', 'STOP_AVERAGES', YES_NO],
  ['run', 'units', 'UNITS', UNITS], ['run', 'pace', 'PACE_SECONDS', SMOOTHING], ['run', 'heart', 'HEART_SECONDS', SMOOTHING],
  ['run', 'cadence', 'CADENCE_SECONDS', SMOOTHING], ['run', 'correct', 'LAP_CORRECTION', YES_NO],
];
const GOAL_MAP = [['distance', 'GOAL_METRES'], ['time', 'GOAL_SECONDS'], ['pace', 'TARGET_PACE'], ['power', 'TARGET_POWER']];

export const kindsOf = layout => LAYOUTS[layout].kinds;
export const isGraph = key => key in GRAPHS;
export const itemOf = key => FIELDS[key] ?? GRAPHS[key];
export const ownStyle = place => Boolean(place.show || place.auto || place.colour);
export const isSplit = screen => screen.ring !== NOTHING && screen.right !== NOTHING;
export const canBeThick = screen => kindsOf(screen.layout).length < 8;
export const edgesOf = (setup, rule) => setup.edges[rule] ?? RULES[rule].edges;

export function newScreen(layout, keys, more = {}) {
  return { layout, places: keys.map(key => (typeof key === 'string' ? { f: key } : key)), ring: NOTHING, right: NOTHING,
    thick: false, bar: NOTHING, ...more };
}

// What nobody has changed, straight from the catalogue
export function newSetup(screens, parts = {}) {
  const setup = { look: {}, change: {}, run: {}, goals: { distance: 0, time: 0, pace: 0, power: 0 }, edges: {}, screens };
  for (const [part, name, key, choices] of MAP) {
    const { default: choice } = SETTINGS[key];
    setup[part][name] = choices ? choices[choice] : choice;
  }
  for (const [part, values] of Object.entries(parts)) Object.assign(setup[part], values);
  return setup;
}

// Colours a runner can give one field are 1 to 64: red, green and blue from 0 to 3
export const colourHex = n => '#' + [n - 1 >> 4 & 3, n - 1 >> 2 & 3, n - 1 & 3].map(x => (x * 0x55).toString(16).padStart(2, '0')).join('');

export function toValues(setup) {
  const values = [...cat.defaults], { countAt, base, stride, at } = cat.screen;
  values.fill(0, base, base + stride * SCREENS);
  for (const [part, name, key, choices] of MAP) {
    const value = setup[part][name];
    values[SETTINGS[key].at] = choices ? Math.max(0, choices.indexOf(value)) : value;
  }
  for (const [name, key] of GOAL_MAP) {
    const { step, max } = GOALS[key];
    values[GOALS[key].at] = Math.min(max, Math.round(setup.goals[name] / step) * step);
  }
  for (const rule of cat.rules) edgesOf(setup, rule.key).forEach((edge, i) => { values[rule.at + i] = edge; });
  values[countAt] = setup.screens.length;
  setup.screens.forEach((screen, n) => {
    const from = base + stride * n, ring = RINGS[screen.ring].id;
    values[from + at.layout] = LAYOUTS[screen.layout].id;
    values[from + at.ring] = ring;
    values[from + at.ringRight] = ring ? RINGS[screen.right].id : 0;
    values[from + at.ringThick] = ring && screen.thick ? 1 : 0;
    values[from + at.bar] = RINGS[screen.bar].id;
    screen.places.forEach((place, i) => {
      values[from + at.places + i] = itemOf(place.f).id;
      // A chosen colour is on the number unless it fills the box
      const auto = place.colour && place.auto !== 'box' ? undefined : place.auto;
      values[from + at.styles + i] = SHOWS.indexOf(place.show) + 1 + 5 * (AUTOS.indexOf(auto) + 1) + 25 * (place.colour ?? 0);
    });
  });
  return values;
}

export function fromValues(values) {
  const { countAt, base, stride, at } = cat.screen, setup = newSetup([]);
  for (const [part, name, key, choices] of MAP) {
    const value = values[SETTINGS[key].at];
    setup[part][name] = choices ? choices[value] : value;
  }
  for (const [name, key] of GOAL_MAP) setup.goals[name] = values[GOALS[key].at];
  for (const rule of cat.rules) {
    const edges = rule.edges.map((_, i) => values[rule.at + i]);
    if (edges.some((edge, i) => edge !== rule.edges[i])) setup.edges[rule.key] = edges;
  }
  for (let n = 0; n < values[countAt]; n++) {
    const from = base + stride * n, layout = cat.layouts[values[from + at.layout]];
    const places = [...layout.kinds].map((kind, i) => {
      const id = values[from + at.places + i], style = values[from + at.styles + i];
      const place = { f: (kind === 'g' ? cat.graphs : cat.fields)[id - 1].key }, show = style % 5, auto = Math.floor(style / 5) % 5;
      if (show) place.show = SHOWS[show - 1];
      if (auto) place.auto = AUTOS[auto - 1];
      if (style >= 25) place.colour = Math.floor(style / 25);
      return place;
    });
    setup.screens.push({ layout: layout.key, places, ring: cat.rings[values[from + at.ring]].key,
      right: cat.rings[values[from + at.ringRight]].key, thick: values[from + at.ringThick] === 1, bar: cat.rings[values[from + at.bar]].key });
  }
  return setup;
}

export const codeOf = setup => encode(cat, toValues(setup));

// { setup, newer } from a code or a link, or null when it isn't a whole one. newer: a later version of the site made it, and
// it says more than this one knows.
export function readCode(text) {
  try {
    const found = read(cat, text);
    return found && { setup: fromValues(found.values), newer: found.newer };
  } catch {
    return null;
  }
}

// Another layout keeps the fields in order, then fills up with ones the screen hasn't got
const SPARE = ['PACE', 'DISTANCE', 'TIMER', 'HEART_RATE', 'CADENCE', 'AVG_PACE', 'ASCENT', 'CLOCK', 'BATTERY', 'POWER', 'LAP_PACE'];
export function changeLayout(screen, layout) {
  const fields = screen.places.filter(p => !isGraph(p.f)), graphs = screen.places.filter(p => isGraph(p.f));
  const spare = SPARE.filter(key => !fields.some(p => p.f === key));
  screen.layout = layout;
  screen.places = [...kindsOf(layout)].map(kind => (kind === 'g'
    ? graphs.shift() ?? { f: 'GRAPH_ELEVATION' } : fields.shift() ?? { f: spare.shift() }));
}

// Moving or removing a screen keeps the choices of a screen for laps and climbs on the same one. `order` is the old numbers, from 0.
export function reorderScreens(setup, order) {
  setup.screens = order.map(i => setup.screens[i]);
  for (const name of ['lap', 'climb']) setup.change[name] = order.indexOf(setup.change[name] - 1) + 1;
}

// What a goal starts at when something that needs it is chosen
export const FIRST_GOALS = { distance: 10000, time: 3600 };
export function goalsNeeded(setup) {
  const shown = setup.screens.flatMap(s => [s.ring, isSplit(s) ? s.right : NOTHING, s.bar]);
  const fields = setup.screens.flatMap(s => s.places.map(p => p.f));
  return { distance: shown.includes('DISTANCE') || fields.includes('TO_GO'), time: shown.includes('TIME') };
}
export function fillGoals(setup) {
  for (const [name, needed] of Object.entries(goalsNeeded(setup))) if (needed && !setup.goals[name]) setup.goals[name] = FIRST_GOALS[name];
}
