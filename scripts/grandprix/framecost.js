/**
 * What a frame of Super Paddock costs: draws, triangles, what lies on the graphics card, and the page's own time. Four
 * moments on one circuit: the whole field on the grid, six places at speed with the field round the car, a whole pit
 * stop with both wings gone, and a minute of the podium. With a second checkout that one is measured as well, by turns in the same run, and the two
 * stand side by side.
 *
 * Not in CI: it needs a browser. Some two minutes a level with two checkouts.
 *
 *   npm i --no-save playwright-core
 *   node scripts/grandprix/framecost.js monza [another checkout]
 *   LEVELS=low node scripts/grandprix/framecost.js monza     (only that one; `low,high` otherwise)
 *   MOMENTS=podium ...                                       (only that one; `grid,speed,stop,podium` otherwise)
 *   PICTURES=folder ...                                      (one of each moment: look at them, an empty frame is a cheap one)
 *
 * Draws, triangles and bytes come out the same every time, within half a per cent. Times do not: they double on a busy
 * machine, and only the two columns of one run can be compared, and no closer than some ten per cent.
 *   draws      a frame: its shadows, mirrors and reflections are in it; the mean of all frames, and the worst of them
 *   page ms    what the browser's main thread does for a frame, with the card left out: the median, and the worst tenth
 *   on card    worked out from the calls that make textures, targets and buffers (framecost/card.ts), not measured; the
 *              canvas itself is not in it, and a target that is read again as a picture counts as a texture
 * Not in any of it: the rules, the instruments on the screen and the sound. `low` is a phone of 844x390, `high` a screen of 1920x1080.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, openBrowser, serve } from './film/serve.js';

const [circuit = 'monza', other] = process.argv.slice(2);
const levels = (process.env.LEVELS ?? 'low,high').split(',');
const SIZES = { low: [844, 390, 3], medium: [1280, 720, 1], high: [1920, 1080, 1] };
const MOMENTS = process.env.MOMENTS?.split(',') ?? ['grid', 'speed', 'stop', 'podium'];
/** Times round for the clock. The one before them is for the counts, and to get the page warm. */
const ROUNDS = 4;

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const at = (a, share) => [...a].sort((x, y) => x - y)[Math.floor(a.length * share)];
function row(what, values, digits = 0) {
  const say = n => n.toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const [was, now] = values;
  const change = now === undefined ? '' : say(was) === say(now) ? 'same' : was ? `${now > was ? '+' : ''}${((now / was - 1) * 100).toFixed(1)}%` : 'new';
  console.log(`  ${what.padEnd(24)}${values.map(v => say(v).padStart(13)).join('')}${change.padStart(10)}`.trimEnd());
}

const trees = other ? [['before', other], ['now']] : [['now']];
const servers = [];
const browser = await openBrowser();
try {
  for (const [, tree] of trees) servers.push(await serve('framecost', tree));
  for (const level of levels) {
    const [w, h, dpr] = SIZES[level];
    const pages = [];
    for (const { url } of servers) {
      const page = await open(browser, url, [w, h], dpr);
      await page.evaluate(q => window.page.load(...q), [circuit, level]);
      pages.push(page);
    }
    console.log(`\n${circuit}, ${level}`.padEnd(27) + trees.map(([name]) => name.padStart(13)).join(''));
    for (const moment of MOMENTS) {
      const counts = [];
      for (const [k, page] of pages.entries()) {
        const { picture, ...count } = await page.evaluate(([q, p]) => window.page.run(q, p), [moment, Boolean(process.env.PICTURES)]);
        counts.push(count);
        if (!picture) continue;
        mkdirSync(process.env.PICTURES, { recursive: true });
        writeFileSync(join(process.env.PICTURES, `${circuit}-${level}-${moment}-${trees[k][0]}.jpg`), Buffer.from(picture.split(',')[1], 'base64'));
      }
      const times = pages.map(() => []);
      for (let n = 0; n < ROUNDS; n++) for (const [k, page] of pages.entries()) times[k].push(...(await page.evaluate(q => window.page.run(q), moment)).ms);
      row(`${moment}: draws`, counts.map(c => mean(c.draws)));
      row('  worst', counts.map(c => Math.max(...c.draws)));
      row('  triangles', counts.map(c => mean(c.triangles)));
      row('  page ms', times.map(t => at(t, 0.5)), 2);
      row('  worst tenth', times.map(t => at(t, 0.9)), 2);
    }
    const card = await Promise.all(pages.map(p => p.evaluate(() => window.page.card())));
    for (const [what, key] of [['on card, MB', 'all'], ['  textures', 'textures'], ['  targets', 'targets'], ['  buffers', 'buffers']]) row(what, card.map(c => c[key] / 1048576), 1);
    await Promise.all(pages.map(p => p.close()));
  }
} finally {
  await browser.close();
  await Promise.all(servers.map(s => s.close()));
}
