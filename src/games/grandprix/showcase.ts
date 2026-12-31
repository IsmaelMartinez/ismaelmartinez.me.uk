/**
 * How a car is shown standing still: the pictures of it, and the slow turn round it that a thumb can take over. The showroom
 * and the scene of a new seat use the same ones. Points are measured from the middle of the car: ahead, up, and out over the
 * lane, away from the garage, where nobody of the crew stands and there is room as far as the pit wall. DOM-free and without three.js.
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
}

/** The close ones, for a screen that is wider than it is tall. */
export const CLOSE: Record<Exclude<Part, 'whole'>, Look> = {
  nose: { from: [3.2, 0.62, 2.3], to: [1.55, 0.34, 0], fov: 36 },
  cockpit: { from: [1.6, 1.25, 1.95], to: [-0.05, 0.66, 0], fov: 36 },
  engine: { from: [-1.2, 1.5, 2.3], to: [-1.1, 0.5, 0], fov: 38 },
  tail: { from: [-3.6, 0.85, 1.8], to: [-1.6, 0.5, 0], fov: 40 }
};

/** What the car takes up, tyres and wings and all: how far ahead and behind, half its width, and its height. */
export const HULL = { ahead: 2.45, behind: 2.48, half: 1.08, tall: 1.12 } as const;
const CORNERS: readonly P3[] = [HULL.ahead, -HULL.behind].flatMap(a => [0, HULL.tall].flatMap(u => [HULL.half, -HULL.half].map((o): P3 => [a, u, o])));

/** How far out over the lane there is room for a camera, short of the stands at the pit wall. */
export const OUT = BOX - STAND - 0.7;
/** How far round from the nose the slow turn goes, either way. */
export const ARC = [0.24, 2.72] as const;
/** On a screen that is taller than it is wide it stays by the nose by itself, where a car is narrow; a thumb may take it further. */
const ARC_TALL = [0.2, 0.72] as const;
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
export function whole(turn: number, aspect: number, room: Room): Look {
  const tall = aspect < 0.9;
  // As far off as the wall allows; along the lane there is more room than across it.
  const far = Math.min(tall ? 9 : 7.2, OUT / Math.max(0.2, Math.sin(turn)));
  const from: P3 = [Math.cos(turn) * far, tall ? 1.75 : 1.55 + 0.35 * Math.cos(turn), Math.sin(turn) * far];
  let to: P3 = [0, 0.5, 0];
  let half = 0;
  for (let k = 0; k < 3; k++) {
    const [ax, ay, az] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const flat = Math.hypot(ax, az);
    const long = Math.hypot(flat, ay);
    let [x0, x1, y0, y1] = [9, -9, 9, -9];
    for (const [a, u, o] of CORNERS) {
      const [px, py, pz] = [a - from[0], u - from[1], o - from[2]];
      const deep = (px * ax + py * ay + pz * az) / long;
      const x = (pz * ax - px * az) / flat / deep;
      const y = (py * flat - (ay * (px * ax + pz * az)) / flat) / long / deep;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    half = Math.max((x1 - x0) / 2 / aspect, (y1 - y0) / 2 / (1 - room.top - room.foot)) / MARGIN;
    // Its middle is what is looked at, and not the point between its wheels.
    const [x, y] = [((x0 + x1) / 2) * long, ((y0 + y1) / 2) * long];
    to = [to[0] - (az / flat) * x, to[1] + y, to[2] + (ax / flat) * x];
  }
  return shifted({ from, to, fov: clamp((Math.atan(half) * 2) / TAU, 24, 96) }, room.foot - room.top);
}

/** A close one on a screen of this shape: as wide from side to side as it was meant, as far as that goes. */
export function near(look: Look, aspect: number, room: Room): Look {
  const wide = Math.tan((look.fov / 2) * TAU) * Math.max(1, 1.25 / aspect);
  return shifted({ ...look, fov: Math.min(62, (Math.atan(wide) * 2) / TAU) }, (room.foot - room.top) * 0.8);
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

export function createStand(): Stand {
  let part: Part = 'whole';
  let turn = 0.62;
  let speed = SPIN;
  let way = 1;
  let held = false;
  let idle = RESTS;
  let gone = GLIDES;
  let swing: readonly [number, number] = ARC;
  let mirror = 1;
  let was: Look | null = null;
  let now: Look | null = null;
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
      if (to === 'whole' && now) turn = clamp(Math.atan2(now.from[2], now.from[0]), ARC[0], ARC[1]);
      part = to;
      was = now;
      gone = 0;
      speed = 0;
    },
    drag(by, dt) {
      // A close picture is let go of by turning it.
      if (part !== 'whole') stand.next('whole');
      const move = -by * 2.6 * mirror;
      turn = clamp(turn + move, ARC[0], ARC[1]);
      speed = mix(speed, clamp(move / Math.max(dt, 0.004), -4, 4), 0.4);
      idle = 0;
    },
    hold(on) {
      held = on;
      if (on) speed = 0;
    },
    tick(dt) {
      gone += dt;
      if (held || part !== 'whole') return;
      idle += dt;
      if (idle < RESTS) speed *= Math.exp(-dt * 2.4);
      else speed += (way * SPIN - speed) * (1 - Math.exp(-dt * 1.6));
      turn += speed * dt;
      // Round it swings back well before either end, so that it never stops dead.
      if (turn > swing[1] - 0.1) way = -1;
      else if (turn < swing[0] + 0.1) way = 1;
      turn = clamp(turn, ARC[0], ARC[1]);
    },
    look(aspect, room, side) {
      swing = aspect < 0.9 ? ARC_TALL : ARC;
      mirror = side;
      const goal = part === 'whole' ? whole(turn, aspect, room) : near(CLOSE[part], aspect, room);
      now = was && gone < GLIDES ? blend(was, goal, smooth(0, GLIDES, gone)) : goal;
      return now;
    }
  };
  return stand;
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
export function seatLook(u: number, aspect: number): Look {
  const k = cutOf(u);
  const own = u - (CUTS[k - 1]?.until ?? 0);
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
