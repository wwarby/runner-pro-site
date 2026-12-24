// The setup page driven the way a person does, and held to what the watch would make of the code it shows
import { createRequire } from 'node:module';
import cat from '../../assets/js/catalogue.js';
import * as S from '../../assets/js/setup.js';
import { templateOf } from '../../assets/js/templates.js';
import { watchShows } from '../watch-reader.js';
import { expect, ready, settled, test as base } from './page.js';

export { expect, watchShows };
const ADDRESS = 'https://runner-pro.wwarby.com';
const JSQR = createRequire(import.meta.url).resolve('jsqr');
export const test = base.extend({ setup: async ({ page }, use) => use(new SetupPage(page)) });

// The setup page, driven the way a person does: by what's on the screen
export class SetupPage {
  constructor(page) {
    this.page = page;
  }

  async open(path = 'setup/') {
    await this.page.goto(path);
    await ready(this.page);
  }

  code() {
    return this.page.locator('#code').textContent();
  }

  async template(id) {
    const { group } = templateOf(id);
    await this.page.locator(`#groups [data-v="${group}"]`).click();
    await this.page.locator(`#templates [data-v="${id}"]`).click();
  }

  // Taps a place: beside the watch on a wide screen, else in the list of fields
  async openPlace(i) {
    await this.page.locator(`.map-button[data-v="${i}"], .slot-button[data-v="${i}"]`).filter({ visible: true }).first().click();
    await expect(this.page.locator('#picker')).toBeVisible();
  }

  async closePicker() {
    await this.page.locator('#picker [data-do="done"]').click();
    await expect(this.page.locator('#picker')).toBeHidden();
  }

  async tab(part) {
    await this.page.locator(`#picker-tabs [data-v="${part}"]`).click();
  }

  async pick(place, key) {
    await this.openPlace(place);
    await this.tab('field');
    await this.page.locator(`#picker-body .option[data-v="${key}"]`).first().click();
    await this.closePicker();
  }

  // When the steps below the watch are folded away
  async unfold() {
    for (const fold of await this.page.locator('details.fold').all()) {
      if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click();
    }
  }

  async paste(text) {
    await this.page.locator('#open-text').fill(text);
    await this.page.locator('#open-text').press('Enter');
  }

  async chooseWatch(id) {
    await this.page.locator('#device').selectOption(id);
  }

  // The heart of these tests: everything the page says about the setup is what the watch would make of the code, and
  // every way of taking the code away (the bar, the QR code) hands over that same code. Returns what the watch shows.
  async agrees(options) {
    await settled(this.page);
    // The settings follow a press a moment later, in pieces: try again until they've caught up. A real disagreement stays
    let shows;
    await expect(async () => { shows = await this.look(options); }).toPass({ timeout: 5_000, intervals: [50, 100, 200, 500] });
    return shows;
  }

  async look({ qr = true } = {}) {
    const page = await this.page.evaluate(() => {
      const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
      const pressed = area => $(`${area} [aria-pressed="true"]`)?.dataset.v;
      const segs = action => $(`[data-do="${action}"][aria-pressed="true"]`)?.dataset.v;
      return {
        code: $('#code').textContent, bar: $('#quick-code').textContent, length: $('#length').textContent,
        screens: $$('#screens [data-do="screen"]').length, screen: Number(pressed('#screens') ?? 0),
        picking: !$('#picker').hidden,
        layout: $('#layout [data-do="layout"][aria-pressed="true"]')?.dataset.v,
        places: $$('#slots .slot-button .name').map(e => e.textContent),
        faces: $$('#watch .place').length,
        rings: segs('rings'), ring: segs('ring'), right: segs('right'), bar2: segs('bar'), thick: $('#tick-thick')?.checked,
        seconds: segs('change.seconds'), units: segs('run.units'), width: segs('look.width'), show: segs('look.show'), auto: segs('look.auto'), lines: segs('look.lines'),
        ticks: Object.fromEntries($$('input[type="checkbox"][id^="tick-"]').map(e => [e.id.slice(5), e.checked])),
        selects: Object.fromEntries($$('select[id^="pick-"]').map(e => [e.id.slice(5), e.value])),
        goals: Object.fromEntries($$('input[id^="goal-"]:not([id^="goal-one"])').map(e => [e.dataset.name, e.value])),
      };
    });
    const shows = watchShows(page.code);
    expect(shows, `the watch takes ${page.code}`).not.toBeNull();
    expect(page.code.length).toBeLessThanOrEqual(cat.longestCode);
    expect(page.bar).toBe(page.code);
    expect(page.length).toContain(String(page.code.length));
    expect(page.screens, 'screens').toBe(shows.screens.length);
    const screen = shows.screens[page.screen];
    expect(page.faces, 'places on the watch').toBe(screen.places.length);
    if (!page.picking) {
      expect(page.layout, 'layout').toBe(screen.layout);
      expect(page.places, 'fields').toEqual(screen.places.map(p => S.itemOf(p.f).name));
      const kind = screen.ring === 'NOTHING' ? 'none' : screen.right !== 'NOTHING' ? 'two' : 'one';
      expect(page.rings, 'kind of ring').toBe(kind);
      expect(page.ring, 'ring').toBe(kind === 'none' ? undefined : screen.ring);
      expect(page.right, 'right half').toBe(kind === 'two' ? screen.right : undefined);
      if (page.thick !== undefined) expect(page.thick, 'thick ring').toBe(screen.thick);
      expect(page.bar2, 'bar').toBe(screen.bar);
      const set = shows.settings;
      expect(page.seconds).toBe(String(set.CYCLE));
      expect(page.units).toBe(set.UNITS === 0 ? 'watch' : ['watch', 'km', 'miles'][set.UNITS]);
      expect(page.width).toBe(String(set.LINE_WIDTH));
      expect(page.show).toBe(S.SHOWS[set.SHOW]);
      expect(page.auto).toBe(S.AUTOS[set.AUTO_COLOUR]);
      expect(page.lines).toBe(S.LINES[set.LINES]);
      expect(page.ticks).toMatchObject({
        'look.light': !!set.LIGHT, 'look.iconColours': !!set.ICON_COLOURS, 'look.units': !!set.SHOW_UNITS, 'look.safe': !!set.SAFE_COLOURS,
        'run.correct': !!set.LAP_CORRECTION, 'change.tap': !!set.TAP, 'change.stop': !!set.STOP_AVERAGES,
      });
      expect(page.selects).toMatchObject({ 'run-pace': String(set.PACE_SECONDS), 'run-heart': String(set.HEART_SECONDS), 'run-cadence': String(set.CADENCE_SECONDS) });
      // A code can name a screen it hasn't got, which the watch ignores and the page shows as none
      const jump = n => String(n > shows.screens.length ? 0 : n);
      if (shows.screens.length > 1) expect(page.selects).toMatchObject({ 'change-lap': jump(set.LAP_SCREEN), 'change-climb': jump(set.CLIMB_SCREEN) });
      if (page.goals.distance !== undefined) expect(Math.round(Number(page.goals.distance) * 1000)).toBe(shows.goals.GOAL_METRES);
      if (page.goals.time !== undefined) expect(Math.abs(Number(page.goals.time) * 60 - shows.goals.GOAL_SECONDS)).toBeLessThanOrEqual(30);
    }
    if (qr) expect(await this.readQr(), 'QR code').toBe(`${ADDRESS}/setup/#c=${page.code}`);
    return shows;
  }

  // Reads the QR code on the page, as a phone's camera would
  async readQr() {
    if (!await this.page.evaluate(() => 'jsQR' in window)) await this.page.addScriptTag({ path: JSQR });
    return this.page.evaluate(async () => {
      const svg = document.querySelector('#qr svg').cloneNode(true), size = Number(svg.getAttribute('viewBox').split(' ')[2]);
      svg.setAttribute('width', size);
      svg.setAttribute('height', size);
      const image = new Image();
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size }), pen = canvas.getContext('2d');
      pen.drawImage(image, 0, 0, size, size);
      return window.jsQR(pen.getImageData(0, 0, size, size).data, size, size)?.data;
    });
  }
}
