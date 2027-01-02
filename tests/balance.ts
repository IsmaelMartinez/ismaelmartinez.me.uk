/**
 * How the suite is dealt out across CI's shards and in what order each runs.
 *
 * Vitest shards by a hash of the file name and, with no timings to go on,
 * starts with the file that has the most bytes. The CALCIO '90 sweeps are most
 * of the suite's work and among its smallest files, so one shard drew several
 * and started them last. Here each file has a weight, the heaviest is dealt
 * first, always to the shard with the least so far, and runs first.
 *
 * Every file is dealt whatever this table says: one it does not name just
 * counts as light, so a stale weight can only cost time.
 */
import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/**
 * Seconds each slow file takes, start to finish and three at a time, which is
 * how a runner takes them. Only the ratios matter. Time a file from outside:
 * several play their matches as they load, which no reporter counts.
 */
export const SECONDS: Record<string, number> = {
  'tests/games/football-goal-mix.test.ts': 201,
  'tests/games/football-wing-right.test.ts': 200,
  'tests/games/football-mash.test.ts': 190,
  'tests/games/football-mash-rest.test.ts': 190,
  'tests/games/football-wing-left.test.ts': 170,
  'tests/games/football-shot-grid.test.ts': 170,
  'tests/games/football-balance.test.ts': 169,
  'tests/games/football-camp-near.test.ts': 150,
  'tests/games/football-camp-across.test.ts': 149,
  'tests/games/football-wing-air.test.ts': 140,
  'tests/games/football-exploits.test.ts': 137,
  'tests/games/football-runs.test.ts': 121,
  'tests/games/football-verbs-crosses.test.ts': 205,
  'tests/games/football-verbs.test.ts': 148,
  'tests/games/hotfix.test.ts': 95,
  'tests/games/grandprix-damage.test.ts': 46,
  'tests/games/grandprix-limits-sweep.test.ts': 190,
  'tests/games/grandprix-limits-honest.test.ts': 100,
  'tests/games/football-reflexes.test.ts': 45,
  'tests/games/football-air.test.ts': 40,
  'tests/games/football-keeper-rig.test.ts': 38,
  'tests/games/grandprix-home.test.ts': 41,
  'tests/games/grandprix-saves.test.ts': 15,
  'tests/games/grandprix-trial.test.ts': 14,
  'tests/games/grandprix-keyboard.test.ts': 12,
  'tests/games/grandprix-brakes.test.ts': 38,
  'tests/games/grandprix-drill.test.ts': 70,
  'tests/games/grandprix-forecast.test.ts': 70,
  'tests/games/grandprix-wayin.test.ts': 40,
  'tests/games/grandprix-sliproads.test.ts': 32,
  'tests/games/grandprix-stakes.test.ts': 14,
  'tests/games/grandprix-racing.test.ts': 30,
  'tests/games/grandprix-fight.test.ts': 16,
  'tests/games/football-ease.test.ts': 26,
  'tests/games/grandprix-weather.test.ts': 24,
  'tests/games/grandprix-pitstop.test.ts': 24,
  'tests/games/grandprix-exitcall.test.ts': 14,
  'tests/games/grandprix-quiet.test.ts': 13,
  'tests/games/grandprix-mouths.test.ts': 22,
  'tests/games/grandprix-podium.test.ts': 27,
  'tests/games/grandprix-gestures.test.ts': 12,
  'tests/games/grandprix-tempo.test.ts': 6,
  'tests/games/lemmings.test.ts': 34,
  'tests/games/lemmings-dom.test.ts': 21,
  'tests/games/football-keeper.test.ts': 19,
  'tests/games/grandprix.test.ts': 18,
  'tests/games/towerdefense-dom.test.ts': 14,
  'tests/games/grandprix-change.test.ts': 16,
  'tests/games/grandprix-camera.test.ts': 80,
  'tests/games/grandprix-signal.test.ts': 11,
  'tests/games/grandprix-sliproads-race.test.ts': 11,
  'tests/games/grandprix-wayout.test.ts': 10,
  'tests/games/grandprix-guests.test.ts': 9,
  'tests/games/grandprix-stops.test.ts': 10,
  'tests/games/grandprix-rejoin.test.ts': 9,
  'tests/games/grandprix-beside.test.ts': 9,
  'tests/games/grandprix-handling.test.ts': 9,
  'tests/games/casks-anyhow.test.ts': 9,
  'tests/games/casks-gaze.test.ts': 6,
  'tests/games/casks-lines.test.ts': 25,
  'tests/games/casks.test.ts': 15,
  'tests/games/football-duel.test.ts': 9,
  'tests/games/football-opponents.test.ts': 24
};
const LIGHT = 1;

export const weigh = (file: string): number => SECONDS[file] ?? LIGHT;

const heaviestFirst = (a: string, b: string): number => weigh(b) - weigh(a) || (a < b ? -1 : a > b ? 1 : 0);

/** Deals `files` into `count` hands of about equal weight, the same way whatever order they come in. */
export function deal(files: readonly string[], count: number): string[][] {
  const hands = Array.from({ length: count }, () => ({ files: [] as string[], weight: 0 }));
  for (const file of [...files].sort(heaviestFirst)) {
    const hand = hands.reduce((least, h) => (h.weight < least.weight ? h : least));
    hand.files.push(file);
    hand.weight += weigh(file);
  }
  return hands.map(h => h.files);
}

export default class Balanced extends BaseSequencer {
  private name(spec: TestSpecification): string {
    return relative(this.ctx.config.root, spec.moduleId).replaceAll('\\', '/');
  }

  override async shard(specs: TestSpecification[]): Promise<TestSpecification[]> {
    const { index, count } = this.ctx.config.shard!;
    const hand = new Set(deal(specs.map(s => this.name(s)), count)[index - 1]);
    return specs.filter(s => hand.has(this.name(s)));
  }

  override async sort(specs: TestSpecification[]): Promise<TestSpecification[]> {
    return [...specs].sort((a, b) => heaviestFirst(this.name(a), this.name(b)));
  }
}
