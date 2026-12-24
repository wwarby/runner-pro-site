// Draws every layout with every look and ring on small to large watches, thousands of random setups and every template,
// and measures what was drawn. Fails when two things are closer than 0.25 mm, something passes the ring or the rim, or a number is missing.
import { expect, test } from './page.js';

const RANDOM = Number(process.env.SETUPS ?? 6000), parts = 6;

for (let part = 0; part < parts; part++) test(`nothing touches anything else, part ${part + 1} of ${parts}`, async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('help/');
  const { count, faults } = await page.evaluate(async ({ part, parts, RANDOM }) => {
    const from = name => import(new URL(`../assets/js/${name}.js`, location.href));
    const [S, { drawWatch }, { RUNS, sample }, { LOOKS, TEMPLATES }, { forgetWidths, DIGIT }, { default: watches }] =
      await Promise.all(['setup', 'watch', 'run', 'templates', 'layout', 'watches'].map(from));
    await document.fonts.load('700 100px "Roboto Condensed"');
    forgetWidths();
    document.body.innerHTML = '<div style="width:454px;height:454px"></div>';
    document.body.firstChild.insertAdjacentHTML('beforebegin', '<style>body{margin:0}.face{width:454px!important;height:454px!important;display:block;border-radius:0}</style>');
    const box = document.body.lastChild, faults = [], sizes = [...new Set(watches.filter(w => w.round).map(w => w.mm))].sort((a, b) => a - b);
    const some = [sizes[0], sizes[Math.floor(sizes.length / 3)], 33, sizes.at(-1)], MIN = 0.25, MIDDLE = 227;
    let count = 0, turn = 0, seed = 11 + part;
    const mine = () => turn++ % parts === part;
    const roll = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
    const one = list => list[roll(list.length)];
    const apart = (a, b) => Math.hypot(Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), Math.max(a.y0 - b.y1, b.y0 - a.y1, 0));

    function boxesOf(svg) {
      const places = [...svg.querySelectorAll('.place')].map(e => ({ i: e.dataset.place, x0: e.x.baseVal.value - 4, x1: e.x.baseVal.value + e.width.baseVal.value + 4, y0: e.y.baseVal.value - 4, y1: e.y.baseVal.value + e.height.baseVal.value + 4 }));
      return [...svg.querySelectorAll('[data-k]')].map(e => {
        const kind = e.dataset.k, n = name => Number(e.getAttribute(name));
        let r;
        if ('vwz'.includes(kind)) {
          // Where the letters are. Firefox's own boxes are a pixel wider all round.
          r = { x0: e.getStartPositionOfChar(0).x, x1: e.getEndPositionOfChar(e.getNumberOfChars() - 1).x, y0: n('y') - n('font-size') * DIGIT, y1: n('y'), words: e.textContent };
        } else if (kind === 'g') {
          const inside = [...e.querySelectorAll('path,rect,circle')].filter(c => !c.closest('clipPath')).map(c => c.getBBox());
          r = { x0: Math.min(...inside.map(b => b.x)), x1: Math.max(...inside.map(b => b.x + b.width)), y0: Math.max(Number(e.dataset.top) - 8, Math.min(...inside.map(b => b.y))), y1: Math.min(Number(e.dataset.floor), Math.max(...inside.map(b => b.y + b.height))) };
        } else r = { x0: n('x'), y0: n('y'), x1: n('x') + n('width'), y1: n('y') + n('height') };
        const x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2;
        return { ...r, kind, place: places.find(p => x > p.x0 && x < p.x1 && y > p.y0 && y < p.y1)?.i };
      }).filter(b => b.kind !== 'm');
    }

    // Parts of one thing: the segments of a gauge or a bar, lines that meet, a graph and its minutes, a number and its unit
    const together = (a, b) => ['ll', 'ss', 'gz', 'zg', 'ff', 'bb'].includes(a.kind + b.kind) || (a.kind + b.kind === 'vv' && a.place === b.place);

    function check(name, setup, state, mm, index = 0) {
      const { svg, inner, perMm } = drawWatch(setup, index, state, { mm, interactive: true, label: '', describe: () => '' });
      box.innerHTML = svg;
      count++;
      const boxes = boxesOf(box.firstChild), least = MIN * perMm - 0.15, call = b => b.words ?? b.kind, screen = setup.screens[index];
      const fault = words => faults.push(`${name} ${mm} mm: ${words}`);
      const edge = screen.ring === S.NOTHING ? MIDDLE : inner, room = edge === MIDDLE ? 0.8 : (0.45 - MIN) * perMm + 0.15;       // inner is 0.45 mm short of the ring
      for (const b of boxes) {
        if ('gfld'.includes(b.kind)) continue;
        const reach = Math.max(...[b.x0, b.x1].flatMap(x => [b.y0, b.y1].map(y => Math.hypot(x - MIDDLE, y - MIDDLE))));
        if (reach > edge + room) fault(`${call(b)} passes the ${edge === MIDDLE ? 'rim' : 'ring'} by ${(reach - edge).toFixed(1)}`);
      }
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => {
        if (together(a, b)) return;
        const gap = apart(a, b), [block, other] = a.kind === 'f' ? [a, b] : [b, a];
        if (block.kind === 'f') {
          if (other.kind === 'd' || gap >= (other.kind === 'l' ? 0 : least)) return;
          const inside = Math.min(other.x0 - block.x0, block.x1 - other.x1, other.y0 - block.y0, block.y1 - other.y1);
          if (inside < least) fault(`${call(other)} ${inside.toFixed(1)} from the edge of its box`);
        } else if (gap < least) fault(`${call(a)} and ${call(b)} ${gap.toFixed(1)} apart`);
      }));
      const numbers = new Set(boxes.filter(b => b.kind === 'v').map(b => b.place));
      screen.places.forEach((p, i) => { if (!S.isGraph(p.f) && !numbers.has(String(i))) fault(`${p.f} is missing`); });
    }

    const FILL = ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE', 'ASCENT', 'POWER', 'AVG_PACE'];
    const RINGS = [{}, { ring: 'HEART' }, { ring: 'HEART', thick: true }, { ring: 'DISTANCE', thick: true }, { ring: 'DISTANCE', right: 'HEART', thick: true }, { ring: 'PACE', right: 'CADENCE' }];
    for (const { key, kinds } of Object.values(S.LAYOUTS)) for (const [look, values] of Object.entries(LOOKS)) RINGS.forEach((ring, r) => {
      if (!mine()) return;
      const places = [...kinds].map((kind, i) => (kind === 'g' ? 'GRAPH_ELEVATION' : FILL[i])), more = { ...ring, thick: Boolean(ring.thick) && kinds.length < 8 };
      const setup = S.newSetup([S.newScreen(key, places, more), S.newScreen('TWO', ['PACE', 'TIMER'])], { look: values });
      S.fillGoals(setup);
      for (const mm of some) for (const seconds of [RUNS.easy?.start ?? 1500, 7000]) check(`${key} ${look} ring ${r}`, setup, sample(Object.keys(RUNS)[0], setup, seconds), mm);
    });

    const [fields, graphs, rings, layouts, runs] = [S.FIELDS, S.GRAPHS, S.RINGS, S.LAYOUTS, RUNS].map(Object.keys);
    for (let q = 0; q < RANDOM / parts; q++) {
      const layout = one(layouts), ring = one(rings);
      const places = [...S.kindsOf(layout)].map(kind => {
        const p = { f: one(kind === 'g' ? graphs : fields) };
        if (!roll(4)) p.show = one(S.SHOWS);
        if (!roll(4)) p.auto = one(kind === 'l' ? ['number', 'off'] : S.AUTOS);
        if (kind !== 'g' && !roll(6)) { p.colour = 1 + roll(64); if (kind === 'l' || roll(2)) delete p.auto; else p.auto = 'box'; }
        return p;
      });
      const screen = S.newScreen(layout, places, { ring, right: ring === S.NOTHING ? S.NOTHING : one(rings), bar: one(S.BARS) });
      screen.thick = ring !== S.NOTHING && S.canBeThick(screen) && !roll(2);
      const setup = S.newSetup(Array(1 + roll(6)).fill(screen), { look: { show: one(S.SHOWS), auto: one(S.AUTOS), lines: one(S.LINES), width: roll(3), units: !roll(3), light: !roll(4) } });
      S.fillGoals(setup);
      check(`random ${S.codeOf(setup)}`, setup, sample(one(runs), setup, 30 + roll(7000)), one(sizes));
    }

    for (const { id, setup, run } of TEMPLATES) if (mine()) setup.screens.forEach((_, i) => { for (const mm of some) check(`template ${id} ${i + 1}`, setup, sample(run, setup), mm, i); });
    return { count, faults };
  }, { part, parts, RANDOM });
  expect(count).toBeGreaterThan(RANDOM / parts);
  expect(faults.slice(0, 20), `${faults.length} faults in ${count} screens`).toEqual([]);
});
