/**
 * The end of a good race: the car rolls up to the board with its place on it, the engine dies, and its driver gets the wheel off,
 * stands up on the seat, climbs down and is swallowed up by the crew. This says where everybody is at any moment, and when what is to
 * be heard happens; `gl/home.ts` only draws it and `sound.ts` only sounds it. Like the podium (`ceremony.ts`) it is drawn from the race's
 * own luck. DOM-free.
 *
 * In metres round where the car comes to rest: x ahead, y up and z towards the garages, whichever side those are on.
 */
import { clamp } from '../engine/math';
import { claps, CUPPED, lot } from './claps';
import { dice, shuffled } from './keys';

export type P3 = [number, number, number];
export type Place = 1 | 2 | 3;

/** What somebody is asked to do, in the words of `Pose` in `gl/figure.ts`. */
export interface Act {
  x: number; y: number; z: number; a: number; hip: number; lean: number; step: number; run: number;
  left: P3 | null; right: P3 | null; look: P3 | null;
  feet?: [P3, P3];
  grip?: number | [number, number];
  over?: number;
  mood?: { smile?: number; open?: number; strain?: number };
}

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** A way through places in time: it rests where two in a row are the same, and goes gently from each to the next. */
type Key = readonly [number, ...number[]];
const way = (keys: readonly Key[]) => (t: number): number[] => {
  let k = 0;
  while (k < keys.length - 2 && t >= keys[k + 1][0]) k++;
  const [p, q] = [keys[k], keys[k + 1]];
  const f = smooth(p[0], q[0], t);
  return p.slice(1).map((v, n) => v + (q[n + 1] - v) * f);
};
const mix = (a: P3, b: P3, f: number): P3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const turned = (a: number, b: number, f: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;

/** Where the car comes from, how fast, and how hard it stops: from `BRAKES` metres before its board on. */
const ROLLS = 6;
const BRAKES = 2.6;
/** From the wheel of a car in the lane to that of the next one behind it. */
export const APART = 7.6;
/** Where the boards stand beside the noses of the three. */
export const BOARD = { x: 2.05, z: 1.7 } as const;
/** The steering wheel's hub, and the way the column runs away from the driver. */
export const HUB: P3 = [0.335, 0.535, 0];
const COLUMN: P3 = [0.9135, -0.4067, 0];
/** Where the wheel is laid: over the front edge of the cockpit, its face to the sky and what is left of its column inside. */
const LAID: P3 = [0.47, 0.725, 0.0];
/** The floor under the driver, and how high the side pods are half way out, by team in the order of `TEAM_IDS`. */
const SEAT = 0.17;
export const PODS = [0.425, 0.52, 0.47, 0.455, 0.475, 0.47, 0.5, 0.44] as const;
/** Where the driver comes down, beside the cockpit. */
export const DOWN = { x: -0.2, z: 1.2 } as const;
/** How many of the crew run in. */
export const MATES = 6;

/** How the arms go up, once the driver stands on the seat. */
const UP = ['fists', 'wide', 'one', 'punches', 'sky'] as const;
/** What those who come running do when they are there; the first of them has his arms round the driver. */
const DEEDS = ['thump', 'pat', 'jump', 'clap', 'fist', 'shout'] as const;
type Deed = (typeof DEEDS)[number] | 'hug';

/** Where they go when the champion is lifted, from where he stands: the two who lift him come from the first ring. */
const ASIDE = [[1.05, 1.0], [0, 0], [0, 0], [1.2, 0.05], [-1.2, 0.0], [-1.05, 1.05]] as const;

export interface Mate { from: [number, number]; to: [number, number]; a: number; goes: number; comes: number; deed: Deed; seed: number }
export interface Arrival {
  place: Place;
  crowned: boolean;
  /** Seconds until the picture goes on to the podium. */
  lasts: number;
  /** When the car stands, the wheel is off, the driver is up, the first foot is over the side, both feet are on the ground, and somebody's arms are round them. */
  stops: number; off: number; stands: number; over: number; down: number; held: number;
  /** When the champion is up on two pairs of shoulders. */
  raised: number;
  up: (typeof UP)[number];
  /** Which way the driver turns first with the arms up. */
  turns: 1 | -1;
  /** From which side the driver is seen standing there: before the garages, or before the people across the road; and whether the rest is seen from the other end. */
  before: 'garages' | 'people';
  far: boolean;
  pod: number;
  mates: Mate[];
  /** When a hand comes down on the helmet or on a back. */
  thumps: number[];
  ways: { body: (t: number) => number[]; feet: [(t: number) => number[], (t: number) => number[]] };
}

export function createArrival(seed: number, place: Place, crowned = false, pod: number = PODS[0]): Arrival {
  const roll = dice(seed + 77);
  const win = place === 1;
  const stops = win ? 1.5 : 1.05;
  const off = stops + (win ? 0.9 : 0.75);
  const stands = off + (win ? 1.1 : 0.95);
  const over = stands + (crowned ? 2.2 : win ? 1.4 + 0.3 * roll() : 0.7);
  const down = over + 1.42;
  const held = down + 0.3;
  const raised = crowned ? held + 1.4 : Infinity;
  const lasts = crowned ? raised + 2.8 : win ? held + 1.7 : held + 0.95;
  const { x, z } = DOWN;
  const p = pod;
  // Hips and the floor they are counted from: down in the seat, up on it, over to the side pod and off that on to the ground.
  const body = way([
    [0, 0.25, SEAT, 0, -0.05, -0.52, 0], [off + 0.12, 0.25, SEAT, 0, -0.05, -0.5, 0], [off + 0.5, 0.21, SEAT, 0, 0.32, -0.12, 0], [stands, 0.04, SEAT, 0, 0.92, 0.0, 0],
    [over, 0.02, SEAT, 0, 0.92, 0.02, 0], [over + 0.42, -0.1, SEAT + 0.12, 0.17, 0.86, 0.12, 0.8], [over + 0.8, x + 0.02, p, 0.43, 0.8, 0.16, 1.45], [over + 0.98, x, p, 0.5, 0.72, 0.3, 1.57],
    [down, x, 0, z, 0.76, 0.24, 1.57], [down + 0.35, x, 0, z, 0.92, 0.04, 1.57], [lasts + 9, x, 0, z, 0.92, 0.04, 1.57]
  ]);
  const foot = (q: 1 | -1): ((t: number) => number[]) => {
    // The right one goes over first: it is the one on the garages' side while the driver still looks ahead.
    const [seat, side] = [q > 0 ? 0.075 : -0.07, x - q * 0.12];
    const from = q > 0 ? over : over + 0.42;
    const jump = over + 1.02;
    return way([
      [0, 0.98, 0.2, q * 0.08], [off + 0.3, 0.98, 0.2, q * 0.08], [stands - 0.16, 0.1, SEAT, seat], [from, 0.1, SEAT, seat],
      [from + 0.2, -0.02, 0.84, q > 0 ? 0.24 : 0.12], [from + 0.38, side, p, 0.46], [jump, side, p, 0.46], [jump + 0.2, side, p * 0.75 + 0.03, 0.86], [down, side, 0, z + 0.02], [lasts + 9, side, 0, z + 0.02]
    ]);
  };
  const mates: Mate[] = [];
  const deeds = shuffled(DEEDS, roll);
  // Those who can touch the driver are the first three there.
  const spots: [number, number, number][] = [[x + 0.02, z + 0.43, -Math.PI / 2], [x + 0.6, z + 0.1, Math.PI], [x - 0.6, z + 0.14, 0], [x + 0.72, z + 0.82, -2.4], [x - 0.68, z + 0.88, -0.75], [x + 0.03, z + 1.22, -Math.PI / 2]];
  // Whoever has nobody to lift goes straight to where there is room.
  if (crowned) for (let n = 3; n < MATES; n++) spots[n] = [x + ASIDE[n][0], z + ASIDE[n][1], Math.atan2(-ASIDE[n][1], -ASIDE[n][0])];
  spots.forEach(([to, deep, a], n) => {
    const late = n < 3 ? n * 0.16 : 0.45 + (n - 3) * 0.2;
    const comes = held - 0.12 + late + 0.12 * roll();
    const from: [number, number] = [clamp(to * 1.9 + (roll() - 0.5) * 0.5, -2.2, 2.2) + (n === 5 ? 0.4 : 0), deep + 2.5 + 0.5 * roll()];
    const far = Math.hypot(from[0] - to, from[1] - deep);
    const near = n === 0 ? 'hug' : n < 3 ? (deeds.indexOf('thump') < deeds.indexOf('pat') === (n === 1) ? 'thump' : 'pat') : deeds.filter(q => q !== 'thump' && q !== 'pat')[n - 3];
    mates.push({ from, to: [to, deep], a, goes: comes - far / 2.6 - 0.25, comes, deed: near, seed: Math.floor(roll() * 1e4) });
  });
  const thumps: number[] = [];
  for (const m of mates) if (m.deed === 'thump' || m.deed === 'pat') for (let k = 0; k < 4; k++) {
    const at = m.comes + 0.22 + beatOf(m) * (k + 0.5);
    if (at < Math.min(lasts, raised - 0.5)) thumps.push(at);
  }
  thumps.sort((a, b) => a - b);
  const turns = roll() < 0.5 ? 1 : -1;
  return { place, crowned, lasts, stops, off, stands, over, down, held, raised, up: UP[Math.floor(roll() * UP.length)], turns, before: roll() < 0.5 ? 'garages' : 'people', far: roll() < 0.5, pod: p, mates, thumps, ways: { body, feet: [foot(-1), foot(1)] } };
}
/** Seconds from one thump to the next: nobody keeps the time of another. */
const beatOf = (m: Mate): number => 0.34 + 0.12 * lot(m.seed, 5);

// ---- the car --------------------------------------------------------------------

/** How far the car has still to go, how fast it is and how hard it brakes. */
export function rollsIn(p: Arrival, t: number): { togo: number; v: number; ax: number } {
  const long = (2 * BRAKES) / ROLLS;
  const left = p.stops - t;
  if (left <= 0) return { togo: 0, v: 0, ax: 0 };
  if (left < long) return { togo: (ROLLS * left * left) / (2 * long), v: (ROLLS * left) / long, ax: -ROLLS / long };
  return { togo: BRAKES + ROLLS * (left - long), v: ROLLS, ax: 0 };
}

/** The steering wheel, as it is drawn: where its hub is, how far it is tipped from where it sits and whether it is in the driver's hands. */
export function wheelAt(p: Arrival, t: number): { at: P3; tip: number } {
  // Pulled back along the column, and then up and over.
  const pull = smooth(p.stops + 0.32, p.stops + 0.55, t) * 0.09;
  const goes = smooth(p.stops + 0.5, p.off, t);
  const out: P3 = [HUB[0] - COLUMN[0] * pull, HUB[1] - COLUMN[1] * pull, 0];
  const at = mix(out, LAID, goes);
  at[1] += 0.13 * Math.sin(Math.PI * goes);
  return { at, tip: -0.8 * goes };
}
/** A place on its rim, `q` 1 for the one on the garages' side. */
function rim(p: Arrival, t: number, q: 1 | -1): P3 {
  const { at, tip } = wheelAt(p, t);
  // Its own up, square to the column, and as far round as a quarter to three.
  const lie = Math.PI / 2 - 0.4189 + tip;
  return [at[0] + Math.cos(lie) * 0.03, at[1] + Math.sin(lie) * 0.03, q * 0.132];
}

// ---- the driver -------------------------------------------------------------------

/** Where the driver's hips, back and feet are. */
export interface Stance { x: number; y: number; z: number; hip: number; lean: number; a: number; feet: [P3, P3] | null }
export function stanceOf(p: Arrival, t: number): Stance {
  const [x, y, z, hip, lean, a] = p.ways.body(t);
  if (p.crowned && t > p.raised - 0.75) {
    // Up on the shoulders of the two beside them, legs hanging down in front.
    const f = smooth(p.raised - 0.75, p.raised, t);
    const bob = 0.03 * f * Math.sin((t - p.raised) * 7.3);
    const at = 1.5 * f + bob;
    const lift = (q: 1 | -1): P3 => [x - q * 0.13, 1.03 * f + bob, z + 0.02 + 0.42 * f];
    return { x, y: at - 0.92 * f, z, hip, lean: lean + 0.05 * f, a, feet: [lift(-1), lift(1)] };
  }
  const feet = p.ways.feet.map(q => q(t) as P3) as [P3, P3];
  return { x, y, z, hip, lean, a, feet: t > p.down + 0.5 && !p.crowned ? null : feet };
}

/** The top of the edge of the cockpit, where hands push down. */
const EDGE: P3 = [0.02, 0.71, 0.235];
const HOOP: P3 = [-0.36, 0.93, 0.03];

export function driverAt(p: Arrival, t: number): Act {
  const s = stanceOf(p, t);
  const act: Act = { x: s.x, y: s.y, z: s.z, a: s.a, hip: s.hip, lean: s.lean, step: 0, run: 0, left: null, right: null, look: [6, 0.9, 1], over: 0.24, mood: { smile: 0.9 } };
  if (s.feet) act.feet = s.feet;
  if (t < p.off + 0.04) {
    [act.left, act.right] = [rim(p, t, -1), rim(p, t, 1)];
    act.grip = 1;
    act.look = t > p.stops + 0.3 ? [1.6, 0.4, 0] : [7, 0.8, 0.6];
    return act;
  }
  if (t < p.stands - 0.12) {
    [act.left, act.right] = [[EDGE[0], EDGE[1], -EDGE[2]], [...EDGE]];
    act.grip = 0.45;
    act.look = [4, 0.6 + 2 * smooth(p.off + 0.3, p.stands, t), 0.6];
    return act;
  }
  const u = t - p.stands;
  const top = s.y + s.hip;
  if (t < p.over) {
    const sway = 0.5 * p.turns * Math.sin(u * 1.5);
    act.a = sway;
    const at = (h: number, out: number, q: 1 | -1, fore = 0.1): P3 => [s.x + Math.cos(sway) * fore - Math.sin(sway) * out * q, top + h, s.z + Math.sin(sway) * fore + Math.cos(sway) * out * q];
    const pump = 0.06 * Math.sin(u * 11.5);
    act.mood = { smile: 1, open: 0.8 };
    act.grip = 1;
    act.look = [6 * Math.cos(sway * 1.4), 2.7, 6 * Math.sin(sway * 1.4)];
    if (p.place > 1 || p.up === 'one') {
      // One fist, and the other hand on the way down already or on the heart.
      act.right = at(1.03 + pump, 0.24, 1);
      act.left = at(0.42, 0.06, -1, 0.17);
      act.grip = [0.4, 1];
    } else if (p.up === 'wide') {
      [act.left, act.right] = [at(0.86 + pump * 0.4, 0.6, -1), at(0.86 + pump * 0.4, 0.6, 1)];
      act.grip = 0;
    } else if (p.up === 'punches') {
      const f = Math.sin(u * 8);
      [act.left, act.right] = [at(0.85 + 0.2 * Math.max(0, f), 0.24, -1, 0.16), at(0.85 + 0.2 * Math.max(0, -f), 0.24, 1, 0.16)];
    } else if (p.up === 'sky') {
      [act.left, act.right] = [at(1.06, 0.2, -1, 0.02), at(1.06, 0.2, 1, 0.02)];
      act.look = [2.4, 5, 0.4];
      act.grip = 0.2;
    } else [act.left, act.right] = [at(1.02 + pump, 0.3, -1), at(1.02 - pump, 0.3, 1)];
    return act;
  }
  if (t < p.down - 0.3) {
    act.look = t < p.over + 0.8 ? [0.1, 0.2, 1.2] : [s.x, 1.5, 3.4];
    // A hand on the hoop behind the head, and the other out for balance.
    act.left = t < p.over + 0.6 ? [HOOP[0], HOOP[1], HOOP[2]] : null;
    act.right = [s.x - 0.1, top + 0.16, s.z + 0.5];
    act.grip = 0.4;
    return act;
  }
  if (t < p.held - 0.2 && p.place === 1) {
    [act.left, act.right] = [[s.x + 0.34, s.y + 1.35, s.z + 0.34], [s.x - 0.34, s.y + 1.35, s.z + 0.34]];
    act.look = [p.mates[0].to[0], 1.6, p.mates[0].to[1] + 1];
    act.grip = 0.2;
    return act;
  }
  if (t > p.raised - 0.8) {
    const v = t - p.raised;
    const f = Math.sin(v * 6.5);
    act.left = [s.x + 0.32, top + 0.95 + 0.07 * f, s.z + 0.12];
    act.right = [s.x - 0.32, top + 0.95 - 0.07 * f, s.z + 0.12];
    act.grip = 1;
    act.mood = { smile: 1, open: 0.9 };
    act.look = [0.6, 2.4, 6];
    return act;
  }
  act.over = 0.4;
  // Arms round whoever came first, one above the other, and a hand that claps the back.
  const m = p.mates[0];
  const pats = 0.05 * Math.max(0, Math.sin(t * 13));
  if (p.place === 1) {
    act.left = [m.to[0] + 0.13, 1.42, m.to[1] + 0.15 + pats];
    act.right = [m.to[0] - 0.13, 1.22, m.to[1] + 0.15];
    act.lean = 0.1;
    act.z += 0.02;
    act.look = [m.to[0] + 0.7, 1.55, m.to[1] + 0.35];
    act.grip = 0.15;
  } else {
    // The hand of whoever was there before, and the other on that arm.
    const shake = 0.03 * Math.sin((t - p.held) * 15) * smooth(p.held, p.held + 0.15, t);
    act.right = between([s.x - 0.1, top + 0.16, s.z + 0.5], [m.to[0] - 0.02, 1.14 + shake, (s.z + m.to[1]) / 2], smooth(p.down - 0.3, p.down, t));
    act.left = [m.to[0] + 0.12, 1.3, m.to[1] - 0.12];
    act.grip = [0.4, 0.75];
    act.look = [m.to[0], 1.62, m.to[1]];
  }
  return act;
}

// ---- those who come running ----------------------------------------------------------

/** From one place to another: a target that jumps by less than a hand's breadth or two is taken for one that has moved, and the hand jumps with it. */
const between = (a: P3 | null | undefined, b: P3 | null, f: number): P3 | null => (a && b && f < 1 ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] : b);
export function mateAt(p: Arrival, n: number, t: number): Act {
  const act = does(p, n, t);
  const { comes } = p.mates[n];
  // Out of the arms they ran in with, into what they do there.
  const f = smooth(comes - 0.15, comes + 0.2, t);
  if (f <= 0 || f >= 1) return act;
  const [c, s] = [Math.cos(act.a), Math.sin(act.a)];
  const out = (up: number, side: number): P3 => [act.x + c * 0.42 - s * side, act.y + up, act.z + s * 0.42 + c * side];
  [act.left, act.right] = [between(out(1.4, -0.24), act.left, f), between(out(1.34, 0.24), act.right, f)];
  return act;
}
function does(p: Arrival, n: number, t: number): Act {
  const m = p.mates[n];
  const f = smooth(m.goes, m.comes, t);
  const [x, z] = [m.from[0] + (m.to[0] - m.from[0]) * f, m.from[1] + (m.to[1] - m.from[1]) * f];
  const fast = (Math.hypot(m.from[0] - m.to[0], m.from[1] - m.to[1]) * 6 * clamp((t - m.goes) / (m.comes - m.goes), 0, 1) * (1 - clamp((t - m.goes) / (m.comes - m.goes), 0, 1))) / (m.comes - m.goes);
  const eager = Math.atan2(DOWN.z - 0.5 - z, DOWN.x - x);
  const own = t * (5 + 2.5 * lot(m.seed, 1)) + m.seed;
  const act: Act = { x, y: 0, z, a: turned(eager, m.a, smooth(m.comes - 0.35, m.comes, t)), hip: 0.92, lean: 0.05 + 0.06 * Math.min(1, fast / 3), step: 0, run: clamp(fast / 4.8, 0, 1), left: null, right: null, look: [DOWN.x * f, 1.5, DOWN.z * f], mood: { smile: 1, open: 0.6 + 0.4 * Math.sin(own * 0.4) } };
  const [c, s] = [Math.cos(act.a), Math.sin(act.a)];
  /** From where he stands: ahead, up, and to his right. */
  const by = (ahead: number, up: number, side: number): P3 => [x + c * ahead - s * side, act.y + up, z + s * ahead + c * side];
  const hop = (from: number, until = Infinity): void => {
    // A real one: down, off the ground and down again, begun on the ground and never cut short in the air.
    const v = (t - from) * (1.7 + 0.8 * lot(m.seed, 1));
    if (v < 0 || Math.floor(v) + 1 > (until - from) * (1.7 + 0.8 * lot(m.seed, 1))) return;
    const u = v % 1;
    act.hip = 0.92 - 0.1 * (1 - smooth(0, 0.16, u)) - 0.1 * smooth(0.84, 1, u);
    act.y = 0.17 * Math.max(0, 1 - ((u - 0.5) / 0.3) ** 2);
  };
  const applauds = (): void => {
    const gap = claps(t, m.seed);
    [act.left, act.right] = [by(0.36, 1.27 + CUPPED, -gap), by(0.36, 1.27, gap)];
  };
  const fists = (h = 1.95): void => void ([act.left, act.right] = [by(0.12, h + 0.08 * Math.sin(own), -0.27), by(0.12, h - 0.08 * Math.sin(own + 0.5), 0.27)]);
  if (t < m.goes) {
    // Before that they watch the car come and the driver get up, and it is all over them already.
    const roused = t > p.stands - 0.2;
    if (n % 3 === 0) fists(roused ? 1.98 : 1.85);
    else if (n % 3 === 1) applauds();
    else if (roused) act.right = by(0.14, 1.95 + 0.09 * Math.sin(own * 1.4), 0.22);
    if (roused && n % 2) hop(p.stands - 0.2, m.goes);
    return act;
  }
  if (t < m.comes - 0.15) {
    // Arms out ahead of them by the time they are there.
    if (t > m.comes - 0.5) [act.left, act.right] = [by(0.42, 1.4, -0.24), by(0.42, 1.34, 0.24)];
    return act;
  }
  const u = t - m.comes;
  const aloft = p.crowned && t > p.raised - 1.05;
  const driver = stanceOf(p, t);
  if (aloft && (n === 1 || n === 2)) {
    // Under one leg each, facing the way the driver does, with a hand on the shin.
    const g = smooth(p.raised - 1.05, p.raised - 0.7, t);
    const q = n === 1 ? 1 : -1;
    act.x += (DOWN.x + q * 0.27 - act.x) * g;
    act.z += (DOWN.z - 0.02 - act.z) * g;
    act.a = turned(m.a, Math.PI / 2, g);
    act.hip = 0.92 - 0.26 * smooth(p.raised - 1.05, p.raised - 0.72, t) * (1 - smooth(p.raised - 0.62, p.raised, t));
    const shin: P3 = [DOWN.x + q * 0.13, driver.feet ? driver.feet[0][1] + 0.18 : 1.2, DOWN.z + 0.34];
    act[q > 0 ? 'right' : 'left'] = shin;
    act[q > 0 ? 'left' : 'right'] = t > p.raised ? [act.x + q * 0.24, 1.96 + 0.06 * Math.sin(own), act.z + 0.1] : [DOWN.x + q * 0.2, 1.1, DOWN.z + 0.2];
    act.look = [act.x + q, 1.7, 5];
    act.grip = 0.8;
    return act;
  }
  if (aloft) {
    // The rest give them room, to either side, or nobody would see who is up there; and jump.
    const g = smooth(p.raised - 1.1, p.raised - 0.4, t);
    const [ax, az] = ASIDE[n];
    act.x += (DOWN.x + ax - act.x) * g;
    act.z += (DOWN.z + az - act.z) * g;
    act.a = turned(act.a, Math.atan2(-az, -ax), g);
    act.run = 0.9 * g * (1 - g);
    act.look = [DOWN.x, 2.2, DOWN.z];
    const h = 1.95;
    [act.left, act.right] = [-0.27, 0.27].map(q => [act.x + Math.cos(act.a) * 0.12 - Math.sin(act.a) * q, h + 0.09 * Math.sin(own + q), act.z + Math.sin(act.a) * 0.12 + Math.cos(act.a) * q] as P3);
    if (g === 1) hop(p.raised - 0.4);
    return act;
  }
  const head = driver.y + driver.hip + 0.88;
  switch (m.deed) {
    case 'hug': {
      if (p.place > 1) {
        const shake = 0.03 * Math.sin((t - p.held) * 15) * smooth(p.held, p.held + 0.15, t);
        act.right = [x - 0.0, 1.13 + shake, (z + DOWN.z) / 2];
        act.left = [DOWN.x + 0.2, 1.36, DOWN.z + 0.05];
        act.grip = [0.3, 0.75];
        act.look = [DOWN.x, 1.7, DOWN.z];
        break;
      }
      const pats = 0.06 * Math.max(0, Math.sin(t * 11 + 2));
      act.left = [DOWN.x - 0.14, 1.2, DOWN.z - 0.16];
      act.right = [DOWN.x + 0.14, 1.4, DOWN.z - 0.16 - pats];
      act.lean = 0.1;
      act.look = [DOWN.x - 0.6, 1.6, DOWN.z - 0.4];
      act.grip = 0.15;
      break;
    }
    case 'thump':
    case 'pat': {
      // A flat hand down on the helmet, or on the shoulder, time after time and never twice at the same place.
      const v = (u - 0.22) / beatOf(m);
      const lifted = v < 0 ? 1 : Math.abs(Math.cos(Math.PI * v));
      const top: P3 = m.deed === 'thump' ? [DOWN.x + Math.sign(x - DOWN.x) * 0.07, head + 0.055, DOWN.z + 0.01] : [DOWN.x + Math.sign(x - DOWN.x) * 0.2, 1.52, DOWN.z - 0.05];
      const hand: P3 = [top[0] + Math.sign(x - DOWN.x) * 0.1 * lifted, top[1] + 0.2 * lifted, top[2]];
      const other: P3 = [DOWN.x + Math.sign(x - DOWN.x) * 0.17, 1.2, DOWN.z - 0.09];
      const right = c * (DOWN.z - z) - s * (DOWN.x - x) > 0;
      [act.left, act.right] = right ? [other, hand] : [hand, other];
      act.grip = 0.1;
      act.look = [DOWN.x, 1.7, DOWN.z];
      break;
    }
    case 'jump':
      fists();
      hop(m.comes, p.raised - 1.05);
      break;
    case 'clap':
      applauds();
      break;
    case 'fist':
      act.right = by(0.14, 1.96 + 0.1 * Math.sin(own * 1.5), 0.2);
      break;
    default: // hands round his mouth
      [act.left, act.right] = [by(0.17, 1.58, -0.075), by(0.17, 1.58, 0.075)];
      act.mood = { smile: 0.5, open: 1 };
  }
  return act;
}

/** The marshal at the board: beckons the car in with both hands, holds it there, and is out of its way before it is anywhere near. */
export function marshalAt(p: Arrival, t: number): Act {
  const back = smooth(p.stops - 0.5, p.stops + 0.4, t);
  // On the side of the wall, or by the boards where there is a car in front.
  const s0 = p.place === 1 ? -1 : 1;
  const act: Act = { x: 3.5 + 0.2 * back, y: 0, z: s0 * (1.7 + 0.5 * back), a: Math.PI + 0.4 * s0, hip: 0.92, lean: 0.03, step: 0, run: 0.16 * 4 * back * (1 - back), left: null, right: null, look: [0, 0.7, 0], mood: { smile: 0.5 } };
  const [c, s] = [Math.cos(act.a), Math.sin(act.a)];
  const by = (ahead: number, up: number, side: number): P3 => [act.x + c * ahead - s * side, up, act.z + s * ahead + c * side];
  if (t < p.stops - 0.35) {
    const f = Math.sin(t * 7.5);
    [act.left, act.right] = [by(0.3 - 0.1 * f, 1.52 + 0.14 * f, -0.26), by(0.3 - 0.1 * f, 1.52 + 0.14 * f, 0.26)];
    act.grip = 0.1;
  } else if (t < p.stops + 0.4) {
    [act.left, act.right] = [by(0.46, 1.42, -0.2), by(0.46, 1.42, 0.2)];
    act.grip = 0;
  } else if (t > p.stands - 0.1) {
    const gap = claps(t, 9);
    [act.left, act.right] = [by(0.36, 1.27 + CUPPED, -gap), by(0.36, 1.27, gap)];
    act.look = [0, 1.8, 0.5];
  }
  return act;
}

// ---- the pictures and the sounds ------------------------------------------------------

export interface Shot { from: number; eye: P3; eye2: P3; at: P3; at2: P3; /** Half of how much of the car's length has to be in it, metres, and half its height. */ wide: number; tall: number }
/** The pictures it is told in, each a slow move from one place to another. */
export function shotsOf(p: Arrival): Shot[] {
  const [x, z] = [DOWN.x, DOWN.z];
  const win = p.place === 1;
  const list: Shot[] = [
    // Whoever was in front stands where this would be seen from, so it is seen past them, and their own board with it.
    win ? { from: 0, eye: [7.7, 1.15, -0.9], eye2: [7.1, 1.05, -0.75], at: [0.8, 0.8, 0], at2: [0.8, 0.78, 0], wide: 2.5, tall: 1 }
      : { from: 0, eye: [6.2, 1.25, -2.5], eye2: [5.95, 1.2, -2.4], at: [0.9, 0.84, 0.4], at2: [0.95, 0.8, 0.4], wide: 2.3, tall: 1 },
    { from: p.stops + 0.1, eye: [2.05, 1.3, 1.35], eye2: [2.0, 1.28, 1.55], at: [0.12, 0.66, 0], at2: [0.05, 0.92, 0], wide: 0.66, tall: 0.45 },
    p.before === 'garages' ? { from: p.stands - 0.42, eye: [3.7, 0.55, -1.25], eye2: [3.35, 0.62, -1.75], at: [0, 1.32, 0.1], at2: [0, 1.4, 0.15], wide: 1.2, tall: 1.12 }
      : { from: p.stands - 0.42, eye: [1.6, 0.7, 3.1], eye2: [1.2, 0.75, 3.2], at: [0, 1.32, -0.1], at2: [0, 1.42, -0.05], wide: 1.2, tall: 1.12 },
    { from: p.over + 0.1, eye: [3.6, 1.4, -0.3], eye2: [3.1, 1.45, -0.5], at: [x + 0.1, 1.2, 0.7], at2: [x + 0.1, 1.05, z + 0.1], wide: 1.2, tall: 1.26 },
    // Across the car, where the faces are of all who come running; past its nose, or over its tail.
    p.far ? { from: p.held - 0.3, eye: [-2.0, 1.85, -1.5], eye2: [-1.8, 1.75, -1.5], at: [x, 1.3, z + 0.2], at2: [x, 1.42, z + 0.15], wide: 1.05, tall: 0.78 }
      : { from: p.held - 0.3, eye: [2.0, 1.6, -1.3], eye2: [1.75, 1.55, -1.25], at: [x + 0.05, 1.3, z + 0.25], at2: [x + 0.05, 1.42, z + 0.2], wide: 1.05, tall: 0.78 }
  ];
  if (p.crowned) list.push({ from: p.raised - 0.65, eye: [x + 0.7, 0.8, z + 4.6], eye2: [x + 0.1, 0.85, z + 4.3], at: [x, 1.5, z], at2: [x, 1.6, z], wide: 1.6, tall: 1.3 });
  return list;
}

/** Where one stands for it at `t`, in the car's own metres, and with what lens: as much of it in the picture however the screen is held. */
export function viewAt(p: Arrival, shots: readonly Shot[], t: number, aspect: number): { shot: number; eye: P3; at: P3; fov: number } {
  let shot = 0;
  while (shot < shots.length - 1 && t >= shots[shot + 1].from) shot++;
  const it = shots[shot];
  const f = clamp((t - it.from) / ((shots[shot + 1]?.from ?? p.lasts) - it.from), 0, 1.3);
  const slow = f * (1.6 - 0.6 * f);
  const [eye, at] = [between(it.eye, it.eye2, slow)!, between(it.at, it.at2, slow)!];
  const far = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
  return { shot, eye, at, fov: clamp((Math.max(Math.atan(it.tall / far), Math.atan(it.wide / far / Math.min(aspect, 1.78))) * 360) / Math.PI, 16, 62) };
}

/** The engine as it comes to the board: hardly more than ticking over, opened up twice, and cut. Revs, throttle and how loud, or nothing once it is still. */
export function engineAt(p: Arrival, t: number): { rpm: number; gas: number; gain: number } | null {
  if (t >= p.stops + 0.32) return null;
  const blip = (at: number): number => (t < at ? 0 : t < at + 0.12 ? (t - at) / 0.12 : Math.exp(-(t - at - 0.12) / 0.16));
  const [one, two] = [p.stops - 0.62, p.stops - 0.24];
  const runs = 1 - smooth(p.stops, p.stops + 0.3, t);
  return { rpm: 1500 + (2600 + 5200 * blip(one) + 7000 * blip(two)) * runs, gas: (t > one && t < one + 0.12) || (t > two && t < two + 0.12) ? 1 : 0, gain: runs * 0.9 };
}
export type Noise = 'cut' | 'tick' | 'click' | 'clunk' | 'boot' | 'land' | 'slap' | 'roar' | 'cheer';
/** What is to be heard, and when: every one of them is something that is seen. */
export function noisesOf(p: Arrival): { at: number; what: Noise }[] {
  return [
    { at: p.stops, what: 'cut' as const }, { at: p.stops + 0.34, what: 'click' as const }, { at: p.off, what: 'clunk' as const },
    { at: p.stands - 0.05, what: 'roar' as const }, { at: p.over + 0.38, what: 'boot' as const }, { at: p.over + 0.8, what: 'boot' as const }, { at: p.down, what: 'land' as const },
    ...[0.45, 0.8, 1.3].map(q => ({ at: p.stops + q, what: 'tick' as const })).filter(q => q.at < p.stands - 0.1),
    ...p.thumps.map(at => ({ at, what: 'slap' as const })), ...(p.crowned ? [{ at: p.raised, what: 'cheer' as const }] : [])
  ].sort((a, b) => a.at - b.at);
}
/** How stirred the people in the stands are by it, from 0 to 1: hardly a sound while the engine dies, and all of it when the driver is up. */
export const stirsAt = (p: Arrival, t: number): number => (t < p.stops ? 0.35 : 0.15 + 0.85 * smooth(p.stands - 0.25, p.stands + 0.1, t) - 0.25 * smooth(p.over + 0.5, p.down, t) * (p.place === 1 ? 1 : 1.6) + (p.crowned ? 0.25 * smooth(p.raised - 0.3, p.raised, t) : 0));
