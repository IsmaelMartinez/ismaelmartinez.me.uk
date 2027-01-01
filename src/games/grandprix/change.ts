/**
 * A stop, second by second: where every wheel, gun, jack and wing is, and where
 * each of the people is standing, what their hands are on and what they look at.
 * No drawing in here, so that a test can hold it to the rules that matter: nobody
 * and nothing passes through anything else, nobody is in the car's way, and a wing
 * is always in somebody's hands (`tests/games/grandprix-change.test.ts`).
 *
 * All of it is written in the metres of the car as it stands at its box: `x` ahead,
 * `y` up from the ground, `z` towards the garage. A mirror image does for pits on the left.
 */
import { clamp } from '../engine/math';
import { claps, CUPPED, lot } from './claps';

export type P3 = [number, number, number];
type Vec = readonly number[];

export const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/**
 * Whatever one crew's scenes are written into, frame after frame: the places, the people and the scripts of the stop they are at. A scene
 * is made of some two thousand small lists, which used to be thrown away sixty times a second; whoever shows a stop keeps a room for it
 * (`createRoom`) and hands it to `scene`. What that returns is then good until the next scene in the same room and no longer, so whoever
 * wants to keep any of it takes a copy. Without a room every scene is its own.
 */
export interface Room {
  /** Lists by their length, and how many of each are in use. */
  lists: number[][][];
  used: number[];
  asks: Ask[];
  props: Prop[];
  asked: number;
  propped: number;
  /** The script of each corner, and of whoever else has one that is written for one stop, with what it was written for. */
  corners: { fits(o: Stop): boolean; does(o: Stop): CornerWork }[];
  scripts: Map<string, { T: number; engine: boolean; does: Player }>;
  /** What each scene is handed back in. */
  scene?: Scene;
}
export const createRoom = (): Room => ({ lists: [], used: [], asks: [], props: [], asked: 0, propped: 0, corners: [], scripts: new Map() });
/** The one that is being written in just now. */
let room: Room | null = null;
/** A list of that many numbers, with whatever was in it last. */
function take(n: number): number[] {
  if (!room) return n === 3 ? [0, 0, 0] : new Array<number>(n).fill(0);
  const all = (room.lists[n] ??= []);
  const k = (room.used[n] = (room.used[n] ?? 0) + 1);
  if (all.length < k) all.push(n === 3 ? [0.5, 0.5, 0.5] : new Array<number>(n).fill(0.5));
  return all[k - 1];
}
const p3 = (x: number, y: number, z: number): P3 => put(take(3) as P3, x, y, z);
/** The same for a place on the ground, and for a height. */
function p2(x: number, z: number): Vec {
  const v = take(2);
  v[0] = x;
  v[1] = z;
  return v;
}
function p1(y: number): Vec {
  const v = take(1);
  v[0] = y;
  return v;
}
function p6(a: number, b: number, c: number, d: number, e: number, f: number): number[] {
  const v = take(6);
  v[0] = a;
  v[1] = b;
  v[2] = c;
  v[3] = d;
  v[4] = e;
  v[5] = f;
  return v;
}
export const mix = (a: P3, b: P3, q: number): P3 => p3(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q);
function put(to: P3, x: number, y: number, z: number): P3 {
  to[0] = x;
  to[1] = y;
  to[2] = z;
  return to;
}
function blend(a: Vec, b: Vec, q: number): Vec {
  const v = take(a.length);
  for (let k = 0; k < a.length; k++) v[k] = a[k] + (b[k] - a[k]) * q;
  return v;
}

/** Seconds since the crew could start: less than nought while they are still getting to a car that is off its marks. */
export const workClock = (p: { total: number; late: number; left: number }): number => p.total - p.late - p.left;

/** What is wrong with a wing or a wheel: nothing, it is bent, or there is only a stub where it was. */
export type State = 'fine' | 'bent' | 'gone';
export interface Plan {
  front: State;
  rear: State;
  engine: boolean;
  /** In the order of WHEELS, seen from the crew's side: lane, garage, lane, garage. */
  wheels: State[];
}
export const NOTHING: Plan = { front: 'fine', rear: 'fine', engine: false, wheels: ['fine', 'fine', 'fine', 'fine'] };

/**
 * With a bent front wing the car stays on the ground at that end until the wing
 * is off it, because the jack stands where a wing has to go; its wheels wait for that.
 */
const WAIT = 1.1;
/** The same for a rear wing: how much sooner the new one goes on where there is none to take off. */
const SOONER = 1.9;
/** How much longer a corner takes with something to mend on it. */
const MENDING = { fine: 0, bent: 1, gone: 1.8 } as const;
/** The front wheels have to be on before a new wing can be, since the jack has to be out of its way. */
const mendsFront = (p: Plan): number => Math.max(MENDING[p.wheels[0]], MENDING[p.wheels[1]]);
/** With both wings to do the second is done this much later than the first: one after the other, so that either is seen to its end. */
const NEXT = 1.6;
/** And by this much more with a broken wheel as well, which has a moment of its own between them. */
const CORNER = 1;
/** The corner that takes longest by its brakes, as the crew count them, or none (-1). */
export const cornerOf = ({ wheels }: Plan): number => Math.max(wheels.indexOf('gone'), wheels.includes('gone') ? -1 : wheels.indexOf('bent'));
/** Whether it is still being mended between two wings, which is when it is worth waiting for: the sooner the wings are at it, the later that is. */
const lasts = (p: Plan): boolean => {
  const k = cornerOf(p);
  if (k < 0) return false;
  return p.wheels[k] === 'gone' ? k < 2 || p.rear === 'gone' : k < 2 && (p.front === 'bent' || p.rear === 'bent');
};
const alone = (p: Plan): { front: number; rear: number } => ({ front: 6 + (p.front === 'bent' ? WAIT : 0) + mendsFront(p), rear: p.rear === 'bent' ? 7.1 : 7.1 - SOONER });
/**
 * How much longer than it takes by itself the second of two wings has to wait for the first, and how much later the old rear one
 * comes off: with two to take off it is the front's turn first, so that there is a moment to look at either.
 */
function queued(p: Plan): { front: number; rear: number; off: number } {
  const { front, rear } = alone(p);
  if (p.front === 'fine' || p.rear === 'fine') return { front: 0, rear: 0, off: 0 };
  const both = p.front === 'bent' && p.rear === 'bent';
  const next = NEXT + (lasts(p) ? CORNER : 0);
  if (front <= rear) return { front: 0, rear: Math.max(0, front + next - rear), off: both ? 1.4 : 0 };
  // The front one has wheels to wait for: then the rear is seen to in between.
  const later = both ? 0.5 : 0;
  return { front: Math.max(0, rear + later + next - front), rear: later, off: both ? 0.7 : 0 };
}
/** On the crew's clock, when an old wing or what was left of it is off the car and when the new one is home: for whoever shows it or sounds it. */
export function wingTimes(p: Plan): Record<'front' | 'rear', { off: number; home: number; bites: readonly Bite[] } | null> {
  const [f, r] = [wingOf(p, 'front'), wingOf(p, 'rear')];
  return { front: f && { off: f.off, home: f.home, bites: f.bites }, rear: r && { off: r.off, home: r.home, bites: r.bites } };
}
/** From when they could start to when the car may go, for each kind of work: what is done is shown, so this is how long it takes to show. */
export function seconds(p: Plan): { tyres: number; wheels: number[]; front: number; rear: number; engine: number } {
  const wait = p.front === 'bent' ? WAIT : 0;
  const [own, late] = [alone(p), queued(p)];
  return {
    tyres: 4.4 + wait, wheels: p.wheels.map((s, w) => 4.4 + MENDING[s] + (w < 2 ? wait : 0)),
    front: own.front + late.front, rear: own.rear + late.rear, engine: 6.4
  };
}

/** How far the jacks raise either end. */
const RAISE = 0.1;
/** Seconds before it goes that the car comes down off them, the tail first so that whoever has that jack is out from behind it, and by which everybody is out of its way. */
const DROP = [1.42, 1.62] as const;
/** Seconds it takes to fall, and before the car goes that both ends of it are down: by then the player has seen it land. */
const FALL = 0.1;
export const LANDED = DROP[0] - FALL;
/** When either end of it comes down, on the crew's clock, whatever is being done: for whoever wants to feel it (`gl/camera.ts`). */
export const lands = (plan: Plan, T: number): [number, number] => [0, 1].map(k => jacked({ plan, T } as Stop, k as 0 | 1)[1] + FALL) as [number, number];
export const CLEAR = 0.42;
/** How far from the car's own line they wait for it. */
export const AWAY = 2.05;
/** Where the wheels are. */
export const HUBS: P3[] = [[1.42, 0.325, -0.86], [1.42, 0.325, 0.86], [-1.5, 0.335, -0.8], [-1.5, 0.335, 0.8]];
const BASE = HUBS[0][0] - HUBS[2][0];

/** One moment of it. */
export interface Stop {
  /** Seconds since they could start, and how many they need. It counts on after the car has gone, and is far below nought before it is there. */
  e: number;
  T: number;
  plan: Plan;
  /** Metres the car stands past its marks and towards the garage. */
  dx: number;
  dz: number;
  /** As much of that as they had gone along with before it stood still (`braces`); left out while it still moves. */
  had?: readonly [number, number];
  /** Metres it still has to come to its marks, and less than nought beyond them. */
  togo: number;
  /** 0 with the board down in front of the driver, 1 with it up. */
  go: number;
  /** Everything is done, and something is coming down the lane. */
  held: boolean;
  /** Seconds between its standing still and the work, when it is off its marks. */
  late?: number;
  /** Whoever is looking sits in it, and does not see the two behind him. */
  seat?: boolean;
  /** Metres it has still to be pushed, back to them (less than nought) or on to them (`shoved`). */
  push?: number;
  /** Which of `MANNERS` the corners have this time. */
  luck?: number;
  /** The corner whose new nut needs the gun a second time (`snagOf`), if there is one. */
  snag?: number;
  /** When whoever sees to an engine that keeps its cover opens the lid in it (`mendsAt` in story.ts). */
  mends?: number;
  /** What they make of it (`moodOf`); left out it went as it should. */
  mood?: Mood;
  /** How high the end plate of its rear wing is (`plate` in teams.ts); left out it is as high as most of them. */
  plate?: number;
  /** It rains. */
  wet?: boolean;
  /** Seconds it has been kept there. */
  kept?: number;
  /** Where the next car down the lane is, if there is one: that is what somebody looks at who keeps this one back. */
  comes?: P3 | null;
  /** Seconds since it began to move. Their feet wait until it is out of the way (`lets`), but not their arms. */
  away?: number;
  /** Seconds the car has stood there since the board went up. */
  stands?: number;
  /** Any clock, for the fidgeting. */
  now: number;
  /** How high the car is at its front wheels and its rear ones; worked out by `scene`. */
  lift?: [number, number];
}

// ---- one thing after another ---------------------------------------------------

/** Through these numbers at these times, smoothly, and at rest wherever two in a row are the same. */
function glide(keys: readonly Vec[]): (e: number) => Vec {
  const n = keys[0].length - 1;
  const step = (i: number, k: number): number => (keys[i + 1][k + 1] - keys[i][k + 1]) / (keys[i + 1][0] - keys[i][0]);
  const slope = keys.map((_, i) => Array.from({ length: n }, (_, k) => {
    if (!i || i === keys.length - 1) return 0;
    const [a, b] = [step(i - 1, k), step(i, k)];
    const [h, g] = [keys[i][0] - keys[i - 1][0], keys[i + 1][0] - keys[i][0]];
    return a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a) * 2, Math.abs(b) * 2, Math.abs((a * g + b * h) / (h + g)));
  }));
  return e => {
    let i = keys.length - 2;
    while (i > 0 && e < keys[i][0]) i--;
    const h = keys[i + 1][0] - keys[i][0];
    const u = clamp((e - keys[i][0]) / h, 0, 1);
    const q = u * u * (3 - 2 * u);
    const r = u * (1 - u);
    const v = take(n);
    for (let k = 0; k < n; k++) v[k] = keys[i][k + 1] * (1 - q) + keys[i + 1][k + 1] * q + h * r * ((1 - u) * slope[i][k] - u * slope[i + 1][k]);
    return v;
  };
}

/** `v`, but never past `most`: the last hand's breadth to that is taken slower and slower, as somebody stops, and not as a wall stops him. */
const upTo = (v: number, most: number, soft = 0.1): number => (v < most - soft ? v : most - soft * Math.exp((most - soft - v) / soft));

/** Whoever is asked, so that a hand can be put where its owner is. */
export interface Me { x: number; z: number; a: number }
type At<T> = T | ((o: Stop, me: Ask) => T);
/** From when, over how long, to what: a place, or something that moves by itself. */
type Go<T> = readonly [number, number, At<T>];
const START = -99;
/** A quarter turn. */
const TAU = Math.PI / 2;
const NOBODY: Ask = { x: 0, z: 0, a: 0, hip: 0.92, lean: 0, left: null, right: null, look: null };

const now = <T>(v: At<T>, o: Stop, me: Ask): T => (typeof v === 'function' ? (v as (o: Stop, me: Ask) => T)(o, me) : v);
const past = (o: Stop, keys: readonly Go<unknown>[]): number => {
  let k = keys.length - 1;
  while (k > 0 && o.e < keys[k][0] + keys[k][1]) k--;
  return k;
};
/** One after another, in the order they are done in. */
function go(o: Stop, keys: readonly Go<Vec>[]): Vec {
  let k = past(o, keys);
  let v = now(keys[k][2], o, NOBODY);
  for (k++; k < keys.length; k++) if (o.e > keys[k][0]) v = blend(v, now(keys[k][2], o, NOBODY), smooth(keys[k][0], keys[k][0] + keys[k][1], o.e));
  return v;
}
const round = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** The same for which way somebody faces, the short way round. */
function swing(o: Stop, me: Ask, keys: readonly Go<number>[]): number {
  let k = past(o, keys);
  let v = now(keys[k][2], o, me);
  for (k++; k < keys.length; k++) if (o.e > keys[k][0]) v += round(now(keys[k][2], o, me) - v) * smooth(keys[k][0], keys[k][0] + keys[k][1], o.e);
  return v;
}
/** Where a hand hangs that has nothing to do. */
const hangs = (m: Ask, side: 1 | -1, to: P3 = take(3) as P3): P3 => by(m, 0.05, 0.24 * side, m.hip - 0.1, to);
/** And for a hand, which may also have nothing to do. */
function grab(o: Stop, me: Ask, side: 1 | -1, keys: readonly Go<P3 | null>[]): P3 | null {
  let v: P3 | null = null;
  for (const [from, takes, to] of keys) {
    if (o.e <= from) break;
    const next = now(to, o, me);
    v = o.e < from + takes && (v || next) ? mix(v ?? hangs(me, side), next ?? hangs(me, side), smooth(from, from + takes, o.e)) : next;
  }
  return v;
}

// ---- a body --------------------------------------------------------------------

/** What one of them is asked for at a moment. */
export interface Ask extends Me {
  /** Height of the hips, 0.92 standing, and how far the back bends. */
  hip: number;
  lean: number;
  /** What each hand is on, or null with nothing to do. */
  left: P3 | null;
  right: P3 | null;
  look: P3 | null;
  /** Whatever is in the hands goes where they go. */
  holds?: boolean;
  /** It is something wide, so that they go sideways rather than turn round with it. */
  wide?: boolean;
  /** The hands are under it, palms up. */
  up?: boolean;
  /** Both hands are on the gun he has, and not only the one that has it by the handle (`gunOf`). */
  both?: boolean;
  /** Metres a second, for somebody in no hurry. */
  pace?: number;
  /** How closed the left hand and the right are, from 0 to 1: round a pole, flat on a tyre, or open in the air (`gripOf`). */
  grip?: [number, number];
  /** Which way the palm of either faces that is on the tread of a wheel, straight in towards its axle; nought for one that is not (`Pose.faces`). */
  faces?: [P3, P3];
  /** Which hands lie on a knee: 1 for the left, 2 for the right, 3 for both (`Pose.rests`). */
  rests?: number;
}

/** As far as a hand gets from its shoulder, and as far as is comfortable. */
export const REACH = 0.63;
const EASY = 0.55;
/** Where a shoulder is, `s` 1 for the left one: the figure's own bones (`gl/figure.ts`), as far as they matter here. */
export const shoulder = (p: Me & { hip: number; lean: number }, s: 1 | -1): P3 => rooted(p, s, take(3) as P3);
/** The same into a place of the caller's own. */
function rooted(p: Me & { hip: number; lean: number }, s: 1 | -1, to: P3): P3 {
  const low = clamp((0.86 - p.hip) / 0.35, 0, 1);
  const t = p.lean * 0.45;
  const u = p.lean * 1.1;
  const f = -0.12 * low - 0.1 * Math.sin(p.lean) * (1 - low) + 0.166 * Math.sin(t) + 0.306 * Math.sin(u) + 0.038 * Math.cos(u);
  const c = Math.cos(p.a);
  const n = Math.sin(p.a);
  return put(to, p.x + c * f + n * (0.19 * s), p.hip + 0.166 * Math.cos(t) + 0.306 * Math.cos(u) - 0.038 * Math.sin(u), p.z + n * f - c * (0.19 * s));
}
/** For a shoulder that is asked for and forgotten in the same breath: nobody may keep it. */
const ROOT: P3 = [0, 0, 0];
/** `Math.hypot` to its last bit, without the array the engine makes of what it is given: it is asked thousands of times a frame. */
function long3(x: number, y: number, z: number): number {
  const a = Math.abs(x);
  const b = Math.abs(y);
  const c = Math.abs(z);
  const most = Math.max(a, b, c);
  if (!(most > 0)) return most;
  // What each sum loses in rounding is taken off the next one.
  const p = (a / most) * (a / most);
  const q = (b / most) * (b / most);
  const two = p + q;
  const r = (c / most) * (c / most) - (two - p - q);
  return Math.sqrt(two + r) * most;
}
const far = (a: Vec, b: Vec): number => long3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** So far down from standing as tall as `hip`, and how far off the further hand then is. */
function bent(p: Ask, u: number, least: number, hip: number): number {
  p.lean = least + Math.min(u, 0.85);
  p.hip = Math.min(hip, Math.max(0.42, hip - Math.max(0, u - 0.6) * 0.5));
  return Math.max(p.left ? far(rooted(p, 1, ROOT), p.left) : 0, p.right ? far(rooted(p, -1, ROOT), p.right) : 0);
}
/** Bends the back, and then the knees, just as far as the hands ask for. */
function stoop(p: Ask, least = 0.05): Ask {
  const { hip } = p;
  p.lean = least;
  if (!p.left && !p.right) return p;
  let was = bent(p, 0, least, hip);
  let best = was;
  let at = 0;
  for (let u = 0.08; u < 1.5 && best > EASY; u += 0.08) {
    const d = bent(p, u, least, hip);
    if (d < best) {
      best = d;
      at = d < EASY ? u - (0.08 * (EASY - d)) / (was - d) : u;
    }
    was = d;
  }
  bent(p, at, least, hip);
  return p;
}

/** A place by somebody: ahead of them, to their left, and how high. */
const by = (m: Me, ahead: number, left: number, y: number, to: P3 = take(3) as P3): P3 => {
  const c = Math.cos(m.a);
  const n = Math.sin(m.a);
  return put(to, m.x + c * ahead + n * left, y, m.z + n * ahead - c * left);
};
/** Facing a point. */
const to = (x: number, z: number) => (_: Stop, m: Me): number => Math.atan2(z - m.z, x - m.x);
const toward = (p: (o: Stop) => Vec) => (o: Stop, m: Me): number => {
  const at = p(o);
  return Math.atan2(at[1] - m.z, at[0] - m.x);
};

/** Only if so. */
const when = <T>(so: boolean, ...keys: Go<T>[]): Go<T>[] => (so ? keys : []);

type Hands = readonly Go<P3 | null>[];
interface Script {
  at: readonly Go<Vec>[];
  a: readonly Go<number>[];
  hip: readonly Go<Vec>[];
  left: Hands;
  right: Hands;
  look?: At<P3 | null>;
  holds?: (o: Stop) => boolean;
  wide?: boolean;
  up?: (o: Stop) => boolean;
  /** How far they are only standing there, 0 to 1. */
  waits?: (o: Stop) => number;
  /** How hard the tool in his hand shakes him, 0 to 1. */
  shakes?: (o: Stop) => number;
}
type Player = (o: Stop) => Ask;
/** Nobody stands quite still: over on to one foot, a moment there, and on to the other. */
function shifts(p: Me & { hip: number }, o: Stop, much = 1): void {
  const u = Math.tanh(1.5 * Math.sin(o.now * 2.3 + p.x * 5 + p.z * 3)) * much;
  p.x += 0.045 * u;
  p.z += 0.02 * u;
  p.hip -= 0.012 * Math.abs(u);
}
/** Somebody afresh: who stands where, how tall, and nothing else yet. */
function asked(x: number, z: number, a: number, hip: number): Ask {
  let p: Ask | undefined;
  if (room) {
    p = room.asks[room.asked++];
    if (!p) room.asks.push(p = { x, z, a, hip, lean: 0, left: null, right: null, look: null, holds: undefined, wide: undefined, up: undefined, both: undefined, pace: undefined, grip: undefined, rests: undefined });
  } else p = { x, z, a, hip, lean: 0, left: null, right: null, look: null };
  p.x = x;
  p.z = z;
  p.a = a;
  p.hip = hip;
  p.lean = 0;
  p.left = p.right = p.look = null;
  p.holds = p.wide = p.up = p.both = p.pace = p.rests = undefined;
  return p;
}
/** The same for something that is carried or lies about. */
function prop(at: P3, turn: number, tip: number, who: number, rolled?: number): Prop {
  if (!room) return { at, turn, tip, who, rolled };
  let p = room.props[room.propped++];
  if (!p) room.props.push(p = { at, turn, tip, who, rolled });
  p.at = at;
  p.turn = turn;
  p.tip = tip;
  p.who = who;
  p.rolled = rolled;
  return p;
}
const play = (s: Script): Player => o => {
  const at = go(o, s.at);
  const p = asked(at[0], at[1], 0, go(o, s.hip)[0]);
  if (s.waits) shifts(p, o, s.waits(o));
  p.a = swing(o, p, s.a);
  p.left = grab(o, p, 1, s.left);
  p.right = grab(o, p, -1, s.right);
  p.look = now(s.look ?? null, o, p) ?? p.left ?? p.right;
  p.holds = s.holds?.(o);
  p.wide = s.wide;
  p.up = s.up?.(o);
  stoop(p);
  const n = s.shakes?.(o) ?? 0;
  if (n > 0) {
    p.hip = p.hip + 0.005 * Math.sin(o.e * 77) * n - 0.02 * n;
    p.lean = p.lean + 0.05 * n + 0.012 * Math.sin(o.e * 91) * n;
  }
  return p;
};

// Hands with nothing to do but be somebody's.
const knees = (o: Stop, m: Me, s: 1 | -1): P3 => by(m, 0.3, 0.17 * s, 0.6);
/** Whether that is all a hand is asked for: then it lies on whichever knee he has there, and not in the air where one might be (`gl/figure.ts`). */
const onKnee = (o: Stop, m: Me, h: P3 | null, s: 1 | -1): boolean => h !== null && far(h, knees(o, m, s)) < 0.06;
const KNEES: [Go<P3 | null>, Go<P3 | null>] = [[START, 0, (o, m) => knees(o, m, 1)], [START, 0, (o, m) => knees(o, m, -1)]];
const HIPS: [Go<P3 | null>, Go<P3 | null>] = [[START, 0, (_, m) => by(m, 0.03, 0.27, 1)], [START, 0, (_, m) => by(m, 0.03, -0.27, 1)]];
const FOLDED: [Go<P3 | null>, Go<P3 | null>] = [[START, 0, (_, m) => by(m, 0.25, -0.05, 1.17)], [START, 0, (_, m) => by(m, 0.24, 0.07, 1.22)]];
/** Somebody thinking: a hand at the chin, and the elbow of it in the other. And one hand on a hip. */
const CHIN: [Go<P3 | null>, Go<P3 | null>] = [[START, 0, (_, m) => by(m, 0.24, -0.1, 1.13)], [START, 0, (_, m) => by(m, 0.17, -0.05, 1.42)]];
const ONE: [Go<P3 | null>, Go<P3 | null>] = [HIPS[0], [START, 0, null]];
/** A look at the watch, which is on the left wrist, with a finger on the button of it. */
const WATCHES: [Go<P3 | null>, Go<P3 | null>] = [[START, 0, (_, m) => by(m, 0.3, 0.02, 1.2)], [START, 0, (o, m) => by(m, 0.31, -0.05, 1.24 + 0.012 * Math.max(0, Math.sin(o.now * 5)))]];
const clap = (o: Stop, m: Me, s: 1 | -1, i: number): P3 => by(m, 0.34, s * claps(o.now, i), 1.28 + (s > 0 ? CUPPED : 0));

// ---- the car on its jacks ------------------------------------------------------

/** The tail is up first, by as much as can be seen. */
const UP = [0.56, 0.45] as const;
/** When each end goes up and comes down again. */
const jacked = (o: Stop, k: 0 | 1): [number, number] => {
  const f = o.plan.front;
  // Not while somebody has his hand on a new rear wing to see that it holds.
  if (k || f === 'fine') return [UP[k], o.T - (k && o.plan.rear !== 'fine' ? 1.36 : DROP[k])];
  const wait = f === 'bent' ? WAIT : 0;
  // Where there is a stub to take off that has to be out of its way as well, and is by the time the first wheel comes.
  return [wait ? 1.98 : 0.94, 2.98 + wait + mendsFront(o.plan)];
};
/** Something let go that swings to and fro and comes to rest: `since` seconds later, how fast, and how soon it is over. */
const rings = (since: number, fast: number, fades: number): number => (since > 0 && since * fades < 7 ? Math.sin(since * fast) * Math.exp(-since * fades) : 0);
/** What a wheel being driven home at either end does to a car that hangs on two jacks. */
const shoves = (o: Stop, k: 0 | 1): number => 0 - 0.009 * rings(clocks(o, k * 2)[1] - ON + 0.05, 30, 11) - 0.009 * rings(clocks(o, k * 2 + 1)[1] - ON + 0.05, 30, 11);
/** Up in a quarter of a second and a little too far; down as things fall, through where it stands, and two rocks on its springs, the ends out of step. */
const raised = (o: Stop, k: 0 | 1): number => {
  const [up, down] = jacked(o, k);
  const falls = clamp((o.e - down) / FALL, 0, 1);
  return smooth(up, up + 0.22, o.e) * (1 - falls * falls) * (RAISE + 0.02 * rings(o.e - up - 0.2, 24, 9)) - (!k && o.plan.front !== 'fine' ? 0.045 : 0.075) * rings(o.e - down - FALL, k ? 22 : 17, 6.5) + (o.e < down ? shoves(o, k) : 0);
};
const lifted = (o: Stop): [number, number] => (o.lift ??= p2(raised(o, 0), raised(o, 1)) as [number, number]);
/** How high the car is anywhere along it. */
const rise = (o: Stop, x: number): number => {
  const lift = lifted(o);
  const f = lift[0];
  return f + ((lift[1] - f) * (HUBS[0][0] - x)) / BASE;
};
/** Nose up, radians. */
export const tilt = (lift: readonly [number, number]): number => (lift[0] - lift[1]) / BASE;

// ---- wings ---------------------------------------------------------------------

/** Where a wing is and how it is turned: its middle, then nose up last of all, after about the car's length, after about the upright. */
export type Piece = Vec;
/** The middle of each, on the car. */
export const NOSE: P3 = [2.05, 0.2, 0];
export const TAIL: P3 = [-2.1, 0.72, 0];
/** A point of a wing, given in the car's metres from its middle. */
export const on = (p: Piece, at: P3): P3 => onto(p, at[0], at[1], at[2]);
function onto(p: Piece, x: number, y: number, z: number): P3 {
  const c = Math.cos(p[5]);
  const s = Math.sin(p[5]);
  const cr = Math.cos(p[4]);
  const sr = Math.sin(p[4]);
  const cy = Math.cos(p[3]);
  const sy = Math.sin(p[3]);
  const x1 = x * c - y * s;
  const y1 = x * s + y * c;
  const y2 = y1 * cr - z * sr;
  const z2 = y1 * sr + z * cr;
  return p3(p[0] + x1 * cy + z2 * sy, p[1] + y2, p[2] - x1 * sy + z2 * cy);
}
/**
 * Where a point of a wing is once it has been hit, in the same metres from its middle: the end on the lane side is bent, the plate
 * there leans out, its flaps hang. A plate is thin, so it is only ever tilted: folded, one side of it would come through the other.
 * What they undo and what they carry it by is hardly touched. `gl/cars.ts` makes the shape of it.
 */
export function crumpled(name: 'nose' | 'tail', [x, y, z]: P3): P3 {
  const out = -z;
  if (name === 'nose') {
    const u = smooth(0.26, 0.74, out);
    const plate = 0.5 * smooth(0.7, 0.735, out);
    // The flaps swing down about the front of the first of them, further out the more, up to where they are fixed to the plate.
    const flap = 0.42 * clamp((out - 0.15) / 0.59, 0, 1) * Number(out < 0.72 && y > -0.048 && x < 0);
    const [fx, fy] = [x + 0.01, y + 0.045];
    return [
      x + fx * (Math.cos(flap) - 1) - fy * Math.sin(flap) - 0.07 * u,
      y + fx * Math.sin(flap) + fy * (Math.cos(flap) - 1) + 0.1 * u * u - (y + 0.15) * (1 - Math.cos(plate)),
      z - (y + 0.15) * Math.sin(plate)
    ];
  }
  const u = smooth(0.02, 0.48, out);
  const flap = 0.4 * u * Number(out < 0.4935 && y > 0.13 && y < 0.312 && x < 0 && x > -0.2);
  const [fx, fy] = [x + 0.05, y - 0.14];
  // The plate is still pinned at the bottom, and what is between the two goes with it.
  const high = (y + 0.3) / 0.42;
  return [
    x + fx * (Math.cos(flap) - 1) - fy * Math.sin(flap) - 0.05 * u * high,
    y + fx * Math.sin(flap) + fy * (Math.cos(flap) - 1) - 0.07 * u * high,
    z - high * 0.09 * smooth(0.2, 0.48, out)
  ];
}
/**
 * What there still is of a wing that has been torn away, in the same metres: where somebody takes hold of it, and what it is cut to
 * (`gl/cars.ts`), the side of each plane that is kept. In front it is the middle of it with one flap, torn off shorter on the lane
 * side; at the back one end plate, on the garage side, with a piece of the planes.
 */
export const STUB: Record<'nose' | 'tail', { holds: readonly [P3, P3]; cuts: readonly (readonly [P3, number])[] }> = {
  nose: { holds: [[0.27, -0.1, 0.27], [0.28, -0.1, -0.04]], cuts: [[[0.35, 0.5, 1], -0.14], [[0.55, -0.3, -1], -0.36]] },
  tail: { holds: [[-0.29, 0.05, 0.5], [0.18, 0.05, 0.5]], cuts: [[[0.3, -0.45, 1], 0.08]] }
};
/** On the car, or as far off its place there as this. */
const fitted = (o: Stop, m: P3, d: Vec = STILL): Piece => {
  const up = tilt(lifted(o));
  return p6(m[0] - m[1] * up + d[0], m[1] + rise(o, m[0]) + d[1], m[2] + d[2], 0, d[3], up + d[4]);
};
const STILL: Vec = [0, 0, 0, 0, 0];
/** A shake up and down of so much along the car, for one that is being undone. */
function p5(a: number, b: number, c: number, d: number, e: number): Vec {
  const v = take(5);
  v[0] = a;
  v[1] = b;
  v[2] = c;
  v[3] = d;
  v[4] = e;
  return v;
}
type Wing = (o: Stop) => Piece;
/** From one place to another, the short way round. */
const mixed = (a: Piece, b: Piece, q: number): Piece => (q <= 0 ? a : q >= 1 ? b : blend(a, b, q));
/** One that is home, for as long as they are still at it: it trembles under the ratchets and gives a little when it is pulled at. */
const done = (o: Stop, m: P3, home: number, bites: readonly Bite[]): Piece => {
  // For as long as anybody has a hand on it.
  const n = runs(o.e, bites) * smooth(0.36, 0.3, o.e - home);
  const u = tugged(o.e - home);
  return fitted(o, m, p5(0, u * 0.4 + 0.0015 * Math.sin(o.e * 71) * n, 0, u, 0));
};
/** A point of it, for a hand; and where a corner of it is over the ground, for whoever keeps by it. */
const part = (p: Wing, at: P3) => (o: Stop): P3 => on(p(o), at);
const beside = (p: Wing, x: number, z: number) => (o: Stop): Vec => {
  const q = onto(p(o), x, 0, z);
  return p2(q[0], q[2]);
};

interface Job {
  /** What comes off: a bent wing, or the stub of one that was torn away. */
  old: Wing;
  fresh: Wing;
  /** Between these the car has no wing there; from the second one on it has the new one, which is drawn as the crew's until it holds (`FAST`). */
  off: number;
  home: number;
  /** When a ratchet runs, from and until, for the one on the lane side: the other is `LAG` behind. */
  bites: readonly Bite[];
  /** The same for the one on the garage side where that differs: he has the stub in his hands while the other sees to what is left on the car. */
  his?: readonly Bite[];
  /** One at the end on the lane side, one on the garage side, whoever has the new one, and whoever takes the old one if that is another. */
  people: Player[];
}
type Bite = readonly [number, number];
/** One go at his pin before the stub comes away with him, and the new wing. */
const hisOf = (all: readonly Bite[], home: number): Bite[] => all.filter((b, k) => !k || b[0] >= home).map(([a, b], k) => (k ? [a, b] : [a, a + 0.05]));
/** How much later the one on the garage side is with everything. */
export const LAG = 0.06;
/**
 * A wing that is home is done up, tugged at and slapped: after it is there, when the ratchets run, how long it is pulled at, when a hand
 * comes down on it, and when they leave it. The ear has the same numbers in `BEATS`.
 */
export const DONE = { bites: [[0.03, 0.22], [0.28, 0.46]] as readonly Bite[], tug: [0.2, 0.32], slap: 0.5, leaves: 0.74 } as const;
/** From then on it is the car's own again: before the first jack is let down, or it would come down by itself. */
const FAST = 0.38;
/** A pull at the end of it, up and down: what it moves by, metres, with whoever is at it. */
const tugged = (since: number): number => (since > DONE.tug[0] && since < DONE.tug[1] ? 0.016 * Math.sin(((since - DONE.tug[0]) / (DONE.tug[1] - DONE.tug[0])) * TAU * 4) : 0);
/** How hard a ratchet works just now, 0 to 1. */
function runs(e: number, list: readonly Bite[]): number {
  let n = 0;
  for (const b of list) n = Math.max(n, smooth(b[0], b[0] + 0.03, e) - smooth(b[1] - 0.02, b[1] + 0.02, e));
  return n;
}
/** From the palm that has it to the end of the ratchet, and the way it is held at either wing: at the pin from ahead of the nose and over it, and from behind the end plate. */
export const RATCHET = 0.17;
const HOLDS = { nose: [0.6, 0.45, 0.66], tail: [-0.62, 0.34, 0.71] } as const;
/** The hand that has it, with the end of it on a pin: thrown over as it bites, shaken while it runs, and drawn back a little between. */
const onPin = (o: Stop, k: 'nose' | 'tail', s: 1 | -1, pin: P3, list: readonly Bite[]): P3 => {
  const x = HOLDS[k][0];
  const y = HOLDS[k][1];
  const z = HOLDS[k][2];
  const e = o.e - (s > 0 ? LAG : 0);
  const n = runs(e, list);
  let kick = 0;
  for (const bite of list) kick += rings(e - bite[0], 20, 9);
  const u = RATCHET + 0.004 * Math.sin(o.e * 83) * n;
  return p3(pin[0] + x * u - 0.012 * kick * z, pin[1] + y * u + 0.03 * kick, pin[2] + s * (z * u + 0.012 * kick * x));
};
/** Whoever stands ready with a new one takes a better hold of it now and then, until it is time to go. */
const hefts = (e: number, until: number): number => 0.035 * Math.sin(e * 2.6) * smooth(0, 0.6, e) * (1 - smooth(until - 0.5, until, e));

/** An arm straight up and a little out, wherever the shoulder is: from behind and far off it has to be an arm, and not a man scratching his head. */
const high = (m: Ask, s: 1 | -1): P3 => by(m, 0.1, 0.38 * s, m.hip + 1.07);
/** Thrown up there: a dip first, up and a little too far, and then it is shaken for as long as it is shown. */
const throws = (from: number, side: 1 | -1, dips = 0.12): Go<P3 | null>[] => [
  [from - dips, dips, (_, m) => by(m, 0.2, 0.3 * side, m.hip + 0.12)],
  [from, 0.24, (o, m) => {
    const t = o.e - from - 0.2;
    const v = high(m, side);
    const shake = 0.035 * smooth(0.15, 0.5, t) * Math.sin(o.now * 13 + m.x);
    return p3(v[0] + Math.sin(m.a) * shake, v[1] + 0.06 * rings(t, 15, 6), v[2] - Math.cos(m.a) * shake);
  }]
];
/** A quick half turn, and back for another. */
const twist = (o: Stop, p: P3): P3 => p3(p[0], p[1] + Math.sin(o.e * 17) * 0.014, p[2] + Math.cos(o.e * 17) * 0.014);
/** Slapped to see that it holds: from above, and the hand is down on it every 0.15 s from then on, and heard (`BEATS.slap` in `pitsound.ts`). */
const pat = (o: Stop, from: number, p: P3): P3 => p3(p[0], p[1] + Math.abs(Math.sin((o.e - from) * 21)) * 0.07 + Math.max(0, 0.15 - o.e + from) * 1.8, p[2]);
const wipe = (o: Stop, p: P3, wide: number, k = 0): P3 => p3(p[0] + Math.sin(o.e * 8 + k) * wide, p[1] + Math.cos(o.e * 5.3 + k) * wide * 0.4, p[2]);

const AT_WHEELS: P3 = [1.42, 0.4, 0];
/**
 * The front wing hangs under the nose on two pylons. It dips clear of them, comes
 * off forwards, is lifted over the jack that is waiting for it and goes to the
 * garage; the wheels are changed; and the new one, which has come round over the
 * jack man's head in the meantime, goes on the way the old one came off.
 */
function noseJob(bent: boolean, mending: number): Job {
  const w = mending - (bent ? 0 : WAIT);
  const OFF = bent ? 1.02 : 0.68;
  const HOME = 5.08 + w;
  /** With a wheel to mend at that end the new wing has to wait: then the one on the lane side has the threads to clean out, and the other goes and has a hand in bringing it. */
  const long = w > 0.5;
  const waits = long ? [2.6, 3.4, 4.2, 5, 5.8].filter(at => at < 2.7 + w) : [];
  /** Loose, the new pins run in while there is time for it, and the new wing done up. */
  const bites: Bite[] = [...(bent ? [[0.46, 0.64], [0.72, 0.9]] : [[0.47, 0.65], [1.3, 1.52], [1.66, 1.86]]) as Bite[], ...waits.map((at): Bite => [at, at + 0.24]), ...DONE.bites.map(([a, b]): Bite => [HOME + a, HOME + b])];
  // Whoever takes the old one away, and whoever brings the new one: where, and which way they face. A wing is as wide as a man is tall, so each
  // keeps the end of it clear of whoever has the jack.
  const taker = glide([[0.55, 3.66, 1.9, 4.71], [1.2, 3.55, 0.92, 3.7], [1.56, 3.38, 0.66, 3.14], [1.95, 3.48, 0.68, 3.14], [2.45, 3.8, 1, 2.65], [2.95, 3.68, 1.56, 1.9], [3.35, 3.42, 2.05, 1.57], [3.5, 3.42, 2.05, 1.57], [4.2, 4.42, 2.4, -1.2]]);
  const bringer = glide([[2.2 + w, 5.9, 2.35, 4.71], [2.75 + w, 5.5, 1.78, 3.75], [3.22 + w, 4.85, 1.26, 3.14], [3.6 + w, 4.02, 1.18, 3.14], [3.86 + w, 3.56, 0.98, 3.14], [4.12 + w, 3.45, 0.6, 3.14], [4.2 + w, 3.45, 0.6, 3.14]]);
  /** The stub of one that is gone is no more than somebody can take in both hands: off the pins, round the jack that is on its way in, and down by the garage. */
  const stub = glide([[OFF, 2.05, 0.2, 0, 0, 0], [0.76, 2.1, 0.16, 0, 0, 0], [0.98, 2.3, 0.44, 0.38, 0.12, 0.1], [1.22, 2.6, 0.84, 0.9, 0.3, 0.3], [1.48, 2.94, 0.74, 1.6, 0.45, 0.2], [1.78, 3.06, 0.16, 2, 0.5, 0]]);
  /** It is left against the cabinet, or flat on the ground when the car has stopped too far from there. */
  const leans = (o: Stop): boolean => o.dx > -0.5 && o.dx < 0.35;
  const took = (o: Stop, e = o.e): Vec => {
    const m = taker(e);
    const q = smooth(2, 3.25, e) * (1 - smooth(3.55, 4.15, e));
    return p3(m[0], m[1] - o.dz * q - (o.dx >= 0.35 ? 0.28 * q : 0), m[2]);
  };
  /** Held in front of somebody like a tray, its leading edge against them. */
  const carried = (m: Vec, y: number, up: number, long = 0.6): Piece => p6(m[0] + Math.cos(m[2]) * long, y, m[1] + Math.sin(m[2]) * long, Math.PI - m[2], 0, up);
  /** What they have under it: the fingers of a hand either side of themselves, in under its front edge, wherever along it they are; it slides over them as it is handed on. */
  const under = (p: Wing, s: 1 | -1, wide = 0.27) => (o: Stop, m: Me): P3 => {
    const v = p(o);
    return onto(v, 0.26, -0.14, clamp((m.x - v[0]) * Math.sin(v[3]) + (m.z - v[2]) * Math.cos(v[3]) + wide * s, -0.7, 0.7));
  };
  const drawn = glide([[OFF, 0, 0, 0, 0, 0], [1.12, 0.01, -0.012, 0, 0, 0], [1.46, 0.4, 0, 0, 0, 0.03], [1.96, 0.76, 0.92, 0.05, 0, 0.08], [2.5, 0.95, 1, 0.5, 0, 0.1]]);
  // Set down on its leading edge and tipped back against whatever is there, so that what is painted on it is what is seen.
  const taken = glide([[1.9, 1.14, 0.08, 0.6], [2.3, 1.16, 0.08, 0.6], [2.7, 1.1, 0, 0.6], [2.95, 0.86, -0.42, 0.54], [3.35, 0.39, -1.3, 0.5], [3.5, 0.39, -1.3, 0.5]]);
  const laid = glide([[1.9, 1.14, 0.08, 0.6], [2.3, 1.16, 0.08, 0.6], [2.65, 1.1, 0, 0.6], [3, 0.8, 0, 0.62], [3.35, 0.17, 0, 0.66], [3.5, 0.17, 0, 0.66]]);
  const old: Wing = o => {
    if (o.e < OFF) return fitted(o, NOSE, p5(0.004 * Math.sin(o.e * 71) * runs(o.e, bites), 0, 0, 0, 0));
    if (!bent) {
      const p = stub(o.e);
      return mixed(fitted(o, NOSE), p6(p[0], p[1], p[2], p[3], 0, p[4]), smooth(OFF, 0.76, o.e));
    }
    const first = fitted(o, NOSE, drawn(o.e));
    if (o.e < 1.85) return first;
    const v = (leans(o) ? taken : laid)(o.e);
    return blend(first, carried(took(o, Math.min(o.e, 3.5)), v[0], v[1], v[2]), smooth(1.85, 2.5, o.e));
  };
  // Down a hand's breadth in front of where it goes, looked along, put right by a finger or two, and then pushed home.
  const lowered = glide([[3.56 + w, 0.93, 0.95, 0.98, 0, 0], [3.86 + w, 0.9, 0.95, 0.8, 0, 0], [4.14 + w, 0.8, 0.93, 0.06, 0, 0], [4.36 + w, 0.74, 0.86, -0.02, 0, 0], [4.72 + w, 0.36, 0.08, 0.03, 0.02, 0.05], [4.82 + w, 0.2, 0.02, -0.02, -0.015, 0.02], [4.94 + w, 0.13, -0.014, 0.008, 0, 0], [5.04 + w, 0.012, -0.012, 0, 0, 0], [HOME, 0, 0, 0, 0, 0]]);
  const fresh: Wing = o => {
    if (o.e >= HOME) return done(o, NOSE, HOME, bites);
    const last = o.e > 3.6 + w ? fitted(o, NOSE, lowered(o.e)) : null;
    if (last && o.e > 4 + w) return last;
    const c = carried(bringer(o.e), 1.15 + hefts(o.e, 2.2 + w), 0);
    return last ? blend(c, last, smooth(3.6 + w, 4 + w, o.e)) : c;
  };

  // One at each end of it, `s` 1 for the one on the garage side, who is a beat behind the other.
  const mate = (s: 1 | -1): Player => {
    const b = s > 0 ? LAG : 0;
    const pin = (o: Stop): P3 => onPin(o, 'nose', s, p3(2.2, 0.25 + rise(o, 2.2), s * 0.085), bites);
    // With the time for it, in long strokes.
    const wipes = (o: Stop): P3 => wipe(o, p3(long ? 2.12 : 2.2, 0.22 + rise(o, 2.1), s * 0.1), long ? 0.12 : 0.04, s);
    // The front corner of its end plate, and further back along it.
    const [corner, plate]: P3[] = [[0.31, -0.03, s * 0.74], [0.12, 0.03, s * 0.77]];
    /** It is handed on past them: it slides through their hands as far as its back end. Where it is bent, so is what they hold. */
    const passed = ([x, y, z]: P3) => (o: Stop): P3 => {
      const v = old(o);
      return on(v, crumpled('nose', [x - clamp(v[0] - NOSE[0], 0, 0.24), y, z]));
    };
    const post = [2.6, s * 0.55];
    /** At the end of it, and no further ahead than that when it goes. */
    const ends = (o: Stop): Vec => p2(upTo(old(o)[0] + 0.38, 2.56, 0.06), s * 1.17);
    /** The one on the garage side keeps out from under it as it goes by, or has the stub of it to put away. */
    const has = !bent && s > 0;
    const helps = long && s > 0;
    const cleans = bent && s < 0;
    const back = 2.02;
    /** The one who helps has the end of the old one until it is put down, and goes from there to whoever has the new one, shoulder to shoulder with him. */
    const goes = bent ? 3.02 : 2.2;
    const abreast = (o: Stop): Vec => {
      const m = bringer(o.e);
      // Round behind it on his way there, and not into the end of it.
      const off = 0.25 * (1 - smooth(goes + 0.6, goes + 1.3, o.e));
      return p2(m[0] + Math.sin(m[2]) * 0.58 - Math.cos(m[2]) * off, m[1] - Math.cos(m[2]) * 0.58 - Math.sin(m[2]) * off);
    };
    /** At the garage end of it all the way there, and no further in than whatever stands there. */
    const farEnd = (o: Stop): Vec => {
      const q = beside(old, 0, s * 1.1)(o);
      return p2(q[0], Math.min(q[1], 2.3));
    };
    /** Up from the threads, between two goes at them, to see where the new one is. */
    const glances = (e: number): boolean => waits.some(at => e > at + 0.3 && e < at + 0.72);
    const [lets, joins, leaves] = [helps && bent ? 2.92 : 1.8 + b, 3.84 + w + b, HOME + DONE.leaves + b / 2];
    const slaps = HOME + DONE.slap + b / 2;
    /** At its end of the new one as it comes, but never out where the one with the jack is. */
    const meets = (o: Stop): Vec => {
      const q = on(fresh(o), [0.3, 0, s * 1.13]);
      return p2(Math.min(q[0], 3.15), s * Math.max(1.13, s * q[2]));
    };
    // Beckons the new one in.
    const waves = (o: Stop, m: Me): P3 => by(m, 0.36, -s * 0.24, 1.42 + Math.sin(o.e * 11) * 0.09);
    const frees = (s > 0 ? 3.04 : 3.3) + w;
    // The one with the ratchet in it, all the way through; and the other.
    const near: Hands = [
      KNEES[s > 0 ? 1 : 0], [0.2, 0.24, pin], ...when<P3 | null>(bent, [0.92, 0.24, passed(corner)], [lets, 0.2, null]), ...when<P3 | null>(cleans, [back + 0.34, 0.25, pin]),
      ...when<P3 | null>(has, [0.55, 0.08, part(old, STUB.nose.holds[1])], [1.72, 0.2, null]), helps ? [goes + 0.75, 0.35, under(fresh, -1, 0.13)] : [frees, 0.2, null], [joins, 0.28, part(fresh, corner)], [HOME - 0.14, 0.16, pin], [leaves, 0.22, null]
    ];
    const other: Hands = [
      KNEES[s > 0 ? 0 : 1], [0.24, bent ? 0.32 : 0.26, bent ? passed(plate) : has ? part(old, STUB.nose.holds[0]) : wipes], ...when<P3 | null>(bent, [lets, 0.2, null]), ...when<P3 | null>(cleans, [back + 0.36, 0.25, wipes]), ...when<P3 | null>(bent && s > 0 && !helps, [2.3, 0.35, waves], [2.95, 0.3, null]),
      ...when<P3 | null>(has, [1.72, 0.2, null]), ...when<P3 | null>(has && !helps, [1.98, 0.26, waves]), helps ? [goes + 0.75, 0.35, under(fresh, 1, 0.13)] : [frees, 0.2, null], [joins, 0.28, part(fresh, plate)], [slaps - 0.16, 0.12, o => pat(o, slaps - 0.15, on(fresh(o), [0.27, -0.06, s * 0.42]))], ...throws(slaps + 0.06, s, 0.06), [leaves + 0.5, 0.3, null]
    ];
    return play({
      at: [[START, 0, [2.78, s * 2.1]], [0.02, 0.5, post], ...when<Vec>(bent, [0.8, 0.36, ends]), ...when<Vec>(cleans, [back, 0.4, post]), ...when<Vec>(has, [0.7, 0.5, o => p2(stub(o.e)[0] + 0.46 * smooth(0.66, 1, o.e) - 0.1, -upTo(0.46 - stub(o.e)[2], -0.62))], [1.82, 0.4, [2.66, 1.42]]), ...when<Vec>(helps && bent, [1.8, 0.3, farEnd]), ...when<Vec>(helps, [goes, 1.1, abreast]), ...when<Vec>(s > 0 && !helps, [3.04 + w, 0.44, [2.66, 1.9]]), [(s > 0 ? 3.64 : 3.4) + w, 0.46, meets], [4.8 + w, 0.32, post], [leaves, 0.46, [2.78, s * AWAY]]],
      a: [[START, 0, to(2.5, 0)], [0.02, 0.36, to(2.1, 0)], ...when<number>(bent, [0.8, 0.36, to(2.3, 0)], [1.8, 0.4, toward(beside(old, 0, 0))]), ...when<number>(cleans, [back, 0.4, to(2.1, 0)]), ...when<number>(has, [0.72, 0.4, toward(beside(old, 0, 0))], [1.86, 0.36, toward(beside(fresh, 0, 0))]), ...when<number>(helps, [goes, 0.5, o => bringer(o.e)[2]]), ...when<number>(bent && s > 0 && !helps, [2.32, 0.4, toward(beside(fresh, 0, 0))]), [3.4 + w + b, 0.4, toward(beside(fresh, 0.12, 0))], [4.94 + w, 0.3, to(2.1, 0)], [leaves, 0.4, to(0.4, 0)]],
      hip: [[START, 0, [0.72]], [0.06, 0.36, [0.5]], ...when<Vec>(bent, [0.8, 0.4, [0.62]], [1.84, 0.4, [0.92]]), ...when<Vec>(has, [0.68, 0.4, [0.86]], [1.36, 0.36, [0.6]], [1.8, 0.36, [0.92]]), ...when<Vec>(cleans, [back + 0.08, 0.4, [0.5]]), [(s > 0 ? 3.06 : 3.32) + w, 0.36, [0.92]], [4.36 + w, 0.4, [0.5]], [leaves - 0.05, 0.42, [0.92]]],
      left: s > 0 ? other : near, right: s > 0 ? near : other, up: o => helps && o.e > goes + 0.8 && o.e < joins, waits: o => smooth(leaves + 0.5, leaves + 0.9, o.e) + (helps ? Math.max(0, smooth(goes + 1, goes + 1.4, o.e) - smooth(1.8 + w, 2.1 + w, o.e)) : 0), shakes: o => (s > 0 && o.e > 1 && o.e < HOME ? 0 : runs(o.e - b, bites)),
      look: o => (o.e < 0 ? sees(o) : o.e > leaves ? [0, 0.8, 0] : o.e > HOME - 0.05 || (o.e < OFF && !has) ? [2.15, 0.25, 0] : o.e > 3.3 + w || (s < 0 && glances(o.e)) ? part(fresh, [0, 0, 0])(o) : helps && o.e > goes ? AT_WHEELS : null)
    });
  };

  // On both hands, until the other two have it; and once the jack is out from in front, a push from there, and out of the light while they do it up.
  // On the way there he talks it down with the flat of a hand; and he leans on it until it is as good as fast.
  const talks = (o: Stop, m: Me): P3 => by(m, 0.46, -0.16, 1.02 - 0.24 * smooth(4.24 + w, 4.7 + w, o.e) + 0.05 * Math.sin(o.e * 22));
  const grip = (s: 1 | -1): Hands => [[START, 0, under(fresh, s)], [4.12 + w, 0.16, s < 0 ? talks : null], [4.5 + w, 0.42, part(fresh, [0.34, -0.05, s * 0.22])], ...(s < 0 ? throws(HOME + 0.66, s, 0.22) : [[HOME + 0.45, 0.28, null] as Go<P3 | null>]), [HOME + 1.17, 0.3, null]];
  const bring = play({
    at: [[START, 0, o => bringer(o.e)], [4.24 + w, 0.36, [3.5, 0.72]], [4.62 + w, 0.36, [3.08, 0.03]], [5.56 + w, 0.4, [3.72, 0.72]], [5.96 + w, 0.6, [3.78, 2.02]]],
    a: [[START, 0, o => bringer(o.e)[2]], [4.3 + w, 0.4, to(2.2, 0)]],
    hip: [[START, 0, [0.92]], [4.38 + w, 0.44, [0.5]], [5.52 + w, 0.36, [0.92]]],
    left: grip(1), right: grip(-1), wide: true, up: o => o.e < 4.2 + w, waits: o => Math.max(0, smooth(0, 0.5, o.e) - smooth(1.6 + w, 2.1 + w, o.e)) + smooth(6.2 + w, 6.6 + w, o.e), look: o => (o.e < 0 ? sees(o) : long && o.e > 1 && o.e < 2.2 + w ? AT_WHEELS : part(fresh, [0, 0, 0])(o))
  });
  /** Under it until it is over, and then by its back edge, which is on top by then. */
  const takes = (s: 1 | -1): Hands => [
    KNEES[s > 0 ? 0 : 1], [1.2, 0.3, (_, m) => by(m, 0.4, 0.2 * s, 0.95)], [1.5, 0.3, under(old, s)],
    [2.95, 0.25, o => on(old(o), leans(o) ? [-0.33, 0.13, 0.28 * s] : [0.31, -0.06, 0.28 * s])], [3.46, 0.25, null]
  ];
  const take = play({
    at: [[START, 0, o => took(o)]],
    a: [[START, 0, o => taker(o.e)[2]]],
    hip: [[START, 0, [0.7]], [0.55, 0.4, [0.92]], [2.95, 0.38, [0.7]], [3.48, 0.34, [0.92]]],
    left: takes(1), right: takes(-1), waits: o => smooth(4.1, 4.5, o.e), up: o => o.e > 1.4 && o.e < 3.02,
    look: o => (o.e < 0 ? sees(o) : o.e > 3.7 ? [2.2, 0.4, 0] : on(old(o), [0, 0, 0]))
  });
  return { old, fresh, off: OFF, home: HOME, bites, his: bent ? bites.filter(([at]) => !waits.includes(at)) : hisOf(bites, HOME), people: [mate(-1), mate(1), bring, ...(bent ? [take] : [])] };
}

/**
 * The rear one sits on two necks with its end plates pinned to the beam below. It
 * goes straight up, back over the jack's lever and across to whoever is on the garage
 * side, who stands it on its end by the wall; the new one comes the same way round.
 */
function tailJob(bent: boolean, later: number, wait: number): Job {
  const w = later - (bent ? 0 : SOONER);
  /** Whatever is done with the old one is on this clock. */
  const u = wait;
  const OFF = bent ? 1.04 + u : 0.68;
  const HOME = 5.12 + w;
  const bites: Bite[] = [...(bent ? [[0.46, 0.66], [0.74 + u, 0.92 + u]] : [[0.47, 0.65], [1.0, 1.2]]) as Bite[], ...DONE.bites.map(([a, b]): Bite => [HOME + a, HOME + b])];
  const taker = glide([[1.9 + u, -3, 1.3, -1.4], [2.3 + u, -2.98, 1.54, -1.55], [2.55 + u, -2.97, 1.74, -1.62], [3 + u, -2.86, 2.3, -2.7], [3.28 + u, -2.88, 2.48, -3.14], [3.45 + u, -2.88, 2.48, -3.14]]);
  // He sets off with it in time to be there when there is room for it, and then does not stop before he is: nobody stands about with a wing.
  const bringer = glide([[2.4 + w, bent ? -5.5 : -5.15, bent ? 2.2 : 2, -1.2], [3 + w, -4.82, 1.16, -0.35], [3.5 + w, -4.24, 0.86, -0.05], [4.05 + w, -3.72, 0.52, 0], [4.2 + w, -3.72, 0.52, 0]]);
  /** What is left of one that is gone: the end plate on the garage side and a piece of what it carried. Up off its pins, and round with whoever has it, who turns his back on the car and stands it down behind it. */
  const stub = glide([[OFF, -2.1, 0.72, 0, 0, 0], [0.78, -2.14, 0.86, -0.05, 0, 0], [0.88, -2.3, 0.94, -0.02, 0.05, 0.02], [1.16, -3, 0.95, 0.42, 0.61, 0.1], [1.46, -3.42, 0.78, 1.15, 1.31, 0.1], [1.74, -3.46, 0.43, 1.6, 1.66, 0]]);
  // A little sooner where the tyres are stacked behind.
  const took = (o: Stop, e = o.e): Vec => {
    const m = taker(e);
    return p3(m[0], m[1] - (o.dz + (o.dx < -0.6 ? 0.25 : 0)) * smooth(2.6 + u, 3.2 + u, e), m[2]);
  };
  const drawn = glide([[OFF, 0, 0, 0, 0, 0], [1.44 + u, 0, 0.36, 0, 0, 0], [1.9 + u, -0.52, 0.72, 0.05, 0.08, 0], [2.25 + u, -0.8, 0.62, 0.42, 0.6, 0], [2.75 + u, -0.86, 0.42, 1.1, 1.57, 0]]);
  const stood = glide([[2.2 + u, 1.25, 0.6], [2.6 + u, 1.15, 0.6], [3 + u, 0.85, 0.54], [3.2 + u, 0.76, 0.52], [3.45 + u, 0.52, 0.52]]);
  const old: Wing = o => {
    if (o.e < OFF) return fitted(o, TAIL, p5(0.004 * Math.sin(o.e * 71) * runs(o.e, bites), 0, 0, 0, 0));
    if (!bent) {
      const p = stub(o.e);
      return mixed(fitted(o, TAIL), p6(p[0], p[1], p[2], p[3], 0, p[4]), smooth(OFF, 0.78, o.e));
    }
    const first = o.e < 2.7 + u ? fitted(o, TAIL, drawn(o.e)) : null;
    if (first && o.e < 2.2 + u) return first;
    // Upright in front of them, one end up.
    const m = took(o, Math.min(o.e, 3.45 + u));
    const v = stood(o.e);
    const c = p6(m[0] + Math.cos(m[2]) * v[1], v[0], m[1] + Math.sin(m[2]) * v[1], -TAU - m[2], TAU, 0);
    return first ? blend(first, c, smooth(2.2 + u, 2.7 + u, o.e)) : c;
  };
  // Over it, down to a hand's breadth above where it sits, put right by a finger or two, and pressed home.
  const lowered = glide([[3.65 + w, -1, 0.6, 0.54, 0, 0], [4.06 + w, -0.94, 0.6, 0.5, 0, 0], [4.26 + w, -0.8, 0.64, 0.34, 0, 0], [4.54 + w, -0.18, 0.62, 0, 0, 0], [4.66 + w, 0.01, 0.42, 0, 0, 0], [4.78 + w, 0.03, 0.2, 0.02, 0.02, 0.02], [4.88 + w, -0.02, 0.12, -0.015, -0.015, 0], [4.99 + w, 0.004, 0.09, 0, 0, 0], [5.09 + w, 0, 0.004, 0, 0, 0], [HOME, 0, 0, 0, 0, 0]]);
  const brought = glide([[3.1 + w, 1.12, -0.2], [3.6 + w, 1.47, 0], [4.1 + w, 1.42, 0]]);
  const fresh: Wing = o => {
    if (o.e >= HOME) return done(o, TAIL, HOME, bites);
    const last = o.e > 3.65 + w ? fitted(o, TAIL, lowered(o.e)) : null;
    if (last && o.e > 4.06 + w) return last;
    const m = bringer(o.e);
    const v = brought(o.e);
    const c = p6(m[0] + Math.cos(m[2]) * 0.7, v[0] + hefts(o.e, 2.4 + w), m[1] + Math.sin(m[2]) * 0.7, -m[2], 0, v[1]);
    return last ? blend(c, last, smooth(3.65 + w, 4.06 + w, o.e)) : c;
  };

  const mate = (s: 1 | -1): Player => {
    const garage = s > 0;
    const b = garage ? LAG : 0;
    // Under the end plate, ahead and behind, and the back edge of it.
    const [fore, aft, back]: P3[] = [[0.13, -0.41, s * 0.51], [-0.2, -0.41, s * 0.51], [-0.3, 0.02, s * 0.52]];
    const pin = (o: Stop): P3 => onPin(o, 'tail', s, p3(-2.1, 0.42 + rise(o, -2.1), s * 0.53), bites);
    const beam = (o: Stop): P3 => wipe(o, p3(-2.24, 0.52 + rise(o, -2.1), s * 0.36), 0.05, s);
    const post = [-2.56, s * 0.98];
    /** With the stub of one to put away. */
    const has = garage && !bent;
    const [lets, joins, leaves] = [(garage ? 3.44 : 2.34) + u, (garage && bent ? 3.92 : 3.98) + w + b, HOME + DONE.leaves + b / 2];
    const slaps = HOME + DONE.slap + b / 2;
    /** Not with a foot in what he has just put down. */
    const clears = (v: Vec): Vec => p2(has ? -upTo(-v[0], 2.5) : v[0], v[1]);
    /** This way with it: the arm that is towards whoever comes, drawn in again and again. */
    const waves = (o: Stop, m: Me): P3 => by(m, 0.42 - 0.12 * Math.sin(o.e * 11), -s * 0.12, 1.36 + 0.1 * Math.sin(o.e * 11));
    // The other hand goes over what the wing sits on until the new one is there, on the lane's side; whoever had the old one has just come from the wall.
    const [turns, meets] = [garage ? (bent ? 3.5 + w : Math.max(3.4 + w, 1.8)) : 3.2 + w, garage ? (bent ? 3.7 + w : Math.max(3.44 + w, 2.02)) : 3.62 + w];
    // The one with the ratchet in it, all the way through; and the other.
    const near: Hands = [
      KNEES[garage ? 1 : 0], [0.2, 0.24, pin], ...when<P3 | null>(bent, [0.92 + u, 0.18, part(old, crumpled('tail', fore))], ...when<P3 | null>(garage, [1.46 + u, 0.24, part(old, [0.3, 0, 0.5])], [2.18 + u, 0.26, part(old, [0.24, 0.14, -0.12])]), [lets, 0.22, null], ...when<P3 | null>(!garage, [2.72 + u, 0.25, pin])),
      ...when<P3 | null>(has, [0.55, 0.08, part(old, STUB.tail.holds[1])], [1.74, 0.16, null]), [meets, 0.2, null], [joins, 0.24, part(fresh, fore)], [HOME - 0.12, 0.15, pin], [leaves, 0.22, null]
    ];
    const other: Hands = [
      KNEES[garage ? 0 : 1], [0.24, bent ? 0.32 : 0.26, bent ? part(old, crumpled('tail', back)) : has ? part(old, STUB.tail.holds[0]) : beam], ...when<P3 | null>(bent, [0.88 + u, 0.2, part(old, crumpled('tail', aft))], ...when<P3 | null>(garage, [1.72 + u, 0.24, part(old, [-0.3, 0, 0.5])], [2.36 + u, 0.26, part(old, [-0.34, 0.15, -0.12])]), [lets, 0.22, null], ...when<P3 | null>(!garage, [2.72 + u, 0.25, beam])),
      [turns, 0.22, waves], [joins - 0.02, 0.24, part(fresh, aft)], [4.98 + w, 0.14, part(fresh, back)], [slaps - 0.16, 0.12, o => pat(o, slaps - 0.15, on(fresh(o), [0, (o.plate ?? 1) + 0.02 - TAIL[1], s * 0.49]))], ...throws(slaps + 0.05, s, 0.05), [leaves + 0.5, 0.3, null]
    ];
    return play({
      at: [
        [START, 0, [-2.85, s * 2.1]], [0.02, 0.46, post], ...when<Vec>(bent, [1.4 + u, 0.4, beside(old, -0.2, s * 1.02)], ...when<Vec>(garage, [1.95 + u, 0.35, o => took(o)]), ...when<Vec>(!garage, [2.04 + u, 0.36, [-2.95, -0.8]], [2.6 + u, 0.45, post])),
        ...when<Vec>(has, [0.7, 0.9, [-2.57, 1.49]]), ...when<Vec>(garage, [bent ? Math.max(3.5 + w, lets + 0.02) : Math.max(3.4 + w, 1.76), 0.27, bent ? [-2.76, 2] : [-2.5, 1.75]]), [(garage ? 3.8 : 3.56) + w, 0.4, o => clears(beside(fresh, -0.35, s * 1.04)(o))], [4.75 + w, 0.36, post], [leaves, 0.46, [-2.85, s * AWAY]]
      ],
      a: [
        [START, 0, to(-2.5, 0)], [0.02, 0.36, to(-2, s * 0.2)], ...when<number>(bent, [1.4 + u, 0.4, toward(beside(old, 0, 0))], ...when<number>(garage, [1.95 + u, 0.35, o => taker(o.e)[2]]), ...when<number>(!garage, [2.48 + u, 0.4, to(-2, s * 0.2)])),
        ...when<number>(has, [0.74, 0.3, toward(beside(old, 0, 0))]), [turns, 0.36, toward(beside(fresh, 0, 0))], [4.75 + w, 0.36, to(-2, s * 0.2)], [leaves, 0.4, to(-0.2, 0)]
      ],
      hip: [[START, 0, [0.72]], [0.06, 0.36, [0.56]], ...when<Vec>(bent, [1.04 + u, 0.4, [0.92]], ...when<Vec>(garage, [3 + u, 0.36, [0.7]]), ...when<Vec>(!garage, [2.5 + u, 0.4, [0.62]])), ...when<Vec>(has, [0.62, 0.24, [0.86]], [1.08, 0.3, [0.6]]), [turns, 0.34, [0.92]], [4.48 + w, 0.34, [0.56]], [leaves - 0.05, 0.4, [0.92]]],
      left: garage ? other : near, right: garage ? near : other, waits: o => smooth(leaves + 0.5, leaves + 0.9, o.e), shakes: o => (has && o.e > 0.8 && o.e < 1.4 ? 0 : runs(o.e - b, bites)),
      look: o => (o.e < 0 ? sees(o) : o.e > leaves ? [0, 0.8, 0] : o.e > HOME - 0.05 ? [-2.1, 0.5, s * 0.5] : o.e > turns ? part(fresh, [0, 0, 0])(o) : null)
    });
  };
  // By both ends, until the others have it.
  const grip = (s: 1 | -1): Hands => [[START, 0, part(fresh, [-0.29, -0.2, -s * 0.51])], [4.26 + w, 0.22, null], [4.7 + w, 0.3, HIPS[s > 0 ? 0 : 1][2]]];
  const bring = play({
    at: [[START, 0, o => bringer(o.e)], [4.3 + w, 0.7, [-5.2, 1.75]]],
    a: [[START, 0, o => bringer(o.e)[2]], [4.34 + w, 0.4, to(-2.2, 0)]],
    hip: [[START, 0, [0.92]]], left: grip(1), right: grip(-1), wide: true, waits: o => Math.max(0, smooth(0.2, 0.6, o.e) - smooth(2.1 + w, 2.4 + w, o.e)) + smooth(5 + w, 5.4 + w, o.e), look: o => (o.e < 0 ? sees(o) : part(fresh, [0, 0, 0])(o))
  });
  return { old, fresh, off: OFF, home: HOME, bites, his: bent ? undefined : hisOf(bites, HOME), people: [mate(-1), mate(1), bring] };
}

/**
 * An engine that is unwell: the cover comes off it in the hands of one at either side, the one by the garage has it in his arms
 * while the other is at what was under it, and then it goes back on, is pressed home and slapped. Only with whole wings: else those
 * two have other things to do, and so has whoever watches.
 */
export const COVER: P3 = [-1.17, 0.74, 0];
/** Its lower edge, by which it is held: how far ahead and behind the middle, how high, and how far out. */
const EDGE = { ahead: 0.27, y: -0.1, z: 0.2 };
export const bares = (p: Plan): boolean => p.engine && p.front === 'fine' && p.rear === 'fine';
export const UNDONE = 1.1;
const covers = new Map<number, (e: number) => Vec>();
function coverOf(o: Stop): Piece | null {
  const home = o.T - 2.3;
  if (!bares(o.plan) || o.e < UNDONE || o.e >= home) return null;
  // Straight up off it, over to whoever has it, its back to him, and the same way home.
  if (!covers.has(o.T)) covers.set(o.T, glide([
    [UNDONE, 0, 0, 0, 0, 0], [1.42, 0, 0.4, 0.02, 0, 0], [1.7, 0.36, 0.5, 0.5, 0.45, 0], [1.98, 0.68, 0.4, 0.88, 1.05, 0], [home - 1.06, 0.68, 0.4, 0.88, 1.05, 0],
    [home - 0.72, 0.3, 0.52, 0.42, 0.4, 0], [home - 0.42, 0, 0.4, 0, 0, 0], [home - 0.26, 0, 0.34, 0, 0, 0], [home, 0, 0, 0, 0, 0]
  ]));
  return fitted(o, COVER, covers.get(o.T)!(o.e));
}
/**
 * What was wrong with it is a box of the ignition, burnt out: one hand pulls it and keeps it, the other has a new one off the belt,
 * pushes it home with the heel of the hand and turns the lever over it, twice. When each of those is, and where it sits.
 */
export const BOX = { out: 1.8, in: 2.72, turns: [2.95, 3.17], at: [-1.2, 0.835, -0.05] as P3 };
/** Behind him at his hip, and back from there to where he looks at it. */
const pulls = glide([[BOX.out, 0, 0, 0], [2.02, 0, 0.17, -0.13], [2.3, 0, 0.17, -0.4], [2.6, 0.02, 0.02, -0.56], [2.95, 0.04, 0, -0.58], [3.28, 0.14, -0.06, -0.68]]);
const puts = glide([[2.24, 0.6, 0.02, -0.62], [2.44, 0.28, 0.2, -0.34], [2.6, 0, 0.13, -0.03], [BOX.in, 0, 0, 0], [2.8, 0, 0, 0]]);
/** Where the old one is and the new one, by the way they are held. */
function boxesOf(o: Stop): Scene['boxes'] {
  if (!bares(o.plan) || o.e < UNDONE) return undefined;
  const from = (v: Vec): P3 => [BOX.at[0] + v[0], BOX.at[1] + v[1] + rise(o, -1), BOX.at[2] + v[2]];
  return { old: o.e < 3.3 ? from(pulls(o.e)) : null, fresh: o.e > 2.24 && o.e < o.T - 2.3 ? from(puts(o.e)) : null };
}
/** What somebody does who has a script for one stop, by how long that takes and whether the engine is unwell: written when it is first asked for. */
function written(name: string, o: Stop, write: (T: number, engine: boolean) => Player): Player {
  const had = room?.scripts.get(name);
  if (had && had.T === o.T && had.engine === o.plan.engine) return had.does;
  const does = write(o.T, o.plan.engine);
  room?.scripts.set(name, { T: o.T, engine: o.plan.engine, does });
  return does;
}
const engineer = (s: 1 | -1) => (T: number): Player => {
  const cover: Wing = o => coverOf(o) ?? fitted(o, COVER);
  const [near, back]: P3[] = [[EDGE.ahead, EDGE.y, s * EDGE.z], [-0.04, EDGE.y, s * EDGE.z]];
  // Ahead is to the left of the one on the lane side.
  const [left, right] = s < 0 ? [near, back] : [back, near];
  const home = T - 2.3;
  const post: Vec = [-0.76, s * 0.82];
  const carry = beside(cover, 0, 0);
  const slap = (o: Stop): P3 => pat(o, home + 0.04, on(fitted(o, COVER), [0.12, 0.1, s * 0.14]));
  // Its lead off first, and then by its top; and the new one the same way in.
  const top = (o: Stop): number => BOX.at[1] + rise(o, -1);
  const turned = (o: Stop): number => BOX.turns.reduce((n, at) => n + smooth(at - 0.09, at + 0.02, o.e) - smooth(at + 0.03, at + 0.14, o.e), 0);
  const over = (o: Stop, v: P3 | null | undefined, up: number): P3 => (v ? p3(v[0], v[1] + up, v[2]) : p3(BOX.at[0], top(o) + up, BOX.at[2]));
  // Leant on the body ahead of it with whichever hand has nothing to do.
  const leans = (o: Stop): P3 => p3(-0.76, 0.79 + rise(o, -0.8), -0.17);
  const works: [Go<P3 | null>[], Go<P3 | null>[]] = [
    [[1.36, 0.24, o => twist(o, p3(-1.02, top(o) - 0.03, -0.2))], [1.76, 0.16, o => leans(o)], [1.98, 0.24, o => over(o, boxesOf(o)?.fresh ?? p3(BOX.at[0] + 0.6, top(o) + 0.02, BOX.at[2] - 0.62), 0.075)], [2.82, 0.1, o => p3(BOX.at[0] + 0.05, top(o) + 0.1 + 0.03 * turned(o), BOX.at[2] - 0.05 + 0.13 * turned(o))], [3.24, 0.24, o => leans(o)]],
    [[1.36, 0.3, o => over(o, boxesOf(o)?.old, 0.075)]]
  ];
  const has = (side: 1 | -1): Hands => {
    const [mine, h] = side > 0 ? [left, 0] as const : [right, 1] as const;
    const list: Go<P3 | null>[] = [KNEES[h], [0.6, 0.4, part(cover, mine)]];
    if (s < 0) list.push(...works[h], [home - 0.5, 0.26, part(cover, mine)]);
    // By the ends of its lower edge, which is underneath once it is tipped over to him.
    else list.push([1.42, 0.24, part(cover, [h ? EDGE.ahead : -EDGE.ahead, EDGE.y, EDGE.z])], [home - 0.5, 0.24, part(cover, mine)]);
    if (side === -s) list.push([home + 0.04, 0.12, slap], ...throws(home + 0.42, side), [T - 0.95, 0.3, null]);
    else list.push([home + 0.4, 0.25, null]);
    return list;
  };
  const leaves = T - 1.3;
  return play({
    at: [[START, 0, [-0.03, s * 2.45]], [0.03, 0.4, [0.02, s * 1.4]], [0.3, 0.42, post], ...when<Vec>(s > 0, [1.4, 0.42, o => p2(carry(o)[0], carry(o)[1] + 0.42)], [home - 0.8, 0.4, post]), [leaves, 0.3, [-0.12, s * 1.35]], [leaves + 0.24, 0.42, [-0.03, s * 2.45]]],
    a: [[START, 0, -s * TAU], [0.1, 0.4, to(COVER[0], 0)], ...when<number>(s > 0, [1.4, 0.4, toward(carry)], [home - 0.8, 0.4, to(COVER[0], 0)]), [leaves + 0.1, 0.4, to(-0.2, 0)]],
    hip: [[START, 0, [0.72]], [0.1, 0.4, [0.86]], [leaves, 0.4, [0.92]]],
    left: has(1), right: has(-1), wide: true, waits: s > 0 ? o => smooth(2, 2.4, o.e) - smooth(home - 1.2, home - 0.9, o.e) : undefined,
    look: o => (o.e < 0 ? sees(o) : o.e > leaves ? AT_CAR : s > 0 && o.e > 1.9 && o.e < home - 1 ? AT_BOX : null)
  });
};
const [AT_CAR, AT_BOX]: P3[] = [[0, 0.8, 0], [-1, 0.75, -0.1]];
const [LANES, GARAGES] = [engineer(-1), engineer(1)];
const ENGINEERS: Record<number, Player> = { [-1]: o => written('lane', o, LANES)(o), 1: o => written('garage', o, GARAGES)(o) };
/**
 * An engine beside a wing keeps its cover, and is seen to through a lid in the side of that: pulled open, a hand in to the wrist, the ratchet
 * turned three times, out again and slammed with the flat of it. Seconds from its opening; where the lid is, on whichever side; how tall it is.
 */
export const LID = { turns: [0.36, 0.54, 0.72], out: 0.82, shut: 0.98, at: [-0.96, 0.688, 0.166] as P3, tall: 0.125, wide: 0.24, lean: 0.27 };
/** Which side of the car that is, for whoever is at it. */
export const lidSide = (p: Plan): 1 | -1 | 0 => (!p.engine || bares(p) ? 0 : tinkers(p) > 0 ? 1 : -1);
/** How far it is open, radians from shut. */
const lidOpen = (u: number): number => 2.3 * (smooth(0, 0.2, u) - smooth(LID.out + 0.03, LID.shut, u));
/** The hand that does it: undoing its catches first, and at whatever else there is afterwards. */
function mending(o: Stop): P3 {
  const s = lidSide(o.plan) || 1;
  const u = o.e - (o.mends ?? 3);
  const [x, foot, z] = LID.at;
  const y = foot + rise(o, x);
  /** On the outside of the lid, so far up it. */
  const upon = (q: number, off = 0.02): P3 => {
    const a = lidOpen(u) - LID.lean;
    return p3(x, y + q * Math.cos(a) - off * Math.sin(a), s * (z + q * Math.sin(a) + off * Math.cos(a)));
  };
  const catches = (): P3 => twist(o, p3(x + 0.05 * Math.sin(o.e * 2.2), y + LID.tall + 0.01, s * (z - 0.02)));
  if (u < -0.12) return catches();
  if (u < 0.26) return mix(mix(catches(), upon(LID.tall), smooth(-0.12, 0, u)), p3(x, y + 0.1, s * (z + 0.1)), smooth(0.12, 0.26, u));
  if (u < LID.out) {
    // In there it is seen by the wrist, which goes round with it, a quarter turn and back.
    const turn = LID.turns.reduce((n, at) => n + smooth(at - 0.08, at + 0.02, u) - smooth(at + 0.02, at + 0.1, u), 0);
    return mix(p3(x, y + 0.1, s * (z + 0.1)), p3(x + 0.035 * turn - 0.015, y + 0.065 + 0.03 * turn, s * (z - 0.045)), smooth(0.24, 0.35, u));
  }
  if (u < LID.shut + 0.3) return mix(p3(x, y + 0.065, s * (z - 0.045)), upon(LID.tall * 0.6), smooth(LID.out, LID.out + 0.08, u));
  return mix(upon(LID.tall * 0.6), wipe(o, p3(x - 0.02, y + LID.tall * 0.7, s * (z - 0.015)), 0.035), smooth(LID.shut + 0.3, LID.shut + 0.5, u));
}
/** An engine that is seen to beside a new rear wing: by one from the garage's side, from first to last, and no further forward than the pictures of that end go. */
const tinkering = (T: number): Player => {
  const leaves = T - 1.3;
  const top = (o: Stop): number => 0.79 + rise(o, -1);
  return play({
    at: [[START, 0, [-0.03, 2.5]], [0.03, 0.4, [0.02, 1.4]], [0.3, 0.42, [-0.76, 0.84]], [leaves, 0.3, [-0.12, 1.35]], [leaves + 0.24, 0.42, [-0.03, 2.45]]],
    a: [[START, 0, -TAU], [0.1, 0.4, to(COVER[0], 0)], [leaves + 0.1, 0.4, to(-0.2, 0)]],
    hip: [[START, 0, [0.72]], [0.1, 0.4, [0.86]], [leaves, 0.4, [0.92]]],
    left: [KNEES[0], [0.6, 0.35, o => wipe(o, p3(-1.14, top(o), 0.27), 0.03)], [leaves - 0.05, 0.25, null]],
    right: [KNEES[1], [0.45, 0.3, mending], [leaves - 0.05, 0.25, null]],
    look: o => (o.e < 0 ? sees(o) : o.e > leaves ? AT_CAR : AT_TINKER)
  });
};
function lidOf(o: Stop): Scene['lid'] {
  const [side, open] = [lidSide(o.plan), lidOpen(o.e - (o.mends ?? 3))];
  // From the first picture of the crew to the last of them, or it would be seen to come and to go.
  return side && o.e > 0.3 && o.e < o.T - 1.15 ? { at: p3(LID.at[0], LID.at[1] + rise(o, LID.at[0]), side * LID.at[2]), open, side } : null;
}
const AT_TINKER: P3 = [-1, 0.79, 0.1];
const tinker: Player = o => written('tinker', o, tinkering)(o);
/** Who that is: whoever cleans the visor, or has the bottle where a new nose needs him, or none of them (-1) with an old one to carry off as well; then it is whoever brought the wheel beside it (`corner`). */
export const tinkers = (p: Plan): number => (!p.engine || p.rear === 'fine' || p.front === 'bent' ? -1 : p.front === 'fine' ? VISOR : FIRE);

const made = new Map<string, Job>();
/** Worked out once for each way it can go. */
function wingOf(p: Plan, k: 'front' | 'rear'): Job | null {
  if (p[k] === 'fine') return null;
  const bent = p[k] === 'bent';
  const { [k]: later, off } = queued(p);
  const mending = later + (k === 'front' ? mendsFront(p) : 0);
  const id = `${k}${bent}${mending}${off}`;
  if (!made.has(id)) made.set(id, k === 'front' ? noseJob(bent, mending) : tailJob(bent, mending, off));
  return made.get(id)!;
}

// ---- wheels --------------------------------------------------------------------

/**
 * No two corners keep the same time: how much later than the first of them each sets to work, and how much longer it then takes over its
 * new wheel. Which corner is the quick one changes from stop to stop (`luckOf`), and the last of them is never any later than this has it.
 * Those at the back are done first, since the tail is what comes down first.
 */
export const MANNERS: readonly (readonly (readonly [number, number])[])[] = [
  [[0.27, 0.01], [0.18, 0.02], [0.1, 0.03], [0, 0.03]],
  [[0.17, 0.02], [0.27, 0.01], [0, 0.05], [0.09, 0.03]],
  [[0, 0.05], [0.27, 0.01], [0.08, 0.04], [0.16, 0.02]],
  [[0.27, 0.01], [0, 0.05], [0.16, 0.02], [0.07, 0.05]]
];
/** What the crew make of a stop: dead on its marks, as it should be, well off them, or done and then kept there by somebody else. */
export type Mood = 'perfect' | 'good' | 'poor' | 'held';
/** The one place that says so, for whoever draws them, sounds them or stands about in the garage: from what the rules have already worked out. */
export const moodOf = (p: { off: number; gain?: number; late: number; fine?: number }, kept = 0): Mood =>
  kept > 0.3 ? 'held' : (p.gain ?? 0) > 0 ? 'perfect' : p.late > (p.fine ?? 0) ? 'poor' : 'good';
/** Which of them it is: nobody stops in the same place twice, so where the car stands says it, to whoever draws the stop and whoever sounds it alike. */
export const luckOf = (off: number): number => Math.floor(Math.abs(off) * 1000) % MANNERS.length;
const manner = (o: Stop, w: number): readonly [number, number] => MANNERS[(o.luck ?? 0) % MANNERS.length][w];
/**
 * The count to the go: four arms up, one corner after another, and the board on the fifth beat. Always the same and evenly, whatever has
 * been done to the car, so that whoever drives learns it by heart; `BEAT` is the seconds between two of them. The last falls just before
 * the board may be held (`BOARD` in `race.ts`), and so a car that is kept has had all four. Read by the hands and by the ear.
 */
export const BEAT = 0.28;
/** How many beats before the board each corner has its own: the front before the back, which is nearest to whoever watches from behind, and of either pair the one that is done first. */
export function countOf(luck: number): readonly number[] {
  const [a, b, c, d] = MANNERS[luck % MANNERS.length].map(([from, longer]) => from + longer);
  return [a < b ? 4 : 3, a < b ? 3 : 4, c <= d ? 2 : 1, c <= d ? 1 : 2];
}
/**
 * Now and then, about one stop in five, a new nut does not take at the first try and the gun goes back on it: at the front, at the corner
 * that has the time for it, so that it is a fright and costs nothing. By where the car stands like the rest of it, and only with nothing broken. -1 is no corner.
 */
export function snagOf(off: number, plan: Plan): number {
  const n = Math.floor(Math.abs(off) * 1000);
  if (Math.floor(n / MANNERS.length) % 5 !== 1 || plan.front !== 'fine' || plan.rear !== 'fine' || plan.engine || plan.wheels.some(w => w !== 'fine')) return -1;
  return countOf(luckOf(off)).indexOf(4);
}
/** The car's own wheel is off it between these, and it is the crew's wheels that are drawn. */
export const OFF = 1.14;
export const ON = 2.12;
/** How far a palm is off the rubber it has hold of: a little into it, since a hand that is half closed is held that much clear of what it has. */
const HELD = -0.004;
/** A wheel hangs by this much of what the car is raised. */
const DROOP = 0.25;
/** How far off the ground a wheel is that is on an end raised by so much: never under it, however far the car goes down on its springs. */
export const hung = (lift: number): number => Math.max(0, lift) * (1 - DROOP);

/** Where that clock waits for the car to go up: the gun is off the nut, and nobody has set himself in motion yet. */
const HOLDS_AT = 1.04;
/**
 * The time at a corner, twice: for what comes off, and for what goes on. Both run with
 * the clock but for the wait until the car is up, and until what is broken there is mended.
 */
export function clocks(o: Stop, w: number): [number, number] {
  const its = manner(o, w);
  const e = o.e - its[0];
  const off = Math.max(Math.min(e, HOLDS_AT), e - (w < 2 && o.plan.front === 'bent' ? WAIT : 0));
  return p2(off, Math.max(Math.min(off, 1.4), off - MENDING[o.plan.wheels[w]] - its[1])) as [number, number];
}
/** When a corner is `p` seconds into its change. */
const reaches = (o: Stop, w: number, p: number): number => p + manner(o, w)[0] + (p > 1.4 ? manner(o, w)[1] : 0) + (w < 2 && o.plan.front === 'bent' ? WAIT : 0) + MENDING[o.plan.wheels[w]];

/** From the middle of the gun to the end of its socket, and to the butt. */
export const GUN = { nose: 0.29, tail: 0.165, r: 0.07 };
/** How far out from the middle of the wheel its nut is, for a front and a rear. */
const NUT = { front: 0.135, rear: 0.17 };

/** Somebody at a corner. Places are measured from the hub: `x` towards the near end of the car, where the gunner kneels, `y` up from the ground, `z` out from the car. */
interface Post { x: number; z: number; turn: number; hip: number; hands: [P3, P3] | null }
export interface Corner {
  old: P3 | null;
  fresh: { at: P3; turn: number } | null;
  gun: { at: P3; turn: number; tip: number };
  gunner: Post;
  puller: Post;
  fitter: Post;
}

/** Something that is let go of: away at once, and then slower and slower. */
const freed = (a: number, b: number, v: number): number => 1 - (1 - clamp((v - a) / (b - a), 0, 1)) ** 1.6;
/** When the gun bites on the old nut and it breaks, and the same on the new one. */
const BITES = [[0.46, 0.84], [2.24, 2.62]] as const;
/** The same for a nut that is let go of too soon, and that much later than the others it is home. */
const TWICE = [[0.46, 0.84], [2.24, 2.4], [2.54, 2.76]] as const;
export const SNAG = 0.14;

const post = (): Post => ({ x: 0, z: 0, turn: 0, hip: 0, hands: null });
const nobody = (): Corner => ({ old: null, fresh: null, gun: { at: [0, 0, 0], turn: 0, tip: 0 }, gunner: post(), puller: post(), fitter: post() });
/** Whoever is at a wheel is there now. */
function posted(p: Post, x: number, z: number, turn: number, hip: number, one: P3, other: P3): void {
  p.x = x;
  p.z = z;
  p.turn = turn;
  p.hip = hip;
  p.hands ??= [one, other];
  p.hands[0] = one;
  p.hands[1] = other;
}
/** A palm on the tread of a wheel, `h` round it from the ground. */
function palm(at: P3, r: number, turn: number, h: number): P3 {
  const c = Math.cos(turn);
  const n = Math.sin(turn);
  return p3(at[0] + (r + HELD) * Math.cos(h) * c - 0.02 * n, at[1] + (r + HELD) * Math.sin(h), at[2] + (r + HELD) * Math.cos(h) * n + 0.02 * c);
}
/** Both hands under a wheel, at four and at eight o'clock with their palms on the rubber, which is how a weight is carried; with less of `low` the first of them goes round the tread to the top. */
const [first, second] = [(low: number): number => 1.45 - 1.8 * low, (low: number): number => Math.PI + 0.35 * low - 0.1 * (1 - low)];
/** A hand on what there is to mend behind a wheel. */
const inside = (q: number, y: number, half: number, x: number, k: number): P3 => p3(x + Math.sin(q * 7 + k) * 0.03, y + 0.05 + Math.cos(q * 5.2 + k) * 0.03, half * 0.3);

/**
 * `q` and `p` seconds into a change (`clocks`). `y` is the height of the hub, `r` and `half` the wheel's size, and `way` how whoever is
 * there goes about it: 0 swings the old wheel out low and has the new one home at once, 1 lifts it and has to feel for the pegs.
 */
export function wheelwork(q: number, p: number, state: State, rear: boolean, y: number, r: number, half: number, way = 0, snag = false, into: Corner = nobody()): Corner {
  const gone = state === 'gone';
  const nut = (rear ? NUT.rear : NUT.front) + GUN.nose;
  const works = snag ? TWICE : BITES;
  const home2 = BITES[1][1] + (snag ? SNAG : 0);
  // On the nut from the moment they are there, until it is loose; and again as soon as there is a new wheel on.
  const hit = Math.max(gone ? 0 : 1 - smooth(BITES[0][1], HOLDS_AT, q), smooth(1.98, 2.24, p) - (snag ? 0.7 * (smooth(2.38, 2.46, p) - smooth(2.46, 2.54, p)) : 0) - smooth(home2, home2 + 0.3, p));
  // Between the two it waits beside the wheel, not in front of it: a wheel has to come past.
  // It is five kilograms, and with a while to wait it is shifted about.
  const rest = p3(r + 0.215 + 0.012 * Math.sin(q * 1.9), y + 0.17 + 0.028 * Math.sin(q * 2.6), nut + 0.02);
  // Straight back off the nut before it goes to the side, and straight on to it.
  const back = Math.min(1, hit * 1.6);
  const gunAt = p3(rest[0] * (1 - back), rest[1] + (y - rest[1]) * back, rest[2] + 0.13 * smooth(0, 0.22, hit) - Math.max(0, hit - 0.625) * 0.4);
  // It kicks as it bites, its butt up and round about the nut it is on, and shudders until the nut is loose, or home; and that throws him back.
  let kick = 0;
  for (let k = gone ? 1 : 0; k < works.length; k++) {
    const from = works[k][0];
    const to = works[k][1];
    const t = (k ? p : q) - from;
    kick += (0.2 * Math.exp(-t * 11) * Number(t > 0) * Math.min(1, t / 0.04) + 0.05 * Math.sin(t * 58) * smooth(0, 0.05, t)) * (1 - smooth(to - from, to - from + 0.06, t));
  }
  const thrown = (gone ? 0 : rings(q - BITES[0][1], 11, 8)) + rings(p - home2, 11, 8) + (snag ? 1.8 * rings(p - TWICE[1][1], 9, 7) : 0);
  gunAt[1] += Math.sin(kick) * GUN.nose;
  const trigger = p3(gunAt[0] + 0.05, gunAt[1] - 0.12 + kick * 0.08, gunAt[2] + 0.07);
  const neck = p3(gunAt[0] + 0.02, gunAt[1] + 0.05, gunAt[2] - 0.05);
  // Off: straight out along the axle, back a pace with it, and down on its tread.
  const out = freed(OFF, 1.63, q);
  const down = smooth(1.56, 1.86, q);
  const away = (rear ? 1.17 : 1.1) + half;
  // Its weight is in their arms all at once: it drops as it comes off the end of the axle, is caught, and is on the ground with a bounce.
  const sags = clamp((q - OFF - 0.05) / 0.13, 0, 1) ** 1.6;
  const meets = clamp((q - 1.58) / 0.17, 0, 1) ** 2;
  const hops = 0.03 * Math.sin(Math.PI * clamp((q - 1.75) / 0.17, 0, 1)) + 0.008 * Math.sin(Math.PI * clamp((q - 1.92) / 0.1, 0, 1));
  const caught = Math.max(r + 0.012, y - 0.075 * sags + (0.01 + 0.035 * way) * smooth(OFF + 0.17, 1.55, q));
  const lies = p3(0, caught * (1 - meets) + (r + 0.004) * meets + hops, away * out);
  // They kneel beside it, clear of the gun, and get behind it as it comes: a step ahead of it, or it would be through their shins, but never further than their arms.
  const behind = smooth(1.16, 1.56, q);
  // Their weight is on it before it is loose, so that when it goes it comes as if let go of.
  const loads = smooth(0.62, 1.02, q) - smooth(OFF, 1.5, q);
  const backs = away * smooth(HOLDS_AT, 1.56, q) + half + 0.36 + 0.09 * behind + 0.05 * loads;

  // On: in from the side as the old one goes, square to the axle, and home along it. While he waits it is up on its edge and shuffled nearer.
  const across = smooth(1.42, 1.8, p);
  // Some have it on in one, and some feel for the pegs and push again.
  const feels = way * 0.17 * Math.sin(Math.PI * clamp((p - 1.88) / 0.2, 0, 1)) ** 2;
  const home = smooth(1.8, ON, p) - feels;
  const tips = smooth(0.5, 0.8, p) - smooth(1.36, 1.6, p);
  const start = p3(-(2 * r + 0.2), r + 0.004 + 0.04 * tips * Math.abs(Math.sin(p * 9)), half + 0.6 - 0.16 * smooth(1.2, 1.42, q));
  const ready = p3(0, y, half + 0.24);
  const comes = mix(start, ready, across);
  const brings = mix(comes, p3(0, y, 0), home);
  // He goes in after it in one step and stops as somebody does; it is his arms more than he that feel about for the pegs.
  const enters = smooth(1.8, ON, p) - 0.6 * feels;
  // Heaved up off the ground, a little too far, and let down on to the axle.
  brings[1] += 0.045 * Math.sin(Math.PI * smooth(1.5, 1.92, p));
  const turn = (0.3 + 0.16 * tips) * (1 - across);
  const letsGo = smooth(2.3, 2.68, p);

  // What there is to mend is behind where the wheel sits, and whoever has the gun puts it aside and goes in there.
  const mends = state === 'fine' ? 0 : (gone ? smooth(0.2, 0.5, q) : smooth(1.3, 1.6, q)) * (1 - smooth(1.4, 1.7, p));
  into.old = q > OFF && !gone ? lies : null;
  if (p >= ON) into.fresh = null;
  else {
    into.fresh ??= { at: brings, turn };
    into.fresh.at = brings;
    into.fresh.turn = turn;
  }
  into.gun.at = gunAt;
  into.gun.turn = 0.3 * (1 - back) + 0.3 * kick;
  into.gun.tip = kick;
  const waits = (1 - smooth(0, 1, back)) * (1 - mends);
  posted(
    // Back a little from it while he waits, so that he has it in front of him and not in his lap.
    into.gunner, r + 0.27 - 0.08 * mends + (rear ? 0.045 : 0.05) * waits, 0.6 - 0.06 * mends + 0.12 * thrown + 0.08 * kick + 0.12 * waits, -0.95 + 0.45 * waits, 0.5 + 0.03 * thrown + 0.1 * kick,
    mends ? mix(trigger, inside(q, y, half, 0.13, 0), mends) : trigger, mends ? mix(neck, inside(q, y, half, 0.02, 2), mends) : neck
  );
  if (gone) posted(into.puller, -0.28, 0.56, 0.4, 0.5, inside(q, y, half, -0.02, 4), inside(q, y, half, -0.15, 1));
  else {
    const held = p3(lies[0], lies[1], lies[2] + half * 0.15);
    const low = smooth(0.84, OFF - 0.02, q);
    posted(into.puller, -0.34 * (1 - behind), backs, 0.4 * (1 - behind), 0.55 - 0.05 * loads + (0.14 + 0.12 * way) * smooth(OFF, 1.55, q) - (0.14 + 0.12 * way) * down, palm(held, r, 0, first(low)), palm(held, r, 0, second(low)));
  }
  const low = 1 - smooth(1.99, 2.14, p);
  posted(
    into.fitter, (brings[0] - 0.18 - 0.16 * across) * (1 - letsGo) - 0.8 * letsGo, (comes[2] + half + (rear ? 0.32 : 0.33) - 0.04 * across) * (1 - enters) + 0.6 * enters + 0.55 * letsGo,
    0.1 + 0.3 * across * (1 - letsGo), 0.55 - 0.03 * tips + 0.06 * across * (1 - enters) + 0.12 * letsGo, palm(brings, r, turn, first(low)), palm(brings, r, turn, second(low))
  );
  return into;
}

/** Something that is carried, stood or lying about: which way its face or its nose points, and how far it is tipped over on to that. `who` has it, and `rolled` is how far a wheel has gone along the ground, metres. */
export interface Prop { at: P3; turn: number; tip: number; who: number; rolled?: number }
/** What the car has not got, or the crew have in hand: null is nowhere to be seen, and left out is wherever it was last. */
export interface Wheel { off: boolean; old?: Prop | null; fresh: Prop | null; gun: Prop }

/** Which hand is not the one on the trigger: the one that is nearer the car when they kneel at it. */
const freeHand = (w: number): 1 | -1 => (w === 0 || w === 3 ? 1 : -1);
/** The gun by the handle, its nose down and across; and where the hands are on it. */
const carriedGun = (m: Ask, w: number): Prop => prop(by(m, 0.34, -0.08 * freeHand(w), m.hip + 0.13), m.a - 0.5 * freeHand(w), 0.35, w * 3);
/** Where they are on it, from its middle: up from its axis and back towards the butt. The one round the handle, and the other under the motor in front of that, where there is room for a palm. */
export const GRASP = [[-0.125, 0.074], [-0.064, -0.045]] as const;
export const onGun = (g: Prop, h: 0 | 1): P3 => {
  const [up, back] = GRASP[h];
  const flat = up * Math.sin(g.tip) - back * Math.cos(g.tip);
  return p3(g.at[0] + flat * Math.cos(g.turn), g.at[1] + up * Math.cos(g.tip) + back * Math.sin(g.tip), g.at[2] + flat * Math.sin(g.turn));
};
const gunHand = (m: Ask, w: number, h: 0 | 1): P3 => onGun(carriedGun(m, w), h);
/** A gun as somebody has it who has got as far as `m` with what is asked of him, for whoever draws his hands: `trigger` is the hand round the handle, 0 for the left. */
export interface Gun { at: P3; turn: number; tip: number; trigger: 0 | 1; both: boolean }
/** Of the one at `i`, if he is one of those four, who are all moved by `x` and `z`. */
export function gunOf(s: Scene, men: readonly (Me & { hip: number })[], i: number, x = 0, z = 0): Gun | undefined {
  if (i > 11 || i % 3) return undefined;
  const { at, turn, tip } = s.wheels[i / 3].gun;
  const [ask, m] = [s.asks[i], men[i]];
  // Until he is at work it is where his hands are, and so it goes up and down with him.
  const here: P3 = [at[0] + x, at[1] + (ask.holds ? m.hip - ask.hip : 0), at[2] + z];
  return { at: ask.holds ? along(ask, m, here) : here, turn: turn + (ask.holds ? m.a - ask.a : 0), tip, trigger: freeHand(i / 3) > 0 ? 1 : 0, both: Boolean(ask.both) };
}
const LANE = (x = -14): P3 => p3(x, 1, -4.6);
/** How far the car has got from where it stood, or has still to come to there. */
const gone = (o: Stop): number => -o.togo - o.dx;
/** While they are still on their way to one that is well off its marks. */
const missed = (o: Stop): boolean => o.e < 0 && o.had !== undefined && Math.abs(o.dx) > 0.95;
/** Where that is, for whoever is watching it come or go. */
const sees = (o: Stop): P3 => {
  const x = clamp(gone(o), -90, 60);
  return p3(x, 0.8, -4 * smooth(6, 16, Math.abs(x)));
};

/** How the four corners go about it (`wheelwork`), changing places with whoever is quick. */
const WAYS = [0, 1, 1, 0];
/** Nobody at one corner does anything in time with another. */
const lagOf = (w: number): number => [0, 0.45, 0.8, 0.25][w];
/** The three at a wheel, and it. */
interface CornerWork { asks: [Ask, Ask, Ask]; wheel: Wheel }
function corner(o: Stop, w: number): CornerWork {
  let c = room?.corners[w];
  if (!c?.fits(o)) {
    c = cornerFor(o, w);
    if (room) room.corners[w] = c;
  }
  return c.does(o);
}
/** The same key, for one whose moment is put into it anew each time (`from`). */
type Late<T> = [number, number, At<T>];
/**
 * What they do there in one stop. All that a stop is known by from its beginning is worked out here and once: when each thing begins,
 * and who has what to do. What there is of it at a moment is in the few that `does` sets, and is only looked at by the scripts.
 */
function cornerFor({ T, plan, luck, snag }: Stop, w: number): Room['corners'][number] {
  const still = { e: 0, T, plan: { ...plan, wheels: [...plan.wheels] }, luck, snag } as Stop;
  const hub = HUBS[w];
  const rear = w > 1;
  const s = Math.sign(hub[2]);
  /** Towards the ends of the car, which is where there is room beside a wheel. */
  const out = rear ? -1 : 1;
  const [r, half] = rear ? [0.335, 0.225] : [0.325, 0.16];
  const state = plan.wheels[w];
  const its = manner(still, w);
  const way = WAYS[w ^ ((luck ?? 0) % 4)];
  const wait = w < 2 && plan.front === 'bent' ? WAIT : 0;
  /** While it waits for the jack to get under the nose, each of the three has a look at that, one after the other, and something to shift. */
  const looksOn = (lag: number): number => (wait ? smooth(0.05 + lag, 0.3 + lag, lost) - smooth(wait - 0.35 + lag * 0.5, wait - 0.1 + lag * 0.5, lost) : 0);
  const [atJack, atNut]: P3[] = [[2.35, 0.3, 0], [hub[0], hub[1], hub[2]]];
  const rocks = (u: number, long: number): number => (u > 0 && u < long ? 0.05 * (1 - Math.cos((Math.PI * 2 * Math.round(long / 1.2) * u) / long)) : 0);

  // At this moment.
  const k = nobody();
  let q = 0;
  let p = 0;
  /** For how long it has stood still, all in all. */
  let lost = 0;
  let past = 0;
  /** At the back he looks the old tyre over before he gets up from it. */
  let looks = 0;
  let laid = 0;
  let ahead = 0;
  let tall = 0;
  let roll = 0;
  let back = 0;
  let down = 0;

  const lay = (v: P3): P3 => p3(hub[0] + out * v[0], v[1], hub[2] + s * v[2]);
  const stands = (v: Post): Vec => p2(hub[0] + out * v.x, hub[2] + s * v.z);
  const turned = (v: Post): number => s * (out * v.turn - TAU);
  /** Which of a pair of hands is on their own left. */
  const pair = s * out > 0 ? [1, 0] : [0, 1];
  const mine = (side: 1 | -1): number => pair[side > 0 ? 0 : 1];
  const base = w * 3;
  // Round those who go in under the engine's cover there is only one order that lets everybody by.
  const soon = 0.03 + (bares(plan) ? w * 0.02 : its[0] * 0.5);
  const done = reaches(still, w, 2.9) + (snag === w ? SNAG : 0);
  const clear = T - 1;
  const busy = T - done > 1.9;

  // The gun: on the nut or by the wheel, and carried by whoever has it before and after.
  const aside: Vec = [hub[0] + out * (r + 0.36), s * AWAY];
  const free = freeHand(w);
  // Done: an arm in the air, on this corner's beat of the count (`countOf`), and it stays there until the car goes. With a while to go yet it goes up as soon as the wheel is on as well.
  const says = T - BEAT * countOf(luck ?? 0)[w] - 0.14;
  /** The end of the car he is at has a wing to come: then he is out of the way of it and of whoever looks on, on a knee, and watches that. */
  const yields = busy && (rear ? plan.rear : plan.front) !== 'fine';
  const early = says - done > 1.5 && !yields;
  const until = T + 0.3 + 0.08 * (w % 2);
  /** The two at the back bring it down after the car, on and away with it. */
  const wavesOn = (_: Stop, m: Ask): P3 => p3(m.x + 0.36, m.hip + 0.5, m.z + (m.z > 0 ? -0.2 : 0.2));
  /** When the hand that has no trigger begins on each thing it does, and whether that is to be under the gun. */
  let under_: [number, boolean][] = [];
  const armed = (side: 1 | -1): Hands => {
    const v = (): P3 | null => k.gunner.hands && lay(k.gunner.hands[side === free ? 1 : 0]);
    const [grip, nose] = ([0, 1] as const).map(h => (_: Stop, m: Ask): P3 => gunHand(m, w, h));
    const keys: Hands = side === free ? [[START, 0, nose], [soon, 0.4, v], ...when<P3 | null>(!early && says > done + 0.3, [done, 0.3, nose]), ...when<P3 | null>(early, ...throws(done + 0.16, side), [done + 0.95, 0.4, nose]), ...throws(says, side), ...when<P3 | null>(snag === w, ...throws(says + 0.62, side, 0.16)), [until, 0.24, wavesOn], [until + 0.5, 0.4, nose]] : [[START, 0, grip], [soon, 0.4, v], [done, 0.42, grip]];
    if (side === free) under_ = keys.map(([at, , what]) => [at, what === nose || what === v]);
    return keys;
  };
  // With a while to go yet he looks down the lane and back to what is still being done, and goes down for his hose and up again.
  const spells = busy && !yields ? Array.from({ length: Math.max(0, Math.floor((clear - 1.55 - done - 0.9 * lagOf(w)) / 1.5)) }, (_, n) => done + 1.2 + 0.9 * lagOf(w) + 1.5 * n) : [];
  const atEnd: P3 = [rear ? -2.2 : 2.2, 0.5, 0];
  const guns = play({
    at: [[START, 0, aside], [soon, 0.36, () => stands(k.gunner)], ...when<Vec>(busy, [done + (yields ? 0.3 : 0.7), 0.6, yields ? [hub[0] + out * (r + (rear ? 0.5 : 0.36)), s * (!rear ? 1.85 : s > 0 ? 1.76 : 2.3)] : [hub[0] + out * (r + 0.5), s * (rear ? 1.72 : 1.85)]]), [busy ? clear : done + 0.1, 0.5, aside]],
    a: [[START, 0, s * (out * -0.3 - TAU)], [soon, 0.3, () => turned(k.gunner)], [done + (yields ? 0.35 : 0.75), 0.5, yields ? to(rear ? -2.1 : 2.2, 0) : s < 0 ? to(-9, -4.6) : rear ? to(-2.6, 0) : to(2.2, 0)], ...spells.flatMap((at, n): Go<number>[] => [[at + 0.75, 0.4, (n + w) % 2 ? to(-9, s * 4.6) : s * (out * -0.2 - TAU)]]), [T + (rear ? 0.02 + 0.07 * (w - 2) : 0.15 + w * 0.13), rear ? 0.62 : 0.9, to(5 + 2 * w, 0)]],
    hip: [[START, 0, [0.6]], [soon, 0.3, () => p1(k.gunner.hip)], [done - 0.05, 0.35, [0.92]], ...when<Vec>(yields, [done + 0.35, 0.5, o => p1(0.52 + 0.012 * Math.sin(o.now * 1.7 + w))]), ...when<Vec>(busy && !yields && w > 0 && w < 3, [done + 1.1, 0.5, [0.6]]), ...spells.flatMap((at, n): Go<Vec>[] => [[at, 0.35, [(n + w) % 2 ? 0.62 : 0.82]], [at + 0.7, 0.35, [w > 0 && w < 3 && n % 2 ? 0.6 : 0.9]]]), ...when<Vec>(busy, [says - 0.4, 0.4, [0.92]])],
    left: armed(1), right: armed(-1), waits: o => smooth(done + 1.2, done + 1.6, o.e) - smooth(clear - 0.4, clear, o.e),
    look: o => (o.e < 0 ? sees(o) : looksOn(0) > 0.1 ? (lost < 0.65 ? atJack : atNut) : o.e > done + (yields ? 0.3 : 0.8) ? (s < 0 && !yields ? LANE() : atEnd) : null)
  });

  // Whoever takes the old one: on the lane side it is stood on its tread and held, so that it cannot roll off; on the garage side it goes to the wall.
  const gone = state === 'gone';
  const walks = !gone && s > 0;
  const helps = reaches(still, w, 1.4) - 0.45;
  const waiting: Vec = [hub[0], s * AWAY];
  /** Where he stands with it; it lies beside him towards the middle of the car, with room to stand between that one and the other. */
  const wall = (o: Stop): Vec => p2(rear ? Math.max(-1.42, -3.75 - o.dx) : Math.min(1.3, 2.45 - o.dx), 2.76);
  // Rolled out of the gunner's way, and to and fro under a hand while there is nothing else to do.
  const idles = !walks && !gone;
  /** On top of the old one where it stands in front of him, a palm to either side of its crown; or lifted off it by `up`. */
  const crown = r + Math.sqrt((r + HELD) ** 2 - 0.17 ** 2);
  const upon = (side: 1 | -1, up = 0) => (_: Stop, m: Me): P3 => by(m, half + 0.36, 0.17 * side, crown + up);
  const beats = (o: Stop): number => Math.abs(Math.sin(o.now * 9));
  const rim = (side: 1 | -1) => (_: Stop, m: Me): P3 => by(m, ahead - 0.12 - 0.02 * laid, side * (r + HELD) * 0.93, tall - 0.1 * (1 - laid));
  /** Those that begin so long after the old wheel is off, and after he has looked at it: that waits for the car to go up. */
  const [offs, ups]: Late<unknown>[][] = [[], []];
  const [plus, more]: number[][] = [[], []];
  const later = <V>(by: number, takes: number, v: At<V>): Go<V> => {
    const key: Late<V> = [0, takes, v];
    offs.push(key as Late<unknown>);
    plus.push(by);
    return key;
  };
  const after = <V>(by: number, takes: number, v: At<V>): Go<V> => {
    if (!rear) return later(2.5 + by, takes, v);
    const key: Late<V> = [0, takes, v];
    ups.push(key as Late<unknown>);
    more.push(by);
    return key;
  };
  /** A nut that has not taken has everybody at the corner look round at it. */
  const slips = (): boolean => snag === w && p > TWICE[1][1] + 0.04 && p < TWICE[2][1] + 0.35;
  const low: P3 = [hub[0], 0.36, hub[2]];
  const keeps = (side: 1 | -1): Hands => [
    [START, 0, (_, m) => by(m, 0.42, 0.2 * side, 0.78)], [soon, 0.4, () => k.puller.hands && lay(k.puller.hands[mine(side)])],
    ...(walks ? [later<P3 | null>(1.6, 0.14, rim(side)), ...(rear ? [later<P3 | null>(2.5, 0.25, (o, m) => (side < 0 ? by(m, 0.42 + 0.05 * Math.sin(o.now * 4), -0.16 + 0.12 * Math.sin(o.now * 2.3), 2 * half + 0.03) : knees(o, m, side)))] : []), after<P3 | null>(0, 0.25, null), rear ? after<P3 | null>(0.4, 0.4, FOLDED[side > 0 ? 0 : 1][2]) : later<P3 | null>(3, 0.4, HIPS[side > 0 ? 0 : 1][2])] : []),
    ...when<P3 | null>(gone, [helps, 0.35, side === out ? (o, m) => mix(knees(o, m, side), by(m, 0.3, 0.17 * side, 0.6 + 0.09 * beats(o)), Math.max(0, Math.sin(o.now * 2.4 + w * 1.3)) ** 0.5) : (o, m) => knees(o, m, side)], [T + 0.4, 0.35, null]),
    ...(idles ? [later<P3 | null>(2.05, 0.35, upon(side)), ...(side === out ? [later<P3 | null>(2.9, 0.4, (o, m) => mix(knees(o, m, side), upon(side, 0.07 * beats(o))(o, m), Math.max(0, Math.sin(o.now * 1.9 + w * 1.3)) ** 0.5)), [T + 0.4, 0.35, upon(side)] as Go<P3 | null>] : [])] : [])
  ];
  const [atWing, atBay]: P3[] = [[rear ? -2 : 2, 0.4, 0], [2.9, 1.3, -0.9]];
  const pulls = play({
    at: [[START, 0, waiting], [soon + 0.02, 0.38, () => p2(stands(k.puller)[0] + roll, stands(k.puller)[1])], ...(walks ? [later<Vec>(1.6, 0.6, wall)] : []), ...when<Vec>(gone, [helps, 0.42, [hub[0], s * (AWAY + 0.12)]])],
    a: [[START, 0, -s * TAU], ...(walks ? [later<number>(1.6, 0.56, rear ? 0 : -Math.PI), rear ? after<number>(0.1, 0.5, to(-2, 0)) : later<number>(2.7, 0.5, to(2, 0))] : [])],
    hip: [[START, 0, [0.66]], [soon, 0.34, () => p1(walks ? 0.55 + 0.33 * smooth(OFF, 1.7, q) : k.puller.hip)], ...(walks ? [later<Vec>(2.08, 0.36, [0.5]), after<Vec>(0, 0.36, [0.92])] : []), ...when<Vec>(gone, [helps, 0.4, o => p1(0.5 + 0.02 * Math.sin(o.now * 1.6 + w))], [T + 0.45, 0.6, [0.9]]), ...(idles ? [later<Vec>(2.7, 0.5, o => p1(0.47 + 0.02 * Math.sin(o.now * 1.6 + w))), [T + 0.45 + w * 0.12, 0.6, [0.86]] as Go<Vec>] : [])],
    left: keeps(1), right: keeps(-1), waits: walks ? o => smooth((rear ? looks : past + 2.5) + 0.4, (rear ? looks : past + 2.5) + 0.8, o.e) : gone ? o => smooth(T + 0.8, T + 1.2, o.e) : undefined,
    look: o => (o.e < 0 ? sees(o) : looksOn(0.2) > 0.1 ? atJack : slips() ? low : walks && q > 2.7 && (!rear || o.e > looks) ? atWing : idles && q > 2.3 ? (Math.sin(o.now * 0.9 + w) > 0 ? LANE() : Math.sin(o.now * 0.9 + w) > -0.8 ? atBay : null) : null)
  });

  // And whoever brings the new one, who has it stood on the ground in front of them until the car is there.
  const empty = reaches(still, w, 2.64);
  // Not all of them in one line, and on the garage's side clear of the old tyre that is laid down behind them.
  const spare: Vec = [hub[0] - out * 1, s * (AWAY + [0, 0, 0.25, 0][w])];
  /** Until when he has looked at it. */
  const checked = Math.min(empty + 1.3, clear - 0.1);
  const task = !busy ? 'watch' : w === 2 && plan.engine && plan.rear !== 'fine' && tinkers(plan) < 0 ? 'engine' : (['mirror', 'tyre', 'tyre', 'watch'] as const)[w];
  /** Whoever has leant over an engine needs a moment more to be out of it, and on his feet before he crouches with the rest. */
  const leaves = task === 'engine' ? 0.35 : 0;
  const [post, facing, hand]: [At<Vec>, At<number>, (h: 0 | 1) => At<P3 | null>] = {
    // Wipes the one the driver needs to see who is coming; has a last look at the tyre; stands by.
    mirror: [(o: Stop): Vec => blend([0.72, -1.02], spare, smooth(empty + 1.1, empty + 1.6, o.e)), to(0.42, -0.56), (h: 0 | 1) => (h ? (o: Stop): P3 => wipe(o, [0.42, 0.66, -0.56], 0.035) : null)],
    // One hand on the tread and one on the rim: at the front it is tugged at, to and fro; at the back a hand goes along the tread for stones. Then he is up and out of it, a thumb up.
    tyre: [(o: Stop): Vec => blend([hub[0] - out * 0.12, hub[2] + s * 0.7], spare, smooth(checked, checked + 0.55, o.e)), to(hub[0], hub[2]), (h: 0 | 1) => (o: Stop): P3 => {
      const u = Math.sin(o.now * (rear ? 2.6 : 7));
      const y = hub[1] + hung(lifted(o)[rear ? 1 : 0]);
      const tug = rear ? 0 : 0.012 * u;
      // Whichever hand is towards the middle of the car goes on top.
      if ((h ? -1 : 1) === s) {
        const v = 1.35 - (rear ? 0.2 * u : 0);
        return p3(hub[0] - out * (r + 0.012) * Math.cos(v), y + (r + 0.012) * Math.sin(v), hub[2] + s * (half * 0.5 + tug));
      }
      const v = 0.35 + 0.4 * Math.sin(o.now * 1.9);
      return p3(hub[0] + out * r * 0.74 * Math.cos(v), y + r * 0.74 * Math.sin(v), hub[2] + s * (half + 0.012 + tug));
    }],
    engine: [[-0.78, -0.92], to(COVER[0], 0), (h: 0 | 1) => (h ? mending : (o: Stop): P3 => wipe(o, [-0.76, 0.8, -0.22], 0.02))],
    watch: [spare, to(rear ? -1.8 : 1.6, 0), (h: 0 | 1) => (busy ? HIPS[h][2] : null)]
  }[task] as [At<Vec>, At<number>, (h: 0 | 1) => At<P3 | null>];
  const brings = (side: 1 | -1): Hands => {
    const v = (): P3 | null => k.fitter.hands && lay(k.fitter.hands[mine(side)]);
    const first = (): P3 | null => {
      const at = v();
      return at && p3(at[0], at[1] - down, at[2] + back);
    };
    return [[START, 0, first], [reaches(still, w, 2.3), 0.32, null], [empty + (task === 'tyre' ? 0.16 : task === 'engine' ? 0.1 : 0.45), 0.4, hand(side > 0 ? 0 : 1)], ...when<P3 | null>(task === 'mirror', [empty + 1.05, 0.4, null]), ...when<P3 | null>(task === 'tyre', [checked - 0.24, 0.24, null]), ...when<P3 | null>(task === 'tyre' && checked + 1.4 < clear, [checked + 0.3, 0.3, side === s ? (_, m) => by(m, 0.34, 0.24 * side, 1.38) : null], [checked + 0.95, 0.35, null]), ...when<P3 | null>(task !== 'tyre', [clear - 0.2 - leaves, 0.4, null])];
  };
  const [atHub, atWork]: P3[] = [[hub[0], 0.36, hub[2]], [rear ? -2.1 : 2.1, 0.5, 0]];
  const fits = play({
    at: [[START, 0, () => p2(stands(k.fitter)[0], stands(k.fitter)[1] + back)], [empty + 0.02, task === 'engine' ? 0.5 : 0.8, post], [clear + 0.04 - leaves, 0.5, spare]],
    a: [[START, 0, () => turned(k.fitter)], [empty + 0.1, 0.4, facing]],
    hip: [[START, 0, () => p1(k.fitter.hip)], ...when<Vec>(task === 'tyre', [empty + 0.35, 0.4, [0.56]], [checked, 0.4, [0.92]]), ...when<Vec>(task !== 'tyre', [empty + 0.02, 0.4, [0.92]])],
    left: brings(1), right: brings(-1), wide: true, waits: task === 'watch' ? o => smooth(empty + 0.6, empty + 1, o.e) : task === 'mirror' ? o => smooth(empty + 1.5, empty + 1.9, o.e) : undefined,
    look: o => (o.e < 0 ? sees(o) : looksOn(0.35) > 0.1 ? atJack : slips() ? atHub : p > 2.4 && task === 'watch' ? (o.e < says + 0.2 ? atHub : atWork) : null)
  });

  const wheel: Wheel = { off: false, old: null, fresh: null, gun: null! };
  const work: CornerWork = { asks: [null!, null!, null!], wheel };
  return {
    fits: o => o.T === T && o.luck === luck && o.snag === snag && o.plan.front === plan.front && o.plan.rear === plan.rear && o.plan.engine === plan.engine && o.plan.wheels[w] === state,
    does(o) {
      const at = clocks(o, w);
      q = at[0];
      p = at[1];
      wheelwork(q, p, state, rear, hub[1] + hung(lifted(o)[rear ? 1 : 0]), r, half, way, snag === w, k);
      // A new wheel that has to wait for something is rolled a hand's breadth back and to again.
      lost = o.e - its[0] - p - (state === 'fine' ? its[1] : 0);
      // Back a hand's breadth from the nut and on to it again, and a shove at the tyre to feel that it is loose.
      const draws = looksOn(0);
      k.gun.at[2] += 0.09 * draws;
      k.gun.at[1] += 0.03 * draws;
      for (const v of k.gunner.hands!) {
        v[1] += 0.03 * draws;
        v[2] += 0.09 * draws;
      }
      const shove = 0.06 * looksOn(0.2) * Math.sin(lost * 8);
      k.puller.z -= shove;
      k.puller.hip += 0.7 * Math.abs(shove);
      const rock = rocks(lost, wait) + rocks(lost - wait, MENDING[state]);
      if (k.fresh && rock) {
        k.fresh.at[0] -= rock;
        for (const v of k.fitter.hands ?? []) v[0] -= rock;
      }
      k.fitter.x -= rock;
      const gunner = (work.asks[0] = guns(o));
      tenses(o, gunner);
      const idle = carriedGun(gunner, w);
      const on = smooth(soon, soon + 0.4, o.e) - smooth(done, done + 0.42, o.e);
      wheel.gun = prop(mix(idle.at, lay(k.gun.at), on), idle.turn + round(-s * (TAU + out * k.gun.turn) - idle.turn) * on, idle.tip * (1 - on) + k.gun.tip * on, base);
      // One hand has it by the handle all the time, and the other under it for as long as it is nowhere else.
      const under = onGun(wheel.gun, 1);
      const [grips, helps] = free > 0 ? (['right', 'left'] as const) : (['left', 'right'] as const);
      gunner[grips] = onGun(wheel.gun, 0);
      gunner.both = false;
      for (const [at, on] of under_) if (at <= o.e) gunner.both = on;
      if (gunner.both) gunner[helps] = under;
      gunner.holds = on < 0.02 && o.e < soon;

      past = o.e - q;
      looks = Math.max(past + 3.2, T - 1.3);
      for (let n = 0; n < offs.length; n++) offs[n][0] = past + plus[n];
      for (let n = 0; n < ups.length; n++) ups[n][0] = looks + more[n];
      laid = smooth(2.12, 2.46, q);
      ahead = half + 0.42 + 0.12 * laid;
      const high = (k.old?.[1] ?? 0) + 0.3 * smooth(1.6, 1.9, q);
      tall = high + (half + 0.01 - high) * laid;
      roll = idles ? -out * (0.17 * smooth(2.2, 2.9, p) + 0.1 * smooth(2.2, 2.9, q) * Math.sin(o.now * 1.6 + w)) : 0;
      const puller = (work.asks[1] = pulls(o));
      wheel.old = null;
      if (k.old) {
        const lies = wall(o);
        if (walks && q > 1.6) wheel.old = q < 2.5
          ? prop(by(puller, ahead, 0, tall), puller.a + Math.PI, laid, base + 1)
          : prop(p3(lies[0] + (rear ? 1 : -1) * ahead, half + 0.01, lies[1]), rear ? Math.PI : 0, 1, -1);
        else {
          wheel.old = prop(lay(k.old), s * TAU, 0, base + 1, roll);
          wheel.old.at[0] += roll;
        }
      }

      const waits = 1 - smooth(soon, soon + 0.36, o.e);
      back = s * waits * (AWAY - Math.abs(hub[2]) - k.fitter.z);
      down = k.fresh ? waits * (k.fresh.at[1] - r - 0.003) : 0;
      work.asks[2] = fits(o);
      const comes = k.fresh && lay(k.fresh.at);
      wheel.off = (q > OFF || gone) && p < ON;
      wheel.fresh = comes && prop(p3(comes[0], comes[1] - down, comes[2] + back), s * (TAU + out * k.fresh!.turn), 0, base + 2);
      return work;
    }
  };
}

// ---- everybody else ------------------------------------------------------------

/** How many there are, and who is what: three to a corner, and then these. */
export const CREW = 22;
const [FRONT_JACK, REAR_JACK, BOARD, STEADY, FIRE] = [12, 13, 14, 16, 17];
/** Who cleans the driver's visor, or has one end of a new nose. */
export const VISOR = 15;
/** Who does the wings: at the lane end of it, at the garage end, with the new one, and with the old one. */
const NOSE_MEN = [18, VISOR, 20, FIRE];
const TAIL_MEN = [STEADY, 19, 21];

/** A trolley jack: its foot at `at`, its lever running out along `turn` and up at `tip`. */
export const JACK = { pivot: [0.2, 0.17], saddle: 0.33, long: 1.06, bend: 0.35, top: 0.045, horn: 0.17 } as const;
/** Where the end of its lever is. */
export const lever = (j: Prop, side = 0): P3 => {
  const h = j.tip + JACK.bend;
  ENDS.x = j.at[0];
  ENDS.z = j.at[2];
  ENDS.a = j.turn;
  return by(ENDS, JACK.pivot[0] + Math.cos(h) * JACK.long, side, JACK.pivot[1] + Math.sin(h) * JACK.long);
};
/** For `lever` alone. */
const ENDS: Me = { x: 0, z: 0, a: 0 };
/** What of the car it takes hold of: how far along, and how high. */
const HOLD = [[2.2, 0.085, 0.12], [-2.28, 0.25, 0.25]];

type Paced = { at: readonly Go<Vec>[]; T: number; down: number; front: State };
const paces = new WeakMap<Room, [Paced?, Paced?]>();
/** The way of whoever has a jack, there and out of it again: the same all through a stop. */
function paceOf(o: Stop, k: 0 | 1, front: State, down: number, under: number): readonly Go<Vec>[] {
  let both = room && paces.get(room);
  if (room && !both) paces.set(room, (both = []));
  const had = both?.[k];
  if (had && had.T === o.T && had.down === down && had.front === front) return had.at;
  const bent = front === 'bent';
  // Its own, and not one of the room's, since it is kept.
  const aside: Vec = front === 'fine' ? [(k ? -1 : 1) * 2.95, 1.36] : [4.2, -1.5];
  const at: Go<Vec>[] = front === 'fine'
    ? [[START, 0, [(k ? -1 : 1) * 2.8, 1.32]], [0, 0.48, [under, 0]], [down + 0.14, 0.58, aside], ...when<Vec>(!k, [o.T - 0.68, 0.5, [2.95, 1.98]])]
    // Out straight ahead from under the new wing, and to the side only then.
    : [[START, 0, [bent ? 3.9 : 2.95, bent ? -1.45 : -1.36]], ...when<Vec>(bent, [0.6, 0.6, [3.9, -0.95]]), [bent ? 1.38 : 0.5, bent ? 0.6 : 0.47, [under, 0]], [down + 0.18, 0.66, [4.2, 0]], [down + 1.1, 0.6, aside]];
  if (both) both[k] = { at, T: o.T, down, front };
  return at;
}
/** The tip of the lever after which he goes, and the stop as it was when the car fell: for `jackman` alone. */
const FELL = {} as Stop;
interface Jackman { ask: Ask; jack: Prop }
function jackman(o: Stop, k: 0 | 1): Jackman {
  const dir = k ? -1 : 1;
  const jacks = jacked(o, k);
  const up = jacks[0];
  const down = jacks[1];
  const front = k ? 'fine' : o.plan.front;
  const under = HOLD[k][0] + dir * 0.13;
  const place = go(o, paceOf(o, k, front, down, under));
  const x = place[0];
  const z = place[1];
  // The saddle comes up to the car, takes it, and is let down from under it again.
  const low = HOLD[k][1];
  const bare = HOLD[k][2];
  const top = JACK.pivot[1] + JACK.top + (k ? JACK.horn : 0);
  const reach = (y: number): number => Math.asin(clamp((top - y) / JACK.saddle, -1, 1));
  // The one in front lays his lever down before it goes, or it stands up in the driver's picture.
  const rest = front === 'fine' && !k ? 0.52 - 0.4 * (smooth(o.T - 0.5, o.T - 0.15, o.e) - smooth(o.T + 1.6, o.T + 2.4, o.e)) : front === 'fine' || o.e < up ? 0.52 : 0.36 + 0.16 * smooth(o.T + 0.5, o.T + 1.2, o.e);
  const on = smooth(up - 0.14, up, o.e) - smooth(down + 0.15, down + 0.3, o.e);
  const tip = rest + (reach((front === 'fine' ? low : bare) + rise(o, HOLD[k][0])) - rest) * on;
  const jack = prop(p3(x, 0, z), k ? Math.PI : 0, tip, k ? REAR_JACK : FRONT_JACK);
  // He is not thrown about by it as his arms are: when the car falls the lever flies up, and he goes after it.
  const height = front === 'fine' ? low : bare;
  if (o.e >= down) {
    Object.assign(FELL, o);
    FELL.e = down;
    FELL.lift = undefined;
  }
  const after = rest + (reach(height + (o.e < down ? rise(o, HOLD[k][0]) : rise(FELL, HOLD[k][0]) * (1 - smooth(down, down + 0.42, o.e)))) - rest) * on;
  const end = lever(prop(jack.at, jack.turn, after, jack.who));
  // His whole weight on it until the car is up; then on his feet with a hand on the bar, looking past the end of the car to one wheel and the other; and down to it again before it is let go.
  const pull = smooth(up - 0.2, up + 0.16, o.e) - smooth(up + 0.34, up + 0.7, o.e) + smooth(down - 0.55, down - 0.2, o.e) - smooth(down + 0.1, down + 0.42, o.e);
  const eased = smooth(up + 0.4, up + 0.75, o.e) - smooth(down - 0.62, down - 0.3, o.e);
  const past = Math.tanh(1.7 * Math.sin((o.e - up) * 1.6 + k)) * eased;
  // Never to the garage's side where a new rear wing comes by.
  const ask = asked(end[0] + dir * (0.4 - 0.14 * pull), z + (k && o.plan.rear !== 'fine' ? 0.1 * (past - eased) : 0.15 * past), k ? 0 : Math.PI, 0.92 - 0.26 * pull);
  ask.wide = true;
  ask.look = o.e < 0 || o.e > o.T ? sees(o) : eased > 0.5 ? p3(HUBS[k * 2][0], 0.5, past > 0 ? 0.95 : -0.95) : p3(HOLD[k][0], 0.3, 0);
  shifts(ask, o, smooth(down + 1.6, down + 2, o.e));
  ask.left = lever(jack, -0.17);
  ask.right = lever(jack, 0.17);
  // The hand on the garage side is the one that is free, and goes to his knee.
  const free = k ? 'right' : 'left';
  if (eased > 0) ask[free] = mix(ask[free]!, by(ask, 0.24, k ? -0.19 : 0.19, ask.hip * 0.72), eased);
  const calls = k ? 0 : echoes(o, 3);
  if (calls > 0) ask.left = mix(ask.left!, by(ask, 0.12, 0.36, ask.hip + 0.96), calls);
  return { ask: stoop(ask), jack };
}

/** The lollipop: down in front of the driver until everybody is clear. He stands on the lane side, where he can see what is coming. */
/**
 * The two at the back have a beat of the count each, and from the seat nobody sees them: then whoever let the nose down and whoever has the
 * board put up a hand with them, on the same side and at the same moment. From outside it is the four and no more.
 */
const echoes = (o: Stop, w: 2 | 3): number => {
  if (!o.seat || o.held) return 0;
  const says = o.T - BEAT * countOf(o.luck ?? 0)[w] - 0.14;
  return smooth(says, says + 0.18, o.e) - smooth(o.T + 0.3, o.T + 0.6, o.e);
};
/** From how long before a new nose is home the board is held up and out of the way of whoever brings it, and until when, seconds. */
const LIFTS = [3.15, 0.35] as const;
export interface Board { grip: P3; tip: P3; go: number; who: number; /** How far it is turned up and to the lane, for the pictures from there. */ faces: number }
function lollipop(o: Stop, nose: Job | null): { ask: Ask; board: Board } {
  const aside = o.plan.front !== 'fine';
  // Out to the lane's side of the nose, and never in the way of a car that has gone past its marks.
  const x = (aside ? 3.8 : 3.3) + (o.e < 0 ? Math.max(0, gone(o)) : 0);
  const m = asked(x + 0.4, -2, 2.1, 0.92);
  shifts(m, o);
  // While there is time he leans out to see down the lane, comes back to the car, and tells the driver to stay where he is; and just before the go he takes hold afresh.
  const long = smooth(1, 1.4, o.e) - smooth(o.T - 1.2, o.T - 0.9, o.e);
  const round = (o.e * 0.42 + 0.1) % 1;
  const leaning = long * (smooth(0, 0.14, round) - smooth(0.4, 0.54, round));
  const stays = long * (smooth(0.56, 0.66, round) - smooth(0.88, 0.98, round));
  m.x -= 0.1 * leaning;
  m.z -= 0.16 * leaning;
  m.a += 0.28 * leaning;
  const back = o.held || (o.e > o.T - 0.75 && o.e < o.T) || leaning > 0.4;
  const grip = by(m, 0.32, 0, 1.12);
  // Down over the nose, up and leaning out over it, and upright again once it has gone.
  const up = smooth(o.T + 1.4, o.T + 2.2, o.e);
  let tip = mix(p3(x, 1.12, -1.05), mix(p3(x + 0.95, 2.05, -2.1), p3(grip[0], 2.75, grip[2]), up), o.go);
  // While a new nose is brought in past him he holds it higher and further out, or its end hangs before the word; and down again well before the count.
  if (nose) {
    const clear = smooth(nose.home - LIFTS[0] - 0.4, nose.home - LIFTS[0], o.e) - smooth(nose.home - LIFTS[1], nose.home - LIFTS[1] + 0.4, o.e);
    tip = [tip[0], tip[1] + 0.35 * clear, tip[2] - 0.55 * clear];
  }
  // Kept, he shakes it at the driver, three times and again; done as it should be done, he brings the foot of it down on the ground.
  if (o.held) tip = [tip[0], tip[1] + 0.02 * Math.sin(o.now * 14), tip[2] + 0.15 * Math.sin((o.kept ?? 0) * 13) * Number((o.kept ?? 0) % 2.4 < 1.45)];
  const since = o.e - o.T;
  if (o.mood === 'perfect' && since > 0.5 && since < 1.5) for (const v of [grip, tip]) v[1] += 0.14 * Math.abs(Math.sin((since - 0.5) * TAU * 6));
  let right = mix(grip, tip, 0.22 + 0.16 * (smooth(o.T - 0.52, o.T - 0.4, o.e) - smooth(o.T - 0.34, o.T - 0.2, o.e)));
  // A hand for the driver: the flat of it while he is kept, and to one that has not stopped where it should, on or back.
  const u = Math.sin(o.now * 10);
  if (stays > 0) right = mix(right, by(m, 0.38, -0.48, 1.42 + 0.02 * Math.sin(o.now * 12)), stays);
  const calls = echoes(o, 2);
  if (calls > 0) right = mix(right, by(m, 0.1, -0.36, 1.88), calls);
  if (o.held) right = [m.x - 0.42, 1.42 + 0.03 * u, m.z + 0.3];
  else if (since > 0 && o.mood && o.mood !== 'good' && o.mood !== 'perfect') {
    // Away with it: an arm flung down the lane, hard for one who was kept.
    const q = smooth(-0.02, 0.16, since) - smooth(0.75, 1.2, since);
    right = mix(right, [m.x + 0.42, 1.5 - 0.35 * smooth(0.2, 0.6, since), m.z + 0.42 - 0.3 * Math.sin(Math.min(1, since * 5) * TAU)], q);
  } else if (missed(o)) right = o.dx < 0 ? [m.x - 0.28 + 0.14 * u, 1.45, m.z + 0.3] : [m.x - 0.42 - 0.08 * u, 1.35, m.z + 0.3];
  m.wide = true;
  m.left = grip;
  m.right = right;
  // One that has to be done again is heard over there.
  const slip = (o.snag ?? -1) < 0 ? 9 : o.e - reaches(o, o.snag!, TWICE[1][1]);
  m.look = o.e > o.T ? sees(o) : slip > 0.12 && slip < 0.8 ? HUBS[o.snag!] : back ? o.comes ?? LANE() : o.e < 0 ? sees(o) : p3(1.5, 0.5, -0.4);
  return {
    ask: stoop(m),
    board: { grip, tip, go: o.go, who: BOARD, faces: 1 - o.go }
  };
}

/** With nothing broken in front one cleans the driver's visor; with nothing broken behind one keeps the car steady on its jacks, or sees to the engine. */
const LEAVE = (o: Stop): number => o.T - 1.02;
/** From when the visor is wiped, and for how long: after it the driver sees, and `gl/post.ts` may take the drops off the glass. */
export const WIPES = [0.62, 0.48] as const;
/** How far across the hand has been on its first way over, 0 to 1, at `e` on the crew's clock. */
export const wipedAt = (e: number): number => clamp(((e - WIPES[0]) / WIPES[1]) * 4, 0, 1);
/** The middle of the driver's helmet, and how far from it the palm is that goes over the visor with a cloth under it. */
export const VISOR_AT = [-0.1, 0.93, 0, 0.19] as const;
const stroke = (o: Stop): P3 => {
  const u = clamp((o.e - WIPES[0]) / WIPES[1], 0, 1);
  const a = 0.5 + 0.7 * Math.cos(u * TAU * 6);
  return p3(VISOR_AT[0] + VISOR_AT[3] * Math.cos(a), VISOR_AT[1] - 0.04 * u, VISOR_AT[2] + VISOR_AT[3] * Math.sin(a));
};
/** Twice on the shoulder: done, and good luck. */
const tap = (o: Stop): P3 => p3(-0.3, 0.74 + 0.07 * Math.abs(Math.sin((o.e - LEAVE(o)) * 15)), 0.24);
const cleaning = (T: number): Player => {
  const leaves = T - 1.02;
  return play({
    at: [[START, 0, [-0.03, 2.5]], [0.02, 0.36, [0.06, 1.4]], [0.24, 0.44, [0.2, 0.86]], [leaves - 1.05, 0.4, [-0.04, 0.86]], [leaves - 0.3, 0.4, [-0.03, 1.25]], [leaves, 0.5, [-0.03, 2.36]]],
    a: [[START, 0, -TAU], [0.25, 0.4, to(0.16, 0)], [leaves, 0.4, -TAU]],
    hip: [[START, 0, [0.9]]],
    // Across it and back with the right, whose palm is turned to it, the other hand on the side of the cockpit; and what is left of the first arm there is a hand on the rim.
    left: [KNEES[0], [0.05, 0.2, null], [0.36, 0.4, [-0.2, 0.72, 0.46]], [leaves - 0.95, 0.35, tap], [leaves - 0.3, 0.25, null]],
    right: [KNEES[1], [0.05, 0.2, null], [WIPES[0] - 0.24, 0.24, stroke], [WIPES[0] + WIPES[1], 0.2, [0.26, 1.04, 0.6]], [1.3, 0.3, [0.17, 0.68, 0.5]], [leaves - 0.35, 0.25, null]],
    waits: o => smooth(1.6, 2, o.e) - smooth(leaves - 1.3, leaves - 1, o.e),
    look: o => (o.e < 0 ? sees(o) : null)
  });
};
const steadies = (T: number, engine: boolean): Player => {
  const leaves = T - 1.02;
  return play({
    at: [[START, 0, [-0.03, -2.5]], ...when<Vec>(engine, [0.03, 0.4, [-0.04, -1.45]]), [engine ? 0.3 : 0.08, engine ? 0.42 : 0.5, engine ? [-0.62, -0.92] : [-0.05, -1.12]], [leaves, 0.55, [-0.03, -2.45]]],
    a: [[START, 0, TAU], ...when<number>(engine, [0.1, 0.4, to(-0.7, 0)])],
    hip: [[START, 0, [0.92]], ...when<Vec>(!engine, [0.1, 0.4, [0.8]], [leaves, 0.4, [0.92]])],
    waits: o => (engine ? 0 : smooth(0.7, 1.2, o.e) - smooth(leaves - 0.4, leaves, o.e)),
    left: [[engine ? 0.6 : 0.34, 0.35, engine ? o => wipe(o, p3(-0.72, 0.8, -0.22), 0.02) : o => p3(0.16, 0.5 + rise(o, 0), -0.67)], [leaves - 0.1, 0.25, null]],
    right: [[engine ? 0.6 : 0.34, 0.35, engine ? mending : o => p3(-0.24, 0.5 + rise(o, 0), -0.67)], [leaves - (engine ? 0.35 : 0.1), 0.25, null]],
    look: o => (o.e < 0 ? sees(o) : engine ? null : p3(Math.sin(o.now * 0.6) > 0 ? 1.4 : -1.5, 0.5, -0.8))
  });
};
const others: Record<number, Player> = { [VISOR]: o => written('visor', o, cleaning)(o), [STEADY]: o => written('steady', o, steadies)(o) };

/** Where they stand between stops, and how: by the wall, clear of what is kept there and of the wings that are left there. */
const HOME: readonly (readonly [number, number, number?])[] = [
  [2.3, 2.05], [1.8, 2.5], [0.45, 2.2], [2.95, 1.95], [1.17, 2.95], [1.05, 2.05],
  [-2.2, 2.05], [-1.75, 2.5], [-0.5, 2.2], [-3.45, 2.35], [-1.28, 2.95], [-1.1, 2.05],
  [4.95, 1.35], [-4.95, 1.35], [3.7, 2.05], [0.05, 2.6], [-2.9, 1.7], [-0.05, 3.2],
  [5.15, 2.2], [-4.2, 2.4], [5.9, 2.2], [-4.9, 2.25]
];
/** What each of them does with their hands when there is nothing in them. */
const stance = (i: number, o: Stop, p: Ask): (P3 | null)[] => [FOLDED, CHIN, HIPS, ONE, FOLDED, HIPS][i % 6].map(h => now(h[2], o, p));
/** Whoever has nothing to do stands like somebody, and not like the one beside them. */
function idles(i: number, x: number, z: number, o: Stop): Ask {
  const p = asked(x, z, -TAU + Math.sin(i * 2.4) * 0.35, 0.92);
  shifts(p, o);
  const hands = stance(i, o, p);
  p.left = hands[0];
  p.right = hands[1];
  return stoop(p, 0.03);
}

/** When something behind the driver comes off and goes on again that he cannot see from his seat: a rear wing, or what is under the engine's cover. With the nose to do as well there is enough in front of him. */
function behind(p: Plan, T: number): { off: number; home: number } | null {
  if (p.front !== 'fine') return null;
  const wing = wingOf(p, 'rear');
  return wing ? { off: wing.off, home: wing.home } : p.engine ? { off: BOX.out, home: T - 2.3 } : null;
}
/** How far his head is turned to the mirror to see it, 0 to 1: as the old one comes off, and as the new one goes on. */
export function glanceOf(e: number, T: number, p: Plan): number {
  const it = behind(p, T);
  if (!it) return 0;
  const once = (from: number, to: number): number => smooth(from, from + 0.3, e) - smooth(to, to + 0.32, e);
  return once(it.off - 0.25, it.off + 0.65) + once(it.home - 0.6, it.home + 0.12);
}
/**
 * And somebody stands where he does see them, beside the nose, and says so: the flat of a hand while he has to wait, a finger past
 * him at what is being done as it comes off and as it goes on, and a thumb when it is home.
 */
function signals(p: Ask, o: Stop, it: { off: number; home: number }): void {
  const on = smooth(0.15, 0.75, o.e) - smooth(o.T - 1.15, o.T - 0.6, o.e);
  if (on <= 0) return;
  p.x += (4.3 - p.x) * on;
  p.z += (1.55 - p.z) * on;
  const to = Math.atan2(-p.z, -0.2 - p.x);
  p.a += Math.atan2(Math.sin(to - p.a), Math.cos(to - p.a)) * on;
  const once = (from: number, to: number): number => smooth(from, from + 0.22, o.e) - smooth(to, to + 0.22, o.e);
  const points = once(it.off - 0.3, it.off + 0.7) + once(it.home - 0.75, it.home + 0.1);
  const thumb = smooth(it.home + 0.32, it.home + 0.52, o.e);
  // Out beside him, where there is nothing yellow behind it.
  let hand = by(p, 0.28 + 0.09 * Math.sin(o.now * 5.2), -0.42, 1.6 + 0.04 * Math.sin(o.now * 5.2 + 1));
  hand = mix(hand, by(p, 0.34 + 0.05 * Math.sin(o.now * 14), -0.36, 1.68), points);
  hand = mix(hand, by(p, 0.36, -0.42, 1.5 + 0.05 * Math.sin(o.now * 12)), thumb);
  p.right = mix(p.right ?? hangs(p, -1), hand, on);
  p.left = mix(p.left ?? hangs(p, 1), now(HIPS[0][2], o, p) ?? hangs(p, 1), on);
  p.look = points > 0.5 ? [-2, 0.7, 0.4] : [-0.2, 0.9, 0];
  stoop(p, 0.03);
}

/** What whoever is not needed finds to do while the others are at it. */
function minds(i: number, p: Ask, o: Stop): void {
  p.look = sees(o);
  const [on, off] = [smooth(0.2 + 0.1 * (i % 3), 1.1 + 0.1 * (i % 3), o.e), smooth(o.T - 0.9, o.T - 0.1, o.e)];
  const q = on * (1 - off);
  const tells = i === 18 && behind(o.plan, o.T);
  if (tells) return signals(p, o, tells);
  if (q <= 0) return;
  const hands = (h: readonly Go<P3 | null>[]): void => {
    [p.left, p.right] = ([p.left, p.right] as const).map((v, k) => {
      const to = now(h[k][2], o, p);
      return q >= 1 ? to : mix(v ?? hangs(p, k ? -1 : 1), to ?? hangs(p, k ? -1 : 1), q);
    });
  };
  if (i === FIRE) {
    // Down by the bottle with a hand on it, in case.
    p.hip -= 0.34 * q;
    const [x, z] = [HOME[FIRE][0] - o.dx + 0.3, HOME[FIRE][1] - o.dz - 0.12];
    hands([[START, 0, [x - 0.02, 0.6, z]], [START, 0, (o, m) => knees(o, m, -1)]]);
    p.look = [0.3, 0.6, 0];
  } else if (i === 19) {
    // Has the time of it, and looks from the watch to the car and back.
    p.x += 0.5 * q;
    p.z -= 0.3 * q;
    p.a += 0.5 * q;
    hands(WATCHES);
    if (Math.sin(o.now * 1.7) > -0.2) p.look = p.left;
  } else if (i === 21) {
    p.x -= 0.25 * q;
    p.a -= 0.45 * q;
  } else if (i === 18) {
    // Hands on his knees, to see under it.
    p.x -= 0.5 * q;
    p.a -= 0.5 * q;
    p.hip -= 0.14 * q;
    hands([[START, 0, (_, m) => by(m, 0.26, 0.17, 0.56)], [START, 0, (_, m) => by(m, 0.26, -0.17, 0.56)]]);
    p.look = [2, 0.3, 0];
  } else if (i === 20) p.a += 0.5 * q;
  // In the rain one has a sleeve across his face, and another shakes the water off his gloves.
  if (o.wet && q >= 1 && (i === 20 || i === 21) && Math.sin(o.now * 0.7 + i) > -0.2) {
    const u = Math.sin(o.now * (i === 20 ? 5 : 19));
    if (i === 20) p.right = by(p, 0.17, -0.02 + 0.09 * u, 1.5);
    else [p.left, p.right] = [by(p, 0.3, 0.2, 0.92 + 0.05 * u), by(p, 0.3, -0.2, 0.92 - 0.05 * u)];
  }
  stoop(p, o.wet ? 0.16 : 0.03);
}

/** Where the last of the work is, for whoever looks at it. */
function lastOf(o: Stop): P3 {
  const t = seconds(o.plan);
  const w = t.wheels.indexOf(Math.max(...t.wheels));
  const list: [number, P3][] = [[t.wheels[w], [HUBS[w][0], 0.4, HUBS[w][2]]], [o.plan.engine ? t.engine : 0, [-0.7, 0.7, 0]], [o.plan.front !== 'fine' ? t.front : 0, [2.3, 0.4, 0]], [o.plan.rear !== 'fine' ? t.rear : 0, [-2.2, 0.8, 0]]];
  return list.reduce((a, b) => (b[0] > a[0] ? b : a))[1];
}
/** From when each of those with their hands free has nothing left to do but wait for the others, or never. */
function freeFrom(o: Stop, i: number, taken: boolean): number {
  if (taken || i === BOARD || i === FRONT_JACK || i === REAR_JACK || i === VISOR || i === STEADY || i === FIRE) return Infinity;
  if (i === 18 && behind(o.plan, o.T)) return Infinity;
  if (i > 11) return 1;
  // This one is in under the engine's cover beside the wing until it is all done.
  if (i === 8 && o.plan.engine && o.plan.rear !== 'fine' && tinkers(o.plan) < 0) return Infinity;
  const w = Math.floor(i / 3);
  if (o.T - reaches(o, w, 2.9) <= 1.9) return Infinity;
  if (i % 3 === 0) return Infinity;
  if (i % 3 === 2) return reaches(o, w, 2.64) + (w === 0 ? 1.9 : w === 3 ? 0.7 : 2.1);
  return w === 1 && o.plan.wheels[w] !== 'gone' ? reaches(o, w, 2.5) + 0.5 : Infinity;
}
/**
 * What they do while the last of it is done: nobody stands like a post. Each in a time of his own bends to see how far it is, points
 * and calls, claps the others on, dries his hands, or pulls his cap straight; and all of it is over before the car may go.
 */
function whiles(o: Stop, asks: Ask[], taken: (i: number) => boolean): void {
  const work = lastOf(o);
  if (o.e >= o.T - 0.9 || o.e < 1) return;
  asks.forEach((p, i) => {
    const from = freeFrom(o, i, taken(i));
    const all = Math.min(smooth(from, from + 0.3, o.e), 1 - smooth(o.T - 1.2, o.T - 0.9, o.e));
    if (!(all > 0)) return;
    const long = 1.45 + 0.13 * (i % 4);
    const turn = (o.e - from) / long + 0.15 * (i % 3);
    const [n, u] = [Math.floor(turn), turn % 1];
    const q = all * (smooth(0, 0.2, u) - smooth(0.72, 0.95, u));
    const kind = i < 12 && (n * 2 + i) % 5 === 0 ? 1 : (n * 2 + i) % 5;
    const beat = u * long;
    const at = Math.atan2(work[2] - p.z, work[0] - p.x);
    p.a += Math.atan2(Math.sin(at - p.a), Math.cos(at - p.a)) * all * 0.7;
    p.look = u > 0.95 || u < 0.05 ? p.look : work;
    const hands = (l: P3 | null, r: P3 | null): void => {
      p.left = mix(p.left ?? hangs(p, 1), l ?? hangs(p, 1), q);
      p.right = mix(p.right ?? hangs(p, -1), r ?? hangs(p, -1), q);
    };
    if (kind === 0) {
      // Down to see under it, and along it.
      p.hip -= 0.16 * q;
      p.lean += (0.3 + 0.06 * Math.sin(beat * 6)) * q;
      hands(by(p, 0.27, 0.17, p.hip - 0.24), by(p, 0.27, -0.17, p.hip - 0.24));
    } else if (kind === 1) {
      // There: and whoever it is meant for is shouted at.
      const shakes = 0.09 * Math.sin(beat * 13);
      hands(i % 2 ? by(p, 0.17, 0.12, 1.5) : by(p, 0.58, 0.1, 1.3 + shakes), i % 2 ? by(p, 0.58, -0.1, 1.3 + shakes) : by(p, 0.17, -0.12, 1.5));
      p.lean += 0.1 * q;
    } else if (kind === 2) {
      const wide = 0.05 + 0.13 * Math.abs(Math.sin(beat * 10));
      hands(by(p, 0.34, wide, 1.22), by(p, 0.34, -wide, 1.22));
    } else if (kind === 3) {
      const rubs = 0.07 * Math.sin(beat * 12);
      hands(by(p, 0.17, 0.19, 0.82 + rubs), by(p, 0.17, -0.19, 0.82 - rubs));
    } else {
      // From one foot to the other, a hand to his head.
      p.z += 0.03 * Math.sin(beat * 7) * q;
      hands(p.left, by(p, 0.13, -0.13, 1.66 + 0.03 * Math.sin(beat * 9)));
    }
    stoop(p, 0.03);
  });
}

export interface Scene {
  asks: Ask[];
  lift: [number, number];
  wheels: Wheel[];
  jacks: Prop[];
  board: Board;
  /** The bottle, which stands on the ground when its owner is needed. */
  flask: Prop;
  /** The engine's cover, while it is off. */
  cover?: Piece | null;
  /** What was wrong with it, in the hand of whoever took it out until he has pocketed it, and what goes in instead. */
  boxes?: { old: P3 | null; fresh: P3 | null };
  /** The lid in it, for one that stays on: the foot of it, how far it is open, and on which side. */
  lid?: { at: P3; open: number; side: 1 | -1 } | null;
  tools: Tool[];
  /** What the car has of it (`torn` is the stub of one that is gone), and where the old one and the new one are when they are not on it: the new one until it holds, home or not. */
  wings: Record<'nose' | 'tail', { car: State | 'torn'; old?: Piece | null; fresh: Piece | null; who: number }>;
}

/** An air ratchet: whose and in which hand, the pin it is for, how far it is out, from nought at his belt to 1 on that, and how hard it runs. */
export interface Tool { who: number; hand: 'left' | 'right'; pin: P3; out: number; runs: number }
const PINS = { nose: [2.2, 0.25, 0.085], tail: [-2.1, 0.42, 0.53] } as const;
function ratchet(o: Stop, k: 'nose' | 'tail', who: number, s: 1 | -1, bites: readonly Bite[]): Tool {
  const [x, y, z] = PINS[k];
  const e = o.e - (s > 0 ? LAG : 0);
  let out = 0;
  for (const b of bites) out = Math.max(out, smooth(b[0] - 0.24, b[0] - 0.08, e) - smooth(b[1] + 0.03, b[1] + 0.16, e));
  return { who, hand: s > 0 ? 'right' : 'left', pin: p3(x, y + rise(o, x), s * z), out, runs: runs(e, bites) };
}

/** Everything a hand can close on, as lines: from here, to there, and how near is on it. Written afresh for every scene, and read before the next. */
const RODS = new Float64Array(11 * 7);
let filled = 0;
function rod(x: number, y: number, z: number, u: number, v: number, w: number, near: number): void {
  const n = filled;
  RODS[n] = x;
  RODS[n + 1] = y;
  RODS[n + 2] = z;
  RODS[n + 3] = u;
  RODS[n + 4] = v;
  RODS[n + 5] = w;
  RODS[n + 6] = near;
  filled += 7;
}
const between = (a: P3, b: P3, near: number): void => rod(a[0], a[1], a[2], b[0], b[1], b[2], near);
function rods(s: Scene): void {
  filled = 0;
  // A gun from its butt to its nose, the end of either lever, and the pole of the board.
  for (const { gun } of s.wheels) {
    const { at, turn } = gun;
    rod(at[0], at[1], at[2], at[0] + Math.cos(turn) * 0.16, at[1] + 0.1, at[2] + Math.sin(turn) * 0.16, 0.19);
  }
  for (const j of s.jacks) between(lever(j, -0.24), lever(j, 0.24), 0.06);
  between(s.board.grip, s.board.tip, 0.06);
  // A ratchet that is out is in its fist wherever that is.
  for (const t of s.tools) {
    const h = t.out > 0.5 ? s.asks[t.who][t.hand] : null;
    if (h) between(h, h, 0.02);
  }
  RODS.fill(0, filled);
}
/** Whether a hand is on one of them. */
function closes(h: P3): boolean {
  for (let n = 0; n < RODS.length; n += 7) {
    const x = RODS[n];
    const y = RODS[n + 1];
    const z = RODS[n + 2];
    const u = RODS[n + 3] - x;
    const v = RODS[n + 4] - y;
    const w = RODS[n + 5] - z;
    const q = clamp((u * (h[0] - x) + v * (h[1] - y) + w * (h[2] - z)) / (1e-9 + u * u + v * v + w * w), 0, 1);
    if (long3(h[0] - (x + u * q), h[1] - (y + v * q), h[2] - (z + w * q)) < RODS[n + 6]) return true;
  }
  return false;
}
/** What a hand can close on just there: a gun, a lever, the pole of the board, a spanner at a wing or in the engine. */
export const heldAt = (s: Scene, h: P3): boolean => {
  rods(s);
  return closes(h);
};
/** How closed a hand is: round what it can close on (`rods`), flat against what is too big for that, and open in the air. */
const byWing = (w: Scene['wings']['nose'], h: P3): boolean => Boolean((w.old && far(h, w.old) < 0.85) || (w.fresh && far(h, w.fresh) < 0.85));
function gripOf(s: Scene, h: P3 | null, up?: boolean): number {
  if (!h) return 0.5;
  if (up) return 0.15;
  if (closes(h)) return 1;
  for (const w of s.wheels) if ((w.old && far(h, w.old.at) < 0.5) || (w.fresh && far(h, w.fresh.at) < 0.5)) return 0.4;
  // And over the tread of one that is still on the car, or has just gone on to it.
  for (let w = 0; w < 4; w++) if (!s.wheels[w].off && Math.abs(h[2] - HUBS[w][2]) < 0.24 && Math.abs(Math.hypot(h[0] - HUBS[w][0], h[1] - HUBS[w][1]) - HUBS[w][1]) < 0.12) return 0.6;
  // The fingers come down over a box of the ignition, and round the rim of the engine's cover or of the lid in it.
  if (s.boxes && ((s.boxes.old && far(h, s.boxes.old) < 0.13) || (s.boxes.fresh && far(h, s.boxes.fresh) < 0.13))) return 0.68;
  if (s.cover && far(h, s.cover) < 0.42) return 0.6;
  if (s.lid && far(h, s.lid.at) < 0.22) return 0.6;
  if (byWing(s.wings.nose, h) || byWing(s.wings.tail, h)) return 0.18;
  return h[1] > 1.55 ? 0.08 : h[1] < 0.75 ? 0.3 : 0.42;
}

const NOWHERE: P3 = [0, 0, 0];
/** From a hand that is on the tread of a wheel straight in to its axle, or nothing at all. */
function treads(s: Scene, h: P3 | null): P3 {
  const into = p3(0, 0, 0);
  if (!h) return into;
  for (let w = 0; w < 4; w++) {
    const { off, old, fresh } = s.wheels[w];
    const [r, half] = w < 2 ? [HUBS[0][1], 0.2] : [HUBS[2][1], 0.26];
    for (let k = 0; k < 3; k++) {
      const v = k === 1 ? old : k ? fresh : null;
      if (k ? !v || Math.abs(v.tip) > 0.2 : off) continue;
      const at = v ? v.at : HUBS[w];
      // Along its axle, and what is left of the way there without that.
      const [c, n] = v ? [Math.cos(v.turn), Math.sin(v.turn)] : [0, 1];
      const [x, y, z] = [at[0] - h[0], at[1] - h[1], at[2] - h[2]];
      const u = x * c + z * n;
      const far = long3(x - u * c, y, z - u * n);
      if (Math.abs(u) < half && Math.abs(far - r) < 0.05) return put(into, (x - u * c) / far, y / far, (z - u * n) / far);
    }
  }
  return into;
}

/** Who does what in this one that is not what they do in others. */
const does = new Array<Player | undefined>(CREW);
const isBusy = (i: number): boolean => does[i] !== undefined;
/** The whole of it at one moment, in the car's own metres. With a room it is only good until the next one that is made in it. */
export function scene(o: Stop, into: Room = createRoom()): Scene {
  room = into;
  room.used.fill(0);
  room.asked = room.propped = 0;
  try {
    return whole(o, into.scene ??= {
      asks: [], lift: null!, wheels: [], jacks: [], board: null!, flask: null!, cover: null, boxes: undefined, lid: null, tools: [],
      wings: { nose: { car: 'fine', old: null, fresh: null, who: -1 }, tail: { car: 'fine', old: null, fresh: null, who: -1 } }
    });
  } finally {
    room = null;
  }
}
function whole(o: Stop, all: Scene): Scene {
  o.lift = undefined;
  all.lift = lifted(o);
  const { asks, tools } = all;
  asks.length = tools.length = 0;
  for (let w = 0; w < HUBS.length; w++) {
    const c = corner(o, w);
    asks.push(c.asks[0], c.asks[1], c.asks[2]);
    all.wheels[w] = c.wheel;
  }
  for (const k of [0, 1] as const) {
    const j = jackman(o, k);
    asks.push(j.ask);
    all.jacks[k] = j.jack;
  }
  const nose = wingOf(o.plan, 'front');
  const { ask, board } = lollipop(o, nose);
  asks.push(ask);
  all.board = board;
  const tail = wingOf(o.plan, 'rear');
  does.fill(undefined);
  if (bares(o.plan)) {
    does[STEADY] = ENGINEERS[-1];
    does[VISOR] = ENGINEERS[1];
  }
  const mends = tinkers(o.plan);
  if (mends > 0) does[mends] = tinker;
  if (nose) for (let k = 0; k < nose.people.length; k++) does[NOSE_MEN[k]] = nose.people[k];
  if (tail) for (let k = 0; k < tail.people.length; k++) does[TAIL_MEN[k]] = tail.people[k];
  for (let i = VISOR; i < CREW; i++) {
    const p = does[i] ?? others[i];
    const x = HOME[i][0];
    const z = HOME[i][1];
    // With a car that has stopped short they keep their distance, all but whoever has the bottle.
    const m = p ? p(o) : idles(i, i === FIRE ? x - o.dx : x, z - o.dz, o);
    if (!p) minds(i, m, o);
    asks.push(m);
  }
  whiles(o, asks, isBusy);
  after(o, asks);
  if (nose) tools.push(ratchet(o, 'nose', NOSE_MEN[0], -1, nose.bites), ratchet(o, 'nose', NOSE_MEN[1], 1, nose.his ?? nose.bites));
  if (tail) tools.push(ratchet(o, 'tail', TAIL_MEN[0], -1, tail.bites), ratchet(o, 'tail', TAIL_MEN[1], 1, tail.his ?? tail.bites));
  all.cover = coverOf(o);
  all.boxes = boxesOf(o);
  all.lid = lidOf(o);
  all.flask = prop(p3(HOME[FIRE][0] - o.dx + 0.3, 0, HOME[FIRE][1] - o.dz - 0.12), -TAU, 0, -1);
  winged(o, all.wings.nose, nose, o.plan.front, NOSE_MEN[2]);
  winged(o, all.wings.tail, tail, o.plan.rear, TAIL_MEN[2]);
  rods(all);
  for (let i = 0; i < asks.length; i++) {
    const p = asks[i];
    const grip = (p.grip = take(2) as [number, number]);
    p.rests = p.hip > 0.75 ? 0 : Number(onKnee(o, p, p.left, 1)) + 2 * Number(onKnee(o, p, p.right, -1));
    grip[0] = gripOf(all, p.left, p.up);
    grip[1] = gripOf(all, p.right, p.up);
    p.faces ??= [NOWHERE, NOWHERE];
    p.faces[0] = treads(all, p.left);
    p.faces[1] = treads(all, p.right);
    for (const t of tools) if (t.who === i && t.out > 0.5) grip[t.hand === 'left' ? 0 : 1] = 1;
    // The fists are fists.
    if (FISTS.includes(i) && o.e > o.T && o.mood !== 'poor' && o.mood !== 'held' && passed(o, p.x) < 0.95) grip[p.z > 0 ? 1 : 0] = 0.9;
  }
  return all;
}
/** Where a wing is, the old one and the new. */
function winged(o: Stop, to: Scene['wings']['nose'], j: Job | null, state: State, who: number): void {
  to.car = !j || o.e >= j.home ? 'fine' : o.e < j.off ? (state === 'bent' ? 'bent' : 'torn') : 'gone';
  to.old = j && o.e >= j.off ? j.old(o) : null;
  to.fresh = j && o.e < j.home + FAST ? j.fresh(o) : null;
  to.who = j ? who : -1;
}

/** Whoever has a gun is wound up and thrown back like the rest, and the gun with him, once he is on his feet. */
function tenses(o: Stop, p: Ask): void {
  if (o.e > o.T) flinch(o, p, 0.8);
}
/** How long they watch it go before they walk back, seconds. */
export const WATCH = 3.2;
/** About how many seconds ago the back of a car on its way went by somebody at `x`: less than nought before it has. */
const passed = (o: Stop, x: number): number => {
  const g = gone(o);
  return g <= 0 ? -1 : Math.sqrt(g / 8) - 0.6 * Math.sqrt(Math.max(0, Math.min(x, 2.5) - HUBS[2][0]) / 8);
};
/** How each of them waits for that: hands on the knees, arms folded, half round to it, a hand on the ground, or turned to whoever is next to him. */
const WAITS: Record<number, number> = { 2: 1, 4: 0, 5: 4, 8: 3, 10: 1, 11: 2, 15: 0, 16: 4, 17: 2, 18: 4, 19: 2, 20: 1, 21: 0 };
/** Down on their legs just before it goes, each in their own time. */
const winds = (o: Stop, i: number): number => smooth(o.T - 0.36 + 0.05 * (i % 4), o.T - 0.1 + 0.05 * (i % 4), o.e);
/** Those with an old tyre on the ground behind them, who have nowhere to step back to. */
const HEMMED = [5, 11, VISOR];
/** What a car that goes off past them does to people: the chest back and half a step away from it, and then upright again. */
function flinch(o: Stop, p: Ask, much = 1, blocked = false): number {
  const u = passed(o, p.x);
  if (u <= 0) return 0;
  const jolt = (smooth(0, 0.1, u) - smooth(0.24, 0.65, u)) * much;
  const away = Math.sign(p.z) * (blocked || Math.abs(p.z) > 2.6 ? 0.08 : 0.3) * (smooth(0, 0.18, u) - 0.5 * smooth(0.7, 1.5, u)) * much;
  p.z += away;
  p.lean -= 0.34 * jolt;
  const thrown = (h: P3): P3 => p3(h[0], h[1] + (h[1] < 0.5 ? 0.4 : h[1] > 1.6 ? -0.06 : 0.05) * jolt, h[2] + away + Math.sign(p.z) * (h[1] > 1.6 ? 0.16 : 0.06) * jolt);
  p.left &&= thrown(p.left);
  p.right &&= thrown(p.right);
  return jolt;
}
/** The last second of it: nobody stands at ease beside a car that is about to go, and no two of them wait for it alike. */
function tense(o: Stop, asks: Ask[]): void {
  const all = smooth(o.T - 0.95, o.T - 0.5, o.e);
  if (all <= 0) return;
  asks.forEach((p, i) => {
    // Not whoever is still down at something, nor those with a thing to hold.
    const q = all * smooth(0.7, 0.9, p.hip) * (1 - smooth(0.02, 0.3, passed(o, p.x)));
    if (q <= 0) return;
    const wind = winds(o, i) * q;
    if (carries(i)) {
      if (i < 12) [p.hip, p.lean] = [p.hip - 0.05 * wind, p.lean + 0.08 * wind];
      return;
    }
    const free = !(p.left ?? p.right);
    const u = Math.sin(o.now * (6.5 + (i % 4)) + i * 2.1);
    p.z += Math.sign(p.z) * 0.02 * u * q;
    const hands = (l: P3 | null, r: P3 | null): void => {
      if (free) [p.left, p.right] = ([[l, 1], [r, -1]] as const).map(([v, s]) => mix(hangs(p, s), v ?? hangs(p, s), q * q)) as [P3, P3];
    };
    const kind = free ? WAITS[i] : 5;
    const down = (hip: number, lean: number): void => {
      p.hip += (hip - 0.012 * u - p.hip) * q - 0.05 * wind;
      p.lean += (lean + 0.08 * wind - p.lean) * q;
    };
    if (kind === 0) {
      down(0.8, 0.62);
      hands(by(p, 0.3, 0.17, 0.55), by(p, 0.3, -0.17, 0.55));
    } else if (kind === 1) {
      down(0.9, 0.04);
      hands(...([0, 1] as const).map(h => now(FOLDED[h][2], o, p)) as [P3, P3]);
    } else if (kind === 2) {
      // Half round to it, an arm out in front and one behind, as if it were his race.
      p.a += (p.z > 0 ? 0.6 : -0.6) * q;
      down(0.8, 0.3);
      hands(by(p, 0.34, 0.2, 1.05 + 0.03 * u), by(p, -0.16, -0.27, 0.92));
    } else if (kind === 3) {
      down(0.5, 0.88);
      hands(by(p, 0.47, 0.13, 0.18), knees(o, p, -1));
    } else if (kind === 4) {
      p.a += (p.x > 0 ? -0.7 : 0.7) * q;
      down(0.88, 0.1);
      hands(by(p, 0.03, 0.27, 1), by(p, 0.33, -0.16, 1.12 + 0.04 * u));
    } else down(p.hip - 0.05, p.lean + 0.08);
  });
}
/** Kept, because somebody comes: they show the driver the flat of a hand, look where that one is, and those out in the lane get in close. */
function keeps(o: Stop, asks: Ask[]): void {
  if (!o.held) return;
  // Whoever let the front down leans across in front of it, the flat of a hand up: that way is shut.
  const j = asks[FRONT_JACK];
  if (o.plan.front === 'fine') {
    j.right = [j.x - 0.35, 1.5 + 0.03 * Math.sin(o.now * 9), j.z - 0.45];
    j.look = [0, 0.9, 0];
  }
  asks.forEach((p, i) => {
    if (p.z > 0 && i % 3 && i !== 5) return;
    p.look = o.comes ?? LANE();
    const closes = p.z < -1.95 && i !== BOARD && !carries(i);
    if (closes) p.z += 0.22;
    // A gunner has a gun in one hand, and shows the other: high up at the back, where the driver sees it past the car, and patted at the air.
    const pats = Math.max(0, Math.sin((o.kept ?? o.now) * 8 + i));
    if (i < 12 && !(i % 3)) p[freeHand(i / 3) > 0 ? 'left' : 'right'] = i > 5 ? [p.x + 0.24 + 0.05 * pats, p.hip + 1.02 - 0.16 * pats, p.z - Math.sign(p.z) * 0.14] : [p.x + 0.1, 1.42 + 0.05 * pats, p.z - Math.sign(p.z) * 0.42];
    for (const h of ['left', 'right'] as const) if (closes && p[h]) p[h] = [p[h][0], p[h][1], p[h][2] + 0.22];
  });
}
/** The hands that are free before it starts: those who take the old wheels off. */
const PUSHERS = [1, 4, 7, 10];
/** And two more from the garage's side, at its rear wing or its nose, whichever way it has to go: they are there first. Not where there is a wing to change. */
const leaners = (o: Stop): readonly (readonly [number, 1 | -1])[] => (!o.push || (o.push > 0 ? o.plan.rear : o.plan.front) !== 'fine' ? [] : o.push > 0 ? [[21, -1], [19, 1]] : [[18, 1], [20, -1]]);
const isPushing = (o: Stop, i: number): boolean => Boolean(o.push) && (PUSHERS.includes(i) || leaners(o).some(([k]) => k === i));
/** Well off its marks: two at the front tyres and two at the back, with straight arms and their weight behind them, until it is where it should be. */
function pushes(o: Stop, asks: Ask[]): void {
  const late = o.late ?? 0;
  if (!o.push || late < 0.4) return;
  /** The way it has to go. */
  const way = Math.sign(o.push);
  const on = smooth(-late, -late + 0.3, o.e);
  for (const [i, s] of leaners(o)) {
    const p = asks[i];
    const at: Ask = { ...p, x: way > 0 ? -2.95 : 2.95, z: s * 0.4, a: way > 0 ? 0 : Math.PI, hip: 0.84, look: [way * 4, 0.7, 0], left: null, right: null };
    const [x, y] = way > 0 ? [-2.4, 0.86] : [2.42, 0.42];
    [at.left, at.right] = [1, -1].map(h => [x, y, s * 0.4 - way * h * 0.13] as P3);
    stoop(at, 0.42);
    p.x += (at.x - p.x) * on;
    p.z += (at.z - p.z) * on;
    p.a += round(at.a - p.a) * on;
    Object.assign(p, { hip: p.hip + (at.hip - p.hip) * on, lean: at.lean * on, left: at.left, right: at.right, look: at.look, wide: true });
  }
  for (const i of PUSHERS) {
    const hub = HUBS[(i - 1) / 3];
    const s = Math.sign(hub[2]);
    const tread = hub[0] - way * (hub[1] + 0.045);
    const p = asks[i];
    const at: Ask = { ...p, x: tread - way * 0.62, z: s * 1.16, a: way > 0 ? 0 : Math.PI, hip: 0.8, left: null, right: null, look: [hub[0] + way * 4, 0.7, hub[2]] };
    const hands: [P3, P3] = [[tread - way * 0.02, 0.52, hub[2] + s * 0.14], [tread, 0.44, hub[2] - s * 0.06]];
    if ((s > 0) === (way > 0)) hands.reverse();
    [at.left, at.right] = hands;
    stoop(at, 0.38);
    p.x += (at.x - p.x) * on;
    // Round the outside of the tyre and in only once past it.
    p.z += (at.z + s * 0.2 * (1 - smooth(-late + 0.3, -late + 0.6, o.e)) - p.z) * on;
    p.a += round(at.a - p.a) * on;
    Object.assign(p, { hip: p.hip + (at.hip - p.hip) * on, lean: at.lean * on, left: at.left, right: at.right, look: at.look, wide: true });
  }
}
/** Well off its marks: whoever is down with nothing in the way comes up off his knee at it, and is down again in time. */
function starts(o: Stop, asks: Ask[]): void {
  const late = o.late ?? 0;
  if (!missed(o) || late < 0.4) return;
  asks.forEach((p, i) => {
    if ((i % 3 === 2 && i < 12) || isPushing(o, i)) return;
    const from = 0.04 + 0.05 * (i % 4) - late;
    const q = smooth(from, from + 0.3, o.e) * (1 - smooth(-0.42, -0.04, o.e));
    p.hip += Math.max(0, (i % 3 ? 0.88 : 0.74) - p.hip) * q;
    if (p.lean > 0.1) p.lean += 0.12 * q;
  });
}
/** Where somebody was a moment before `after` moved him: for that alone. */
const WAS: Me = { x: 0, z: 0, a: 0 };
/** Before it is there and after it has gone. */
function after(o: Stop, asks: Ask[]): void {
  const since = o.e - o.T;
  const away = o.away ?? since;
  tense(o, asks);
  keeps(o, asks);
  starts(o, asks);
  pushes(o, asks);
  // When it has gone well there is a hand on the shoulder of whoever cleaned the visor.
  const [friend, q] = [asks[5], asks[VISOR]];
  const near = (o.mood ?? 'good') !== 'poor' && o.mood !== 'held' && Math.hypot(q.x - friend.x, q.z - friend.z) < 0.85;
  const pats = near ? smooth(0.6, 1.15, since) - smooth(2, 2.55, since) : 0;
  for (let i = 0; i < asks.length; i++) {
    const p = asks[i];
    p.holds = o.e < 0 || since > 0;
    // Down and ready, never quite still, and lower as it comes.
    if (o.e < 0) p.hip += 0.014 * Math.sin(o.now * 2.1 + i * 1.7) - 0.05 * smooth(28, 6, o.togo) * smooth(-0.1, -0.4, o.e);
    if (since < 0) continue;
    // They watch it go, and whoever has nothing to hold turns round for it.
    p.look = sees(o);
    // The one behind it has the worst of the blast, lever and all.
    if (i === REAR_JACK) flinch(o, p, 0.7);
    if (carries(i)) continue;
    // The head is round first, then the chest with an arm up before it, and the hips last of all.
    const jolt = flinch(o, p, 1, HEMMED.includes(i));
    const u = passed(o, p.x);
    WAS.x = p.x;
    WAS.z = p.z;
    WAS.a = p.a;
    // One of them goes after it for a few steps.
    if (i === CHASER && o.plan.rear === 'fine') p.x += (o.mood === 'perfect' ? 1.5 : 1.15) * (smooth(0.12, 0.75, u) - smooth(1.7, 3, u));
    if (p !== friend || !near) p.a += round(Math.atan2(p.look[2] - p.z, p.look[0] - p.x) - p.a) * 0.85 * smooth(0.1 + (i % 4) * 0.04, 0.6 + (i % 3) * 0.12, u);
    // A few of them clap a good stop, and then they stand easy, one like this and another like that.
    const from = 0.45 + 0.6 * lot(i, 71);
    const pleased = i % 5 || o.mood === 'poor' || o.mood === 'held' ? 0 : smooth(from, from + 0.35, away) - smooth(from + 1.3, from + 1.7, away);
    const easy = smooth(1.5 + (i % 4) * 0.2, 2 + (i % 4) * 0.2, since);
    const guard = p.z > 0 ? 1 : 0;
    const stands = stance(i, o, p);
    const rest = (v: P3 | null, to: P3 | null, s: 1 | -1, h: 0 | 1): P3 | null => {
      if (u > 0 && u < 0.95 && h === guard) {
        const own = v ? along(WAS, p, v) : hangs(p, s);
        // And two have waited for this one: up with the fist, and down with it.
        if (FISTS.includes(i) && (o.mood ?? 'good') === 'good') return mix(mix(own, by(p, 0.2, 0.24 * s, p.hip + 0.8), smooth(0.08, 0.3, u)), mix(by(p, 0.36, 0.2 * s, p.hip + 0.06), own, smooth(0.66, 0.92, u)), smooth(0.36, 0.5, u));
        if (jolt > 0) return mix(own, by(p, 0.3, (Math.abs(p.z) < 2.3 ? 0.06 : 0.24) * s, p.hip + (Math.abs(p.z) < 2.3 ? 0.6 : 0.38)), jolt);
      }
      const held = v && along(WAS, p, v);
      const rests = easy >= 1 ? to : easy > 0 && (held || to) ? mix(held ?? hangs(p, s), to ?? hangs(p, s), easy) : held;
      return pleased > 0 ? mix(rests ?? hangs(p, s), clap(o, p, s, i), pleased) : rests;
    };
    p.left = rest(p.left, stands[0], 1, 0);
    p.right = rest(p.right, stands[1], -1, 1);
  }
  // One on either side waves on a driver who does not go.
  const waves = since < 0 ? 0 : smooth(0.7, 1.1, o.stands ?? 0) * (1 - smooth(0.4, 2, gone(o)));
  if (waves > 0) for (const p of [asks[2], q]) {
    const h = p.z > 0 ? 'right' : 'left';
    const u = o.now * 7;
    p[h] = mix(p[h] ?? hangs(p, p.z > 0 ? -1 : 1), [p.x + 0.22 + 0.24 * Math.sin(u), 1.36 + 0.1 * Math.cos(u), p.z - Math.sign(p.z) * 0.36], waves);
  }
  says(o, asks);
  if (pats <= 0) return;
  friend.a += round(Math.atan2(q.z - friend.z, q.x - friend.x) - 0.3 - friend.a) * pats;
  if (pats > 0.4) friend.look = [q.x, 1.5, q.z];
  friend.left = mix(hangs(friend, 1), mix([q.x, 1.41 + 0.05 * Math.abs(Math.sin(o.now * 7)), q.z], [friend.x, 1.41, friend.z], 0.22), pats);
  friend.right = null;
}
/** What a mood does to somebody's hands, by who it is: what they do, from when after it has gone and for how long. */
type Says = (o: Stop, p: Ask, s: 1 | -1, u: number) => P3 | null;
/** Both arms, or one, straight up, and shaken there. */
const punches: Says = (o, p, s, u) => {
  const v = high(p, s);
  return [v[0], v[1] - 0.22 * Math.abs(Math.sin(u * 7.5 + p.x)), v[2]];
};
/** The same with the one hand that is not on the lever. */
const salutes: Says = (o, p, s, u) => (p.z > 0 === s > 0 ? punches(o, p, s, u) : null);
/** Hands on the head, and one thrown down at the ground as if there were something in it. */
const despairs: Says = (_, p, s) => by(p, 0.06, 0.15 * s, p.hip + 0.8);
const throwsDown: Says = (_, p, s, u) => (p.z > 0 === s > 0 ? null : by(p, 0.42 - 0.2 * u, 0.3 * s, p.hip + 0.62 - 0.85 * smooth(0.12, 0.34, u)));
/** An arm out after whoever it was that came by, and what they think of him. */
const accuses: Says = (o, p, s, u) => {
  if (p.z > 0 !== s > 0) return s * Math.sign(p.z) < 0 ? [p.x + 0.42, p.hip + 0.52 + 0.1 * Math.sin(u * 9), p.z - 0.24 * Math.sign(p.z || 1)] : null;
  return by(p, 0.1, 0.4 * s, p.hip + 0.3);
};
/** With a gun in the other hand: the arm that was up is flung down and left hanging. */
const drops: Says = (_, p, s, u) => mix(high(p, s), by(p, 0.12, 0.36 * s, p.hip - 0.08), smooth(0.02, 0.24, u));
/** One hand flat on the top of the head, and the elbow out. */
const rues: Says = (o, p, s, u) => (p.z > 0 === s > 0 ? despairs(o, p, s, u) : null);
/** One arm out straight down the lane, at him. */
const points: Says = (_, p, s, u) => (p.z > 0 === s > 0 || p.z < 0 ? [p.x + 0.52, p.hip + 0.6 + 0.07 * Math.sin(u * 9), p.z - 0.3] : null);
/** Off you go, with the whole arm and right away. */
const shovesOn: Says = (_, p, s, u) => [p.x + 0.4 - 0.55 * Math.abs(Math.cos(u * 6)), p.hip + 0.45, p.z + 0.26 * (Math.sin(p.a) * s)];
/** One arm of it, from whoever has the other hand full. */
const punchesOne: Says = (o, p, s, u) => (s > 0 ? punches(o, p, s, u) : null);
const SAYS: Record<Mood, Record<number, readonly [Says, number, number]>> = {
  good: {},
  perfect: { 0: [punches, 0.03, 1.2], 2: [punches, 0.12, 1.3], 3: [punches, 0.09, 1.2], 12: [punchesOne, 0.06, 1.4], 4: [punches, 0.02, 1.5], 8: [punches, 0.1, 1.2], 11: [punches, 0.04, 1.3], 16: [punches, 0, 1.4], 18: [punches, 0.25, 1.4], 6: [punches, 0, 1.4], 9: [punches, 0.07, 1.4], 13: [salutes, 0, 1.6], 20: [punches, 0.05, 1.3], 21: [punches, 0.12, 1.3] },
  poor: { 4: [despairs, 0.15, 1.9], 8: [throwsDown, 0.1, 0.9], 11: [despairs, 0.25, 1.7], 15: [throwsDown, 0.3, 0.9], 16: [throwsDown, 0.05, 0.9], 6: [drops, 0, 1.6], 9: [drops, 0.08, 1.6], 13: [rues, 0, 1.6], 20: [despairs, 0.05, 1.7], 21: [despairs, 0.1, 1.6] },
  held: { 4: [accuses, 0.25, 1.5], 8: [shovesOn, 0, 0.8], 11: [accuses, 0.1, 1.6], 15: [shovesOn, 0.02, 0.8], 16: [accuses, 0.05, 1.5], 2: [shovesOn, 0, 0.8], 6: [points, 0, 1.4], 9: [points, 0.06, 1.4], 13: [points, 0, 1.4], 20: [accuses, 0.1, 1.4], 21: [accuses, 0.2, 1.4] }
};
/** What they make of it, for all the world to see: five or six of them, on both sides of the driver's picture. */
function says(o: Stop, asks: Ask[]): void {
  const since = o.away ?? o.e - o.T;
  for (const [i, [does, from, long]] of Object.entries(SAYS[o.mood ?? 'good'])) {
    const p = asks[Number(i)];
    const q = smooth(from, from + 0.16, since) - smooth(from + long, from + long + 0.4, since);
    if (q <= 0) continue;
    [p.left, p.right] = ([1, -1] as const).map((s, h) => {
      const v = h ? p.right : p.left;
      // Never the hand on the gun.
      if (Number(i) < 12 && !(Number(i) % 3) && s !== freeHand(Number(i) / 3)) return v;
      const to = does(o, p, s, since - from);
      return to ? mix(v ?? hangs(p, s), to, q) : v;
    });
    if (does === despairs || does === rues) p.lean += 0.16 * q;
    // He has turned away from it before the others have.
    if (does === throwsDown) p.a += 0.7 * Math.sign(p.z) * q;
  }
}
/** What goes with that on their faces. A stop that was only as it should be leaves them the one that goes with the work. */
const FACES: Partial<Record<Mood, { smile: number; open: number; strain: number }>> = {
  perfect: { smile: 0.95, open: 0.42, strain: 0 },
  poor: { smile: 0, open: 0.08, strain: 0.75 },
  held: { smile: 0, open: 0.4, strain: 0.7 }
};
/** The face somebody makes once the car has gone, for as long as the hands say it too; before that, afterwards and for the rest of them it goes with what they are doing. */
export function faceOf(o: Stop, i: number): { smile: number; open: number; strain: number } | undefined {
  const [since, tells] = [o.away ?? o.e - o.T, SAYS[o.mood ?? 'good'][i]];
  // Whoever has nothing to shake at him makes up his mind a little later, and is done with it sooner.
  return since > (tells?.[1] ?? 0.3) && since < (tells ? tells[1] + tells[2] + 0.4 : 1.7) ? FACES[o.mood ?? 'good'] : undefined;
}
const CHASER = 19;
const FISTS = [4, VISOR];
/** Those who have a gun, an old wheel, a jack or the board to mind when the car has gone. */
const carries = (i: number): boolean => (i < 12 ? !(i % 3) || i === 1 || i === 7 : i <= BOARD);

/** The gun of one who stands there with it, and his hands on it as he has bent for it. */
function gunIn(g: Ask, w: number): Prop {
  const gun = carriedGun(stoop(g), w);
  const [a, b] = [onGun(gun, 0), onGun(gun, 1)];
  [g.left, g.right] = freeHand(w) > 0 ? [b, a] : [a, b];
  return gun;
}
/** Seconds after a new driver has been seen that he is clapped, and until when; and for how long somebody is at the side of the car with a hand on his shoulder. */
export const WELCOME = { claps: 0.8, until: 6.5, comes: 1.3, leaves: 5.2 } as const;
/** Whoever that is. */
const HOST = 5;
/**
 * A new driver at their box: those with their hands free clap him, two have both fists in the air and those with a gun the hand that is not
 * on it, one steps up to the car, and all of them have an eye on him; and after a while they stand easy again, one after the other.
 */
/** What everybody at the box does with their hands who is glad: `all` is how far they have them up, `since` for how long it has been going on. */
function rejoices(o: Stop, p: Ask, i: number, all: number, since: number, on = Infinity): void {
  if (all <= 0 || (carries(i) && (i > 11 || i % 3))) return;
  const both = i === 8 || i === 16;
  const to = (s: 1 | -1): P3 | null => (both || (i < 12 && i % 3 === 0) ? punches(o, p, s, since) : clap(o, p, s, i));
  if (i % 3 || i > 11) {
    p.left = mix(p.left ?? hangs(p, 1), to(1)!, all);
    p.right = mix(p.right ?? hangs(p, -1), to(-1)!, all);
  } else {
    const h = freeHand(i / 3) > 0 ? 'left' : 'right';
    // One after another, and not for as long.
    const up = on < Infinity ? Math.min(all, 1 - smooth(on, on + 0.5, since)) : all;
    if (up > 0) [p[h], p.both] = [mix(p[h]!, to(h === 'left' ? 1 : -1)!, up), up < 0.02];
  }
}
function greets(o: Stop, asks: Ask[], met: number): void {
  asks.forEach((p, i) => {
    const since = met - WELCOME.claps - 0.5 * lot(i, 73);
    p.look = i % 4 || Math.sin(o.now * 0.6 + i) > -0.6 ? [-0.15, 0.9, 0] : p.look;
    if (since <= 0) return;
    if (i === HOST) {
      const q = smooth(WELCOME.comes, WELCOME.comes + 0.9, met) - smooth(WELCOME.leaves, WELCOME.leaves + 1.1, met);
      const [x, z] = [p.x, p.z];
      p.x += (-0.3 - x) * q;
      p.z += (1.02 - z) * q;
      p.a += round(-TAU - p.a) * q;
      p.left = p.right = null;
      const on = smooth(WELCOME.comes + 0.8, WELCOME.comes + 1.15, met) - smooth(WELCOME.leaves - 0.35, WELCOME.leaves, met);
      if (on <= 0) return;
      // Twice, and it stays there.
      p.lean += 0.16 * on;
      const beat = Math.max(0, 1 - Math.abs(met - WELCOME.comes - 2.2));
      p.left = mix(hangs(p, 1), p3(-0.3, 0.735 + 0.08 * beat * Math.abs(Math.sin(met * 8)), 0.24), on);
      return;
    }
    const all = smooth(0, 0.3, since) - smooth(WELCOME.until, WELCOME.until + 0.5, met - lot(i, 74));
    rejoices(o, p, i, all, since, 1.6);
  });
}
/** Between stops: everybody by the garage, with what they carry. `kept` where the ones on the lane side still have the old wheels, `met` since when there has been a new driver to welcome, `won` since when their own is home among the first three. */
export function resting(now: number, kept: readonly boolean[], met = 0, won = 0): Scene {
  const o: Stop = { e: START, T: 0, plan: NOTHING, dx: 0, dz: 0, togo: 99, go: 1, held: false, now };
  const asks = HOME.map(([x, z], i) => ({ ...idles(i, x, z, o), holds: true, pace: i === STEADY ? 1.3 : 1.6 + (i % 4) * 0.12 }));
  const wheels = HUBS.map((_, w): Wheel => {
    const [g, p] = [asks[w * 3], asks[w * 3 + 1]];
    const hands = [0, 1].map(h => gunHand(g, w, h as 0 | 1));
    [g.left, g.right] = freeHand(w) > 0 ? [hands[1], hands[0]] : hands;
    g.both = true;
    const [r, half] = w > 1 ? [0.335, 0.225] : [0.325, 0.16];
    if (kept[w]) {
      Object.assign(p, { hip: 0.86, left: by(p, half + 0.36, 0.17, 0.7), right: by(p, half + 0.36, -0.17, 0.7) });
      stoop(p);
    }
    return { off: false, old: kept[w] ? { at: by(p, half + 0.4, 0, r + 0.003), turn: p.a + Math.PI, tip: 0, who: w * 3 + 1 } : undefined, fresh: null, gun: gunIn(g, w) };
  });
  const jacks = [FRONT_JACK, REAR_JACK].map((who, k): Prop => {
    const p = asks[who];
    const dir = k ? -1 : 1;
    p.a = k ? 0 : Math.PI;
    const jack: Prop = { at: [p.x - dir * (0.4 + JACK.pivot[0] + Math.cos(0.52 + JACK.bend) * JACK.long), 0, p.z], turn: k ? Math.PI : 0, tip: 0.52, who };
    [p.left, p.right] = [lever(jack, -0.17), lever(jack, 0.17)];
    stoop(p);
    return jack;
  });
  const b = asks[BOARD];
  const grip = by(b, 0.32, 0, 1.12);
  [b.left, b.right] = [grip, [grip[0], 1.48, grip[2]]];
  stoop(b);
  if (met > 0) greets(o, asks, met);
  if (won > 0) asks.forEach((p, i) => {
    const since = won - 0.9 * lot(i, 75);
    p.look = [0.2, 1.5, -3.6];
    rejoices(o, p, i, smooth(0, 0.35, since), since);
  });
  return {
    asks, lift: [0, 0], wheels, jacks, board: { grip, tip: [grip[0], 2.75, grip[2]], go: 1, who: BOARD, faces: 0 }, flask: { at: [HOME[FIRE][0] + 0.3, 0, HOME[FIRE][1] - 0.12], turn: -TAU, tip: 0, who: -1 },
    tools: [], wings: { nose: { car: 'fine', fresh: null, who: -1 }, tail: { car: 'fine', fresh: null, who: -1 } }
  };
}

// ---- getting there -------------------------------------------------------------

/** How fast they run, and how fast a hand moves. */
export const RUN = 4.8;
const HAND = 5;
/** And how hard it can be thrown and caught, metres a second every second: a hand sets off and arrives, and does not start and stop like a lift. */
const FLING = 45;
/** Somebody as they are drawn, which is as they are asked for, or on their way there. */
export interface Man extends Ask {
  stride: number;
  pace: number;
  /** What they were asked last, and how fast they are making up what they are short of it. */
  last: Me | null;
  chase: number;
  /** For either hand: what it was asked for last, and how fast it is closing on it. */
  goals: { left: P3 | null; right: P3 | null };
  fast: { left: number; right: number };
}
export const stand = (i: number): Man => ({ x: HOME[i][0], z: HOME[i][1], a: -TAU, hip: 0.92, lean: 0, left: null, right: null, look: null, stride: i * 1.7, pace: 0, last: null, chase: 0, goals: { left: null, right: null }, fast: { left: 0, right: 0 } });
/** From where somebody was asked to be to where they are: whatever is in their hands comes along. */
export const along = (a: Me, m: Me, p: Vec): P3 => brought(a, m, p, take(3) as P3);
/** The same into a place of the caller's own. */
function brought(a: Me, m: Me, p: Vec, to: P3): P3 {
  const c = Math.cos(m.a - a.a);
  const s = Math.sin(m.a - a.a);
  const x = p[0] - a.x;
  const z = p[2] - a.z;
  return put(to, m.x + x * c - z * s, p[1], m.z + x * s + z * c);
}

/** How near its marks a car is pushed, m, and how long after the work has begun it may still be rolling the last of it: nobody has a tool on it by then. */
export const THERE = 0.35;
export const ROLLS = 0.25;
/** As hard as they can push, m/s². */
const HEAVE = 11;
/**
 * How many metres a car that stopped `off` its marks has been pushed back to them, or on, `since` seconds after it did, with `late` seconds
 * until the work starts, the first `kept` of which nobody may touch it. By hand and against its own weight: slowly away, and held at the end of it.
 */
export function shoved(off: number, late: number, kept: number, since: number): number {
  // Not before the first of them have their hands on it.
  const [from, till] = [kept + 0.38, late + ROLLS];
  const long = till - from;
  // Nearer than that they step along with it, which is sooner done.
  if (Math.abs(off) < 0.95 || long < 0.35 || since <= from) return 0;
  const u = clamp((since - from) / long, 0, 1) ** 1.08;
  return -Math.sign(off) * Math.min(Math.abs(off) - THERE, (HEAVE * long * long) / 7) * u * u * (3 - 2 * u);
}

/** How far they go along with a car that stops off its marks, before it has. */
const NEARLY = 0.95;
/**
 * A car on its last metres: where it will come to rest is seen before it has, and whoever waits beside it steps along.
 * It is at `x` and `z` from its marks, does `v` metres a second, and loses `slows` of that every second.
 */
export function braces(o: Stop, x: number, z: number, v: number, slows: number, dt: number): void {
  if (x < -6 || v > 5) return;
  const rest = x + (v * v) / (2 * Math.max(slows, 3));
  // Well short, and still rolling: that is somebody who will roll on.
  const goes = rest < -1.3 && v > 1.5 ? 0 : clamp(rest, -NEARLY, rest > 1.2 ? 0.4 : NEARLY);
  const step = (now: number, to: number): number => now + clamp(to - now, -0.6 * RUN * dt, 0.6 * RUN * dt);
  [o.dx, o.dz] = [step(o.dx, goes), step(o.dz, clamp(z, -0.6, 0.6))];
}

/**
 * How far from their places at the marks somebody has been sent, `late` seconds before the work can start: as far as they had
 * gone along with it already, and the rest as soon as they set off, and then they run, whoever is in front first so that nobody
 * runs into anybody. Near enough to the marks it is only a matter of kneeling down a little further along.
 */
export function moved(o: Stop, late: number, i: number, x: number): readonly [number, number] {
  // The board is already ahead of a car that has gone past, and the bottle stays where it is.
  if (!o.had || (i === BOARD && o.dx > 0) || (i === FIRE && o.plan.front !== 'bent' && tinkers(o.plan) !== FIRE)) return [o.dx, o.dz];
  // To where it will be once it has been pushed, all but those who push it.
  const dx = o.dx + (isPushing(o, i) ? 0 : o.push ?? 0);
  const [rx, rz] = [dx - o.had[0], o.dz - o.had[1]];
  const run = Math.hypot(rx, rz) / RUN;
  // All at once, as people start who have seen the same thing: better there too soon than still on their knees where no car is.
  const spread = Math.min(0.25, Math.max(0.05, late * 0.92 - run - 0.35));
  const k = late > 0 ? Number(o.e > -late * 0.94 + spread * clamp(0.5 - (Math.sign(rx) * x) / 9, 0, 1)) : smooth(0, Math.max(0.35, run * 1.6), o.e);
  return [o.had[0] + rx * k, o.had[1] + rz * k];
}

/** So far out of its place, metres, and it is out of everybody's way. */
const LEFT = 4.2;
/** The clock once the board is up. It waits for the car: nobody walks across in front of one that has not gone, however long it stands there. */
export function lets(o: Stop, dt: number): void {
  o.go = 1;
  if (o.away !== undefined || gone(o) > 0.12) o.away = (o.away ?? 0) + dt;
  if (gone(o) > LEFT || o.e > o.T) o.e = Math.max(o.e, o.T) + dt;
  else [o.e, o.stands] = [o.T, (o.stands ?? 0) + (gone(o) < 0.3 ? dt : 0)];
}

/** For the working of one hand in `follow`, written afresh for each: what is kept of them, by the man or by whoever draws him, is a copy. */
const [RESTS, GOAL, FROM, RIDES]: P3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const BEFORE: Me = { x: 0, z: 0, a: 0 };
const SIDES = [['left', 1], ['right', -1]] as const;
/** One step of somebody towards what is asked of them: along with it as far as it moves by itself, and at a run for the rest. */
export function follow(m: Man, ask: Ask, dt: number): void {
  // Two pictures of one moment, as after a pause: a pace over no time is no number, and whoever has one of those is never seen again.
  if (!(dt > 0)) return;
  const was = m.last ?? m;
  const [mx, mz] = [ask.x - was.x, ask.z - was.z];
  const moved = Math.hypot(mx, mz);
  const [x0, z0, a0] = [m.x, m.z, m.a];
  if (moved <= RUN * 1.3 * dt) {
    m.x += mx;
    m.z += mz;
  }
  const [dx, dz] = [ask.x - m.x, ask.z - m.z];
  const short = Math.hypot(dx, dz);
  m.chase += (Math.min(ask.pace ?? RUN, short * 7) - m.chase) * Math.min(1, dt * 12);
  if (short > 1e-5) {
    const step = Math.min(short, Math.max(m.chase, 0.02) * dt);
    m.x += (dx / short) * step;
    m.z += (dz / short) * step;
  }
  // Somebody with a way to go looks where they are going.
  const runs = short > 0.6;
  const turns = round(ask.a - was.a);
  m.last ??= { x: 0, z: 0, a: 0 };
  m.last.x = ask.x;
  m.last.z = ask.z;
  m.last.a = ask.a;
  if (!runs && Math.abs(turns) < 9 * dt) m.a += turns;
  const most = (ask.pace ? 3.5 : 9) * dt;
  m.a += clamp(round((runs && !ask.wide ? Math.atan2(dz, dx) : ask.a) - m.a) * Math.min(1, dt * 11), -most, most);
  const ease = Math.min(1, dt * 15);
  m.hip += ((runs ? Math.max(0.88, ask.hip) : ask.hip) - m.hip) * ease;
  m.lean += ((runs ? 0.12 : ask.lean) - m.lean) * ease;
  const [vx, vz] = [(m.x - x0) / dt, (m.z - z0) / dt];
  m.pace += (Math.hypot(vx, vz) - m.pace) * Math.min(1, dt * 16);
  // Backwards is backwards.
  m.stride += m.pace * dt * 3.4 * (vx * Math.cos(m.a) + vz * Math.sin(m.a) < -0.2 ? -1 : 1);
  BEFORE.x = x0;
  BEFORE.z = z0;
  BEFORE.a = a0;
  for (const [k, s] of SIDES) {
    const to = ask[k];
    const had = m[k];
    const rest = to && had ? RESTS : hangs(m, s, RESTS);
    const goal = to ? (ask.holds ? brought(ask, m, to, GOAL) : to) : rest;
    // It comes along with whoever it belongs to, and does the rest itself: with what it has hold of as that moves, and what it is short of it in one throw.
    const from = had ? brought(BEFORE, m, had, FROM) : rest;
    const was = m.goals[k];
    let at = from;
    if (to && was && far(goal, was) < HAND * dt) {
      const near = far(had ?? rest, was) < 0.04;
      const base = near ? had ?? rest : from;
      if (near || !ask.holds) at = put(RIDES, base[0] + goal[0] - was[0], base[1] + goal[1] - was[1], base[2] + goal[2] - was[2]);
    }
    const d = far(at, goal);
    m.goals[k] = to && put(was ?? [0, 0, 0], goal[0], goal[1], goal[2]);
    m.fast[k] = Math.min(m.fast[k] + FLING * dt, HAND, Math.sqrt(1.5 * FLING * d) + 0.05);
    if (!to && d < 0.06) m[k] = null;
    // What they hold they have hold of, and only something quite new has to be reached for.
    else if (to && ask.holds && far(from, goal) < 1.08 * HAND * dt) m[k] = [goal[0], goal[1], goal[2]];
    else {
      const next = mix(at, goal, d < 1e-6 ? 1 : Math.min(1, (m.fast[k] * dt) / d));
      const gone = far(from, next);
      const h = gone > HAND * dt ? mix(from, next, (HAND * dt) / gone) : next;
      // On its way it is still at the end of an arm.
      const root = rooted(m, s, ROOT);
      const long = far(root, h);
      m[k] = long > REACH + 0.04 ? mix(root, h, (REACH + 0.04) / long) : h;
    }
  }
  m.look = ask.look;
  m.up = ask.up;
  // There is no lap to lay them on until he is down.
  m.rests = m.hip < 0.78 && m.pace < 1 ? ask.rests : 0;
}

/** Everybody one step on, and whoever has a way to go round those who are in it. */
export function walk(men: readonly Man[], asks: readonly Ask[], dt: number): void {
  men.forEach((m, i) => {
    const [x0, z0] = [m.x, m.z];
    follow(m, asks[i], dt);
    const [gx, gz] = [asks[i].x - m.x, asks[i].z - m.z];
    const short = Math.hypot(gx, gz);
    const goes = clamp((short - 0.25) * 2.5, 0, 1) * (asks[i].pace ?? RUN) * 2.5 * dt;
    if (goes <= 0) return;
    let [ox, oz, near] = [0, 0, ROOM];
    for (const b of men) {
      const [x, z] = [m.x - b.x, m.z - b.z];
      const d = Math.hypot(x, z);
      if (b === m || d > ROOM || d < 1e-3) continue;
      // Away from them, and by on the same side as they do.
      const k = (goes * (1 - d / ROOM)) / d;
      near = Math.min(near, d);
      ox += (x - z * 0.8) * k;
      oz += (z + x * 0.8) * k;
    }
    // To one side, and back only from somebody they would walk into, or between two others they would stand there for good.
    const back = Math.min(0, (ox * gx + oz * gz) / short / short) * smooth(0.34, 0.44, near);
    const [x, z] = [m.x - x0 + ox - gx * back, m.z - z0 + oz - gz * back];
    const most = Math.min(1, (RUN * dt) / Math.hypot(x, z));
    [ox, oz] = [x0 + x * most - m.x, z0 + z * most - m.z];
    m.x += ox;
    m.z += oz;
    for (const h of ['left', 'right'] as const) if (m[h]) m[h] = [m[h][0] + ox, m[h][1], m[h][2] + oz];
  });
}
/** What two people need to get by one another. */
const ROOM = 0.7;
