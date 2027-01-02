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
  /** Palms down on whatever they are on. */
  flat?: boolean;
  cock?: number;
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
/** Getting over the side, in seconds from when the first foot leaves the seat: it is on the side pod, the other is beside it, the first sets off down, has the ground, and the other has joined it. */
const CLIMB = { first: 0.54, second: 1.08, off: 1.14, steps: 1.5, down: 1.9 } as const;
/** How many of the crew run in. */
export const MATES = 6;

/** How the arms go up, once the driver stands on the seat: few ways, all with the elbows bent and no two arms alike, or it is a pair of drainpipes. */
const UP = ['fists', 'one', 'wide'] as const;
/** What those who come running do when they are there; the first of them has his arms round the driver. */
const DEEDS = ['thump', 'pat', 'jump', 'clap', 'fist'] as const;
type Deed = (typeof DEEDS)[number] | 'hug';

export interface Mate { from: [number, number]; to: [number, number]; a: number; goes: number; comes: number; deed: Deed; seed: number }
export interface Arrival {
  place: Place;
  /** Seconds until the picture goes on to the podium. */
  lasts: number;
  /** When the car stands, the wheel is off, the driver is up, he has done being glad and reaches for the car, the first foot leaves the seat, both feet are on the ground, and somebody's arms are round them. */
  stops: number; off: number; stands: number; goes: number; over: number; down: number; held: number;
  up: (typeof UP)[number];
  /** Which way the driver turns first with the arms up. */
  turns: 1 | -1;
  /** From which side the driver is seen standing there: before the garages, or before the people across the road; and whether the rest is seen from the other end. */
  before: 'garages' | 'people';
  far: boolean;
  pod: number;
  /** What the hand takes hold of behind his head. */
  hoop: P3;
  mates: Mate[];
  /** When a hand comes down on the helmet or on a back. */
  thumps: number[];
  ways: { body: (t: number) => number[]; feet: [(t: number) => number[], (t: number) => number[]] };
}

/** Where the last picture is taken from: where it begins and where it ends. Whoever has got out turns to face it. */
const LAST: Record<'far' | 'near', [P3, P3]> = { far: [[-2.0, 1.85, -1.5], [-1.8, 1.75, -1.5]], near: [[2.0, 1.6, -1.3], [1.75, 1.55, -1.25]] };
const facing = (far: boolean): number => {
  const [, [x, , z]] = LAST[far ? 'far' : 'near'];
  return Math.atan2(z - DOWN.z, x - DOWN.x);
};
/** A place on the driver's back as he faces the camera: `q` 1 for his right shoulder, -1 for his left, so far behind the middle of him. */
const behind = (far: boolean, q: number, back: number, y: number): P3 => {
  const f = facing(far);
  return [DOWN.x - Math.sin(f) * q - Math.cos(f) * back, y, DOWN.z + Math.cos(f) * q - Math.sin(f) * back];
};

export function createArrival(seed: number, place: Place, car = 0): Arrival {
  const roll = dice(seed + 77);
  const win = place === 1;
  const stops = win ? 1.1 : 1.05;
  const off = stops + 0.75;
  // Nobody gets out of anything that tight in a hurry: up on his hands, one gesture, and out a limb at a time.
  const stands = off + (win ? 1.2 : 1.05);
  const goes = stands + (win ? 1.05 + 0.25 * roll() : 0.9);
  const over = goes + (win ? 0.6 : 0.55);
  const down = over + CLIMB.down;
  const held = down + (win ? 0.3 : 0.25);
  const lasts = held + (win ? 1.15 : 0.85);
  const { x, z } = DOWN;
  const p = PODS[car];
  // Hips and the floor they are counted from: down in the seat, up on it, over to the side pod and off that on to the ground.
  const body = way([
    [0, 0.25, SEAT, 0, -0.05, -0.52, 0], [off + 0.12, 0.25, SEAT, 0, -0.05, -0.5, 0],
    // Weight forward over his hands first, and then up.
    [off + 0.6, 0.2, SEAT, 0, 0.34, 0.16, 0], [stands, 0.04, SEAT, 0, 0.92, 0.0, 0], [goes, 0.04, SEAT, 0, 0.91, 0.02, 0],
    // Down until his hands find the car, and half turned to it, so that the hoop is beside him and not behind his back.
    [over, 0.0, SEAT, 0.04, 0.74, 0.55, -0.5], [over + 0.3, -0.04, SEAT, 0.09, 0.82, 0.4, -0.55], [over + CLIMB.first, -0.12, SEAT + 0.12, 0.24, 0.7, 0.42, -0.6],
    [over + CLIMB.second, x + 0.02, p, 0.5, 0.72, 0.28, -0.6], [over + CLIMB.off, x + 0.02, p, 0.52, 0.68, 0.26, -0.6],
    // Let down on one leg until the other has the ground, and then over on to that.
    [over + CLIMB.steps, x, 0, 0.9, 0.84, 0.26, -0.6], [down, x, 0, z, 0.76, 0.25, -0.6], [down + 0.35, x, 0, z, 0.92, 0.04, -0.6], [lasts + 9, x, 0, z, 0.92, 0.04, -0.6]
  ]);
  const foot = (q: 1 | -1): ((t: number) => number[]) => {
    // The right one goes over first: it is the one on the garages' side while the driver still looks ahead.
    const [seat, side] = [q > 0 ? 0.075 : -0.07, x - q * 0.12];
    const from = over + (q > 0 ? 0 : CLIMB.first + 0.02);
    const jump = over + (q > 0 ? CLIMB.off : CLIMB.steps + 0.04);
    const lands = over + (q > 0 ? CLIMB.steps : CLIMB.down);
    return way([
      [0, 0.98, 0.2, q * 0.08], [off + 0.35, 0.98, 0.2, q * 0.08], [stands - 0.2, 0.1, SEAT, seat], [from, 0.1, SEAT, seat],
      // Up first and then across, or the shin goes through the side of the cockpit.
      [from + 0.2, 0.06, 0.76, seat * 0.5 + 0.08], [from + 0.36, -0.1, 0.78, 0.3], [from + 0.52, side, p, 0.5],
      [jump, side, p, 0.5], [jump + 0.17, side, p * 0.85 + 0.08, 0.86], [lands, side, 0, z + 0.02], [lasts + 9, side, 0, z + 0.02]
    ]);
  };
  const far = roll() < 0.5;
  const mates: Mate[] = [];
  const deeds = shuffled(DEEDS, roll);
  // Those who can touch the driver are the first three there.
  // Whoever is first is right behind, the next two off either shoulder and no nearer the camera than he is, or his one fist goes up inside them.
  const beside = (q: number, back: number, a?: number): [number, number, number] => {
    const [bx, , bz] = behind(far, q, back, 0);
    return [bx, bz, a ?? Math.atan2(z - bz, x - bx)];
  };
  const spots: [number, number, number][] = [beside(0, 0.48, facing(far)), beside(0.56, 0.34), beside(-0.56, 0.34), [x + 0.72, z + 0.82, -2.4], [x - 0.68, z + 0.88, -0.75], [x + 0.03, z + 1.22, -Math.PI / 2]];
  spots.forEach(([to, deep, a], n) => {
    const late = n < 3 ? n * 0.16 : 0.45 + (n - 3) * 0.2;
    const comes = held - 0.12 + late + 0.12 * roll();
    const from: [number, number] = [clamp(to * 1.9 + (roll() - 0.5) * 0.5, -2.2, 2.2) + (n === 5 ? 0.4 : 0), deep + 2.5 + 0.5 * roll()];
    const run = Math.hypot(from[0] - to, from[1] - deep);
    const near = n === 0 ? 'hug' : n < 3 ? (deeds.indexOf('thump') < deeds.indexOf('pat') === (n === 1) ? 'thump' : 'pat') : deeds.filter(q => q !== 'thump' && q !== 'pat')[n - 3];
    mates.push({ from, to: [to, deep], a, goes: comes - run / 2.6 - 0.25, comes, deed: near, seed: Math.floor(roll() * 1e4) });
  });
  const thumps: number[] = [];
  for (const m of mates) if (m.deed === 'thump' || m.deed === 'pat') for (let k = 0; k < 4; k++) {
    const at = m.comes + 0.22 + beatOf(m) * (k + 0.5);
    if (at < lasts) thumps.push(at);
  }
  thumps.sort((a, b) => a - b);
  const turns = roll() < 0.5 ? 1 : -1;
  return { place, lasts, stops, off, stands, goes, over, down, held, up: UP[Math.floor(roll() * UP.length)], turns, before: roll() < 0.5 ? 'garages' : 'people', far, pod: p, hoop: HOOPS[car], mates, thumps, ways: { body, feet: [foot(-1), foot(1)] } };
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
  const feet = p.ways.feet.map(q => q(t) as P3) as [P3, P3];
  return { x, y, z, hip, lean, a, feet: t > p.down + 0.1 ? null : feet };
}

/** What the hands go by: the padded edge of the cockpit on the garages' side, and the lip of the air box over the roll hoop. */
const RIM: P3 = [0.1, 0.635, 0.228];
const HOOP: P3 = [-0.36, 0.935, -0.06];
/** The front of the same edge, for the other hand as he bends to it. */
const SILL: P3 = [0.28, 0.65, 0.225];
/** And on each team's car, in the order of `TEAM_IDS`, or the glove rests on air: one air box starts further back, and another is two ears with nothing between them. */
export const HOOPS: readonly P3[] = [HOOP, HOOP, HOOP, [-0.4, 0.93, -0.06], [-0.4, 0.85, -0.16], HOOP, HOOP, HOOP];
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
  /** When the hands have done pushing him up out of the seat. */
  const up = p.stands - 0.35;
  const sides: [P3, P3] = [[RIM[0], RIM[1], -RIM[2]], [...RIM]];
  if (t < up) {
    [act.left, act.right] = sides;
    act.grip = 0.4;
    act.flat = true;
    act.look = [4, 0.6 + 2 * smooth(p.off + 0.3, p.stands, t), 0.6];
    return act;
  }
  if (t < p.down) {
    // One side of the pit and then the other, done with before he has to mind his feet: a fist held up to one spot is a shop dummy.
    const turn = 0.3 * smooth(up + 0.1, up + 0.55, t) - 0.6 * smooth(up + 0.7, p.goes - 0.1, t);
    act.a = s.a + p.turns * turn * (1 - smooth(p.goes - 0.15, p.goes + 0.3, t));
    // One gesture, reached once, held and left once. What keeps it alive is the rest of him: the knees give as the arm gets there, he breathes and he takes it round.
    const held = smooth(up + 0.5, up + 0.9, t) * (1 - smooth(p.goes - 0.2, p.goes, t));
    const give = 0.06 * Math.sin(Math.PI * clamp((t - up - 0.3) / 0.65, 0, 1));
    act.hip -= give + 0.018 * held * Math.sin((t - up) * 3.4);
    act.lean -= 0.03 * held * (1 + Math.sin((t - up) * 3.4 - 1));
    const top = s.y + act.hip;
    const [c, sn] = [Math.cos(act.a), Math.sin(act.a)];
    /** From where he is: so far over his hips, out to the side `q` and ahead. */
    const at = (h: number, out: number, q: 1 | -1, fore: number): P3 => [s.x + c * fore - sn * out * q, top + h, s.z + sn * fore + c * out * q];
    /** From one thing to another, round in front of the ribs and never through them. */
    const swing = (from: P3, to: P3, f: number): P3 => {
      const q = mix(from, to, f);
      const by = 0.14 * Math.sin(Math.PI * f);
      return [q[0] + c * by, q[1], q[2] + sn * by];
    };
    const kind = p.place > 1 ? 'one' : p.up;
    const high = kind === 'wide' ? at(0.74, 0.5, 1, 0.14) : at(0.85, 0.33, 1, 0.14);
    // Well below the first, or simply hanging: two fists level with the helmet are a pair of goalposts, and a second one that comes and goes is semaphore.
    const other = kind === 'fists' ? at(0.4, 0.42, -1, 0.2) : at(0.03, 0.29, -1, 0.1);
    const rises = smooth(up, up + 0.55, t);
    const leaves = smooth(p.goes, p.goes + 0.5, t);
    // Down to the car, and once the leg under it is on its way, off it and held near for balance.
    const lifts = smooth(p.over, p.over + 0.4, t);
    const right = swing(swing(sides[1], high, rises), SILL, leaves);
    act.right = lifts ? swing(right, at(0.0, 0.31, 1, 0.14), lifts) : right;
    // The other has the hoop until he steps down.
    const lets = smooth(p.over + CLIMB.off, p.over + CLIMB.steps, t);
    const left = swing(swing(sides[0], other, smooth(up + 0.1, up + 0.65, t)), p.hoop, leaves);
    act.left = lets ? swing(left, at(0.02, 0.31, -1, 0.1), lets) : left;
    act.grip = [leaves ? 0.7 : 1, lifts ? 0.7 : 1 - 0.35 * leaves];
    act.mood = { smile: 1, open: 0.8 * (1 - leaves) + 0.2 };
    act.look = t < p.goes ? [6 * Math.cos(act.a * 1.4), 2.7, 6 * Math.sin(act.a * 1.4)] : t < p.over + CLIMB.off ? [0.1, 0.2, 1.2] : [s.x, 0.3, 2.6];
    return act;
  }
  // Down: round to face whoever is filming it, and one fist, deliberately. The rest of him is left alone.
  const round = smooth(p.down + 0.05, p.down + 0.55, t);
  act.a = turned(s.a, facing(p.far), round);
  act.over = 0.4;
  const [, [ex, , ez]] = LAST[p.far ? 'far' : 'near'];
  // A nod to it, once the fist is up, and the head laid over towards that fist.
  const nods = smooth(p.down + 0.85, p.down + 1.0, t) * (1 - smooth(p.down + 1.05, p.down + 1.25, t));
  act.look = [ex, 1.65 - 1.6 * nods, ez];
  act.cock = 0.17 * smooth(p.down + 0.55, p.down + 0.95, t);
  const [c, sn] = [Math.cos(act.a), Math.sin(act.a)];
  // Right up for a win, and about as high as the helmet for less: any lower and it is lost among shoulders.
  // Landed and stood up first, and the fist after.
  const top = s.y + s.hip;
  act.right = t < p.down + 0.1 ? [s.x + c * 0.08 - sn * 0.31, top + 0.0, s.z + sn * 0.08 + c * 0.31] : [s.x + c * 0.18 - sn * 0.4, top + (p.place === 1 ? 0.98 : 0.8) + 0.07 * nods, s.z + sn * 0.18 + c * 0.4];
  act.grip = [0.6, 1];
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
  /** Both up, one of them high and the other out in front: nobody holds the two alike. */
  const fists = (h = 1.9): void => void ([act.left, act.right] = [by(0.3, h - 0.26 - 0.07 * Math.sin(own + 0.5), -0.28), by(0.14, h + 0.06 * Math.sin(own), 0.3)]);
  if (t < m.goes) {
    // Before that they watch the car come and the driver get up, and it is all over them already.
    const roused = t > p.stands - 0.2;
    if (n % 3 === 0) fists(roused ? 1.92 : 1.8);
    else if (n % 3 === 1) applauds();
    else if (roused) act.right = by(0.14, 1.88 + 0.09 * Math.sin(own * 1.4), 0.26);
    if (roused && n % 2) hop(p.stands - 0.2, m.goes);
    return act;
  }
  if (t < m.comes - 0.15) {
    // Arms out ahead of them by the time they are there.
    if (t > m.comes - 0.5) [act.left, act.right] = [by(0.42, 1.4, -0.24), by(0.42, 1.34, 0.24)];
    return act;
  }
  const u = t - m.comes;
  const driver = stanceOf(p, t);
  const head = driver.y + driver.hip + 0.88;
  switch (m.deed) {
    case 'hug': {
      // From behind, a hand on each shoulder, and one of them pats. Whoever was there before him, and did better, has one hand on him and no more.
      const pats = p.place > 1 ? 0 : 0.06 * Math.max(0, Math.sin(t * 11 + 2));
      act.right = behind(p.far, 0.2, 0.08, 1.48 + pats);
      if (p.place === 1) act.left = behind(p.far, -0.2, 0.08, 1.46);
      act.lean = 0.1;
      act.look = [DOWN.x, 1.7, DOWN.z];
      act.grip = 0.25;
      break;
    }
    case 'thump':
    case 'pat': {
      // A flat hand down on the helmet, or on the shoulder, time after time and never twice at the same place.
      const v = (u - 0.22) / beatOf(m);
      const lifted = v < 0 ? 1 : Math.abs(Math.cos(Math.PI * v));
      const [tx, , tz] = behind(p.far, 0, 1, 0);
      // Which of the driver's sides he is on.
      const his = (x - DOWN.x) * -(tz - DOWN.z) + (z - DOWN.z) * (tx - DOWN.x) > 0 ? -1 : 1;
      const side = Math.sign(x - DOWN.x);
      // On the helmet, on the side of it that is nearest to him.
      const reach = 0.24 / Math.hypot(x - DOWN.x, z - DOWN.z);
      const top: P3 = m.deed === 'thump' ? [DOWN.x + (x - DOWN.x) * reach, head - 0.06, DOWN.z + (z - DOWN.z) * reach] : behind(p.far, his * 0.2, 0.04, 1.52);
      // Lifted no further than an elbow will do by itself, or it is a drainpipe coming down.
      const hand: P3 = [top[0] + side * 0.04 * lifted, top[1] + 0.09 * lifted, top[2]];
      const other = behind(p.far, his * 0.17, 0.14, 1.2);
      const right = c * (DOWN.z - z) - s * (DOWN.x - x) > 0;
      [act.left, act.right] = right ? [other, hand] : [hand, other];
      act.grip = 0.1;
      act.look = [DOWN.x, 1.7, DOWN.z];
      break;
    }
    case 'jump':
      fists();
      hop(m.comes);
      break;
    case 'clap':
      applauds();
      break;
    default:
      act.right = by(0.14, 1.88 + 0.09 * Math.sin(own * 1.5), 0.26);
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
    // One arm out to guide and the other to beckon: a pair of them pumping together is a clockwork marshal.
    [act.left, act.right] = [by(0.34, 1.28, -0.46), by(0.3 - 0.1 * f, 1.52 + 0.14 * f, 0.26)];
    act.grip = 0.1;
  } else if (t < p.stops + 0.4) {
    [act.left, act.right] = [by(0.44, 1.34, -0.24), by(0.4, 1.58, 0.22)];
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
    p.far ? { from: p.held - 0.3, eye: LAST.far[0], eye2: LAST.far[1], at: [x, 1.3, z + 0.2], at2: [x, 1.42, z + 0.15], wide: 1.05, tall: 0.78 }
      : { from: p.held - 0.3, eye: LAST.near[0], eye2: LAST.near[1], at: [x + 0.05, 1.3, z + 0.25], at2: [x + 0.05, 1.42, z + 0.2], wide: 1.05, tall: 0.78 }
  ];
  return list;
}

/** Where one stands for it at `t`, in the car's own metres, and with what lens: as much of it in the picture however the screen is held. */
export function viewAt(p: Arrival, shots: readonly Shot[], t: number, aspect: number, calm = false): { shot: number; eye: P3; at: P3; fov: number } {
  let shot = 0;
  while (shot < shots.length - 1 && t >= shots[shot + 1].from) shot++;
  const it = shots[shot];
  const f = clamp((t - it.from) / ((shots[shot + 1]?.from ?? p.lasts) - it.from), 0, 1.3);
  const slow = f * (1.6 - 0.6 * f);
  // For whoever is calm the camera stands half way along its move, and only turns after what it is of: its lens goes by where that is half way too, or it would zoom as it turned.
  const [eye, at] = [between(it.eye, it.eye2, calm ? 0.5 : slow)!, between(it.at, it.at2, slow)!];
  const of = calm ? between(it.at, it.at2, 0.5)! : at;
  const far = Math.hypot(of[0] - eye[0], of[1] - eye[1], of[2] - eye[2]);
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
export type Noise = 'cut' | 'tick' | 'click' | 'clunk' | 'boot' | 'land' | 'slap' | 'roar';
/** What is to be heard, and when: every one of them is something that is seen. */
export function noisesOf(p: Arrival): { at: number; what: Noise }[] {
  return [
    { at: p.stops, what: 'cut' as const }, { at: p.stops + 0.34, what: 'click' as const }, { at: p.off, what: 'clunk' as const },
    { at: p.stands + 0.1, what: 'roar' as const }, { at: p.over + 0.52, what: 'boot' as const }, { at: p.over + CLIMB.second, what: 'boot' as const }, { at: p.over + CLIMB.steps, what: 'boot' as const }, { at: p.down, what: 'land' as const },
    ...[0.45, 0.8, 1.3].map(q => ({ at: p.stops + q, what: 'tick' as const })).filter(q => q.at < p.stands - 0.1),
    ...p.thumps.map(at => ({ at, what: 'slap' as const }))
  ].sort((a, b) => a.at - b.at);
}
/** How stirred the people in the stands are by it, from 0 to 1: hardly a sound while the engine dies, and all of it when the driver is up. */
export const stirsAt = (p: Arrival, t: number): number => (t < p.stops ? 0.35 : 0.15 + 0.85 * smooth(p.stands - 0.25, p.stands + 0.1, t) - 0.25 * smooth(p.over + 0.5, p.down, t) * (p.place === 1 ? 1 : 1.6));
