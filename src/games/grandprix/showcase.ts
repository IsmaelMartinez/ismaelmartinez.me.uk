/**
 * How a car is shown standing still: the pictures of it, and the slow turn round it that a thumb can take over. The showroom
 * and the scene of a new seat use the same ones. Points are measured from the middle of the car: ahead, up, and out over the
 * lane, away from the garage, where nobody of the crew stands and there is room as far as the pit wall. In the showroom's studio there is
 * no wall, so the car is looked at from further off and all the way round. How one car makes way for the next is here as well (`createChange`).
 * DOM-free and without three.js.
 */
import { clamp } from '../engine/math';
import { smooth, type P3 } from './change';
import { BOX, STAND } from './pits';

export type Part = 'whole' | 'nose' | 'cockpit' | 'engine' | 'tail';
export const PARTS: readonly Part[] = ['whole', 'nose', 'cockpit', 'engine', 'tail'];

/** Where the camera is and looks, and how wide it is from top to bottom, in degrees. */
export interface Look {
  from: P3;
  to: P3;
  fov: number;
}
/** What of the screen is covered, as shares of its height: the car goes in what is left. */
export interface Room {
  top: number;
  foot: number;
  /** And of its width, at the right. */
  side?: number;
}

/** The close ones, for a screen that is wider than it is tall. */
export const CLOSE: Record<Exclude<Part, 'whole'>, Look> = {
  nose: { from: [3.2, 0.62, 2.3], to: [1.55, 0.34, 0], fov: 36 },
  cockpit: { from: [1.6, 1.25, 1.95], to: [-0.05, 0.66, 0], fov: 36 },
  engine: { from: [-1, 1.5, 2.75], to: [-0.8, 0.5, 0], fov: 38 },
  tail: { from: [-3.6, 0.85, 1.8], to: [-1.6, 0.5, 0], fov: 40 }
};

/** What the car takes up, tyres and wings and all: how far ahead and behind, half its width, and its height. */
export const HULL = { ahead: 2.45, behind: 2.48, half: 1.08, tall: 1.12 } as const;
const box = (ahead: readonly [number, number], tall: number): P3[] => ahead.flatMap(a => [0, tall].flatMap(u => [HULL.half, -HULL.half].map((o): P3 => [a, u, o])));
const CORNERS: readonly P3[] = box([HULL.ahead, -HULL.behind], HULL.tall);
/** The highest of the driver's helmet, m. */
const HEAD: P3 = [-0.12, 1.02, 0];
/**
 * On a phone held upright a close picture from beside the car would cut the wing off that it is of. There these two look down from
 * nearly in front and nearly behind instead, so that a whole end of the car goes across the screen, both tyres and both plates,
 * and the driver is seen above it.
 */
export const UPRIGHT: Record<'nose' | 'tail', { from: P3; holds: readonly P3[] }> = {
  nose: { from: [6.4, 3, 2], holds: [...box([HULL.ahead, 1.05], 0.68), HEAD] },
  tail: { from: [-6.8, 2.7, 1.3], holds: [...box([-HULL.behind, -0.95], HULL.tall), HEAD] }
};

/** How far out over the lane there is room for a camera, short of the stands at the pit wall. */
export const OUT = BOX - STAND - 0.7;
/** How far round from the nose the slow turn goes, either way. */
export const ARC = [0.24, 2.72] as const;
/** On a screen that is taller than it is wide it stays by the nose by itself, where a car is narrow; a thumb may take it further. */
const ARC_TALL = [0.2, 0.72] as const;
/** In the studio it goes to and fro by the nose and no further, and a hand can take it all the way round. */
const FREE = [0.42, 1.2] as const;
const FREE_TALL = [0.26, 0.66] as const;
/** What the car leaves free of its part of the picture, on all sides together. */
const MARGIN = 0.86;

const TAU = Math.PI / 180;
/** The same direction seen lower or higher in the picture, by a share of half its height. */
function shifted({ from, to, fov }: Look, by: number): Look {
  const flat = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const pitch = Math.atan2(to[1] - from[1], flat) - Math.atan(by * Math.tan((fov / 2) * TAU));
  return { from, to: [to[0], from[1] + Math.tan(pitch) * flat, to[2]], fov };
}

/** The whole car from `turn` radians round from its nose, as large as it goes into the room there is, whatever the shape of the screen. */
export function whole(turn: number, aspect: number, room: Room, free = false): Look {
  const tall = aspect < 0.9;
  // As far off as the wall allows; along the lane there is more room than across it.
  const far = free ? (tall ? 12 : 9.5) : Math.min(tall ? 9 : 7.2, OUT / Math.max(0.2, Math.sin(turn)));
  const from: P3 = [Math.cos(turn) * far, free ? (tall ? 2.3 : 1.5) : tall ? 1.75 : 1.55 + 0.35 * Math.cos(turn), Math.sin(turn) * far];
  return framed(from, [0, 0.5, 0], CORNERS, aspect, room, free ? (tall ? 1.03 : 0.97) : MARGIN, free ? 14 : 24);
}
/** From here, with all of these points in the room there is and in the middle of it, taking up `fills` of it, and no narrower than `least` degrees. */
function framed(from: P3, to: P3, holds: readonly P3[], aspect: number, room: Room, fills: number, least: number): Look {
  let half = 0;
  for (let k = 0; k < 3; k++) {
    const [ax, ay, az] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const flat = Math.hypot(ax, az);
    const long = Math.hypot(flat, ay);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const [a, u, o] of holds) {
      const [px, py, pz] = [a - from[0], u - from[1], o - from[2]];
      const deep = (px * ax + py * ay + pz * az) / long;
      const x = (pz * ax - px * az) / flat / deep;
      const y = (py * flat - (ay * (px * ax + pz * az)) / flat) / long / deep;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    half = Math.max((x1 - x0) / 2 / aspect / (1 - (room.side ?? 0)), (y1 - y0) / 2 / (1 - room.top - room.foot)) / fills;
    // Its middle is what is looked at, and not the point between its wheels.
    const [x, y] = [((x0 + x1) / 2) * long, ((y0 + y1) / 2) * long];
    to = [to[0] - (az / flat) * x, to[1] + y, to[2] + (ax / flat) * x];
  }
  return shifted({ from, to, fov: clamp((Math.atan(half) * 2) / TAU, least, 96) }, room.foot - room.top);
}

/** Towards the nose on a screen held upright, m, so that a picture of the engine does not cut the driver's head in two. */
const ON = 0.24;
/** A close one on a screen of this shape: as wide from side to side as it was meant, as far as that goes. */
export function near(look: Look, aspect: number, room: Room): Look {
  const wide = Math.tan((look.fov / 2) * TAU) * Math.max(1, 1.25 / aspect);
  const on = look === CLOSE.engine && aspect < 0.9 ? ON : 0;
  return shifted({ from: [look.from[0] + on, look.from[1], look.from[2]], to: [look.to[0] + on, look.to[1], look.to[2]], fov: Math.min(62, (Math.atan(wide) * 2) / TAU) }, (room.foot - room.top) * 0.8);
}

/** Radians a second it turns by itself. */
const SPIN = 0.14;
/** Seconds after it was let go of until it does so again. */
const RESTS = 3;
/** Seconds from one picture to the next. */
const GLIDES = 0.8;

export interface Stand {
  readonly part: Part;
  readonly turn: number;
  /** On to the next picture, or back to the whole car. */
  next(part?: Part): void;
  /** Turned by hand: how far a finger has gone, as a share of the screen's width and to the right, in `dt` seconds. */
  drag(by: number, dt: number): void;
  /** Taken hold of, and let go of. */
  hold(on: boolean): void;
  tick(dt: number): void;
  /** Round to where a car is best seen from, for one that has not been seen yet. */
  face(): void;
  /** Nearer or further, by a factor: with two fingers, or a wheel. */
  zoom(by: number): void;
  /** Whether it has been brought nearer than it stands by itself. */
  readonly near: boolean;
  /** `side` is the one the pits are on, as in `pitSide`: from the other side the car is seen the other way round. */
  look(aspect: number, room: Room, side: 1 | -1): Look;
}
const mix = (a: number, b: number, q: number): number => a + (b - a) * q;
/** From one picture to another round the car and never through it. */
function blend(a: Look, b: Look, q: number): Look {
  const at = ([x, , z]: P3): [number, number] => [Math.atan2(z, x), Math.hypot(x, z)];
  const [[ta, ra], [tb, rb]] = [at(a.from), at(b.from)];
  const [t, r] = [mix(ta, tb, q), mix(ra, rb, q)];
  return {
    from: [Math.cos(t) * r, mix(a.from[1], b.from[1], q), Math.sin(t) * r],
    to: [mix(a.to[0], b.to[0], q), mix(a.to[1], b.to[1], q), mix(a.to[2], b.to[2], q)],
    fov: mix(a.fov, b.fov, q)
  };
}

/** How near two fingers can bring it. */
const NEAREST = 2.6;

/** `free` for a car in the studio, which has nothing round it; `calm` for one that turns only when it is turned. */
export function createStand(free = false, calm = false): Stand {
  let part: Part = 'whole';
  let turn = 0.62;
  let speed = calm ? 0 : SPIN;
  let way = 1;
  let held = false;
  let idle = RESTS;
  let gone = GLIDES;
  let close = 1;
  /** What `close` is on its way to. */
  let wish = 1;
  let swing: readonly [number, number] = free ? FREE : ARC;
  let mirror = 1;
  let was: Look | null = null;
  let now: Look | null = null;
  const bound = (v: number): number => (free ? Math.atan2(Math.sin(v), Math.cos(v)) : clamp(v, ARC[0], ARC[1]));
  const stand: Stand = {
    get part() {
      return part;
    },
    get turn() {
      return turn;
    },
    next(to = PARTS[(PARTS.indexOf(part) + 1) % PARTS.length]) {
      if (to === part) return;
      // From a close picture the whole car is seen from the side it was looked at from.
      if (to === 'whole' && now) turn = bound(Math.atan2(now.from[2], now.from[0]));
      wish = 1;
      part = to;
      was = now;
      gone = 0;
      speed = 0;
    },
    drag(by, dt) {
      // A close picture is let go of by turning it.
      if (part !== 'whole') stand.next('whole');
      const move = -by * 2.6 * mirror;
      turn = bound(turn + move);
      speed = mix(speed, clamp(move / Math.max(dt, 0.004), -4, 4), 0.4);
      idle = 0;
    },
    hold(on) {
      held = on;
      if (on) speed = 0;
    },
    tick(dt) {
      gone += dt;
      close += (wish - close) * (1 - Math.exp(-dt * 12));
      if (held || part !== 'whole') return;
      idle += dt;
      if (idle < RESTS) speed *= Math.exp(-dt * 2.4);
      else speed += ((calm ? 0 : way * SPIN) - speed) * (1 - Math.exp(-dt * 1.6));
      turn += speed * dt;
      // Round it swings back well before either end, so that it never stops dead.
      if (turn > swing[1] - 0.1) way = -1;
      else if (turn < swing[0] + 0.1) way = 1;
      turn = bound(turn);
    },
    face() {
      if (turn < swing[0] || turn > swing[1]) turn = 0.62;
      idle = RESTS;
    },
    get near() {
      return wish > 1.2;
    },
    zoom: by => void (wish = clamp(wish * by, 1, NEAREST)),
    look(aspect, room, side) {
      swing = free ? (aspect < 0.9 ? FREE_TALL : FREE) : aspect < 0.9 ? ARC_TALL : ARC;
      mirror = side;
      const own = free && aspect < 0.9 && (part === 'nose' || part === 'tail') ? UPRIGHT[part] : null;
      const goal = own ? framed(own.from, [own.holds[0][0], 0.5, 0], own.holds, aspect, room, 0.97, 14) : part === 'whole' ? whole(turn, aspect, room, free) : near(CLOSE[part], aspect, room);
      now = was && gone < GLIDES ? blend(was, goal, smooth(0, GLIDES, gone)) : goal;
      // By its middle, which is then in the middle of the picture as well.
      return close > 1.001 ? { ...now, fov: (Math.atan(Math.tan((now.fov / 2) * TAU) / close) * 2) / TAU } : now;
    }
  };
  return stand;
}

/** Seconds for the old car to be gone, and for the new one to be in its place with the lamps still coming round. */
export const GOES = 0.18;
export const COMES = 0.62;
/** Metres it rolls out of the light, and out of the dark into its place. */
const ROLLS = [2.6, -2.4] as const;
export interface Change {
  /** How far the lamps are up, how far round they are from where they stay, and metres the car is ahead of its place. */
  readonly light: number;
  readonly sweep: number;
  readonly ahead: number;
  /** Whether it is dark, so that whatever is changed now is not seen to change. */
  readonly dark: boolean;
  /** Out with the one there is. Asked again on the way, it goes on as it was. */
  go(): void;
  /** In with the next, from the dark. */
  come(): void;
  tick(dt: number): void;
}
/** From one car to the next. It begins in the dark. `calm` for whoever wants nothing to move: the lamps go down and up, and that is all. */
export function createChange(calm = false): Change {
  let way: 'out' | 'in' = 'out';
  let t = GOES;
  /** From how much light it went out: one that had hardly come is gone the sooner. */
  let from = 1;
  /** When it went, and where it and the lamps were then. */
  let [began, at, swept] = [0, 0, 0];
  const rise = (): number => smooth(0, COMES * 0.6, t);
  const change: Change = {
    get light() {
      return way === 'in' ? rise() : from * (1 - smooth(began, GOES, t));
    },
    get sweep() {
      return calm ? 0 : way === 'in' ? 1.1 * (1 - smooth(0, COMES * 1.5, t)) : swept;
    },
    get ahead() {
      if (calm) return 0;
      const u = clamp(way === 'in' ? t / COMES : (t - began) / (GOES - began), 0, 1);
      return way === 'in' ? ROLLS[1] * (1 - u) ** 3 : at + (ROLLS[0] - at) * u * u;
    },
    get dark() {
      return way === 'out' && t >= GOES;
    },
    go() {
      if (way === 'out') return;
      [from, at, swept] = [rise(), change.ahead, change.sweep];
      way = 'out';
      t = began = GOES * (1 - from) * 0.5;
    },
    come() {
      way = 'in';
      t = 0;
    },
    tick: dt => void (t += dt)
  };
  return change;
}

/** The scene of a new seat: cuts from one part of the car to the next, and then the whole of it for as long as anybody looks. */
const CUTS: readonly { until: number; as: Exclude<Part, 'whole'>; by: P3 }[] = [
  { until: 2.7, as: 'nose', by: [-0.1, 0.02, 0.05] },
  { until: 5.7, as: 'cockpit', by: [-0.08, 0.01, 0.03] },
  { until: 8.2, as: 'engine', by: [-0.12, 0, 0] },
  { until: 10.8, as: 'tail', by: [0.05, 0.03, 0.06] }
];
/** The number of the picture that is on after so many seconds. */
export const cutOf = (u: number): number => {
  const k = CUTS.findIndex(c => u < c.until);
  return k < 0 ? CUTS.length : k;
};
const TITLED: Room = { top: 0.04, foot: 0.24 };
export function seatLook(u: number, aspect: number, calm = false): Look {
  const k = cutOf(u);
  // Nothing drifts or goes round for whoever is calm: each picture stands as it began.
  const own = calm ? 0 : u - (CUTS[k - 1]?.until ?? 0);
  // Held upright, the card is taller, with its words over its bars.
  const room = aspect < 0.9 ? { top: 0.04, foot: 0.3 } : TITLED;
  if (k < CUTS.length) {
    const { as, by } = CUTS[k];
    const look = CLOSE[as];
    return near({ ...look, from: [look.from[0] + by[0] * own, look.from[1] + by[1] * own, look.from[2] + by[2] * own] }, aspect, room);
  }
  const arc = aspect < 0.9 ? ARC_TALL : ARC;
  const mid = aspect < 0.9 ? 0.45 : 0.85;
  return whole(clamp(mid + 0.45 * Math.sin(own * 0.16), arc[0], arc[1]), aspect, room);
}
