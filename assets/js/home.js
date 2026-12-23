// The home page's watches. They're the same drawing as in the designer, at a made-up run's numbers.
import * as S from './setup.js';
import { GROUPS, LOOKS, TEMPLATES, templateOf } from './templates.js';
import { RUNS, sample } from './run.js';
import { forgetWidths } from './layout.js';
import { drawWatch, escape } from './watch.js';
import icons from './icons.js';
import { mountWatchCase } from './watch-case.js';

const $ = selector => document.querySelector(selector), all = selector => [...document.querySelectorAll(selector)];
const read = id => JSON.parse(document.getElementById(id).textContent), text = read('text'), names = read('names');
const fill = (words, values) => words.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { newScreen: screen, newSetup } = S;
const setupOf = (look, screens, goals = {}) => { const setup = newSetup(screens, { look: { ...LOOKS[look] }, goals }); S.fillGoals(setup); return setup; };
const face = (setup, run, seconds, options = {}) => drawWatch(setup, options.screen ?? 0, sample(run, setup, seconds), options).svg;

const SHOWS = {
  rings: [setupOf('icons', [screen('FIVE_TOP', ['DISTANCE', 'PACE', 'HEART_RATE', 'TIMER', 'CADENCE'], { ring: 'DISTANCE', right: 'HEART', thick: true })]), 'easy'],
  boxes: [setupOf('bold', [screen('FIVE', ['LAP_PACE', 'DISTANCE', 'HEART_RATE', 'CADENCE', 'LAP_TIME'])]), 'fast'],
  sun: [setupOf('daylight', [screen('SIX', ['CLOCK', 'PACE', 'HEART_RATE', 'DISTANCE', 'TIMER', 'AVG_PACE'])]), 'steady'],
};
const CHANGING = templateOf('long-everything'), PITCH = templateOf('everyday');
// What the big watch goes through
const HERO = [
  [setupOf('colour', [screen('SEVEN', ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE', 'BATTERY'], { ring: 'HEART' })]), 'steady'],
  [setupOf('colour', [screen('THREE_GRAPH', ['ELEVATION', 'GRADE', 'ASCENT', 'GRAPH_ELEVATION'], { ring: 'SLOPE' })]), 'hills'],
  [setupOf('icons', [screen('FIVE_TOP', ['DISTANCE', 'PACE', 'HEART_RATE', 'TIMER', 'CADENCE'], { ring: 'DISTANCE', right: 'CADENCE', thick: true })]), 'easy'],
  [setupOf('bold', [screen('FOUR', ['WORKOUT_STEP', 'LAP_PACE', 'HEART_RATE', 'STEP_LEFT'], { ring: 'STEP', thick: true })]), 'fast'],
];
const SCRUB = [
  setupOf('colour', [screen('THREE_GRAPH', ['ELEVATION', 'GRADE', 'ASCENT', 'GRAPH_ELEVATION'], { ring: 'SLOPE' })]),
  setupOf('colour', [screen('FIVE', ['DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE'], { ring: 'HEART' })]),
  setupOf('icons', [screen('FOUR_GRAPH', ['LAP_PACE', 'LAST_LAP_PACE', 'GRAPH_SPLITS', 'DISTANCE', 'AVG_PACE'], { ring: 'DISTANCE' })]),
];
const NUMBERS = ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE', 'ASCENT', 'POWER', 'AVG_PACE'];

let seconds = 0, group = GROUPS[0];
function drawHero() {
  const [setup, run] = HERO[Math.floor(seconds / 6) % HERO.length];
  $('#hero').innerHTML = face(setup, run, RUNS[run].start + seconds * 3);
  $('[data-show="screens"]').innerHTML = face(CHANGING.setup, CHANGING.run, undefined, { screen: Math.floor(seconds / 3) % CHANGING.setup.screens.length });
}

function drawShelf() {
  $('#kinds').innerHTML = GROUPS.map(id => `<button type="button" class="field-tab" data-kind="${id}" aria-selected="${id === group}" aria-pressed="${id === group}">${escape(names.groups[id])}</button>`).join('');
  $('#shelf').innerHTML = TEMPLATES.filter(t => t.group === group).map(t => {
    const name = names.templates[t.id], { length } = t.setup.screens, count = fill(names.screens[length === 1 ? 'one' : 'other'], { count: length });
    return `<a href="setup/#${t.id}" aria-label="${escape(fill(text.template_open, { name }))}"><span class="watch">${face(t.setup, t.run, undefined, { label: '' })}</span><b>${escape(name)}</b><small>${escape(count)}</small></a>`;
  }).join('');
}

function drawScrub() {
  const at = Number($('#moment').value);
  all('#scrub-faces .watch').forEach((box, i) => { box.innerHTML = face(SCRUB[i], 'hills', at); });
  const { fields } = sample('hills', SCRUB[0], at), value = f => f.text + (f.seconds ?? '');
  $('#moment-out').textContent = fill(text.scrub.value, { distance: fields.DISTANCE.text + fields.DISTANCE.unit, time: value(fields.TIMER) });
}

function drawWays() {
  const beats = Number($('#beats').value);
  $('#ways').innerHTML = S.AUTOS.map(auto => {
    const setup = setupOf('colour', [screen('HERO', ['HEART_RATE', 'DISTANCE', 'TIMER'])]);
    setup.look.auto = auto;
    const state = sample('steady', setup);
    state.fields.HEART_RATE = { text: String(beats), reading: beats };
    return `<figure><div class="watch">${drawWatch(setup, 0, state).svg}</div><figcaption>${escape(text.colour.ways[auto])}</figcaption></figure>`;
  }).join('');
  $('#beats-out').textContent = beats;
}

function drawStill() {
  for (const [show, scene] of Object.entries(SHOWS)) $(`[data-show="${show}"]`).innerHTML = face(...scene);
  $('#pitch').innerHTML = face(PITCH.setup, PITCH.run);
  for (const box of all('[data-graph]')) {
    const key = box.dataset.graph, run = { GRAPH_ELEVATION: 'hills', GRAPH_HEART: 'hills', GRAPH_PACE: 'fast' }[key] ?? 'steady';
    const top = { GRAPH_ELEVATION: ['ELEVATION', 'GRADE', 'ASCENT'], GRAPH_HEART: ['HEART_RATE', 'AVG_HR', 'TIMER'], GRAPH_CADENCE: ['CADENCE', 'STRIDE', 'PACE'], GRAPH_ZONES: ['HEART_RATE', 'TIME_IN_ZONE', 'TIMER'], GRAPH_PACE: ['PACE', 'LAP_PACE', 'DISTANCE'] }[key] ?? ['LAP_PACE', 'AVG_PACE', 'DISTANCE'];
    box.innerHTML = face(setupOf('colour', [screen('THREE_GRAPH', [...top, key])]), run);
  }
  for (const link of all('[data-layout]')) {
    const spare = [...NUMBERS], key = link.dataset.layout, places = [...S.kindsOf(key)].map(kind => (kind === 'g' ? 'GRAPH_HEART' : key.length && S.kindsOf(key)[0] !== 'l' && spare[0] === 'CLOCK' ? (spare.shift(), spare.shift()) : spare.shift()));
    link.querySelector('.watch').innerHTML = face(setupOf(places.length > 6 ? 'icons' : 'colour', [screen(key, places)]), 'steady', undefined, { label: '' });
  }
}

function drawAll() { drawHero(); drawShelf(); drawScrub(); drawWays(); drawStill(); }

$('#sprite').innerHTML = `<svg width="0" height="0">${icons}</svg>`;
$('#templates-text').textContent = fill(text.templates.text, { templates: TEMPLATES.length });
mountWatchCase($('#hero-case'));
$('#kinds').onclick = event => { const kind = event.target.closest('button')?.dataset.kind; if (kind) { group = kind; drawShelf(); $(`[data-kind="${kind}"]`).focus(); $('#shelf').scrollLeft = 0; } };
$('#field-tabs').onclick = event => {
  const tab = event.target.closest('button');
  if (tab) for (const other of all('#field-tabs button')) { other.setAttribute('aria-selected', other === tab); document.getElementById(other.getAttribute('aria-controls')).hidden = other !== tab; }
};
$('#moment').oninput = drawScrub;
$('#beats').oninput = drawWays;
drawAll();
document.fonts.load('700 100px "Roboto Condensed"').then(() => { forgetWidths(); drawAll(); });
if (!calm) setInterval(() => { if (!document.hidden) { seconds++; drawHero(); } }, 1000);
