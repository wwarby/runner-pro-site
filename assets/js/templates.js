// Looks and ready-made setups. Their names are in _data/i18n under the same ids.
import { fillGoals, newScreen as S, newSetup } from './setup.js';

const look = (values = {}) => ({ light: false, show: 'both', iconColours: true, lines: 'grey', width: 0, auto: 'gauge', ...values });
export const LOOKS = {
  colour: look(),
  words: look({ show: 'word', auto: 'number' }),
  bold: look({ auto: 'box' }),
  icons: look({ show: 'icon', auto: 'number' }),
  daylight: look({ light: true, width: 1 }),
  plain: look({ show: 'word', iconColours: false, lines: 'white', width: 1, auto: 'off' }),
};

// [id, kind of run, sample run, look, screens, goals]. Each is finished as it stands.
const LIST = [
  ['everyday', 'everyday', 'easy', 'colour', [S('SIX', ['CLOCK', 'PACE', 'HEART_RATE', 'DISTANCE', 'TIMER', 'BATTERY'], { ring: 'HEART' }), S('THREE_GRAPH', ['ELEVATION', 'GRADE', 'ASCENT', 'GRAPH_ELEVATION'])]],
  ['everyday-simple', 'everyday', 'easy', 'words', [S('THREE', ['DISTANCE', 'PACE', 'TIMER'])]],
  ['everyday-seven', 'everyday', 'easy', 'colour', [S('SEVEN', ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE', 'AVG_PACE'])]],
  ['everyday-sun', 'everyday', 'easy', 'daylight', [S('FOUR', ['DISTANCE', 'PACE', 'HEART_RATE', 'TIMER'])]],
  ['everyday-weather', 'everyday', 'easy', 'colour', [S('SIX', ['CLOCK', 'PACE', 'DISTANCE', 'WEATHER_TEMP', 'RAIN_CHANCE', 'WIND']), S('FIVE', ['TIMER', 'HEART_RATE', 'AVG_PACE', 'DAYLIGHT_LEFT', 'RAIN_AHEAD'])]],
  ['everyday-everything', 'everyday', 'easy', 'icons', [S('NINE', ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'HEART_RATE', 'CADENCE', 'ASCENT', 'POWER', 'AVG_PACE'], { ring: 'HEART' }), S('SIX_GRAPH', ['LAP_COUNT', 'LAP_PACE', 'LAP_TIME', 'LAP_HR', 'AVG_HR', 'GRAPH_HEART', 'BATTERY']), S('EIGHT', ['CLOCK', 'ELEVATION', 'GRADE', 'CALORIES', 'TRAINING_EFFECT', 'STRIDE', 'WEATHER_TEMP', 'BATTERY'])]],
  ['easy-simple', 'easy', 'easy', 'words', [S('THREE', ['DISTANCE', 'HEART_RATE', 'TIMER'], { ring: 'HEART', thick: true })]],
  ['easy-zone', 'easy', 'easy', 'bold', [S('HERO', ['HEART_RATE', 'PACE', 'TIME_IN_ZONE'], { ring: 'HEART' }), S('THREE_GRAPH', ['AVG_HR', 'DISTANCE', 'TIMER', 'GRAPH_ZONES'])]],
  ['easy-time', 'easy', 'easy', 'plain', [S('TWO', ['TIMER', 'DISTANCE'])]],
  ['long-simple', 'long', 'easy', 'words', [S('FOUR', ['DISTANCE', 'PACE', 'HEART_RATE', 'TIMER'], { ring: 'DISTANCE' })]],
  ['long-pace', 'long', 'steady', 'colour', [S('FOUR_GRAPH', ['PACE', 'AVG_PACE', 'GRAPH_SPLITS', 'DISTANCE', 'TIMER'], { ring: 'DISTANCE' }), S('FIVE', ['LAP_PACE', 'ROLLING_PACE', 'GRADE_PACE', 'LAST_LAP_PACE', 'LAP_DISTANCE'], { ring: 'PACE' })]],
  ['long-heart', 'long', 'easy', 'colour', [S('FIVE_TOP', ['HEART_RATE', 'PACE', 'CADENCE', 'DISTANCE', 'TIMER'], { ring: 'HEART' }), S('THREE_GRAPH', ['AVG_HR', 'BEATS_PER_UNIT', 'TIME_IN_ZONE', 'GRAPH_HEART'])]],
  ['long-finish', 'long', 'steady', 'colour', [S('FIVE', ['DISTANCE', 'PACE', 'AVG_PACE', 'TIMER', 'HEART_RATE'], { ring: 'DISTANCE' }), S('SQUARE', ['FINISH_10K', 'FINISH_HALF', 'FINISH_30K', 'FINISH_MARATHON'])]],
  ['long-dark', 'long', 'easy', 'colour', [S('SIX', ['CLOCK', 'DAYLIGHT_LEFT', 'DIST_FROM_START', 'DISTANCE', 'PACE', 'BATTERY'], { bar: 'DISTANCE' })]],
  ['long-everything', 'long', 'easy', 'icons', [S('EIGHT', ['CLOCK', 'DISTANCE', 'TIMER', 'PACE', 'AVG_PACE', 'HEART_RATE', 'CADENCE', 'BATTERY'], { ring: 'DISTANCE', right: 'HEART' }), S('SIX_GRAPH', ['DAYLIGHT_LEFT', 'ELEVATION', 'ASCENT', 'CALORIES', 'WEATHER_TEMP', 'GRAPH_ELEVATION', 'RAIN_CHANCE']), S('FOUR_GRAPH', ['LAST_LAP_PACE', 'LAST_LAP_TIME', 'GRAPH_SPLITS', 'AVG_HR', 'BEATS_PER_UNIT'])]],
  ['progression-simple', 'progression', 'steady', 'bold', [S('HERO', ['LAP_PACE', 'LAST_LAP_PACE', 'LAP_DISTANCE'], { ring: 'LAP', thick: true })]],
  ['progression-splits', 'progression', 'steady', 'colour', [S('THREE_GRAPH', ['LAP_PACE', 'LAST_LAP_PACE', 'DISTANCE', 'GRAPH_SPLITS'], { ring: 'LAP' }), S('FIVE', ['PACE', 'HEART_RATE', 'LAP_PACE', 'LAP_DISTANCE', 'CADENCE'], { ring: 'LAP' })]],
  ['tempo-hold', 'tempo', 'steady', 'bold', [S('HERO', ['PACE', 'AHEAD_TIME', 'HEART_RATE'], { ring: 'PACE', thick: true })], { pace: 295 }],
  ['tempo-power', 'tempo', 'steady', 'colour', [S('SQUARE', ['PACE', 'POWER', 'HEART_RATE', 'CADENCE'], { ring: 'TIME' }), S('THREE_GRAPH', ['LAP_PACE', 'LAP_POWER', 'LAP_HR', 'GRAPH_PACE'])]],
  ['tempo-rings', 'tempo', 'steady', 'icons', [S('FOUR', ['DISTANCE', 'PACE', 'HEART_RATE', 'TIMER'], { ring: 'PACE', right: 'HEART', thick: true })]],
  ['intervals-workout', 'intervals', 'fast', 'bold', [S('FOUR', ['WORKOUT_STEP', 'LAP_PACE', 'HEART_RATE', 'STEP_LEFT'], { ring: 'STEP', thick: true }), S('HERO', ['LAP_PACE', 'LAP_COUNT', 'LAST_LAP_TIME'], { ring: 'STEP' })]],
  ['intervals-simple', 'intervals', 'fast', 'words', [S('TWO', ['STEP_LEFT', 'LAP_PACE'], { ring: 'STEP', thick: true })]],
  ['intervals-track', 'intervals', 'fast', 'colour', [S('FIVE', ['LAP_COUNT', 'LAP_DISTANCE', 'LAP_TIME', 'LAP_PACE', 'LAST_LAP_TIME'], { ring: 'LAP' }), S('FOUR_GRAPH', ['LAST_LAP_PACE', 'LAST_LAP_TIME', 'GRAPH_PACE', 'HEART_RATE', 'DISTANCE'])]],
  ['intervals-walk', 'intervals', 'easy', 'bold', [S('FOUR', ['WORKOUT_STEP', 'STEP_LEFT', 'HEART_RATE', 'DISTANCE'], { ring: 'STEP', thick: true })]],
  ['hills-climb', 'hills', 'hills', 'colour', [S('THREE_GRAPH', ['ELEVATION', 'GRADE', 'ASCENT', 'GRAPH_ELEVATION'], { ring: 'SLOPE' }), S('SIX', ['CLOCK', 'GRADE_PACE', 'HEART_RATE', 'DISTANCE', 'TIMER', 'BATTERY'])]],
  ['hills-route', 'hills', 'hills', 'colour', [S('FIVE_TOP', ['DIST_TO_NEXT', 'DISTANCE', 'DIST_FROM_START', 'PACE', 'HEART_RATE']), S('FOUR_GRAPH', ['ELEVATION', 'ASCENT', 'GRAPH_ELEVATION', 'GRADE', 'VERTICAL_SPEED'])]],
  ['hills-everything', 'hills', 'hills', 'icons', [S('NINE', ['CLOCK', 'DISTANCE', 'TIMER', 'GRADE_PACE', 'HEART_RATE', 'GRADE', 'ASCENT', 'DESCENT', 'BATTERY'], { ring: 'SLOPE', right: 'HEART' }), S('SIX_GRAPH', ['DAYLIGHT_LEFT', 'ELEVATION', 'VERTICAL_SPEED', 'DIST_TO_NEXT', 'DIST_FROM_START', 'GRAPH_ELEVATION', 'WEATHER_TEMP'])]],
  ['treadmill-simple', 'treadmill', 'treadmill', 'words', [S('THREE', ['TIMER', 'HEART_RATE', 'DISTANCE'], { ring: 'TIME' })]],
  ['treadmill-pass', 'treadmill', 'treadmill', 'colour', [S('FOUR_GRAPH', ['HEART_RATE', 'CADENCE', 'GRAPH_HEART', 'TIMER', 'CALORIES'], { ring: 'TIME' }), S('HERO', ['CADENCE', 'STRIDE', 'RESPIRATION'], { ring: 'CADENCE' })]],
  ['form-cadence', 'form', 'steady', 'colour', [S('THREE_GRAPH', ['CADENCE', 'STRIDE', 'PACE', 'GRAPH_CADENCE'], { ring: 'CADENCE' })]],
  ['form-power', 'form', 'steady', 'bold', [S('FIVE', ['LAP_POWER', 'AVG_POWER', 'POWER', 'HEART_RATE', 'CADENCE'])]],
];
export const TEMPLATES = LIST.map(([id, group, run, name, screens, goals = {}]) => {
  const setup = newSetup(screens, { look: LOOKS[name], goals });
  fillGoals(setup);
  return { id, group, run, setup };
});
export const GROUPS = [...new Set(TEMPLATES.map(t => t.group))];
export const templateOf = id => TEMPLATES.find(t => t.id === id);
