// Seeded random setups, so every run tries the same ones and a failure can be run again
import * as S from '../assets/js/setup.js';
import cat from '../assets/js/catalogue.js';

export function random(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

export function setups(seed, count) {
  const next = random(seed);
  const int = (low, high) => low + Math.floor(next() * (high - low + 1));
  const one = list => list[int(0, list.length - 1)];
  const chance = share => next() < share;
  const fields = Object.keys(S.FIELDS), graphs = Object.keys(S.GRAPHS), rings = Object.keys(S.RINGS);

  function place(kind) {
    const p = { f: one(kind === 'g' ? graphs : fields) };
    if (chance(0.25)) p.show = one(S.SHOWS);
    if (chance(0.25)) p.auto = one(S.AUTOS);
    if (kind !== 'g' && chance(0.15)) {
      p.colour = int(1, 64);
      // A chosen colour is on the number unless it fills the box
      if (chance(0.5)) p.auto = 'box'; else delete p.auto;
    }
    return p;
  }

  function screen() {
    const layout = one(Object.keys(S.LAYOUTS)), ring = one(rings);
    const out = S.newScreen(layout, [...S.kindsOf(layout)].map(place), {
      ring, right: ring === S.NOTHING ? S.NOTHING : one(rings), bar: one(S.BARS),
    });
    out.thick = ring !== S.NOTHING && chance(0.5);
    return out;
  }

  return Array.from({ length: count }, () => {
    const setup = S.newSetup(Array.from({ length: int(1, S.SCREENS) }, screen));
    Object.assign(setup.look, { light: chance(0.5), show: one(S.SHOWS), iconColours: chance(0.5), lines: one(S.LINES), width: int(0, 2), auto: one(S.AUTOS), units: chance(0.5), safe: chance(0.5) });
    Object.assign(setup.change, { seconds: one(S.SECONDS), tap: chance(0.5), lap: int(0, setup.screens.length), climb: int(0, setup.screens.length), stop: chance(0.5) });
    Object.assign(setup.run, { units: one(S.UNITS), pace: one(S.SMOOTHING), heart: one(S.SMOOTHING), cadence: one(S.SMOOTHING), correct: chance(0.5) });
    for (const { key, at } of cat.goals) {
      const name = { GOAL_METRES: 'distance', GOAL_SECONDS: 'time', TARGET_PACE: 'pace', TARGET_POWER: 'power' }[key];
      const goal = cat.goals.find(g => g.at === at);
      if (chance(0.4)) setup.goals[name] = chance(0.1) ? goal.max : int(1, Math.floor(goal.max / goal.step)) * goal.step;
    }
    for (const rule of cat.rules) {
      if (!chance(0.1)) continue;
      let low = rule.low;
      const edges = rule.edges.map(() => (low = int(low, rule.high)));
      if (edges.some((edge, i) => edge !== rule.edges[i])) setup.edges[rule.key] = edges;
    }
    return setup;
  });
}
