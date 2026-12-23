// A made-up run. Every number on every screen is worked out from it, so the screens agree with each other, and it can be
// moved to any moment. The text is written the way the watch writes it (FieldFormatter in the app).
import { RULES, edgesOf, itemOf } from './setup.js';

// base: seconds a km on the flat. hill: how hilly, in metres. start: how far in the pictures are, in seconds.
export const RUNS = {
  easy: { base: 342, heart: 122, hill: 9, start: 2233, cadence: 168, power: 228, clock: 18 * 60 + 22 },
  steady: { base: 296, heart: 155, hill: 7, start: 2492, cadence: 176, power: 281, clock: 7 * 60 + 41 },
  fast: { base: 238, heart: 174, hill: 3, start: 1874, cadence: 187, power: 346, clock: 12 * 60 + 34 },
  treadmill: { base: 330, heart: 142, hill: 0, start: 1986, cadence: 172, power: 236, clock: 19 * 60 + 8 },
  hills: { base: 392, heart: 163, hill: 44, start: 2935, cadence: 161, power: 296, clock: 10 * 60 + 5 },
};
const STEP = 0.02, LONGEST = 60, STEP_SECONDS = 180, REST = 48, MAX_HEART = 190, STOPPED = 42;
const ZONES = [95, 114, 133, 152, 171, 190];
const NO_DATA = '--';

export const elevationAt = (r, km) => 86 + r.hill * (0.9 + Math.sin(km * 1.15 - 0.6) + 0.45 * Math.sin(km * 2.7 + 1) + 0.1 * Math.sin(km * 6.1));
export const slopeAt = (r, km) => (elevationAt(r, km + 0.02) - elevationAt(r, km - 0.02)) / 0.4;
const drift = km => Math.min(km, 14) - 4;
const paceAt = (r, km) => r.base + slopeAt(r, km) * 3.2 + 7 * Math.sin(km * 7.3) - (km > 1 ? drift(km) * 3.2 : 0);
export const heartAt = (r, km) => Math.min(188, r.heart - 22 * Math.exp(-km * 2.2) + slopeAt(r, km) * 1.1 + drift(km) * 1.3 + 2.5 * Math.sin(km * 9));
export const cadenceAt = (r, km) => r.cadence + 5 * Math.sin(km * 5.1) - slopeAt(r, km) * 0.6 + 3 * Math.sin(km * 17);

export function bandOf(edges, value) {
  let i = 0;
  while (i < edges.length && value >= edges[i]) i++;
  return i;
}

// Totals every 20 m
const totals = {};
function totalsOf(name) {
  if (totals[name]) return totals[name];
  const r = RUNS[name], list = [{ km: 0, t: 0, up: 0, down: 0, beats: 0, zones: [0, 0, 0, 0, 0] }];
  for (let i = 1; i * STEP < LONGEST; i++) {
    const km = i * STEP, last = list[i - 1], dt = paceAt(r, km) * STEP, climb = elevationAt(r, km) - elevationAt(r, km - STEP), heart = heartAt(r, km);
    const zones = [...last.zones];
    zones[bandOf(RULES.heart.edges, heart)] += dt;
    list.push({ km, t: last.t + dt, up: last.up + Math.max(0, climb), down: last.down + Math.max(0, -climb), beats: last.beats + heart * dt / 60, zones });
  }
  return (totals[name] = list);
}

const two = n => String(n).padStart(2, '0');
const duration = seconds => {
  const s = Math.max(0, Math.floor(seconds)), m = Math.floor(s / 60);
  return m < 60 ? { text: `${m}:${two(s % 60)}` } : { text: `${Math.floor(m / 60)}:${two(m % 60)}`, seconds: `:${two(s % 60)}` };
};
export const paceText = seconds => { const s = Math.round(seconds); return `${Math.floor(s / 60)}:${two(s % 60)}`; };
const pace = seconds => ({ text: paceText(seconds) });
const whole = n => ({ text: String(Math.round(n) || 0) });
const decimal = n => ({ text: n.toFixed(1) });
const clock = minutes => ({ text: `${Math.floor(minutes / 60) % 24}:${two(Math.floor(minutes) % 60)}` });
const none = { text: NO_DATA };

const FINISHES = { FINISH_5K: 5, FINISH_5M: 8.04672, FINISH_10K: 10, FINISH_15K: 15, FINISH_10M: 16.09344, FINISH_HALF: 21.0975, FINISH_30K: 30,
  FINISH_MARATHON: 42.195, FINISH_50K: 50, FINISH_50M: 80.4672, FINISH_100K: 100 };

// In the United States a watch starts out in miles, so that's what "as the watch" shows there
const WATCH_IN_MILES = typeof navigator !== 'undefined' && /-US\b/i.test(navigator.language ?? '');

// The run after `seconds`, for a setup: what each field reads, and everything the rings, bars and graphs need
export function sample(name, setup, seconds = RUNS[name].start) {
  const r = RUNS[name], list = totalsOf(name), { goals } = setup, miles = setup.run.units === 'watch' ? WATCH_IN_MILES : setup.run.units === 'miles';
  const unit = miles ? 1.609344 : 1, foot = miles ? 0.3048 : 1;      // km in a km or mile, metres in a metre or foot
  const next = Math.max(1, Math.min(list.length - 1, list.findIndex(p => p.t >= seconds) >>> 0)), a = list[next - 1], b = list[next];
  const part = Math.min(1, Math.max(0, (seconds - a.t) / (b.t - a.t))), t = seconds, km = Math.max(0.01, a.km + (b.km - a.km) * part);
  const timeAt = at => { const x = Math.max(0, Math.min(at / STEP, list.length - 1)), i = Math.floor(x); return list[i].t + ((list[i + 1] ?? list[i]).t - list[i].t) * (x - i); };
  const lap = Math.floor(km / unit), lapFrom = lap * unit, lapKm = km - lapFrom, lapTime = t - timeAt(lapFrom);
  const lastTime = lap ? timeAt(lapFrom) - timeAt(lapFrom - unit) : null;
  // Paces are seconds a km or mile
  const average = t / km * unit, now = paceAt(r, km) * unit, lapPace = lapKm > 0.03 ? lapTime / lapKm * unit : now;
  const rolling = km > unit ? t - timeAt(km - unit) : average, slope = slopeAt(r, km), level = x => x / (1 + slope * 0.033);
  const target = goals.pace || average, ahead = goals.pace ? km / unit * goals.pace - t : null;
  const heart = Math.round(heartAt(r, km)), averageHeart = Math.round(b.beats / (t / 60)), cadence = Math.round(cadenceAt(r, km));
  const power = Math.round(r.power * (r.base * unit / now) * (1 + slope * 0.03)), lapPower = Math.round((power + r.power) / 2);
  const off = w => (w / (goals.power || r.power) - 1) * 100;
  const calories = km * 68, zone = Math.max(1, Math.min(5, bandOf(ZONES, heart))), band = bandOf(edgesOf(setup, 'heart'), heart);
  const zoneText = zone + Math.min(0.9, Math.max(0, (heart - ZONES[zone - 1]) / (ZONES[zone] - ZONES[zone - 1])));
  const heights = [...Array(Math.ceil(km / 0.1) + 1)].map((_, i) => elevationAt(r, Math.min(km, i * 0.1)));
  const lapUp = b.up - list[Math.floor(lapFrom / STEP)].up, lapDown = b.down - list[Math.floor(lapFrom / STEP)].down;
  const course = 12.5, left = Math.max(0, course - km), minutes = r.clock + (t - r.start) / 60, sunset = 20 * 60 + 13, light = sunset - minutes;
  const effect = Math.min(5, 1.6 + (r.heart - 120) / 22), stepAt = t % STEP_SECONDS, step = Math.floor(t / STEP_SECONDS), battery = 72;
  const distance = x => ({ text: (Math.floor(x / unit * 100 + 0.001) / 100).toFixed(2), unit: miles ? ' mi' : ' km' });
  const height = x => ({ ...whole(x / foot), unit: miles ? ' ft' : ' m' });
  const speed = secondsAUnit => ({ ...decimal(3600 / secondsAUnit), unit: miles ? ' mph' : ' km/h' });
  const watts = x => ({ ...whole(x), unit: ' W', reading: off(x) });
  const paced = x => ({ ...pace(x), reading: x - target });
  const beats = x => ({ ...whole(x), reading: x });
  const percent = x => ({ ...whole(x), unit: '%' });

  const fields = {
    CLOCK: clock(minutes), TIMER: duration(t), ELAPSED: duration(t + STOPPED), MOVING_TIME: duration(t), STOPPED_TIME: duration(STOPPED),
    LAP_COUNT: whole(lap + 1), LAP_TIME: duration(lapTime), LAST_LAP_TIME: lastTime ? duration(lastTime) : none,
    DISTANCE: distance(km), LAP_DISTANCE: distance(lapKm), LAST_LAP_DISTANCE: lap ? distance(unit) : none,
    PACE: paced(now), AVG_PACE: pace(average), LAP_PACE: paced(lapPace), LAST_LAP_PACE: lastTime ? paced(lastTime) : none, ROLLING_PACE: paced(rolling),
    MOVING_PACE: pace(average), BEST_PACE: pace(r.base * 0.86 * unit), GRADE_PACE: paced(level(now)), LAP_GRADE_PACE: paced(level(lapPace)),
    SPEED: speed(now), AVG_SPEED: speed(average), LAP_SPEED: speed(lapPace), MAX_SPEED: speed(r.base * 0.86 * unit),
    TO_GO: goals.distance ? distance(Math.max(0, goals.distance / 1000 - km)) : none,
    AHEAD_TIME: ahead === null ? none : { ...duration(Math.abs(ahead)), reading: average - target },
    AHEAD_DISTANCE: ahead === null ? none : { ...distance(Math.abs(ahead) / goals.pace * unit), reading: average - target },
    HEART_RATE: beats(heart), HR_ZONE: { text: (Math.floor(zoneText * 10) / 10).toFixed(1), reading: heart },
    HR_PERCENT_MAX: { ...percent(heart / MAX_HEART * 100), reading: heart }, HR_PERCENT_RESERVE: { ...percent((heart - REST) / (MAX_HEART - REST) * 100), reading: heart },
    AVG_HR: beats(averageHeart), MAX_HR: whole(Math.max(heart, averageHeart) + 9), LAP_HR: beats((heart * 2 + averageHeart) / 3), LAST_LAP_HR: lap ? beats(heartAt(r, lapFrom - unit / 2)) : none,
    TIME_IN_ZONE: { ...duration(b.zones[band]), reading: heart }, BEATS_PER_UNIT: whole(b.beats / km * unit),
    CADENCE: beats(cadence), AVG_CADENCE: beats(r.cadence), LAP_CADENCE: beats((cadence + r.cadence) / 2), MAX_CADENCE: whole(r.cadence + 11),
    STRIDE: { text: (1000 / (cadence * now / unit / 60) / foot).toFixed(miles ? 1 : 2), unit: miles ? ' ft' : ' m' },
    POWER: watts(power), POWER_3S: watts(power + 2), POWER_10S: watts((power * 2 + r.power) / 3), POWER_30S: watts(lapPower), AVG_POWER: watts(r.power),
    LAP_POWER: watts(lapPower), LAST_LAP_POWER: lap ? watts(r.power + 6) : none, MAX_POWER: watts(r.power * 1.42), POWER_PER_KG: decimal(power / 71),
    CALORIES: whole(calories), CALORIES_PER_HOUR: whole(calories / t * 3600), TRAINING_EFFECT: { ...decimal(effect), reading: effect * 10 },
    BODY_BATTERY: beats(46), RESPIRATION: whole(heart / 4.4),
    ELEVATION: { ...height(elevationAt(r, km)), reading: slope }, ASCENT: height(b.up), DESCENT: height(b.down), LAP_ASCENT: height(lapUp), LAP_DESCENT: height(lapDown),
    GRADE: { ...percent(slope), reading: slope }, VERTICAL_SPEED: height(slope * 36000 / now * unit), MAX_ELEVATION: height(Math.max(...heights)),
    DIST_TO_DEST: distance(left), DIST_TO_NEXT: distance(0.18 + (100 - km * 0.5) % 1.2), TIME_TO_DEST: duration(left / unit * average), ETA_DEST: clock(minutes + left / unit * average / 60),
    OFF_COURSE: distance(0.01), HEADING: { text: `NW ${312 + Math.round(8 * Math.sin(km * 3))}` }, DIST_FROM_START: distance(1.2 + Math.abs(Math.sin(km))), DIR_TO_START: { text: 'SE 138' },
    WEATHER_TEMP: { ...whole(miles ? 57 : 14), unit: '°', reading: 14 }, CONDITIONS: { text: 'Cloudy' }, WIND: { text: miles ? '7 SW' : '12 SW' },
    RAIN_CHANCE: { ...percent(35), reading: 35 }, RAIN_AHEAD: { text: '2h 60%' }, SUN_NEXT: clock(sunset), DAYLIGHT_LEFT: light > 0 ? { ...clock(light), reading: light } : none,
    WORKOUT_STEP: { text: `${step % 2 ? 'Easy' : 'Hard'} ${Math.floor(step / 2) % 8 + 1}` }, STEP_LEFT: duration(STEP_SECONDS - stepAt),
    BATTERY: { ...percent(battery), reading: battery }, GPS: { text: 'Good' },
  };
  for (const [key, race] of Object.entries(FINISHES)) fields[key] = duration(race * t / km);

  // Bars for the pace graphs: seconds a km or mile over every `length` km
  const splits = length => {
    const most = 30, count = Math.max(1, Math.ceil(km / length - 0.05)), bars = [];
    for (let i = Math.max(0, count - most); i < count; i++) { const to = Math.min(km, (i + 1) * length); bars.push((timeAt(to) - timeAt(i * length)) / (to - i * length) * unit); }
    return bars;
  };
  const progress = { DISTANCE: goals.distance ? km * 1000 / goals.distance : 0, TIME: goals.time ? t / goals.time : 0, LAP: lapKm / unit, STEP: stepAt / STEP_SECONDS, CHARGE: battery / 100 };
  return { r, km, fields, zones: b.zones, target, splits, miles, behind: ahead !== null && ahead < 0,
    readings: { HEART: heart, CADENCE: cadence, PACE: now - target, SLOPE: slope },
    progress: Object.fromEntries(Object.entries(progress).map(([key, value]) => [key, Math.min(1, value)])) };
}

// What the watch writes beside a field, which for a few depends on the units or the target: the long word and the short one
export function labelsOf(key, state) {
  const long = labelOf(key, state);
  return [long, long === itemOf(key).label ? itemOf(key).short : long];
}
function labelOf(key, state) {
  if (state.behind && key.startsWith('AHEAD_')) return 'BEHIND';
  if (state.miles && key === 'ROLLING_PACE') return 'LAST MI';
  if (state.miles && key === 'BEATS_PER_UNIT') return 'BEATS/MI';
  return itemOf(key).label;
}
