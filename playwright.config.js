// Every kind of browser and device people come with. npm run test:browser after jekyll build.
// SITE_URL=https://runner-pro.wwarby.com/ tests the live site instead of the built one.
import { existsSync } from 'node:fs';
import { chromium, defineConfig, devices, firefox, webkit } from 'playwright/test';

// Never the same thing twice: each file runs where it can fail differently. Chrome runs all of it. What people do on
// the pages also runs in Firefox and on an iPhone (another engine, and touch). Desktop Safari has what engines lay out or
// guard differently (screens, trouble, spacing, the keyboard). Screen sizes are screens.spec.js's job, so there is no
// device per size, and what the page works out rather than draws (agrees: every code, field and saved setup) needs one
// browser. Add a browser or device only for a fault these can't show.
const PORT = 4173, pages = ['home', 'setup', 'help', 'languages'];
const only = names => new RegExp(`/(${names.join('|')})\\.spec\\.js$`);
const all = [
  { name: 'chrome', use: devices['Desktop Chrome'], testMatch: only([...pages, 'screens', 'trouble', 'access', 'agrees', 'everything', 'spacing', 'speed']) },
  { name: 'firefox', use: devices['Desktop Firefox'], testMatch: only([...pages, 'screens']) },
  { name: 'safari', use: devices['Desktop Safari'], testMatch: only(['screens', 'trouble', 'spacing', 'access']) },
  { name: 'iphone', use: devices['iPhone 15'], testMatch: only(pages) },
];

// A computer without one of the browsers tests with the others, and says so. With none, it fails rather than pass by testing nothing.
const engines = { chromium, firefox, webkit }, here = Object.fromEntries(Object.entries(engines).map(([name, engine]) => [name, existsSync(engine.executablePath())]));
const projects = all.filter(({ use }) => here[use.defaultBrowserType]), left = all.filter(p => !projects.includes(p)).map(p => p.name);
if (left.length && !process.env.TEST_WORKER_INDEX) console.warn(`Not testing ${left.join(', ')}: no such browser here (npx playwright install)`);
if (!projects.length) throw new Error('No browser to test with');

export default defineConfig({
  testDir: 'tests/browser',
  outputDir: 'scratch/test-results',
  fullyParallel: true,
  forbidOnly: true,
  retries: process.env.CI ? 2 : 0,      // GitHub's machines are slow and shared: a test that passes on a second go is listed as flaky
  workers: process.env.CI ? '100%' : undefined,      // a release has the machine to itself
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list', { printSteps: false }]],
  use: { baseURL: process.env.SITE_URL ?? `http://127.0.0.1:${PORT}/`, locale: 'en-GB', screenshot: 'only-on-failure' },
  webServer: process.env.SITE_URL ? undefined : { command: `node tests/serve.js ${PORT}`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false },
  projects,
});
