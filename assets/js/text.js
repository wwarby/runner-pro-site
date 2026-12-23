// The page's text, in its language, from <script type="application/json" id="text">
const all = JSON.parse(document.getElementById('text').textContent);
// t('panel.layout') or t('screens', { count: 3 })
export function t(key, values = {}) {
  const found = key.split('.').reduce((part, name) => part?.[name], all);
  if (typeof found !== 'string') throw new Error(`No text for ${key}`);
  return found.replace(/\{(\w+)\}/g, (_, name) => values[name]);
}
export const plural = (key, count, values = {}) => t(`${key}.${count === 1 ? 'one' : 'other'}`, { count, ...values });
