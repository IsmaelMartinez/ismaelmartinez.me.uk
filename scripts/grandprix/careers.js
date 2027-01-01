/**
 * How hard the game is: whole careers driven by scripted hands, without a page. The level follows the player from race to race,
 * so a single race says nothing about it; this carries it along as the game does and counts who wins what.
 *
 *   node scripts/grandprix/careers.js                          one season of quick hands on medium
 *   node scripts/grandprix/careers.js hands=sharp,thumb seasons=3 seeds=11,12,15,16
 *   node scripts/grandprix/careers.js level=rookie,pro toll=tyres laps=5 quali=yes out=/some/folder
 *   node scripts/grandprix/careers.js single=verdant seasons=2
 *
 * With several hands, levels or tolls every one of them is driven with every other, and every one of those with every seed.
 *
 *   hands    sharp (default), keys, thumb, tidy (hardly a mistake), learner (gets better), beginner (slow for good)
 *   level    rookie, pro (default: medium), ace
 *   toll     none (default), tyres, damage; with either, everybody stops once
 *   laps     3 (default), 5, 10
 *   quali    yes for a qualifying lap before every race
 *   offers   yes to take another level whenever one is offered, and with a title; else the level stays as chosen
 *   single   a team, for races on their own in its car; sixteen of them count as a season
 *   seasons  1 by default; seeds: 11 by default
 *   out      a folder for every race of every career, as JSON
 *   JOBS=n   careers side by side, 2 by default
 *
 * A season of three laps takes about 25 seconds on one core and one of five with qualifying about 45. One career is luck: four seeds of the same hands
 * won between 13 and 27 races in a hundred, so compare over four seeds and three seasons at least, before and after. On 2027-01-01
 * that said 19 in a hundred for hands=sharp on medium, 3 titles in 12 seasons, and it took under three minutes.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { build } from 'vite';

const CHOICES = {
  hands: ['sharp', 'keys', 'thumb', 'tidy', 'learner', 'beginner'], level: ['rookie', 'pro', 'ace'], toll: ['none', 'tyres', 'damage'],
  laps: ['3', '5', '10'], quali: ['no', 'yes'], offers: ['no', 'yes'], single: null, seasons: null, seeds: null, out: null
};
/** Those of them that may be several, each driven with every other. */
const LISTS = ['hands', 'level', 'toll', 'seeds'];
const given = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
for (const [name, value] of Object.entries(given)) {
  if (!(name in CHOICES)) throw new Error(`no such setting: ${name}. There are ${Object.keys(CHOICES).join(', ')}`);
  if (name !== 'out' && !LISTS.includes(name) && value?.includes(',')) throw new Error(`${name} takes one value and no list; only ${LISTS.join(', ')} take several`);
  if (['seasons', 'seeds'].includes(name) && !(name === 'seeds' ? /^\d+(,\d+)*$/ : /^[1-9]\d*$/).test(value)) throw new Error(`${name} is a whole number, not ${value || 'nothing'}`);
  for (const v of (value ?? '').split(',')) if (!v || (CHOICES[name] && !CHOICES[name].includes(v))) throw new Error(`${name} is one of ${CHOICES[name]?.join(', ') ?? 'yours to say'}, not ${v || 'nothing'}`);
}
const { hands = 'sharp', level = 'pro', toll = 'none', laps = '3', quali, offers, single = null, seasons = '1', seeds = '11', out } = given;
const settings = hands.split(',').flatMap(h => level.split(',').flatMap(l => toll.split(',').map(t => ({
  hands: h, level: l, toll: t, laps: Number(laps), quali: quali === 'yes', offers: offers === 'yes', single, races: 16 * Number(seasons)
}))));
const jobs = settings.flatMap(setting => seeds.split(',').map(seed => ({ setting, seed: Number(seed) })));
const nameOf = ({ setting: s, seed }) => [s.hands, s.level, s.toll, `${s.laps}laps`, s.quali && 'quali', s.offers && 'offers', s.single, seed].filter(v => v || v === 0).join('-');

const share = (list, test) => (list.length ? `${((100 * list.filter(test).length) / list.length).toFixed(0)}%` : '-');
/** What came of all the careers of one setting. */
function row({ hands, level, toll }, careers) {
  const all = careers.flat();
  const won = r => r.place === 1;
  const led = all.filter(r => r.last === 1);
  const ends = all.filter(r => r.champion);
  return {
    hands, level, toll, races: all.length,
    wins: share(all, won),
    'by season': Array.from({ length: Number(seasons) }, (_, k) => share(careers.flatMap(c => c.slice(16 * k, 16 * k + 16)), won)).join(' '),
    podiums: share(all, r => r.place <= 3),
    'last two': share(all, r => r.place >= 15),
    ...(toll === 'damage' ? { broken: share(all, r => r.broke.length) } : {}),
    'leads held': `${led.filter(won).length}/${led.length}`,
    titles: single ? '-' : `${ends.filter(r => r.champion === 1).length}/${ends.length}`,
    // The rivals' pace in the last race of every career, by seed.
    'level at the end': careers.map(c => c.at(-1)).map(r => `${r.level === level ? '' : `${r.level} `}${r.pace.toFixed(2)}`).join(' ')
  };
}

const temp = mkdtempSync(join(tmpdir(), 'careers-'));
const from = Date.now();
try {
  await build({
    configFile: false, logLevel: 'warn', root: fileURLToPath(new URL('careers', import.meta.url)),
    build: { ssr: 'career.ts', outDir: temp, emptyOutDir: false, rollupOptions: { output: { entryFileNames: 'career.mjs' } } }
  });
  if (out) mkdirSync(out, { recursive: true });
  const waiting = [...jobs];
  const drive = job => new Promise((done, fail) => {
    const worker = new Worker(join(temp, 'career.mjs'), { workerData: { ...job.setting, seed: job.seed } });
    worker.on('message', raced => {
      job.raced = raced;
      if (out) writeFileSync(join(out, `${nameOf(job)}.json`), JSON.stringify(raced));
      console.error(`${nameOf(job)}: ${share(raced, r => r.place === 1)} won, ${((Date.now() - from) / 1000).toFixed(0)} s`);
    });
    worker.on('error', fail).on('exit', done);
  });
  const work = async () => {
    for (let job = waiting.shift(); job; job = waiting.shift()) await drive(job);
  };
  await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 2) }, work));
  console.table(settings.map(s => row(s, jobs.filter(j => j.setting === s).map(j => j.raced))));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
