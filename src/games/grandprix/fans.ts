/**
 * Those at the foot of the podium: whose people they are, how each of them is made, and what they do while the three are up there, as a function of
 * the ceremony and the time. DOM-free, and in the podium's own metres like `ceremony.ts`.
 */
import type { P3, Pose } from './gl/figure';
import { createRamp, during, handedUp, roundOf, smooth, STEPS, type Ceremony, type Ramp } from './ceremony';
import { claps, CUPPED, lot } from './claps';
import { dice, shuffled } from './keys';

/** Whoever hands up a cup, one to a step: these come after the others. */
export const HOSTS = 3;
/** The one thing each of them does all afternoon: claps, stands with folded arms, or films it. */
export type Does = 'claps' | 'folds' | 'film';
export interface Fan {
  does: Does;
  /** The one time he has an arm up, as the cups go up: from when to when, and whether it ends in a fist. Only one or two of them ever do. */
  raise: { from: number; to: number; fist: boolean } | null;
  /** When he stops clapping and stands, before the part that goes round, so that it does not begin again with it. */
  rests: number;
  /** Whose he is, 0 to 2, and where he goes once the cups are up: a place at the foot of that step, or nowhere. */
  own: 0 | 1 | 2; slot: P3 | null; comes: Ramp;
  seed: number;
}
const KINDS: readonly Does[] = ['claps', 'claps', 'folds', 'claps', 'film', 'claps', 'claps'];
/**
 * Whose people there are, and where each of them ends up: half of them belong to `host`, the player if he is up there, and four of those stand
 * nearest his step; a pair stands at each of the other two. What is left stays at the side.
 */
export function placesOf(host: number, count: number, title: boolean): { own: 0 | 1 | 2; slot: P3 | null }[] {
  const list: { own: 0 | 1 | 2; slot: P3 | null }[] = [];
  const at = (own: number, x: number, z = 1.18): void => void list.push({ own: (title ? 0 : own) as 0 | 1 | 2, slot: [STEPS[own].x + x, 0, z] });
  for (const x of [-0.5, 0.5, -1, 1]) at(host, x, 1.16 + 0.06 * Math.abs(x));
  for (const n of [0, 1, 2]) if (n !== host) {
    if (n) for (const x of [0.46, 0.98]) at(n, n === 1 ? -x : x);
    else for (const x of [-0.42, 0.42]) at(0, x);
  }
  for (let k = list.length; k < count; k++) list.push({ own: (title ? 0 : k % 3 === 2 ? (host + 1) % 3 : host) as 0 | 1 | 2, slot: null });
  // From the left to the right, so that nobody has to go through anybody to get there: the left half waits on the left.
  return list;
}
/** Where they wait until then: at either side, the ones who go furthest nearest to the steps, clear of the stairs, the car and the lane before it. */
export function homesOf(places: readonly { slot: P3 | null }[]): { x: number; z: number }[] {
  const half = places.length / 2;
  const order = places.map((p, n) => ({ n, x: p.slot ? p.slot[0] : n % 2 ? 9 : -9 })).sort((a, b) => a.x - b.x);
  const out: { x: number; z: number }[] = [];
  order.forEach(({ n }, k) => {
    const side = k < half ? -1 : 1;
    const q = side < 0 ? half - 1 - k : k - half;
    out[n] = { x: side * (3.25 + (q % 4) * 0.68 + 0.34 * Math.floor(q / 4) + 0.12 * lot(n, 3)), z: 1.24 + Math.floor(q / 4) * 0.62 + 0.1 * (q % 2) + 0.12 * lot(n, 4) };
  });
  return out;
}
/** What each of so many does. */
export function createFans(c: Ceremony, count: number, seed: number): Fan[] {
  const { story } = c;
  const places = placesOf(story.mine < 0 ? 0 : story.mine, count, story.title);
  const roll = dice(seed + 77);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const kinds = shuffled([...Array(count).keys()], roll);
  const fans = Array.from({ length: count }, (_, n): Fan => ({ does: KINDS[kinds[n] % KINDS.length], raise: null, rests: c.from - some(0, 1.5), seed: seed + n * 13.7, ...places[n], comes: createRamp() }));
  // Once whoever handed up the cups is out of the way, those who go furthest first: a file from either side, and nobody through anybody.
  const homes = homesOf(places);
  for (const side of [-1, 1]) fans.map((f, n) => ({ f, x: homes[n].x })).filter(q => q.f.slot && q.x * side > 0).sort((a, b) => side * (a.f.slot![0] - b.f.slot![0])).forEach(({ f }, k) => f.comes.to(c.press + 1.3 + 0.36 * k + some(0, 0.1), 2.1, 1));
  const keen = shuffled(fans.filter(f => f.slot && f.does === 'claps'), roll);
  for (const f of keen.slice(0, roll() < 0.5 ? 1 : 2)) {
    const from = c.lifts[0] + some(0.3, 1.1);
    f.raise = { from, to: from + some(2.2, 3), fist: roll() < 0.6 };
  }
  return fans;
}
/** Where somebody down there has his place, and which way he faces; `floor` says how high the road is. */
export interface Stood { x: number; y: number; z: number; a: number }
export interface Cheer extends Pose { films: boolean }
/** What the `n`th of them does; `films` while he has a camera at his eye. */
export function cheers(c: Ceremony, fans: readonly Fan[], places: readonly Stood[], n: number, time: number, floor: (x: number, z: number) => number = () => 0): Cheer {
  if (n >= fans.length) return hosts(c, n - fans.length, time, floor);
  const u = roundOf(c, time);
  const f = fans[n];
  const own = places[n];
  let [x, z, a] = [own.x, own.z, own.a];
  const idle = lot(f.seed, 3) * 6;
  // From one foot to the other, if only just.
  x += 0.012 * Math.sin(time * (0.4 + 0.3 * lot(f.seed, 4)) + idle);
  // Up to the step of his own man, when the cups are up.
  const comes = f.comes.at(u);
  let run = 0;
  if (f.slot && comes > 0) {
    const [dx, dz] = [f.slot[0] - own.x, f.slot[2] - own.z];
    x += dx * comes;
    z += dz * comes;
    const going = smooth(0, 0.12, comes) * (1 - smooth(0.82, 1, comes));
    run = 0.32 * going;
    const up = Math.atan2(-1, (STEPS[f.own].x - f.slot[0]) * 0.8);
    a = way(way(own.a, Math.atan2(dz, dx), going), up, smooth(0.8, 1, comes));
  }
  const y = floor(x, z);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const put = (ahead: number, up: number, left: number): P3 => [x + cos * ahead + sin * left, y + up, z + sin * ahead - cos * left];
  const clapping = f.does === 'claps' && u < f.rests;
  const films = f.does === 'film' && u > 0.5;
  const pose: Cheer = {
    x, y, z, a, hip: 0.93 + 0.005 * Math.sin(time * 1.5 + idle), lean: 0.03, step: 0, run, left: null, right: null, grip: 0.5,
    look: [STEPS[f.own].x + Math.sin(time * 0.23 + idle) * (f.slot && comes > 0.5 ? 0.25 : 1), STEPS[f.own].h + 1.5, 0.2], mood: { smile: f.does === 'folds' ? 0.45 : 0.7 + 0.3 * lot(f.seed, 7), open: 0 }, films
  };
  if (films) {
    pose.left = put(0.27, 1.55, 0.03);
    pose.right = put(0.23, 1.6, -0.055);
    pose.grip = [0.6, 0.85];
  } else if (f.raise && u >= f.raise.from && u < f.raise.to) {
    // One arm, reached once and held: the figure sees to the way there and back.
    pose.right = put(0.2, 1.8, -0.3);
    pose.grip = f.raise.fist ? 1 : 0.15;
    pose.mood!.open = 0.6;
  } else if (f.does === 'folds') pose.fold = true;
  else if (clapping) {
    // Palms a finger apart when together, each at his own pace, and before the chest: over the head two arms are each other's reflection.
    const gap = claps(time, f.seed, 0.15);
    const up = 1.18 + 0.1 * lot(f.seed, 6);
    pose.left = put(0.33, up + CUPPED, gap);
    pose.right = put(0.33, up, -gap);
    pose.grip = 0.12;
  }
  return pose;
}

/** From one way of facing to another, the short way round. */
const way = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** Whoever hands up the cup for step `n`: in a blazer, with the cup before him until it is taken; then he makes room, claps a while and stands. */
function hosts(c: Ceremony, n: number, time: number, floor: (x: number, z: number) => number): Cheer {
  const u = roundOf(c, time);
  const { gives } = c.parts[n];
  const s = STEPS[n];
  // Off to the side of his own step, the one in the middle after the third's, who is ahead of him and goes further, along the lane that nobody stands in.
  const side = n === 1 ? -1 : 1;
  const goes = smooth(0, 1, (u - gives - 0.75) / (2.2 + 0.5 * Number(!n)));
  // Before the stairs, close to them, and behind those who wait.
  const there = side * (n === 2 ? 3.95 : 3.2);
  const x = s.x + (there - s.x) * goes;
  const z = 1.42 - 0.45 * smooth(0, 0.25, goes) - 0.17 * smooth(0.6, 1, goes);
  const off = during(0.02, 0.9, 0.1, goes);
  const a = way(-Math.PI / 2, side > 0 ? 0 : Math.PI, off) + side * 0.5 * smooth(0.8, 1, goes) * Number(goes > 0.8);
  const y = floor(x, z);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const put = (ahead: number, up: number, left: number): P3 => [x + cos * ahead + sin * left, y + up, z + sin * ahead - cos * left];
  const pose: Cheer = {
    x, y, z, a, hip: 0.93 + 0.004 * Math.sin(time * 1.5 + n), lean: 0.02 + 0.1 * during(gives - 0.7, gives, 0.4, u), step: 0, run: 0.3 * off, left: null, right: null, grip: 0.5, films: false,
    look: u < gives + 0.7 ? [s.x, s.h + 1.5, 0.3] : [s.x * 0.5, 2.6, 0], mood: { smile: 0.55, open: 0 }
  };
  if (u < gives + 0.1) {
    // By the foot and by the bowl, so that its ears are free for whoever takes it.
    const [cx, cy, cz] = handedUp(c, n, u);
    pose.left = [cx - 0.05, cy + 0.03, cz + 0.06];
    pose.right = [cx + 0.07, cy + 0.15, cz + 0.08];
  } else if (u < gives + 0.75 || goes > 0.95 && u < c.from) {
    const gap = claps(time, n * 7.3 + 3, 0.12);
    pose.left = put(0.32, 1.2 + CUPPED, gap);
    pose.right = put(0.32, 1.2, -gap);
    pose.grip = 0.12;
  }
  return pose;
}
