// The made-up run: every number has to agree with the others and be written the way the watch writes it
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as S from '../assets/js/setup.js';
import { RUNS, bandOf, labelsOf, paceText, sample } from '../assets/js/run.js';

const FIELDS = Object.keys(S.FIELDS);
const setupOf = (units = 'km', goals = {}) => S.newSetup([S.newScreen('TWO', ['PACE', 'TIMER'])], { run: { units }, goals });
const seconds = ({ text, seconds: rest = '' }) => (text + rest).split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

test('every field reads something sensible at any moment of any run, in km and miles', () => {
  for (const run of Object.keys(RUNS)) for (const units of ['km', 'miles']) for (const at of [1, 5, 61, 600, 3599, 3601, 9000, 20000]) {
    const { fields, progress, readings } = sample(run, setupOf(units, { distance: 10000, time: 3600, pace: 300, power: 250 }), at);
    for (const key of FIELDS) {
      const now = fields[key];
      assert.equal(typeof now?.text, 'string', `${key} in ${run}`);
      assert.ok(now.text && !/NaN|undefined|Infinity|null/.test(now.text + (now.seconds ?? '') + (now.unit ?? '')), `${key} in ${run} at ${at}: ${now.text}`);
      if (now.reading !== undefined) assert.ok(Number.isFinite(now.reading), `${key} in ${run}`);
    }
    for (const value of Object.values(progress)) assert.ok(value >= 0 && value <= 1);
    for (const value of Object.values(readings)) assert.ok(Number.isFinite(value));
  }
});

test('distance, time and average pace agree', () => {
  for (const [units, length] of [['km', 1], ['miles', 1.609344]]) for (const at of [700, 2500, 4000]) {
    const { fields, km } = sample('steady', setupOf(units), at);
    assert.equal(fields.DISTANCE.text, (Math.floor(km / length * 100) / 100).toFixed(2));
    assert.equal(fields.DISTANCE.unit.trim(), units === 'km' ? 'km' : 'mi');
    assert.equal(seconds(fields.TIMER), at);
    assert.ok(Math.abs(seconds(fields.AVG_PACE) - at / (km / length)) <= 1);
  }
});

test('a run only goes forwards', () => {
  let last = { km: 0, up: 0 };
  for (let at = 10; at < 8000; at += 170) {
    const { km, fields } = sample('hills', setupOf(), at);
    assert.ok(km > last.km);
    assert.ok(Number(fields.ASCENT.text) >= last.up);
    last = { km, up: Number(fields.ASCENT.text) };
  }
});

test('goals and targets change what they should', () => {
  assert.equal(sample('easy', setupOf(), 1000).fields.TO_GO.text, '--');
  const { fields, km } = sample('easy', setupOf('km', { distance: 10000 }), 1000);
  assert.ok(Math.abs(Number(fields.TO_GO.text) + km - 10) < 0.02);
  assert.equal(sample('easy', setupOf('km', { distance: 1000 }), 5000).progress.DISTANCE, 1);
  assert.equal(sample('easy', setupOf('km', { pace: 200 }), 1000).behind, true);
  assert.equal(sample('easy', setupOf('km', { pace: 500 }), 1000).behind, false);
});

test('labels follow the units and the target', () => {
  const km = sample('easy', setupOf('km')), miles = sample('easy', setupOf('miles')), behind = sample('easy', setupOf('km', { pace: 200 }));
  assert.deepEqual(labelsOf('ROLLING_PACE', miles), ['LAST MI', 'LAST MI']);
  assert.notEqual(labelsOf('ROLLING_PACE', km)[0], 'LAST MI');
  assert.deepEqual(labelsOf('BEATS_PER_UNIT', miles), ['BEATS/MI', 'BEATS/MI']);
  assert.equal(labelsOf('AHEAD_TIME', behind)[0], 'BEHIND');
  for (const key of FIELDS) for (const label of labelsOf(key, km)) assert.ok(label, key);
});

test('splits cover the run and stop at thirty bars', () => {
  const { splits, km } = sample('steady', setupOf(), 2500);
  assert.equal(splits(1).length, Math.ceil(km - 0.05));
  assert.equal(sample('steady', setupOf(), 9000).splits(0.2).length, 30);
  assert.equal(sample('steady', setupOf(), 5).splits(1).length, 1);
});

test('paces and bands at their edges', () => {
  assert.deepEqual([paceText(59.6), paceText(60), paceText(299.5), paceText(605)], ['1:00', '1:00', '5:00', '10:05']);
  assert.deepEqual([9, 10, 19.9, 20, 99].map(value => bandOf([10, 20], value)), [0, 1, 1, 2, 2]);
});
