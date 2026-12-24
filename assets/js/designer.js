// The setup page: templates, the watch to tap, the settings beside it and the setup code.
import * as S from './setup.js';
import { GROUPS, LOOKS, TEMPLATES, templateOf } from './templates.js';
import { RUNS, paceText, sample } from './run.js';
import { forgetWidths } from './layout.js';
import { brightness, drawWatch, escape, paletteOf } from './watch.js';
import icons from './icons.js';
import watches from './watches.js';
import { qrcode } from './qrcode.js';
import { afterPaint, makeQueue, whenFontIsReady } from './later.js';
import { plural, t } from './text.js';

const $ = selector => document.querySelector(selector), copy = value => JSON.parse(JSON.stringify(value));
const SAVED = 'runner-pro-setup', SIZE = 'runner-pro-pixels-per-mm', PAGE = document.body.dataset.address;
const POPULAR = ['PACE', 'DISTANCE', 'TIMER', 'HEART_RATE', 'AVG_PACE', 'LAP_PACE', 'CADENCE', 'ASCENT', 'POWER', 'CLOCK'];
const QUICK_COLOURS = ['ffffff', 'ffff55', 'ffaa00', 'ff5500', 'ff0000', 'ff55aa', 'aa55ff', '00aaff', '55ffff', '55ff55'].map(colourNumber);
// The 64 colours every watch can show, without the ones too dark to read on black
const COLOURS = [...Array(64).keys()].map(i => i + 1).filter(n => brightness(S.colourHex(n)) > 0.2);
const ROUND = watches.filter(w => w.round);
const PAST = 60;

function colourNumber(hex) { return 1 + [0, 2, 4].reduce((n, i) => n * 4 + parseInt(hex.slice(i, i + 2), 16) / 85, 0); }
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private browsing: nothing is kept */ } };
const recall = key => { try { return localStorage.getItem(key); } catch { return null; } };

let ui = { setup: copy(TEMPLATES[0].setup), template: TEMPLATES[0].id, group: GROUPS[0], run: TEMPLATES[0].run, screen: 0, place: null };
let watch = 'epix2', past = [], search = '', open = new Set(), playing = 0, extra = 0, part = 'field', actual = false, pixelsPerMm = Math.min(9, Math.max(2, Number(recall(SIZE)) || 3.78));

const screen = () => ui.setup.screens[ui.screen], place = () => screen().places[ui.place];
const nameOf = p => S.itemOf(p.f).name;
const mm = () => ROUND.find(w => w.id === watch).mm;
const now = () => sample(ui.run, ui.setup, RUNS[ui.run].start + extra);

function change(edit) {
  const was = JSON.stringify(ui);
  edit();
  S.fillGoals(ui.setup);
  // Choosing what's already chosen leaves nothing to undo
  if (JSON.stringify(ui) !== was && past.push(was) > PAST) past.shift();
  draw();
}

// ---------- pieces of the page ----------
const icon = (name, kind = 'c') => `<svg class="icon" aria-hidden="true"><use href="#${kind}-${name}"/></svg>`;
const button = (action, value, html, { on, more = '' } = {}) => `<button type="button" data-do="${action}" data-v="${escape(value)}"${on === undefined ? '' : ` aria-pressed="${Boolean(on)}"`} ${more}>${html}</button>`;
const choices = (action, list, chosen) => `<div class="seg">${list.map(([value, words]) => button(action, value, escape(words), { on: value === chosen })).join('')}</div>`;
const chips = (action, list, chosen) => `<div class="chips">${list.map(([value, words, image]) => button(action, value, (image ? icon(image) : '') + escape(words), { on: value === chosen })).join('')}</div>`;
const named = (list, words) => list.map(value => [value, t(`${words}.${value}`)]);
const heading = key => `<h3 class="group-title">${escape(t(key))}</h3>`;
const hint = words => `<p class="note">${escape(words)}</p>`;
const tick = (action, on, words, note) => `<label class="tick"><span>${escape(words)}${note ? `<small>${escape(note)}</small>` : ''}</span><input type="checkbox" role="switch" id="tick-${action}" data-do="${action}"${on ? ' checked' : ''}></label>`;
const pick = (action, words, list, chosen) => `<label class="pick"><span>${escape(words)}</span><select id="pick-${action.replace('.', '-')}" data-do="${action}">${list.map(([value, label]) => `<option value="${escape(value)}"${String(value) === String(chosen) ? ' selected' : ''}>${escape(label)}</option>`).join('')}</select></label>`;
const more = (id, words, html) => `<details class="more" data-id="${id}"${open.has(id) ? ' open' : ''}><summary>${escape(words)}</summary>${html}</details>`;
const pictures = new Map();      // drawn before, as going back and forth between screens shows the same ones
function picture(setup, run = ui.run) {
  const key = run + JSON.stringify(setup);
  if (!pictures.has(key)) {
    if (pictures.size > 300) pictures.clear();
    pictures.set(key, drawWatch(setup, 0, sample(run, setup), { label: '' }).svg);
  }
  return pictures.get(key);
}
const tile = (action, value, setup, run, name, note, on) => button(action, value, `${picture(setup, run)}<span class="name">${escape(name)}</span>${note ? `<span class="small">${escape(note)}</span>` : ''}`, { on, more: 'class="tile"' });

// ---------- drawing ----------
function drawFace() {
  const face = drawWatch(ui.setup, ui.screen, now(), { mm: mm(), interactive: true, selected: ui.place, label: t('screen', { number: ui.screen + 1 }),
    describe: p => t(S.ownStyle(p) ? 'change_own' : 'change_place', { name: nameOf(p) }) });
  keepFocus($('#watch'), () => { $('#watch').innerHTML = face.svg; });
  const size = face.smallest, verdict = size >= 4.4 ? 'any' : size >= 3.25 ? 'most' : size >= 2.6 ? 'easy' : 'hard';
  const words = t('read', { mm: size.toFixed(1), verdict: t(`verdicts.${verdict}`) }) + (face.dropped ? ` ${t('dropped')}` : '');
  if ($('#read').textContent !== words) $('#read').textContent = words;
}

// Redrawing replaces the button in use, so the focus goes to the one that takes its place
function keepFocus(area, redraw) {
  const used = area.contains(document.activeElement) ? document.activeElement : null, { do: action, v, place: at } = used?.dataset ?? {};
  redraw();
  if (!used || used.isConnected) return;
  const next = used.id ? document.getElementById(used.id) : [...area.querySelectorAll('[data-do],[data-place]')].find(e => e.dataset.do === action && e.dataset.v === v && e.dataset.place === at);
  (next ?? area.querySelector('[aria-pressed=true]'))?.focus({ preventScroll: true });
}

const shelves = {};       // each group's templates, which never change
let drawnGroup, drawnPicker;
// The settings and the QR code. They're drawn after the watch and the code, so a tap shows at once even on a slow phone.
const PANELS = { layout: layoutPart, slots: () => screen().places.map((p, i) => slot(p, i, 'slot-button')).join(''), look: lookPart, ring: ringPart, change: changePart, fine: finePart, qr: qrPart };
const panels = makeQueue(), drawnPanels = {};
let typing = null;      // the box being typed in, until what's typed is taken
function drawPanel(id) {
  const panel = $(`#${id}`);
  if (typing && panel.contains(typing)) return;
  const html = PANELS[id]();
  if (drawnPanels[id] === html) { undoTyping(panel); return; }
  drawnPanels[id] = html;
  keepFocus(panel, () => { panel.innerHTML = html; });
}
// Something typed that was refused, or a switch flipped back: the control shows what the setup holds again
function undoTyping(panel) {
  for (const e of panel.querySelectorAll('input')) if (e.type === 'checkbox') e.checked = e.defaultChecked; else if (e.value !== e.defaultValue) e.value = e.defaultValue;
  for (const option of panel.querySelectorAll('option')) if (option.selected !== option.defaultSelected) option.selected = option.defaultSelected;
}
function drawPanels() {
  // The one being used comes first
  const used = Object.keys(PANELS).find(id => $(`#${id}`).contains(document.activeElement));
  panels.run((ui.place === null ? Object.keys(PANELS) : ['qr']).sort((a, b) => (b === used) - (a === used)).map(id => () => drawPanel(id)));
}
function qrPart() {
  const qr = qrcode(0, 'L');
  qr.addData(linkOf(S.codeOf(ui.setup)));
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
}
function draw() {
  const { setup } = ui, code = S.codeOf(setup), several = setup.screens.length > 1;
  remember(SAVED, JSON.stringify({ code, template: ui.template, group: ui.group, run: ui.run, watch }));
  const scrolls = ['#groups', ui.group === drawnGroup && '#templates', `${ui.place} ${part}` === drawnPicker && '#picker-body'].filter(Boolean).map(id => [id, $(id).scrollLeft, $(id).scrollTop]);
  keepFocus(document.body, () => {
    $('#groups').innerHTML = GROUPS.map(id => button('group', id, escape(t(`groups.${id}`)), { on: id === ui.group })).join('');
    if (ui.group !== drawnGroup) {
      $('#templates').innerHTML = shelves[ui.group] ??= TEMPLATES.filter(x => x.group === ui.group).map(x => tile('template', x.id, x.setup, x.run, t(`templates.${x.id}`), plural('screens', x.setup.screens.length), false)).join('');
    }
    for (const e of $('#templates').children) e.setAttribute('aria-pressed', e.dataset.v === ui.template);
    $('#screens').innerHTML = setup.screens.map((_, i) => button('screen', i, escape(several ? t('screen', { number: i + 1 }) : t('one_screen')), { on: i === ui.screen })).join('')
      + (setup.screens.length < S.SCREENS ? button('add', '', `<span aria-hidden="true">+</span>${escape(t('add_screen'))}`) : '');
    $('#picker').hidden = ui.place === null;
    $('.panels').inert = ui.place !== null;
    // The picker covers the settings, so only one of them is ever drawn
    if (ui.place !== null) drawPicker();
  });
  drawnGroup = ui.group;
  drawnPicker = `${ui.place} ${part}`;
  for (const [id, left, top] of scrolls) $(id)?.scrollTo({ left, top, behavior: 'instant' });
  $('.composer').classList.toggle('picking', ui.place !== null);
  $('#undo').disabled = !past.length;
  $('#run').value = ui.run;
  $('#device').value = watch;
  $('#device-note').textContent = t('device_note', { mm: mm().toFixed(1) });
  $('#code').textContent = $('#quick-code').textContent = code;
  $('#length').textContent = t('code_length', { count: code.length, most: S.LONGEST });
  drawFace();
  drawSize();
  drawMap();
  drawPanels();
}

// Where a place is on the screen, in words
function whereIs(i) {
  if (S.kindsOf(screen().layout)[i] === 'g') return t('places.graph');
  const { rows } = S.LAYOUTS[screen().layout];
  let row = 0, first = 0;
  while (i >= first + rows[row].places) first += rows[row++].places;
  const across = rows[row].places, down = row === 0 ? t('places.top') : row === rows.length - 1 ? t('places.bottom') : rows.length === 3 ? t('places.middle') : t('places.row', { number: row + 1 });
  return across === 1 ? down : t('places.both', { down, across: t(`places.${across === 2 ? ['left', 'right'][i - first] : ['left', 'centre', 'right'][i - first]}`) });
}

const slot = (p, i, kind) => button('place', i, `${kind === 'slot-button' ? icon(S.itemOf(p.f).icon) : ''}<span class="text"><span class="place">${escape(whereIs(i))}${S.ownStyle(p) ? `<i title="${escape(t('own_short'))}"></i>` : ''}</span><span class="name">${kind === 'slot-button' ? '' : icon(S.itemOf(p.f).icon)}${escape(nameOf(p))}</span></span>`,
  { on: ui.place === i, more: `class="${kind}${ui.place === i ? ' selected' : ''}"` });

// Wide screens: each field beside the watch, joined by a line to where it is
const mapWide = matchMedia('(min-width:1240px)');
function drawMap() {
  const on = mapWide.matches && !actual, sides = [$('#map-left'), $('#map-right')], lines = $('#map-lines');
  $('.composer').classList.toggle('map-on', on);
  if (!on) { for (const e of [...sides, lines]) e.innerHTML = ''; return; }
  const middleOf = e => { const r = e.getBoundingClientRect(); return { r, x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const face = middleOf($('#watch')), spots = [...$('#watch').querySelectorAll('.place')].map(e => ({ e, i: Number(e.dataset.place), ...middleOf(e) }));
  const near = face.r.width * 0.08, two = [spots.filter(s => s.x < face.x - near), spots.filter(s => s.x > face.x + near)];
  for (const s of spots) if (!two[0].includes(s) && !two[1].includes(s)) two[two[0].length <= two[1].length ? 0 : 1].push(s);
  two.forEach((list, side) => { sides[side].innerHTML = list.sort((a, b) => a.y - b.y).map(s => slot(screen().places[s.i], s.i, 'map-button')).join(''); });
  // Each level with its number, moved only as far as it takes not to overlap
  two.forEach((list, side) => {
    const buttons = [...sides[side].children], top = sides[side].getBoundingClientRect().top, gap = 6, tall = buttons[0]?.offsetHeight ?? 0;
    const at = list.map(s => s.y - top - tall / 2);
    for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + tall + gap);
    let floor = sides[side].offsetHeight - tall;
    for (let i = at.length - 1; i >= 0; i--) { at[i] = Math.min(at[i], floor); floor = at[i] - tall - gap; }
    buttons.forEach((b, i) => { b.style.top = `${at[i]}px`; });
  });
  const box = $('#slot-map').getBoundingClientRect(), now = middleOf($('#watch')), n = x => x.toFixed(1);
  lines.setAttribute('viewBox', `0 0 ${n(box.width)} ${n(box.height)}`);
  lines.innerHTML = two.flatMap((list, side) => list.map((s, j) => {
    const from = middleOf(sides[side].children[j]), to = middleOf(s.e), way = side ? 1 : -1;
    const x0 = (side ? from.r.left : from.r.right) - box.left, y0 = from.y - box.top, bend = now.x + way * (now.r.width / 2 + 14) - box.left;
    // The dot is just inside the edge, clear of the number and of the screen dots
    const reach = side && ui.setup.screens.length > 1 && Math.abs(to.y - now.y) < now.r.width * 0.09 ? now.r.width * 0.46 : Math.min(now.r.width * 0.405, Math.sqrt(Math.max(0, (now.r.width * 0.45) ** 2 - (to.y - now.y) ** 2))), x1 = now.x + way * reach - box.left, y1 = to.y - box.top;
    const lit = ui.place === s.i ? ' on' : '';
    return `<path class="map-line${lit}" data-line="${s.i}" d="M${n(x0)} ${n(y0)}H${n(bend)}L${n(x1)} ${n(y1)}"/><circle class="map-dot${lit}" data-line="${s.i}" cx="${n(x1)}" cy="${n(y1)}" r="3.5"/>`;
  })).join('');
}
function light(event, on) {
  const e = event.target.closest?.('.map-button,.watch .place'), i = e?.dataset.place ?? e?.dataset.v;
  if (i !== undefined) for (const x of document.querySelectorAll(`[data-line="${i}"],.map-button[data-v="${i}"],.watch [data-place="${i}"]`)) x.classList.toggle('hover', on);
}
document.addEventListener('pointerover', event => light(event, true));
document.addEventListener('pointerout', event => light(event, false));
mapWide.addEventListener('change', () => draw());
new ResizeObserver(() => drawMap()).observe($('#slot-map'));

const graphList = () => Object.values(S.GRAPHS).map(g => [g.key, g.name, g.icon]);

// Every layout as this very screen would look in it
function layoutPart() {
  const graph = screen().places.find(p => S.isGraph(p.f)), shown = { ...ui.setup, screens: [screen()] };
  const group = withGraph => `<div class="tiles">${Object.values(S.LAYOUTS).filter(l => l.kinds.includes('g') === withGraph).map(l => {
    const as = copy(screen());
    if (l.key !== as.layout) S.changeLayout(as, l.key);
    return tile('layout', l.key, { ...shown, screens: [as] }, ui.run, l.name, '', l.key === screen().layout);
  }).join('')}</div>`;
  return heading('numbers_only') + group(false) + heading('with_graph') + group(true) + (graph ? heading('graph_shows') + chips('graph', graphList(), graph.f) : hint(t('graph_hint')));
}

function lookPart() {
  const { look, screens } = ui.setup, own = screens.flatMap((s, i) => s.places.map((p, j) => [p, i, j])).filter(([p]) => S.ownStyle(p));
  const same = values => Object.entries(values).every(([key, value]) => look[key] === value);
  const plainScreen = { ...screen(), places: screen().places.map(p => ({ f: p.f })) };
  const ownList = own.length ? `<div class="own-list"><strong>${escape(plural('own_fields', own.length))}</strong><div class="chips">${own.map(([p, i, j]) => button('goto', `${i},${j}`,
    icon(S.itemOf(p.f).icon) + escape(screens.length > 1 ? t('on_screen', { name: nameOf(p), number: i + 1 }) : nameOf(p)))).join('')}</div>${button('match', '', escape(plural('match', own.length)), { more: 'class="link"' })}</div>` : '';
  return `<p class="intro">${escape(plural('defaults_all', screens.length))}</p>${ownList}
    <div class="tiles">${Object.entries(LOOKS).map(([id, values]) => tile('preset', id, { ...ui.setup, look: { ...look, ...values }, screens: [plainScreen] }, ui.run, t(`looks.${id}`), t(`look_notes.${id}`), same(values))).join('')}</div>
    ${heading('beside_each')}${choices('look.show', named(S.SHOWS, 'shows'), look.show)}
    ${heading('auto_as')}${choices('look.auto', named(S.AUTOS, 'autos'), look.auto)}
    ${heading('lines_h')}${choices('look.lines', named(S.LINES, look.light ? 'lines_light' : 'lines'), look.lines)}${hint(t('lines_hint'))}`;
}

function ringPart() {
  const s = screen(), kind = s.ring === S.NOTHING ? 'none' : S.isSplit(s) ? 'two' : 'one', list = Object.values(S.RINGS).filter(r => r.key !== S.NOTHING).map(r => [r.key, r.name]);
  const thick = S.canBeThick(s) ? tick('thick', s.thick, t('thick'), t('thick_note')) : hint(t('thick_no'));
  return `${heading('ring_h')}${choices('rings', named(['none', 'one', 'two'], 'ring_kinds'), kind)}
    ${kind === 'none' ? '' : heading(kind === 'one' ? 'ring_shows' : 'ring_left') + chips('ring', list, s.ring) + (kind === 'two' ? heading('ring_right') + chips('right', list, s.right) : '') + thick}
    ${heading('bar_h')}${chips('bar', S.BARS.map(key => [key, S.RINGS[key].name]), s.bar)}${goalInputs()}`;
}

// Everything on this setup that needs a number from the runner
function goalInputs(only = null) {
  const { goals } = ui.setup, needed = S.goalsNeeded(ui.setup), shows = name => (only ? only === name : needed[name]);
  const inputs = [shows('distance') && ['distance', goals.distance / 1000, 'min="0.1" max="327" step="any"'], shows('time') && ['time', Math.round(goals.time / 60), 'min="1" max="2730"']].filter(Boolean);
  return inputs.length ? `${heading('goals_h')}<div class="row">${inputs.map(([name, value, limits]) => `<label>${escape(t(`goal_${name}`))}<input type="number" inputmode="decimal" id="goal-${only ? 'one-' : ''}${name}" data-do="goal" data-name="${name}" ${limits} value="${value}"></label>`).join('')}</div>` : '';
}

function changePart() {
  const { change: c, screens } = ui.setup, list = [[0, t('jump_none')], ...screens.map((_, i) => [i + 1, t('screen', { number: i + 1 })])], many = screens.length > 1;
  const tool = (action, value, key, can) => button(action, value, escape(t(key)), { more: can ? '' : 'disabled' });
  return `<h3 class="group-title">${escape(t('screen', { number: ui.screen + 1 }))}</h3><div class="chips">${tool('move', -1, 'earlier', ui.screen)}${tool('move', 1, 'later', ui.screen < screens.length - 1)}${tool('duplicate', '', 'copy_screen', screens.length < S.SCREENS)}${tool('remove', '', 'remove', many)}</div>
    ${heading('every_h')}${choices('change.seconds', S.SECONDS.map(n => [n, n ? t('seconds', { count: n }) : t('never')]), c.seconds)}
    ${many ? pick('change.lap', t('jump_lap'), list, c.lap) + pick('change.climb', t('jump_climb'), list, c.climb) : ''}
    ${tick('change.tap', c.tap, t('tap'), t('tap_note'))}${tick('change.stop', c.stop, t('stop_averages'), t('stop_note'))}`;
}

function finePart() {
  const { look, run } = ui.setup, seconds = S.SMOOTHING.map(n => [n, n === 1 ? t('smooth_none') : t('smooth_seconds', { count: n })]);
  return `${heading('units_h')}${choices('run.units', named(S.UNITS, 'units'), run.units)}
    ${heading('width_h')}${choices('look.width', ['thin', 'medium', 'thick'].map((id, i) => [i, t(`widths.${id}`)]), look.width)}
    ${tick('look.light', look.light, t('light'), t('light_note'))}${tick('look.iconColours', look.iconColours, t('icon_colours'), t('icon_colours_note'))}
    ${tick('look.units', look.units, t('show_units'), t('show_units_note'))}${tick('look.safe', look.safe, t('safe'), t('safe_note'))}
    ${tick('run.correct', run.correct, t('correct'), t('correct_note'))}
    ${heading('smoothing_h')}${['pace', 'heart', 'cadence'].map(id => pick(`run.${id}`, t(`smooth.${id}`), seconds, run[id])).join('')}`;
}

// ---------- one field ----------
function drawPicker() {
  const p = place(), item = S.itemOf(p.f), own = S.ownStyle(p);
  $('#picker-count').textContent = t('field_of', { number: ui.place + 1, count: screen().places.length, where: whereIs(ui.place) });
  $('#picker-title').innerHTML = icon(item.icon) + escape(item.name);
  $('#picker-tabs').innerHTML = [['field', S.isGraph(p.f) ? 'draw' : 'tab_field'], ['style', 'tab_style']].map(([id, words]) => button('part', id, escape(t(words)) + (id === 'style' && own ? '<i></i>' : ''), { on: id === part })).join('');
  if (part === 'style') $('#picker-body').innerHTML = stylePart(p, item, own);
  else if (S.isGraph(p.f)) $('#picker-body').innerHTML = `<div class="options">${graphList().map(([key, name, image]) => button('field', key, icon(image) + escape(name), { on: key === p.f, more: 'class="option"' })).join('')}</div>`;
  else drawFields(p);
}

// The long list stays put while a runner tries one field after another: only what's chosen changes
let drawnFields;
function drawFields(p) {
  if (!$('#list')) { $('#picker-body').innerHTML = `<input type="search" id="find" placeholder="${escape(t('find', { count: Object.keys(S.FIELDS).length }))}" aria-label="${escape(t('find_label'))}" value="${escape(search)}" autocomplete="off"><div id="to-go"></div><div id="list"></div>`; drawnFields = null; }
  if ($('#find').value !== search) $('#find').value = search;
  $('#to-go').innerHTML = p.f === 'TO_GO' ? goalInputs('distance') : '';
  const sections = fieldSections(), fresh = drawnFields === null && sections.length > 1, list = fresh ? sections[0] : sections.join('');
  // The first few show at once and the other ninety follow
  if (fresh) afterPaint(() => { if ($('#list') && ui.place !== null) drawFields(place()); });
  if (list !== drawnFields) { $('#list').innerHTML = list; drawnFields = list; }
  for (const e of $('#list').querySelectorAll('button')) e.setAttribute('aria-pressed', e.dataset.v === p.f);
}

function stylePart(p, item, own) {
  const graph = S.isGraph(p.f), { look } = ui.setup, rule = S.RULES[item.rule], line = S.kindsOf(screen().layout)[ui.place] === 'l';
  const inherit = (list, words) => [['', t('default')], ...named(list, words)], now = key => hint(t('default_is', { value: t(`${key === 'show' ? 'shows' : 'autos'}_default.${look[key]}`) }));
  // A small line has no room for a gauge or a box of its own
  const ways = line ? ['number', 'off'] : S.AUTOS;
  const coloured = p.colour ? choices('auto', [['', t('autos.number')], ...(line ? [] : [['box', t('autos.box')]])], p.auto === 'box' ? 'box' : '') : choices('auto', inherit(ways, 'autos'), p.auto ?? '') + (p.auto ? '' : now('auto'));
  const swatch = n => button('colour', n, '', { on: p.colour === n, more: `class="swatch" style="background:${S.colourHex(n)}" aria-label="${escape(t('colour_name', { number: n }))}"` });
  return `<div class="own${own ? ' on' : ''}"><span>${escape(t(own ? 'has_own' : 'follows'))}</span>${own ? button('reset', '', escape(t('reset')), { more: 'class="link"' }) : button('defaults', '', escape(t('change_defaults')), { more: 'class="link"' })}</div>
    ${heading('beside_it')}${choices('show', inherit(S.SHOWS, 'shows'), p.show ?? '')}${p.show ? '' : now('show')}
    ${graph ? '' : `${heading('colour_h')}<div class="swatches">${rule ? button('colour', '', escape(t('automatic')), { on: !p.colour, more: 'class="automatic"' }) : ''}${QUICK_COLOURS.map(swatch).join('')}</div>${more('colours', t('more_colours'), `<div class="swatches">${COLOURS.map(swatch).join('')}</div>`)}`}
    ${graph ? heading('graph_colour') + choices('auto', [['', t('automatic')], ['off', t('autos.off')]], p.auto === 'off' ? 'off' : '') : rule || p.colour ? heading('colour_as') + coloured : ''}
    ${rule && !p.colour ? more('limits', t('colour_limits'), limits(rule)) : ''}`;
}

function limits(rule) {
  const { goals } = ui.setup, edges = S.edgesOf(ui.setup, rule.key), scale = rule.key === 'effect' ? 10 : 1, palette = paletteOf({ ...ui.setup.look, light: false });
  const target = rule.key === 'pace' ? `<label class="wide">${escape(t('goal_pace'))}<input type="text" inputmode="numeric" id="target-pace" data-do="target" data-name="pace" placeholder="${escape(t('goal_pace_empty'))}" value="${goals.pace ? paceText(goals.pace) : ''}"></label>`
    : rule.key === 'power' ? `<label class="wide">${escape(t('goal_power'))}<input type="number" min="0" max="1000" id="target-power" data-do="target" data-name="power" placeholder="${escape(t('goal_pace_empty'))}" value="${goals.power || ''}"></label>` : '';
  return `${hint(t(`rules.${rule.key}`))}${target}<div class="edges">${rule.colours.slice(1).map((name, i) => `<label><i style="background:${palette[name]}"></i><span>${escape(t('colour_from', { colour: t(`colours.${name}`) }))}</span>
    <input type="number" step="${1 / scale}" min="${rule.low / scale}" max="${rule.high / scale}" id="edge-${rule.key}-${i}" data-do="edge" data-rule="${rule.key}" data-i="${i}" value="${edges[i] / scale}"></label>`).join('')}</div>
    ${hint(t('limits_note'))}${ui.setup.edges[rule.key] ? button('limits', rule.key, escape(t('limits_reset')), { more: 'class="link"' }) : ''}`;
}

// Every field with what it would show at this moment of the run
function fieldSections() {
  const wanted = search.trim().toLowerCase(), groups = new Map(), { fields } = now();
  const option = field => button('field', field.key, `${icon(field.icon)}<span>${escape(field.name)}</span><span class="sample">${escape(fields[field.key]?.text ?? '')}</span>`, { on: false, more: 'class="option"' });
  for (const field of Object.values(S.FIELDS)) {
    if (wanted && !`${field.name} ${field.label} ${field.group}`.toLowerCase().includes(wanted)) continue;
    groups.set(field.group, (groups.get(field.group) ?? '') + option(field));
  }
  const popular = wanted ? [] : [[t('popular'), POPULAR.map(key => option(S.FIELDS[key])).join('')]];
  const sections = [...popular, ...groups].map(([group, html]) => `<h3>${escape(group)}</h3><div class="options">${html}</div>`);
  return sections.length ? sections : [hint(t('find_none'))];
}

// ---------- what each control does ----------
const parse = (part, name, value) => {      // the text of a control as the kind of value the setup holds
  const was = ui.setup[part][name];
  return typeof was === 'number' ? Number(value) : typeof was === 'boolean' ? Boolean(value) : value;
};
const set = (object, name, value) => { if (value === '') delete object[name]; else object[name] = value; };
const fix = (part, name) => value => change(() => { ui.setup[part][name] = parse(part, name, value); });
const actions = {
  group: id => { ui.group = id; draw(); $('#templates').scrollLeft = 0; },
  template: id => change(() => startFrom(templateOf(id))),
  screen: i => { ui.screen = Number(i); ui.place = null; draw(); },
  add: () => change(() => { ui.setup.screens.push(S.newScreen('FOUR', ['DISTANCE', 'LAP_PACE', 'LAP_HR', 'LAP_TIME'])); ui.screen = ui.setup.screens.length - 1; ui.place = null; }),
  duplicate: () => change(() => { ui.setup.screens.push(copy(screen())); ui.screen = ui.setup.screens.length - 1; }),
  remove: () => change(() => { S.reorderScreens(ui.setup, ui.setup.screens.map((_, i) => i).filter(i => i !== ui.screen)); ui.screen = Math.max(0, ui.screen - 1); }),
  move: by => change(() => { const order = ui.setup.screens.map((_, i) => i), to = ui.screen + Number(by); [order[ui.screen], order[to]] = [order[to], order[ui.screen]]; S.reorderScreens(ui.setup, order); ui.screen = to; }),
  part: id => { part = id; draw(); },
  place: i => choosePlace(Number(i)),
  layout: key => change(() => S.changeLayout(screen(), key)),
  graph: key => change(() => { screen().places.find(p => S.isGraph(p.f)).f = key; }),
  goto: at => { [ui.screen, ui.place] = at.split(',').map(Number); search = ''; part = 'style'; draw(); },
  match: () => change(() => ui.setup.screens.forEach(s => { s.places = s.places.map(p => ({ f: p.f })); })),
  preset: id => change(() => Object.assign(ui.setup.look, LOOKS[id])),
  rings: kind => change(() => {
    const s = screen();
    if (kind === (s.ring === S.NOTHING ? 'none' : S.isSplit(s) ? 'two' : 'one')) return;
    if (kind === 'none') { s.ring = s.right = S.NOTHING; return; }
    if (s.ring === S.NOTHING) s.ring = 'HEART';
    s.right = kind === 'one' ? S.NOTHING : s.ring === 'HEART' ? 'DISTANCE' : 'HEART';
  }),
  ring: key => change(() => { screen().ring = key; }),
  right: key => change(() => { screen().right = key; }),
  thick: on => change(() => { screen().thick = on; }),
  bar: key => change(() => { screen().bar = key; }),
  done: () => { const at = ui.place; ui.place = null; draw(); $(`#watch [data-place="${at}"]`)?.focus({ preventScroll: true }); },
  reset: () => change(() => { screen().places[ui.place] = { f: place().f }; }),
  defaults: () => { ui.place = null; draw(); panels.finish(); $('#look-panel').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); },
  step: by => { const { length } = screen().places; ui.place = (ui.place + Number(by) + length) % length; search = ''; draw(); },
  field: key => change(() => { const p = place(); if (p.f === key) return; p.f = key; delete p.colour; if (!S.itemOf(key).rule) delete p.auto; }),
  show: value => change(() => set(place(), 'show', value)),
  auto: value => change(() => set(place(), 'auto', value)),
  colour: value => change(() => { const p = place(); set(p, 'colour', value === '' ? '' : Number(value)); if (p.auto !== 'box') delete p.auto; }),
  limits: rule => change(() => { delete ui.setup.edges[rule]; }),
  goal: (value, { name }) => change(() => { if (Number(value) > 0) ui.setup.goals[name] = name === 'distance' ? Math.max(10, Math.min(327000, Math.round(value * 100) * 10)) : Math.min(163800, Math.round(value) * 60); }),
  target: (value, { name }) => change(() => { ui.setup.goals[name] = name === 'power' ? Math.max(0, Math.min(1000, Math.round(value) || 0)) : paceOf(value); }),
  edge: (value, { rule: key, i }) => change(() => {
    const rule = S.RULES[key], edges = [...S.edgesOf(ui.setup, key)], at = Number(i), scale = key === 'effect' ? 10 : 1;
    if (value === '' || Number.isNaN(Number(value))) return;
    edges[at] = Math.max(rule.low, Math.min(rule.high, Math.round(value * scale)));
    // Each one is at least the one before
    ui.setup.edges[key] = edges.map((edge, j) => (j < at ? Math.min(edge, edges[at]) : Math.max(edge, edges[at])));
    if (ui.setup.edges[key].every((edge, j) => edge === rule.edges[j])) delete ui.setup.edges[key];
  }),
};
for (const [part, names] of Object.entries({ look: ['show', 'auto', 'lines', 'width', 'light', 'iconColours', 'units', 'safe'], run: ['units', 'pace', 'heart', 'cadence', 'correct'], change: ['seconds', 'tap', 'lap', 'climb', 'stop'] })) {
  for (const name of names) actions[`${part}.${name}`] = fix(part, name);
}

function paceOf(text) {
  const [, minutes, seconds] = /^\s*(\d{1,2})[:.]([0-5]\d)\s*$/.exec(text) ?? [];
  return minutes ? Math.min(1800, Number(minutes) * 60 + Number(seconds)) : 0;
}

function startFrom(template) {
  Object.assign(ui, { setup: copy(template.setup), template: template.id, group: template.group, run: template.run, screen: 0, place: null });
  extra = 0;
}

// A second tap can come before the settings have caught up with the first, so finish them and use the control as it is now
function current(target) {
  if (!target || !panels.busy || !target.closest('.panels')) return target;
  const { do: action, v } = target.dataset, area = target.closest('.panel');
  panels.finish();
  const now = target.isConnected ? target : [...area.querySelectorAll('[data-do]')].find(e => e.dataset.do === action && e.dataset.v === v);
  return now?.disabled ? null : now;
}

// A finger or a mouse button goes down and up on the same button or it isn't a click, so nothing is redrawn in between
document.addEventListener('pointerdown', () => panels.hold(), true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => setTimeout(panels.release, 30), true);
document.addEventListener('click', event => {
  const target = current(event.target.closest('button[data-do],[data-place]'));
  if (!target) return;
  if (target.dataset.place !== undefined) choosePlace(Number(target.dataset.place));
  else actions[target.dataset.do](target.dataset.v, target.dataset);
});
document.addEventListener('keydown', event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.dataset?.place !== undefined) { event.preventDefault(); choosePlace(Number(event.target.dataset.place)); }
});
document.addEventListener('input', ({ target }) => { if (target.matches('.panels :is([type=number],[type=text])[data-do]')) typing = target; });
document.addEventListener('focusout', event => { if (event.target === typing) { typing = null; drawPanels(); } });
document.addEventListener('change', event => {
  typing = null;
  const { target } = event, action = target.dataset.do;
  if (action) actions[action](target.type === 'checkbox' ? target.checked : target.value, target.dataset);
});
document.addEventListener('input', event => { if (event.target.id === 'find') { search = event.target.value; drawFields(place()); } });
document.addEventListener('toggle', event => { const { id } = event.target.dataset ?? {}; if (id) open[event.target.open ? 'add' : 'delete'](id); }, true);

function choosePlace(i) {
  ui.place = ui.place === i ? null : i;
  search = '';
  draw();
  placePicker();
}
// On phones the picker comes up from the bottom, as far as the watch pinned at the top
const onPhone = matchMedia('(max-width:899px)');
function placePicker() {
  // The watch is pinned only once the page has scrolled to it, and turning a phone can leave the page short of that
  if (onPhone.matches && ui.place !== null && scrollY < $('.composer').offsetTop) scrollTo({ top: $('.composer').offsetTop, behavior: 'instant' });
  $('#picker').style.top = onPhone.matches ? `${$('.preview').offsetHeight - 1}px` : '';
}
new ResizeObserver(() => { document.documentElement.style.setProperty('--pinned', `${$('.preview').offsetHeight}px`); placePicker(); }).observe($('.preview'));
document.addEventListener('keydown', event => { if (event.key === 'Escape' && ui.place !== null) actions.done(); });
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- under the watch ----------
$('#undo').onclick = () => { ui = JSON.parse(past.pop()); draw(); };
$('#run').onchange = event => { ui.run = event.target.value; extra = 0; draw(); };
$('#device').onchange = event => { watch = event.target.value; draw(); };
const press = (id, on, words) => { $(id).setAttribute('aria-pressed', on); $(id).querySelector('span').textContent = t(words); };
$('#play').onclick = () => {
  let seconds = 0;
  clearInterval(playing);
  playing = playing ? 0 : setInterval(() => {
    extra += 4;
    const every = ui.setup.change.seconds, { length } = ui.setup.screens;
    if (every && ui.place === null && length > 1 && !document.activeElement.matches('.panels :is(input,select)') && ++seconds % every === 0) { ui.screen = (ui.screen + 1) % length; draw(); } else drawFace();
  }, 1000);
  press('#play', Boolean(playing), playing ? 'stop' : 'play');
};
$('#shake').onclick = () => { const on = $('#case').classList.toggle('shaking'); press('#shake', on, on ? 'still' : 'shake'); };

// A browser can't tell how big a screen is, so the runner matches it to their own watch once and it's remembered
function drawSize() {
  const face = mm() * pixelsPerMm;
  $('#case').style.width = actual ? `min(100%, ${(face * 1.1).toFixed(1)}px)` : '';
  $('#sizer').hidden = !actual;
  $('#size-help').textContent = t('size_help', { mm: mm().toFixed(1) });
  $('#pixels').value = pixelsPerMm;
}
$('#actual').onclick = () => { actual = !actual; press('#actual', actual, actual ? 'enlarged' : 'actual'); draw(); };
$('#pixels').oninput = event => { pixelsPerMm = Number(event.target.value); remember(SIZE, pixelsPerMm); drawSize(); };

// ---------- the setup code ----------
const linkOf = code => `${PAGE}#c=${code}`;
const copied = new Map();      // the buttons that say so, with their own words and when they get them back
async function copyText(from, text) {
  try {
    await navigator.clipboard.writeText(text);
    say(t('copied'));
    const words = copied.get(from)?.words ?? from.textContent;
    clearTimeout(copied.get(from)?.timer);
    from.textContent = t('copied');
    copied.set(from, { words, timer: setTimeout(() => { from.textContent = words; copied.delete(from); }, 1600) });
  }
  catch { say(t('copy_failed')); getSelection().selectAllChildren($('#code')); }
}
function say(words) { $('#say').textContent = words; $('#say').classList.add('show'); clearTimeout(say.timer); say.timer = setTimeout(() => $('#say').classList.remove('show'), 1200 + words.length * 60); }
for (const id of ['#copy', '#quick-copy']) $(id).onclick = event => copyText(event.currentTarget, S.codeOf(ui.setup));
$('#copy-link').onclick = event => copyText(event.currentTarget, linkOf(S.codeOf(ui.setup)));
const showCode = () => {
  if (ui.place !== null) actions.done();
  $('#code-panel').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  $('#send-phone').classList.remove('flash');
  requestAnimationFrame(() => $('#send-phone').classList.add('flash'));
};
for (const id of ['#quick-send', '#quick-next']) $(id).onclick = showCode;
$('#open-form').onsubmit = event => {
  event.preventDefault();
  if (openCode($('#open-text').value)) $('#open-text').value = '';
  else say(t('open_bad'));
};

function openCode(text) {
  const found = S.readCode(text);
  if (!found) return false;
  change(() => Object.assign(ui, { setup: found.setup, template: null, screen: 0, place: null }));
  say(t(found.newer ? 'open_newer' : 'open_done'));
  return true;
}

// ---------- start ----------
function restore() {
  try {
    const saved = JSON.parse(recall(SAVED)), found = saved && S.readCode(saved.code);
    if (!found) return;
    ui.setup = found.setup;
    ui.template = templateOf(saved.template) ? saved.template : null;
    if (GROUPS.includes(saved.group)) ui.group = saved.group;
    if (Object.hasOwn(RUNS, saved.run)) ui.run = saved.run;
    if (ROUND.some(w => w.id === saved.watch)) watch = saved.watch;
  } catch { /* something else's, or from long ago */ }
}

// #<template>, #layout-<layout> from the home page, or #c=<code> or #<code> from a link
function openAddress() {
  let address = location.hash.slice(1) || location.search.slice(1);
  // Links passed round by hand pick up spaces, which arrive as %20
  try { address = decodeURIComponent(address).trim(); } catch { /* a stray %: as it is */ }
  const template = templateOf(address), layout = /^layout-([a-z-]+)$/.exec(address)?.[1].toUpperCase().replaceAll('-', '_');
  if (!address) return;
  if (template) change(() => startFrom(template));
  else if (layout in S.LAYOUTS) change(() => { startFrom(TEMPLATES[0]); ui.template = null; ui.setup.screens.length = 1; S.changeLayout(screen(), layout); });
  else if (/^(c=|RP)/.test(address)) { if (!openCode(address)) say(t('open_bad')); }
  else return;
  try { history.replaceState(null, '', location.pathname); } catch { /* shown inside another page */ }
}

$('#sprite').innerHTML = `<svg width="0" height="0"><defs>${icons}</defs></svg>`;
$('#device').innerHTML = ROUND.map(w => `<option value="${w.id}">${escape(w.name.split(' / ')[0])}</option>`).join('');
$('#run').innerHTML = Object.keys(RUNS).map(id => `<option value="${id}">${escape(t(`runs.${id}`))}</option>`).join('');
restore();
openAddress();
addEventListener('hashchange', openAddress);
whenFontIsReady(() => { forgetWidths(); pictures.clear(); for (const id in shelves) delete shelves[id]; drawnGroup = undefined; draw(); });
