/**
 * Makes the lists of what can be seen from where (`src/games/grandprix/gl/sights.ts`), which spare a phone half of its draws.
 *
 * To be run again for a circuit when something large on it has moved: a stand, a building, the land, the way into the pits.
 * Small changes cost nothing but a little speed, since what a list does not know is always drawn; when more than an eighth
 * of a circuit is new to them the lists are left alone altogether. Not in CI: it needs a browser, and some minutes a circuit.
 *
 *   npm i --no-save playwright-core
 *   node node_modules/vite/bin/vite.js --config scripts/grandprix/sights/vite.config.mjs --port 5197 --strictPort &   (npx would leave its server behind)
 *   node scripts/grandprix/sights.js http://localhost:5197/ suzuka monza    (or none, for all of them)
 *   MEND=1 node scripts/grandprix/sights.js http://localhost:5197/ suzuka   (adds to those there are what they miss, after a small change)
 *   CHECK=1 node scripts/grandprix/sights.js http://localhost:5197/ suzuka  (looks at those there are, and makes none)
 *   VIEWS=14 node scripts/grandprix/sights.js http://localhost:5197/ suzuka (looks 14 times each through the game's own cameras: from behind the car
 *                                                                           and out of the seat, askew, backwards, off the road, in the pits, on a phone
 *                                                                           held upright, in the mirror; with MEND=1 what they miss is added)
 *   MOVED=1 node scripts/grandprix/sights.js http://localhost:5197/         (after a change that left everything about where it was: a piece with a few
 *                                                                           corners more keeps the lists it had; look with CHECK=1 afterwards)
 *   STALE=1 node scripts/grandprix/sights.js http://localhost:5197/         (only says of each how much of it the lists do not know by now: some
 *                                                                           seconds a circuit, and the thing to run after any change to the scenery)
 *   SEED=5 with any of them looks from other places than the last time.
 *
 * Lists made anew want MEND=1 after it, and MEND=1 VIEWS=14: half of what is seen of the town from inside Monaco's tunnel came from there.
 * It then looks from places of its own choosing, with the lists and without, and says how much of a picture went missing.
 */
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [url = 'http://localhost:5197/', ...asked] = process.argv.slice(2);
const folder = name => fileURLToPath(new URL(`../../src/games/grandprix/assets/${name}/`, import.meta.url));
const all = asked.length ? asked : readdirSync(folder('land')).map(f => f.replace('.bin', ''));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
});
let bad = false;
try {
  for (const id of all) {
    const tab = await browser.newPage({ viewport: { width: 320, height: 160 } });
    tab.setDefaultTimeout(0);
    tab.on('pageerror', e => console.log('error in the page:', String(e.stack)));
    await tab.goto(url);
    await tab.waitForFunction(() => 'page' in window);
    const things = await tab.evaluate(c => window.page.load(c), id);
    const at = `${folder('sights')}${id}.bin`;
    if (process.env.STALE) {
      const { share, most } = existsSync(at) ? await tab.evaluate(f => window.page.stale(f), [...readFileSync(at)]) : { share: 1, most: 0 };
      console.log(`${id}: ${(share * 100).toFixed(0)}% new to its lists${share > most ? ', which are therefore not used' : share > most / 2 ? ', and at ' + most * 100 + '% they are not used any more' : ''}`);
      bad ||= share > most;
      await tab.close();
      continue;
    }
    if (process.env.MOVED) {
      const { file, again, left } = await tab.evaluate(f => window.page.moved(f), [...readFileSync(at)]);
      writeFileSync(at, Buffer.from(file));
      console.log(`${id}: ${again} known again, ${left.length} still new${left.length ? `: ${[...new Set(left)].slice(0, 8).join(', ')}` : ''}`);
      await tab.close();
      continue;
    }
    const from = Date.now();
    const word = setInterval(() => tab.title().then(said => process.stderr.write(`${id}: ${said}\n`), () => {}), 60_000);
    if (!process.env.CHECK && !process.env.MEND) writeFileSync(at, Buffer.from(await tab.evaluate(() => window.page.bake())));
    if (!existsSync(at)) {
      clearInterval(word);
      continue;
    }
    if (process.env.VIEWS) {
      const mend = Boolean(process.env.MEND);
      const seen = await tab.evaluate(([f, each, seed, m]) => window.page.views(f, each, seed, m), [[...readFileSync(at)], Number(process.env.VIEWS), Number(process.env.SEED ?? 3), mend]);
      clearInterval(word);
      if (!seen) {
        console.log(`${id}: the lists are of another circuit`);
        bad = true;
      } else {
        if (mend) writeFileSync(at, Buffer.from(seen.file));
        const worst = [...seen.out].sort((a, b) => b.lost - a.lost);
        console.log(`${id}: ${seen.out.length} views, ${seen.out.filter(q => q.lost > 40).length} of them more than 40 dots short; worst ${worst.slice(0, 4).map(q => `${q.lost} ${q.kind} at ${q.s} m (${q.who})`).join('; ')}`);
        bad ||= worst[0].lost > 400;
      }
      await tab.close();
      continue;
    }
    if (process.env.MEND) {
      const swept = await tab.evaluate(f => window.page.sweep(f), [...readFileSync(at)]);
      if (swept) writeFileSync(at, Buffer.from(swept.file));
      console.log(`${id}: ${swept?.added} added from the middle of the road`);
    }
    clearInterval(word);
    // Looked at from two hundred places more, and what was missed there put right, before it is judged from others again.
    const mended = process.env.CHECK ? null : await tab.evaluate(f => window.page.check(...f, true), [[...readFileSync(at)], 200, Number(process.env.SEED ?? 7)]);
    if (mended) writeFileSync(at, Buffer.from(mended.file));
    const seen = await tab.evaluate(f => window.page.check(f, 40), [...readFileSync(at)]);
    const shots = seen?.out;
    if (!shots) {
      console.log(`${id}: the lists are of another circuit`);
      bad = true;
    } else {
      const worst = shots.sort((a, b) => b.lost - a.lost);
      const mean = k => (shots.reduce((sum, q) => sum + q[k], 0) / shots.length).toFixed(1);
      console.log(`${id}: ${things} things, ${mean('left')} left out, ${mean('lost')} dots lost of 363000, in ${((Date.now() - from) / 1000).toFixed(0)} s; worst ${worst.slice(0, 4).map(q => `${q.lost} at ${q.s} m, ${q.d} aside (${q.who})`).join('; ')}`);
      bad ||= worst[0].lost > 400;
    }
    await tab.close();
  }
} finally {
  await browser.close();
}
process.exit(bad ? 1 : 0);
