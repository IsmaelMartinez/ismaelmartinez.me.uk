/**
 * Plays Super Paddock through its real screens, in a real browser and on the machine's own graphics card: title, single race, grid, a race driven by
 * the tests' driver, and what comes after the flag. Says how long the frames took and everything that went wrong, and keeps pictures.
 *
 * Not in CI: it needs a browser, and a graphics card to be worth anything. Nothing of it is seen on the screen.
 *
 *   npm i --no-save playwright-core && npx playwright-core install webkit firefox
 *   node scripts/grandprix/drive.js out/ '{"browser":"webkit","circuit":"monaco","quality":"high","seconds":40}'
 *
 *   browser    chromium (`CHROMIUM=` says where, or Playwright's own), webkit, which is what Safari is made of, or firefox
 *   circuit, quality, laps, weather, toll, view ...   any of the game's settings (`DEFAULTS` in `records.ts`)
 *   size, dpr  the window, [1280, 720] and 1 if nothing is said; `touch` for a phone
 *   seconds    how long to drive before the pictures of the race; `flag` to go on to the results
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as browsers from 'playwright-core';
import { serve } from './film/serve.js';

const [out = 'drive', asked = '{}', tree] = process.argv.slice(2);
const { browser: kind = 'chromium', size = [1280, 720], dpr = 1, touch = false, seconds = 30, flag = false, ...settings } = JSON.parse(asked);
const ARGS = { chromium: { executablePath: process.env.CHROMIUM || undefined, channel: process.env.CHROMIUM ? undefined : 'chromium', args: ['--headless=new', `--use-angle=${process.env.CARD || 'metal'}`, '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] } };
/** Whoever sits at this machine hears nothing of it: only Chromium can be told to be quiet, so in all three whatever goes to the loudspeakers is turned down to nought. */
const hush = () => {
  const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
  Object.defineProperty(AudioContext.prototype, 'destination', { get() {
    if (!quiet.has(this)) { const g = this.createGain(); g.gain.value = 0; g.connect(real.call(this)); quiet.set(this, g); }
    return quiet.get(this);
  } });
};

mkdirSync(out, { recursive: true });
const wrong = [];
const at = (a, share) => a.length ? [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * share)] : NaN;
const server = await serve('drive', tree);
const browser = await browsers[kind].launch(ARGS[kind] ?? {});
try {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, ...(touch && kind !== 'firefox' ? { hasTouch: true, isMobile: true } : {}) });
  await context.addInitScript(hush);
  const page = await context.newPage();
  page.on('pageerror', e => wrong.push(`error: ${e.stack ?? e}`));
  page.on('response', r => r.status() >= 400 && !r.url().endsWith('favicon.ico') && wrong.push(`${r.status()}: ${r.url()}`));
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !m.text().startsWith('Failed to load resource') && wrong.push(`${m.type()}: ${m.text()}`));
  await page.addInitScript(s => localStorage.getItem('arcade-gp-settings') ?? localStorage.setItem('arcade-gp-settings', s), JSON.stringify({ circuit: 'monza', weather: 'dry', knowsBoost: true, knowsStops: true, rainAsked: true, starts: 9, ...settings, graphics: settings.quality ?? 'auto' }));
  const shot = name => page.screenshot({ path: join(out, `${kind}-${name}.png`) });
  const press = (words, n = 0) => page.evaluate(([k, i]) => [...document.querySelectorAll('#grandprix button')].filter(b => b.textContent.includes(window.words[k]))[i].click(), [words, n]);
  const wait = (f, ms = 90_000, arg) => page.waitForFunction(f, arg, { timeout: ms });
  const began = Date.now();
  await page.goto(server.url);
  await wait(() => 'page' in window && [...document.querySelectorAll('#grandprix button')].some(b => b.textContent.includes(window.words.single)));
  const card = await page.evaluate(() => {
    const g = document.createElement('canvas').getContext('webgl2');
    const e = g?.getExtension('WEBGL_debug_renderer_info');
    return g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : 'no WebGL 2';
  });
  console.log(`${kind} ${browser.version()} on ${card}; title after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  await page.waitForTimeout(3000);
  await shot('1-title');
  await press('single');
  await page.waitForTimeout(500);
  await shot('2-circuits');
  const from = Date.now();
  await page.evaluate(() => document.querySelector('#grandprix .gp-row .main').click());
  await wait(() => window.page.race()?.phase === 'grid' || window.page.race()?.phase === 'live');
  console.log(`on the grid ${((Date.now() - from) / 1000).toFixed(1)} s after the choice`);
  await shot('3-grid');
  await wait(() => window.page.race()?.phase === 'live');
  await page.evaluate(() => window.page.beats());
  for (let n = 0; n < 4; n++) {
    await page.waitForTimeout((seconds * 1000) / 4);
    const { beats, long } = await page.evaluate(() => window.page.beats());
    const race = await page.evaluate(() => window.page.race());
    console.log(`  ${JSON.stringify(race)} frames ${beats.length}: median ${at(beats, 0.5).toFixed(1)} ms, 99th ${at(beats, 0.99).toFixed(1)}, worst ${at(beats, 1).toFixed(1)}, over 25 ms: ${beats.filter(b => b > 25).length}${long.length ? ` (${long.join(', ')})` : ''}`);
    await shot(`4-race-${n}`);
    // A picture holds the page up, which is no fault of the game's.
    await page.waitForTimeout(300);
    await page.evaluate(() => window.page.beats());
  }
  if (flag) {
    await wait(() => window.page.race()?.phase === 'done', 900_000);
    for (let n = 0; n < 12; n++) {
      await page.waitForTimeout(2500);
      await shot(`5-after-${String(n).padStart(2, '0')}`);
      if (await page.evaluate(() => !document.querySelector('#grandprix .gp-scene') && Boolean(document.querySelector('#grandprix .gp-row')))) break;
      if (n % 3 === 2) await page.keyboard.press('Enter');
    }
  }
} catch (e) {
  wrong.push(`stopped: ${e.stack ?? e}`);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
const told = new Map();
for (const w of wrong) told.set(w, (told.get(w) ?? 0) + 1);
console.log(told.size ? [...told].map(([w, n]) => `${n} x ${w.slice(0, 900)}`).join('\n') : 'nothing went wrong');
writeFileSync(join(out, `${kind}.log`), wrong.join('\n'));
