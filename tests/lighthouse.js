// Lighthouse on every page and two in other languages, as a phone and as a computer. Fails when a page scores under 95 for anything or its content moves.
// npm run test:speed after jekyll build. Run it with nothing else busy: speed is measured.
import lighthouse, { desktopConfig } from 'lighthouse';
import { chromium } from 'playwright';
import { serve } from './serve.js';

const LEAST = 95, MOST_SHIFT = 0.05, port = 9333;
const site = await serve(), browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
let poor = 0;
for (const path of ['', 'setup/', 'help/', 'de/', 'ja/setup/']) for (const [device, config] of [['phone', undefined], ['computer', desktopConfig]]) {
  const { lhr } = await lighthouse(site.address + path, { port, logLevel: 'error' }, config), { audits } = lhr;
  const scores = Object.values(lhr.categories).map(c => [c.title, Math.round(c.score * 100)]), shift = audits['cumulative-layout-shift'].numericValue;
  const failed = scores.some(([, score]) => score < LEAST) || shift > MOST_SHIFT;
  if (failed) poor++;
  console.log(`${failed ? '✘' : '✓'} /${path} ${device}: ${scores.map(([title, score]) => `${title} ${score}`).join(', ')}. Shown ${audits['largest-contentful-paint'].displayValue}, busy ${audits['total-blocking-time'].displayValue}, moved ${shift.toFixed(3)}`);
  if (failed) for (const audit of Object.values(audits)) if (audit.score !== null && audit.score < 0.9 && audit.scoreDisplayMode !== 'informative') console.log(`    ${audit.title}: ${audit.displayValue ?? ''}`);
}
await browser.close();
site.close();
process.exit(poor ? 1 : 0);
