// The page's text, in its language, from <script type="application/json" id="text">
import cat from './catalogue.js';

const language = document.documentElement.lang || 'en';
// Among right-to-left words, what's filled in (4.09 km) keeps its own direction
const fill = document.documentElement.dir === 'rtl' ? value => `\u2068${value}\u2069` : value => value;
const read = id => { const e = document.getElementById(id); return e && JSON.parse(e.textContent); };

// t('panel.layout') or t('screens', { count: 3 }). plural('screens', 3) picks the form the language uses with that number.
export function textFrom(id) {
  const all = read(id), find = key => key.split('.').reduce((part, name) => part?.[name], all), kinds = new Intl.PluralRules(language);
  const t = (key, values = {}) => {
    const found = find(key);
    if (typeof found !== 'string') throw new Error(`No text for ${key}`);
    return found.replace(/\{(\w+)\}/g, (_, name) => fill(values[name]));
  };
  const plural = (key, count, values = {}) => { const kind = kinds.select(count); return t(`${key}.${find(key)?.[kind] ? kind : 'other'}`, { count, ...values }); };
  return { t, plural };
}
export const { t, plural } = textFrom('text');

// 3.5, or 3,5 where that's how it's written
const oneDecimal = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const decimal = number => oneDecimal.format(number);

// For searching: capitals and accents don't matter
export const simple = words => words.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// The catalogue names everything in English. Pages in other languages carry their own names.
const names = read('names');
if (names) {
  for (const kind of ['fields', 'layouts', 'graphs', 'rings']) for (const item of cat[kind]) item.name = names[kind][item.key] ?? item.name;
  for (const field of cat.fields) field.group = names.groups[field.group] ?? field.group;
}
