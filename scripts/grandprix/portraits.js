/**
 * Photographs the eight cars from the side for the menus (`src/games/grandprix/assets/cars.webp`), one under another in the order of
 * `TEAM_IDS`. To be run again whenever the shape of a car, its paint or a helmet changes. Not in CI: it needs a browser, and a minute or two.
 *
 *   npm i --no-save playwright-core
 *   node node_modules/vite/bin/vite.js --config scripts/grandprix/portraits/vite.config.mjs --port 5196 --strictPort &   (npx would leave its server behind)
 *   node scripts/grandprix/portraits.js http://localhost:5196/
 */
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [url = 'http://localhost:5196/'] = process.argv.slice(2);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
try {
  const tab = await browser.newPage({ viewport: { width: 320, height: 160 } });
  tab.setDefaultTimeout(0);
  await tab.goto(url);
  await tab.waitForFunction(() => window.made || window.wrong, null, { polling: 500 });
  const wrong = await tab.evaluate(() => window.wrong);
  if (wrong) throw new Error(wrong);
  const bytes = Buffer.from(await tab.evaluate(() => window.made), 'base64');
  writeFileSync(fileURLToPath(new URL('../../src/games/grandprix/assets/cars.webp', import.meta.url)), bytes);
  console.log(`cars.webp: ${(bytes.length / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
}
