// Every kind of browser and device people come with. npm run test:browser after jekyll build.
// SITE_URL=https://runner-pro.wwarby.com/ tests the live site instead of the built one.
import { existsSync } from 'node:fs';
import { chromium, defineConfig, devices, firefox, webkit } from 'playwright/test';

const PORT = 4173, everywhere = ['home', 'setup', 'agrees', 'help', 'screens', 'trouble', 'everything', 'spacing', 'access'], quick = ['home', 'setup', 'agrees', 'help', 'access'];
const only = names => new RegExp(`/(${names.join('|')})\\.spec\\.js$`);
const all = [
  { name: 'chrome', use: devices['Desktop Chrome'], testMatch: only([...everywhere, 'speed']) },
  { name: 'firefox', use: devices['Desktop Firefox'], testMatch: only(everywhere) },
  { name: 'safari', use: devices['Desktop Safari'], testMatch: only(everywhere) },
  { name: 'android', use: devices['Pixel 7'], testMatch: only(quick) },
  { name: 'iphone', use: devices['iPhone 15'], testMatch: only([...quick, 'trouble']) },
  { name: 'iphone-se', use: devices['iPhone SE'], testMatch: only(quick) },
  { name: 'ipad', use: devices['iPad (gen 7)'], testMatch: only(quick) },
  { name: 'ipad-landscape', use: devices['iPad (gen 7) landscape'], testMatch: only(quick) },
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
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list', { printSteps: false }]],
  use: { baseURL: process.env.SITE_URL ?? `http://127.0.0.1:${PORT}/`, locale: 'en-GB', screenshot: 'only-on-failure' },
  webServer: process.env.SITE_URL ? undefined : { command: `node tests/serve.js ${PORT}`, url: `http://127.0.0.1:${PORT}/`, reuseExistingServer: false },
  projects,
});
