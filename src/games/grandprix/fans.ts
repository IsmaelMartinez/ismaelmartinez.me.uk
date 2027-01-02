/**
 * Those at the foot of the podium: whose people they are, where they stand, and what they do, which is to clap while the cups are up and to stand about, both in
 * recorded movement. DOM-free, and in the podium's own metres like `ceremony.ts`.
 */
import { CUT, STEPS, type Ceremony } from './ceremony';
import { claps, CUPPED, lot } from './claps';
import type { Hold, P3, Take } from './gl/figure';
import { dice, shuffled } from './keys';
import { AT, eased, lifts, moment, WIDE, type TakeName, type Takes } from './motion';

export interface Fan {
  /** Whose he is, 0 to 2. */
  own: 0 | 1 | 2;
  x: number; z: number; a: number;
  take: TakeName;
  /** From how far into it, and the other way round. */
  from: number; flip: boolean;
  /** When he begins to clap and when he stops, if he does at all. */
  claps: [number, number] | null;
  seed: number;
}
const TAKES: readonly TakeName[] = ['listens', 'stands', 'waits', 'stands', 'listens'];
/**
 * Most of them belong to `host`, the player if he is up there, and four of those stand nearest his step; a pair stands at each of the other two, and what is
 * left is at either side, clear of the stairs, the car and the lane before it.
 */
export function placesOf(host: number, count: number, title: boolean): { own: 0 | 1 | 2; x: number; z: number }[] {
  const list: { own: 0 | 1 | 2; x: number; z: number }[] = [];
  const at = (own: number, x: number, z = 1.18): void => void list.push({ own: (title ? 0 : own) as 0 | 1 | 2, x: STEPS[own].x + x, z });
  for (const x of [-0.5, 0.5, -1, 1]) at(host, x, 1.2 + 0.1 * Math.abs(x));
  for (const n of [0, 1, 2]) if (n !== host) {
    if (n) for (const x of [0.46, 1.02]) at(n, n === 1 ? -x : x);
    else for (const x of [-0.42, 0.42]) at(0, x);
  }
  for (let k = 0; list.length < count; k++) list.push({ own: (title ? 0 : host) as 0 | 1 | 2, x: (k % 2 ? 1 : -1) * (3.7 + 0.6 * Math.floor(k / 2)), z: 1.35 });
  return list;
}
export function createFans(c: Ceremony, count: number, seed: number): Fan[] {
  const roll = dice(seed + 77);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const kinds = shuffled([...Array(count).keys()], roll);
  return placesOf(Math.max(0, c.story.mine), count, c.story.title).map((p, n) => ({
    ...p, x: p.x + some(-0.05, 0.05), z: p.z + some(0, 0.12), a: Math.atan2(-0.9 - p.z, (STEPS[p.own].x - p.x) * 0.7), take: TAKES[kinds[n] % TAKES.length], from: some(0, 7), flip: roll() < 0.5,
    claps: kinds[n] % 3 ? [some(1.6, 2.6), CUT + some(0.6, 2.2)] : null, seed: seed + n * 13.7
  }));
}

const room: Float32Array[] = [];
/** What the `n`th of them does; `floor` is how high the road is under him. */
export function cheers(c: Ceremony, takes: Takes, fans: readonly Fan[], n: number, time: number, floor: number): Take {
  const f = fans[n];
  const r = takes[f.take];
  const row = moment(r, time + f.from, f, (room[n] ??= new Float32Array(WIDE)));
  // They look up at theirs.
  lifts(row, 0.24);
  // It is the clock and not the round that says so: nobody begins again with it.
  const much = f.claps && time < f.claps[1] + 1 ? eased(f.claps[0], f.claps[0] + 0.6, time) - eased(f.claps[1], f.claps[1] + 0.8, time) : 0;
  const take: Take = { row, legs: r.legs, grip: [0.6, 0.6] };
  if (much <= 0) return take;
  const [cos, sin] = [Math.cos(f.a), Math.sin(f.a)];
  // Palms a finger apart when together, each at his own pace, and before the chest.
  const gap = claps(time, f.seed, 0.1);
  const high = 1.14 + 0.1 * lot(f.seed, 6);
  const hand = (q: 1 | -1): Hold => {
    const [ahead, left] = [0.27, q * gap];
    const at: P3 = [row[AT.hips] + cos * ahead + sin * left, floor + high + (q > 0 ? CUPPED : 0), row[AT.hips + 2] + sin * ahead - cos * left];
    return { at, much, along: [cos * 0.75, 0.6, sin * 0.75], thumb: [-cos * 0.6, 0.75, -sin * 0.6] };
  };
  return { ...take, hold: [hand(1), hand(-1)], grip: [0.6 - 0.48 * much, 0.6 - 0.48 * much] };
}
