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

/** Seconds each slow file takes, measured in one full run. Only their ratios matter. */
export const SECONDS: Record<string, number> = {};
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
