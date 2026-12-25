// Work that can wait until what the person did has been shown, in pieces short enough not to hold up the next tap
export function afterPaint(work, patience = 600) {
  if (document.hidden) { setTimeout(work); return; }
  // Safari can show a page and send it no frames for many seconds, so it doesn't wait for ever
  let started = false;
  const start = () => { if (!started) { started = true; clearTimeout(late); work(); } }, late = setTimeout(start, patience);
  requestAnimationFrame(() => setTimeout(start));
}

// Runs a list of jobs one at a time. run() starts a new list in place of what's left of the last one, finish() does the rest at once.
// hold() keeps what's left waiting until release().
export function makeQueue() {
  let jobs = [], turn = 0, held = false;
  function next(mine) {
    if (mine !== turn || !jobs.length || held) return;
    jobs.shift()();
    if (jobs.length) setTimeout(next, 0, mine);
  }
  return {
    run(list) { const mine = ++turn; jobs = [...list]; if (jobs.length) afterPaint(() => next(mine)); },
    finish() { turn++; while (jobs.length) jobs.shift()(); },
    hold() { held = true; },
    release() { if (held) { held = false; next(turn); } },
    get busy() { return jobs.length > 0; },
  };
}

// Draws at once with the watch's font if it's there or nearly there. If it's slow, draws without it and again when it arrives.
export function whenFontIsReady(draw, patience = 300) {
  const font = document.fonts.load('700 100px "Roboto Condensed"').catch(() => {});
  let drawn = false;
  const first = () => { if (!drawn) { drawn = true; draw(); return true; } return false; };
  const slow = setTimeout(first, patience);
  font.then(() => { clearTimeout(slow); if (!first()) draw(); });
}
