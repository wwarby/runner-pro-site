import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { afterPaint, makeQueue, whenFontIsReady } from '../assets/js/later.js';

const soon = (ms = 30) => new Promise(done => setTimeout(done, ms));
let fontArrives, fontFails;
beforeEach(() => {
  globalThis.requestAnimationFrame = work => setTimeout(work, 1);
  globalThis.document = { hidden: false, fonts: { load: () => new Promise((yes, no) => { fontArrives = yes; fontFails = no; }) } };
});

test('jobs run in order, later', async () => {
  const done = [], queue = makeQueue();
  queue.run([1, 2, 3].map(n => () => done.push(n)));
  assert.deepEqual([done.length, queue.busy], [0, true]);
  await soon();
  assert.deepEqual([done, queue.busy], [[1, 2, 3], false]);
});

test('a new list replaces the old one', async () => {
  const done = [], queue = makeQueue();
  queue.run([() => done.push('old')]);
  queue.run([() => done.push('new')]);
  await soon();
  assert.deepEqual(done, ['new']);
});

test('finishing does the rest once, at once', async () => {
  const done = [], queue = makeQueue();
  queue.run([1, 2].map(n => () => done.push(n)));
  queue.finish();
  assert.deepEqual(done, [1, 2]);
  await soon();
  assert.deepEqual(done, [1, 2]);
});

test('works in a tab nobody is looking at, where frames never come', async () => {
  document.hidden = true;
  globalThis.requestAnimationFrame = () => {};
  let ran = 0;
  afterPaint(() => ran++);
  await soon();
  assert.equal(ran, 1);
});

test('works once, and still when a page being looked at gets no frames', async () => {
  let ran = 0;
  afterPaint(() => ran++, 15);
  await soon(40);
  assert.equal(ran, 1);
  globalThis.requestAnimationFrame = () => {};
  afterPaint(() => ran++, 15);
  await soon(5);
  assert.equal(ran, 1);
  await soon(40);
  assert.equal(ran, 2);
});

test('draws once when the font is quick, twice when it is slow, and still draws when it never comes', async () => {
  let draws = 0;
  whenFontIsReady(() => draws++, 20);
  fontArrives();
  await soon(40);
  assert.equal(draws, 1);
  whenFontIsReady(() => draws++, 5);
  await soon(20);
  assert.equal(draws, 2);
  fontArrives();
  await soon(5);
  assert.equal(draws, 3);
  whenFontIsReady(() => draws++, 1000);
  fontFails(new Error('blocked'));
  await soon(5);
  assert.equal(draws, 4);
});

test('waits while something is held down, then carries on', async () => {
  document.hidden = false;
  globalThis.requestAnimationFrame = work => setTimeout(work);
  const queue = makeQueue(), done = [];
  queue.run([1, 2, 3].map(n => () => done.push(n)));
  queue.hold();
  await soon(20);
  assert.deepEqual(done, []);
  assert.equal(queue.busy, true);
  queue.release();
  await soon(20);
  assert.deepEqual(done, [1, 2, 3]);
  queue.run([() => done.push(4)]);
  queue.hold();
  queue.finish();
  assert.deepEqual(done, [1, 2, 3, 4]);
});
