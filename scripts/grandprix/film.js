/**
 * Pictures of the real game on one labelled sheet: a pit stop at the moments asked for, or a stretch of
 * road at a fixed speed, frame after frame, with a figure for how much of it flickers. With a second checkout both are
 * filmed alike and stand side by side, that one on the left as `before`.
 *
 * Not in CI: it needs a browser. A circuit takes about half a minute to load, a picture from one to four seconds.
 *
 *   npm i --no-save playwright-core
 *   node scripts/grandprix/film.js '<spec, or a file with it>' [folder for the sheet] [another checkout]
 *
 *   A stop:  {"circuit":"montmelo","broken":{"frontWing":0},"moments":[{"in":40},{"stop":0.5},{"stop":3},{"left":0.6},{"out":1}]}
 *   A road:  {"circuit":"monza","quality":"low","size":[844,390],"from":1200,"speed":80,"frames":6}
 *
 * Both:   wet (false), `dried` (0; how far a wet line has dried, as `driedBy` in race.ts has it; for a road, several of them as well), quality ("high"), size ([800,450]), dpr (1), view ("chase", "low", "pod" or "cockpit"), cols (3).
 * Stop:   `broken` is what is left of each part (`PARTS` in damage.ts; 0 = gone); the tyres are always worn. `moments`, in the order
 *         they come: metres before the box, seconds into the stop, seconds before it ends, seconds after it. For movement ask
 *         for some a tenth of a second apart. `cam` in the spec or in a moment takes the picture from a place on the car instead
 *         of from the game's own: {"from":[6,2.6,-4.5],"to":[0,0.6,0.4],"fov":55}, metres ahead, up and towards the garages;
 *         null in a moment is the game's own again.
 * Road:   `from` is metres from the line, or several of them; `speed` is in m/s. The player is alone on the racing line, or `across` metres to the right of the middle, so two
 *         checkouts show the same thing. At least three frames are needed for the flicker: the share of dots that change and
 *         change straight back. Its last picture has them in pink. Compare it with the other checkout's: what passes at
 *         speed is a part of it, so it is never nought.
 *
 *         `finer` (1) brings the picture down by that much before it is looked at: with `"dpr":2,"finer":2` the flicker that is left is real detail.
 *
 * Drawn in software, unless `CARD=metal` (a Mac) or `CARD=vulkan` (Linux) is set, which takes the machine's own graphics card. `BAD DOTS` beside a picture
 * are ones a shader gave no number for, which only a real card is sure to leave.
 *
 * `low` is drawn at the sharpness a phone begins with, and sharpens after ten good seconds, as in the game. On a software renderer
 * the colours are right and the speed is not.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { open, openBrowser, serve } from './film/serve.js';

const [asked, folder = join(tmpdir(), 'paddock-film'), other] = process.argv.slice(2);
if (!asked) throw new Error('what is to be filmed? See the head of this file.');
const spec = { quality: 'high', size: [800, 450], view: 'chase', ...JSON.parse(existsSync(asked) ? readFileSync(asked, 'utf8') : asked) };
if (!spec.moments === (spec.from === undefined)) throw new Error('either `moments` of a stop or `from` of a road');
const shots = spec.moments ?? [spec.from].flat().flatMap(from => [spec.dried ?? 0].flat().flatMap(dried => [...Array(spec.frames ?? 6)].map((_, k) => ({ from, dried, k }))));
/** By checkout, a row of { label, picture }. */
const films = [];
const servers = [];
const browser = await openBrowser();
try {
  let page;
  for (const [name, tree] of other ? [['before', other], ['now']] : [['']]) {
    const server = await serve('film', tree);
    servers.push(server);
    await page?.close();
    page = await open(browser, server.url, spec.size, spec.dpr);
    const from = Date.now();
    await page.evaluate(q => window.page.load(q), spec);
    console.log(`${name || spec.circuit}: loaded in ${((Date.now() - from) / 1000).toFixed(0)} s`);
    const film = [];
    for (const [k, shot] of shots.entries()) {
      film.push(await page.evaluate(q => window.page.shoot(q), shot));
      // The end of a stretch.
      if (shot.from !== undefined && (shots[k + 1]?.from !== shot.from || shots[k + 1]?.dried !== shot.dried)) {
        const seen = await page.evaluate(() => window.page.flicker());
        if (seen) film.push(seen);
      }
    }
    for (const q of film) {
      if (name) q.label = `${name}: ${q.label}`;
      console.log(`  ${q.label}`);
    }
    films.push(film);
  }
  const cells = films[0].flatMap((_, k) => films.map(f => f[k]));
  const sheet = await page.evaluate(([q, cols]) => window.page.sheet(q, cols), [cells, other ? 2 : spec.cols ?? 3]);
  mkdirSync(folder, { recursive: true });
  const at = join(folder, `${spec.circuit}-${spec.moments ? 'stop' : 'road'}-${spec.quality}${spec.wet ? '-wet' : ''}.jpg`);
  writeFileSync(at, Buffer.from(sheet.split(',')[1], 'base64'));
  console.log(at);
} finally {
  await browser.close();
  await Promise.all(servers.map(s => s.close()));
}
