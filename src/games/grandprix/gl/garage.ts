/**
 * The garages from inside: walls, a pale floor and tubes along the ceiling, and what teams keep in them. What is under the
 * roof is gathered a team at a time (`Kit.lit`), so that it is left out of the picture as a whole, thinned by distance and
 * never drawn into the sun's shadows; its light goes into the finish. What nobody can see is not there at all: a thing on
 * the floor against a wall has neither back nor bottom. Where a building does not fit there is an awning against the
 * barrier instead. Everything is in a box's own metres, `x` ahead of its middle, `o` beyond the pit wall, `up` from the
 * ground, for pits on either side of the road.
 */
import * as THREE from 'three';
import { flatUv, stripUv, type Flat } from './boards';
import { beside, type Soup, type V3 } from './build';
import { coat, SPONSOR, wingColour } from './livery';
import { nameUv } from './pitlane';
import type { CircuitDef } from '../circuits';
import { PAVED } from '../pits';
import { DRIVERS, TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { DS, type Track } from '../track';
import { clamp } from '../../engine/math';

export const STEEL: V3 = [0.42, 0.43, 0.45];
export const DARK: V3 = [0.05, 0.05, 0.055];
export const WHITE: V3 = [0.7, 0.7, 0.68];
export const CASE: V3 = [0.3, 0.29, 0.26];
export const RUBBER: V3 = [0.022, 0.022, 0.024];
const RED: V3 = [0.5, 0.05, 0.04];
const PLASTER: V3 = [0.31, 0.3, 0.272];
const SLAB: V3 = [0.2, 0.203, 0.202];
/** Two bays to a team, one behind its box and one beside it for the stores; how deep and how high one is, and where its floor lies. */
export const BAY = 12.5;
export const DEEP = 5.8;
const HIGH = 3.3;
export const FLOOR = 0.03;
/** Where the two rows of tubes hang, from the door. */
const TUBES = [1.5, 4.2] as const;
const HANG = 3.08;
/** Samples to a length of the building. */
const LENGTH = 6;

/** Which lengths of the garages stand, as sample numbers. It is settled once: whatever claims the ground in front of them afterwards takes nothing away. */
export interface Built {
  from: number;
  to: number;
  has(q: number): boolean;
  /** Whether they were built as far as this many metres from the line. */
  at(u: number): boolean;
}
export function garagesAt(fits: (q: number) => boolean): Built {
  let [from, to] = [-84, 50];
  while (from < -12 && !fits(from)) from += LENGTH;
  while (to > 12 && !fits(to)) to -= LENGTH;
  const stood = new Set<number>();
  for (let q = from; q < to; q += LENGTH) if (fits(q)) stood.add(q);
  return { from, to, has: q => stood.has(q), at: u => stood.has(from + Math.floor((u / DS - from) / LENGTH) * LENGTH) };
}
/** Whether a bay has a building round it. */
export const bayAt = (b: Built, u: number): boolean => b.at(u - BAY / 2 + 0.4) && b.at(u + BAY / 2 - 0.4);

/** How much the tubes do under each sky: next to nothing against a high sun, and everything on a dark afternoon. */
export const glowOf = (def: Pick<CircuitDef, 'sky' | 'wet'>): number => (def.wet ? 1 : { day: 0.7, gold: 0.64, soft: 0.84, rain: 1, dusk: 1 }[def.sky]);

/** The lamplight in a garage at a place (from the door, above the floor) that faces a way: two long tubes, and what the walls give back. */
export function lampsOn(o: number, up: number, no: number, nu: number, nx: number): number {
  let sum = 0;
  for (const tube of TUBES) {
    const [a, b] = [tube - o, HANG - up];
    const far = Math.max(0.35, Math.hypot(a, b));
    sum += (0.8 * Math.max(0, (no * a + nu * b) / far + 0.42 * Math.abs(nx))) / far;
  }
  // Under the tubes nothing is as bright as beside them, and the light goes out of the door by degrees.
  const shut = clamp((o + 0.9) / 1.6, 0, 1);
  // The far corners and whatever is over the tubes have least of it.
  const deep = 1 - 0.24 * clamp((o - 4.4) / 1.4, 0, 1) - 0.3 * clamp((up - 2.3) / 1, 0, 1);
  return (0.2 + 0.06 * nu + sum) * deep * shut * shut * (3 - 2 * shut);
}

/** Sides of a box: towards the lane, away from it, the top, the underside, and its ends. */
type Sides = string;
/** What can be too small to see before the whole of it is: in square metres, as `Soup.whole` has it. A car goes at a hundred metres, or at thirty-five on a phone; odds and ends sooner. */
const AS_ONE = { car: 0.013, wheel: 0.03, bits: 0.005 } as const;

export interface Kit {
  /** Where things go: out in the lane, or, under a roof, the garage's own. */
  soup: Soup;
  side: 1 | -1;
  /** On a phone round things have fewer corners. */
  lite: boolean;
  h: number;
  /** How bright the tubes are beside the day. */
  glow: number;
  spot(x: number, o: number, up?: number): V3;
  /** `long` along the road, `deep` across it. Under a roof a box has no back unless it is asked for. */
  block(x: number, o: number, up: number, long: number, tall: number, deep: number, c: V3, rough?: number, metal?: number, see?: Sides): void;
  post(x: number, o: number, up: number, r: number, tall: number, c?: V3, sides?: number, top?: number): void;
  /** Puts what `make` builds under the lamps of a garage. */
  lit(make: () => void): void;
  /** What `make` builds is all there or not there at all, as if it were this large. */
  one(size: number, make: () => void): void;
}

/** What to build with round a place `s` metres from the line; `room` is where things under the roof go. */
export function kitAt(t: Track, soup: Soup, side: 1 | -1, s: number, h: number, lite = false, room: Soup = soup, glow = 1): Kit {
  const spot = (x: number, o: number, up = 0): V3 => {
    const u = (s + x) / DS;
    const i = Math.floor(u);
    const [a, b] = [beside(t, i, side, o, up), beside(t, i + 1, side, o, up)];
    return [a[0] + (b[0] - a[0]) * (u - i), a[1] + (b[1] - a[1]) * (u - i), a[2] + (b[2] - a[2]) * (u - i)];
  };
  const door = spot(0, PAVED);
  const [fx, fz] = [Math.cos(h), Math.sin(h)];
  const [ox, oz] = [-fz * side, fx * side];
  // The road may climb along a bay.
  const climb = (spot(5, PAVED)[1] - spot(-5, PAVED)[1]) / 10;
  const lamp: NonNullable<Soup['lamp']> = (x, y, z, nx, ny, nz) => {
    const [dx, dz] = [x - door[0], z - door[2]];
    return glow * lampsOn(dx * ox + dz * oz, y - door[1] - climb * (dx * fx + dz * fz), nx * ox + nz * oz, ny, nx * fx + nz * fz);
  };
  let roofed = false;
  const k: Kit = {
    soup, side, lite, h, glow, spot,
    block(x, o, up, long, tall, deep, c, rough = 0.5, metal = 0, see = roofed ? (up > 1.4 ? 'fteu' : 'fte') : up < 0.75 ? 'fbte' : 'fbteu') {
      const p = spot(x, o, up);
      // `p` along the road and `r` to its right, which is the garages' side only where the pits are.
      const at = (e: number, q: number, r: number): V3 => [p[0] + fx * e * long * 0.5 - fz * r * deep * 0.5, p[1] + q * tall, p[2] + fz * e * long * 0.5 + fx * r * deep * 0.5];
      const face = (...q: [V3, V3, V3, V3]): void => k.soup.quad(...q, c, rough, metal);
      if (see.includes(side > 0 ? 'b' : 'f')) face(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1));
      if (see.includes(side > 0 ? 'f' : 'b')) face(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1));
      if (see.includes('e')) {
        face(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1));
        face(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1));
      }
      if (see.includes('t')) face(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1));
      if (see.includes('u')) face(at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1));
    },
    post(x, o, up, r, tall, c = STEEL, sides = 7, top = r) {
      k.soup.pole(...spot(x, o, up), r, tall, c, 0.4, c === STEEL ? 0.8 : 0.1, sides, top);
    },
    lit(make) {
      const [was, had, before] = [k.soup, room.lamp, roofed];
      [k.soup, room.lamp, roofed] = [room, lamp, true];
      make();
      [k.soup, room.lamp, roofed] = [was, had, before];
    },
    one(size, make) {
      const { soup: into } = k;
      const was = into.whole;
      into.whole = size;
      make();
      into.whole = was;
    }
  };
  return k;
}

/** The colours a team paints its things: never as white or as black as a lamp or a hole. */
export function coloursOf(id: TeamId): { paint: V3; trim: V3 } {
  const team = TEAMS[id];
  const base = new THREE.Color(team.base).toArray() as V3;
  const second = new THREE.Color(team.second === team.base ? team.accent : team.second).toArray() as V3;
  const sum = (c: V3): number => c[0] + c[1] + c[2];
  return { paint: sum(base) > 2.2 ? [0.62, 0.62, 0.6] : base.map(c => Math.max(0.03, c)) as V3, trim: sum(second) > 2.2 ? [0.6, 0.6, 0.58] : second.map(c => Math.max(0.02, c)) as V3 };
}

/** The same for what is behind people: the darker of the two at the height they stand, or a team in white would be lost against its own wall. */
const wallsOf = (id: TeamId): { low: V3; band: V3 } => {
  const { paint, trim } = coloursOf(id);
  return paint[0] + paint[1] + paint[2] > 1.6 ? { low: trim, band: paint } : { low: paint, band: trim };
};

/** The backers' strips on the sheet of boards (`boards.ts`), by name. */
const STRIP: Record<string, number> = { TORRANO: 0, 'OLIO SOL': 1, KESTREL: 2, NOVA: 3, MERIDIAN: 4, HALCYON: 5, BRAVA: 6, ELEKTRON: 7, PICO: 8, ARGENT: 9, SOLVANA: 10, LLUNA: 11 };

/** A sheet of the signs or the boards, hung between two places as whoever reads it has them: left and right. */
function plate(soup: Soup, left: V3, right: V3, tall: number, [u0, v0, u1, v1]: number[], tint: V3 = [1, 1, 1]): void {
  const hi = (p: V3): V3 => [p[0], p[1] + tall, p[2]];
  soup.quad(left, right, hi(right), hi(left), tint, 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
}
/** Hung facing the lane, `x` its middle. */
export function facing(k: Kit, soup: Soup, x: number, o: number, up: number, wide: number, tall: number, uv: number[], tint?: V3): void {
  const e = (k.side * wide) / 2;
  plate(soup, k.spot(x + e, o, up), k.spot(x - e, o, up), tall, uv, tint);
}
/** The same, to be read from the garages. */
export function turned(k: Kit, soup: Soup, x: number, o: number, up: number, wide: number, tall: number, uv: number[]): void {
  const e = (k.side * wide) / 2;
  plate(soup, k.spot(x - e, o, up), k.spot(x + e, o, up), tall, uv);
}
/** Hung on a wall that faces along the road, `way` 1 ahead and -1 back. */
function across(k: Kit, soup: Soup, x: number, o: number, up: number, wide: number, tall: number, way: number, uv: number[]): void {
  const e = (k.side * way * wide) / 2;
  plate(soup, k.spot(x, o + e, up), k.spot(x, o - e, up), tall, uv);
}

/** Strokes of the figures, across from the left and up from the foot. */
const FIGURES: number[][][] = [
  [[0, 0.24, 0, 1], [0.76, 1, 0, 1], [0.24, 0.76, 0.84, 1], [0.24, 0.76, 0, 0.16]], [[0.4, 0.64, 0, 1], [0.2, 0.4, 0.76, 0.9]],
  [[0, 1, 0.84, 1], [0.76, 1, 0.58, 0.84], [0, 1, 0.42, 0.58], [0, 0.24, 0.16, 0.42], [0, 1, 0, 0.16]], [[0, 1, 0.84, 1], [0.76, 1, 0.16, 0.84], [0.2, 0.76, 0.42, 0.58], [0, 1, 0, 0.16]],
  [[0, 0.24, 0.42, 1], [0.24, 0.76, 0.42, 0.58], [0.76, 1, 0, 1]], [[0, 1, 0.84, 1], [0, 0.24, 0.58, 0.84], [0, 1, 0.42, 0.58], [0.76, 1, 0.16, 0.42], [0, 1, 0, 0.16]],
  [[0, 1, 0.84, 1], [0, 0.24, 0, 0.84], [0.24, 1, 0.42, 0.58], [0.76, 1, 0.16, 0.42], [0.24, 0.76, 0, 0.16]], [[0, 1, 0.84, 1], [0.76, 1, 0, 0.84]],
  [[0, 0.24, 0, 1], [0.76, 1, 0, 1], [0.24, 0.76, 0.84, 1], [0.24, 0.76, 0.42, 0.58], [0.24, 0.76, 0, 0.16]], [[0, 0.24, 0.42, 1], [0.76, 1, 0, 1], [0.24, 0.76, 0.84, 1], [0.24, 0.76, 0.42, 0.58], [0, 0.76, 0, 0.16]]
];
/** A number painted on something that faces the lane. */
function figures(k: Kit, n: number, x: number, o: number, up: number, tall: number, c: V3): void {
  const wide = tall * 0.56;
  const all = String(n);
  [...all].forEach((d, q) => {
    const left = (q - (all.length - 1) / 2) * wide * 1.25 - wide / 2;
    for (const [a, b, e, f] of FIGURES[Number(d)]) {
      const at = (across_: number, high: number): V3 => k.spot(x - k.side * (left + across_ * wide), o, up + high * tall);
      k.soup.quad(at(a, e), at(b, e), at(b, f), at(a, f), c, 0.6);
    }
  });
}

/** Walls, floor and ceiling of one length of the building, which is bare until somebody moves in. */
export function buildShell(t: Track, soup: Soup, side: 1 | -1, q: number, h: number, glow = 1): void {
  const mid = kitAt(t, soup, side, (q + LENGTH / 2) * DS, h, false, soup, glow);
  mid.lit(() => {
    for (let e = 0; e < LENGTH; e += 3) {
      const at = (o: number, up: number): [V3, V3] => [beside(t, q + e, side, o, up), beside(t, q + e + 3, side, o, up)];
      const strip = (from: [number, number], to: [number, number], c: V3, rough: number, n: V3): void => {
        const [a, b] = at(...from);
        const [d, f] = at(...to);
        // Wound so that it faces the way it is said to.
        const quad: [V3, V3, V3, V3] = [a, b, f, d];
        const [ux, uy, uz, vx, vy, vz] = [f[0] - a[0], f[1] - a[1], f[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) quad.reverse();
        soup.quad(...quad, c, rough);
      };
      const rows = [-0.18, 0.5, 1.4, 2.8, 4.2, DEEP];
      const back: V3 = [Math.sin(h) * side, 0, -Math.cos(h) * side];
      for (let k = 1; k < rows.length; k++) {
        strip([PAVED + rows[k - 1], FLOOR], [PAVED + rows[k], FLOOR], SLAB, 0.42, [0, 1, 0]);
        strip([PAVED + rows[k - 1], HIGH], [PAVED + rows[k], HIGH], [0.2, 0.2, 0.195], 0.9, [0, -1, 0]);
      }
      for (const [lo, hi] of [[1, 2.3], [2.3, HIGH]]) strip([PAVED + DEEP - 0.01, lo], [PAVED + DEEP - 0.01, hi], PLASTER, 0.8, back);
    }
  });
}

/** Wheels: `axis` is which way it faces, along the road, across it or up, `faces` which of its two sides anybody can see, and `arc` which part of the tread, in turns. */
type Axis = 'x' | 'o' | 'up';
interface Tyre {
  tread?: V3;
  rim?: V3;
  faces?: readonly number[];
  arc?: readonly [number, number];
}
const TO_LANE = { x: [0.12, 0.78], up: [0.44, 1.06], o: [0, 1] } as const;
function wheel(k: Kit, x: number, o: number, up: number, axis: Axis, r: number, w: number, { tread = RUBBER, rim = [0.3, 0.29, 0.27], faces = axis === 'up' ? [1] : [1, -1], arc = TO_LANE[axis] }: Tyre = {}): void {
  const n = k.lite ? 8 : 12;
  const at = (a: number, far: number, out: number): V3 => {
    const [c, s] = [Math.cos(a) * far, Math.sin(a) * far];
    return axis === 'x' ? k.spot(x + out, o + c, up + s) : axis === 'o' ? k.spot(x + c, o + out, up + s) : k.spot(x + c, o + s, up + out);
  };
  const [ch, sh] = [Math.cos(k.h), Math.sin(k.h)];
  const turn = (nx: number, no: number, nu: number): V3 => [ch * nx - sh * k.side * no, nu, sh * nx + ch * k.side * no];
  const out = (a: number): V3 => (axis === 'x' ? turn(0, Math.cos(a), Math.sin(a)) : axis === 'o' ? turn(Math.cos(a), 0, Math.sin(a)) : turn(Math.cos(a), Math.sin(a), 0));
  const face = (f: number): V3 => (axis === 'x' ? turn(f, 0, 0) : axis === 'o' ? turn(0, f, 0) : [0, f, 0]);
  const quad = (p: [V3, V3, V3, V3], ns: V3[], c: V3, rough: number, metal = 0): void => {
    const [u, v] = [[0, 1, 2].map(q => p[2][q] - p[0][q]), [0, 1, 2].map(q => p[3][q] - p[1][q])];
    const [n0] = ns;
    if ((u[1] * v[2] - u[2] * v[1]) * n0[0] + (u[2] * v[0] - u[0] * v[2]) * n0[1] + (u[0] * v[1] - u[1] * v[0]) * n0[2] < 0) {
      p.reverse();
      ns.reverse();
    }
    k.soup.quad(...p, c, rough, metal, undefined, ns as [V3, V3, V3, V3]);
  };
  k.one(AS_ONE.wheel, () => {
    for (let q = Math.floor(arc[0] * n); q < Math.ceil(arc[1] * n); q++) {
      const [a, b] = [(q / n) * Math.PI * 2, ((q + 1) / n) * Math.PI * 2];
      quad([at(a, r, -w / 2), at(b, r, -w / 2), at(b, r, w / 2), at(a, r, w / 2)], [out(a), out(b), out(b), out(a)], tread, 0.8);
    }
    for (const f of faces) for (let q = 0; q < n; q++) {
      const [a, b] = [(q / n) * Math.PI * 2, ((q + 1) / n) * Math.PI * 2];
      const all = (): V3[] => [0, 0, 0, 0].map(() => face(f));
      const grey = tread.map(v => v * 0.8 + 0.006) as V3;
      quad([at(a, r, (f * w) / 2), at(b, r, (f * w) / 2), at(b, r * 0.56, (f * w) / 2), at(a, r * 0.56, (f * w) / 2)], all(), grey, 0.7);
      if (q % 2 === 0) quad([at(a, r * 0.56, f * w * 0.4), at(b, r * 0.56, f * w * 0.4), at(b + (b - a), r * 0.56, f * w * 0.4), at(0, 0, f * w * 0.3)], all(), q % 4 ? rim : (rim.map(v => v * 0.55) as V3), 0.35, 0.6);
    }
  });
}
/** Tyres one on another: a post with dark joints in it, and a lid. */
function stack(k: Kit, x: number, o: number, count: number, rim: V3 = [0.4, 0.4, 0.42]): void {
  const [r, w] = [0.335, 0.37];
  wheel(k, x, o, FLOOR + (count * w) / 2, 'up', r, count * w, { rim: [rim[0] * 0.5, rim[1] * 0.5, rim[2] * 0.5] });
  for (let q = 1; q < count; q++) wheel(k, x, o, FLOOR + q * w, 'up', r + 0.004, 0.028, { tread: [0.004, 0.004, 0.005], faces: [] });
}
/** A row of them stood on the floor, one behind the other along the road: only the two at the ends show their faces, unless they stand apart. */
function row(k: Kit, x: number, o: number, count: number, step = 0.47): void {
  const apart = step > 0.6;
  for (let q = 0; q < count; q++) wheel(k, x - q * step, o, FLOOR + 0.335, 'x', 0.33, q % 2 ? 0.3 : 0.42, { rim: [0.34, 0.33, 0.3], faces: apart ? [1, -1] : q === 0 ? [1] : q === count - 1 ? [-1] : [], arc: apart ? [0, 1] : TO_LANE.x });
}

/** The soft dark patch under something that stands on the floor. */
function under(k: Kit, x: number, o: number, rx: number, ro: number, dark: number): void {
  const n = 8;
  const ring = (q: number, r: number): V3 => k.spot(x + Math.cos((q / n + 1 / 16) * Math.PI * 2) * rx * r * 1.06, o + Math.sin((q / n + 1 / 16) * Math.PI * 2) * ro * r * 1.06, FLOOR + 0.004);
  const dim: V3 = [SLAB[0] * dark, SLAB[1] * dark, SLAB[2] * dark];
  for (let q = 0; q < n; q++) {
    const quad: [V3, V3, V3, V3] = [ring(q, 0.4), ring(q + 1, 0.4), ring(q + 1, 1), ring(q, 1)];
    const c = [dim, dim, SLAB, SLAB];
    if (k.side > 0) [quad, c].forEach(l => l.reverse());
    k.soup.shaded(quad, c, 0.42);
  }
  for (const all of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) {
    const lid = all.map(q => ring(q, 0.4)) as [V3, V3, V3, V3];
    if (k.side > 0) lid.reverse();
    k.soup.quad(...lid, dim, 0.42);
  }
}

// ---- the spare car ---------------------------------------------------------------------

/**
 * Something rounded that lies along the road, from ribs across it: how far ahead, half how wide, its foot and its top. Its far
 * side is left out, and so is what is under it. `colour` is asked for each length of its four strips, by the middle of it.
 */
function hull(k: Kit, x: number, o: number, up: number, ribs: readonly (readonly [number, number, number, number])[], colour: (ahead: number, out: number, high: number, top: boolean) => V3, ends = 0, rough = 0.25): void {
  // Out from the middle and up from the foot, as shares, from low on the side towards the lane to over the top; and which way it faces there.
  const [across_, high, no, nu] = [[-0.94, -1, -0.64, 0, 0.64], [0, 0.56, 0.95, 1, 0.95], [-1, -0.94, -0.45, 0, 0.45], [-0.1, 0.34, 0.89, 1, 0.89]];
  const [c, s] = [Math.cos(k.h), Math.sin(k.h)];
  const at = ([a, w, lo, hi]: readonly number[], q: number): V3 => k.spot(x + a, o + across_[q] * w, up + lo + high[q] * (hi - lo));
  const way = (e: number, q: number): V3 => {
    // How it falls away towards its ends is in it too.
    const [f, g] = [ribs[Math.max(0, e - 1)], ribs[Math.min(ribs.length - 1, e + 1)]];
    const slope = ((g[3] - f[3]) * nu[q] + (g[1] - f[1]) * Math.abs(no[q])) / (f[0] - g[0]);
    const long = Math.hypot(1, slope);
    return [(c * slope - s * k.side * no[q]) / long, nu[q] / long, (s * slope + c * k.side * no[q]) / long];
  };
  for (let e = 1; e < ribs.length; e++) for (let q = 1; q < 5; q++) {
    const [f, g] = [ribs[e - 1], ribs[e]];
    const p = [at(f, q - 1), at(g, q - 1), at(g, q), at(f, q)] as [V3, V3, V3, V3];
    const n = [way(e - 1, q - 1), way(e, q - 1), way(e, q), way(e - 1, q)] as [V3, V3, V3, V3];
    if (k.side < 0) [p, n].forEach(l => l.reverse());
    const mid = (across_[q - 1] + across_[q]) / 2;
    k.soup.quad(...p, colour((f[0] + g[0]) / 2, (mid * (f[1] + g[1])) / 2, (f[2] + g[2] + (high[q - 1] + high[q]) * (f[3] - f[2])) / 2, q > 2), rough, 0, undefined, n);
  }
  // Shut in front, behind or both by something dark.
  for (const [e, front_] of [[0, 1], [ribs.length - 1, -1]]) if (ends === front_ || ends === 2) {
    const r = ribs[e];
    for (const [i, j, l, m] of [[0, 1, 2, 3], [0, 3, 3, 4]]) {
      const p = [at(r, i), at(r, j), at(r, l), at(r, m)] as [V3, V3, V3, V3];
      if (front_ * k.side > 0) p.reverse();
      k.soup.quad(...p, DARK, 0.6);
    }
  }
}

/** The spare car up on its stands, `lift` off the floor and nose ahead, with its wheels, its nose and its engine cover off. */
function spare(k: Kit, team: TeamId, x: number, o: number, lift: number): void {
  const { block, side, lite } = k;
  const up = FLOOR + lift;
  const colour = coat(TEAMS[team]);
  const mixed = new Map<string, V3>();
  const paint = (hex: string): V3 => mixed.get(hex) ?? mixed.set(hex, new THREE.Color(hex).toArray() as V3).get(hex)!;
  const [cloth, carbon, metal]: V3[] = [[0.05, 0.05, 0.055], [0.035, 0.035, 0.038], [0.34, 0.34, 0.35]];
  const worn = (by = 0) => (a: number, out: number, high: number, top: boolean): V3 => paint(colour(a, high, (out + by) * side, top));
  under(k, x - 0.05, o, 2.35, 1, 0.22);
  k.one(AS_ONE.car, () => {
    // The tub, shut in front where the nose goes on, with the seat and its belts in it.
    hull(k, x, o, up, [[1.62, 0.17, 0.12, 0.46], [1.25, 0.21, 0.09, 0.52], [0.8, 0.255, 0.08, 0.58], [0.36, 0.3, 0.08, 0.62], [-0.18, 0.32, 0.08, 0.64], [-0.44, 0.3, 0.08, 0.66]], worn(), 2);
    block(x + 0.09, o, up + 0.632, 0.56, 0.012, 0.36, cloth, 0.9, 0, 't');
    block(x - 0.16, o, up + 0.64, 0.1, 0.13, 0.3, cloth, 0.9);
    if (!lite) for (const f of [-0.07, 0.07]) block(x + 0.05, o + f, up + 0.645, 0.36, 0.006, 0.05, RED, 0.8, 0, 't');
    block(x + 0.33, o, up + 0.6, 0.03, 0.13, 0.36, carbon, 0.4);
    // The way in for the air, over his head.
    hull(k, x, o, up, [[-0.3, 0.12, 0.62, 0.96], [-0.58, 0.1, 0.62, 0.95]], worn(), 2);
    // Its floor, and a pod on either side with a radiator in front.
    block(x - 0.45, o, up + 0.06, 2.5, 0.025, 1.36, carbon, 0.5, 0.2, 'fte');
    for (const e of [-1, 1]) hull(k, x, o + e * 0.47, up, [[0.5, 0.2, 0.09, 0.47], [0.15, 0.225, 0.09, 0.5], [-0.4, 0.21, 0.09, 0.46], [-0.95, 0.14, 0.09, 0.32]], worn(e * 0.47), 2);
    if (!lite) for (const q of [0.17, 0.25, 0.33]) block(x + 0.507, o - 0.47, up + q, 0.01, 0.02, 0.3, metal, 0.4, 0.6, 'e');
    // The engine, trumpets up, its pipes, and the gearbox behind it.
    block(x - 0.82, o, up + 0.14, 0.72, 0.3, 0.3, [0.13, 0.13, 0.13], 0.45, 0.5);
    for (const f of [-0.15, 0.15]) block(x - 0.82, o + f, up + 0.42, 0.68, 0.14, 0.15, metal, 0.35, 0.7);
    if (!lite) for (const f of [-0.07, 0.07]) for (let q = 0; q < 5; q++) k.post(x - 0.56 - q * 0.13, o + f, up + 0.5, 0.03, 0.13, STEEL, 5, 0.045);
    else block(x - 0.82, o, up + 0.5, 0.6, 0.12, 0.2, STEEL, 0.4, 0.8);
    for (let q = 0; q < (lite ? 2 : 4); q++) block(x - 0.6 - q * (lite ? 0.36 : 0.13), o - 0.27, up + 0.2, 0.05, 0.24, 0.05, [0.36, 0.27, 0.19], 0.35, 0.8);
    block(x - 1.6, o, up + 0.16, 0.86, 0.24, 0.2, [0.2, 0.2, 0.2], 0.45, 0.6);
    // Arms out to four hubs, each with its disc and the studs a wheel goes on.
    for (const [a, from, out_] of [[1.42, 0.17, 0.72], [-1.5, 0.1, 0.68]]) for (const e of [-1, 1]) {
      for (const [f, high] of [[-0.12, 0.24], [0.12, 0.24], [0, 0.43]]) if (e < 0 || high > 0.3) block(x + a + f, o + (e * (from + out_)) / 2, up + high - 0.05, 0.035, 0.018, out_ - from, carbon, 0.4, 0.3, 'fte');
      if (e < 0) {
        wheel(k, x + a, o + e * out_, up + 0.3, 'o', 0.15, 0.07, { tread: [0.09, 0.09, 0.09], rim: metal, faces: [-1] });
        block(x + a, o + e * (out_ + 0.08), up + 0.27, 0.06, 0.06, 0.1, STEEL, 0.3, 0.9);
      }
    }
    // The wing at the back: two planes between plates, on its post.
    const wing = new THREE.Color(wingColour(TEAMS[team])).toArray() as V3;
    const light = wing[0] * 0.3 + wing[1] * 0.6 + wing[2] * 0.1 > 0.3;
    block(x - 2.0, o, up + 0.36, 0.2, 0.36, 0.05, carbon, 0.4);
    block(x - 2.06, o, up + 0.72, 0.3, 0.03, 0.94, wing, 0.3, 0, 'fteu');
    block(x - 2.2, o, up + 0.8, 0.13, 0.12, 0.94, wing, 0.3, 0, 'fteu');
    for (const e of [-0.48, 0.48]) block(x - 2.1, o + e, up + 0.46, 0.5, 0.48, 0.02, wing, 0.3, 0, 'fteb');
    figures(k, DRIVERS[TEAM_IDS.indexOf(team) * 2].number, x - 2.1, o - 0.494, up + 0.56, 0.24, light ? [0.03, 0.03, 0.035] : WHITE);
  });
  for (const e of [-1.15, 0.95]) {
    block(x + e, o, FLOOR, 0.5, 0.04, 0.6, STEEL, 0.4, 0.7);
    for (const f of [-0.2, 0.2]) block(x + e, o + f, FLOOR + 0.04, 0.05, lift + 0.04, 0.05, RED, 0.4, 0, 'fe');
  }
}

/** The floor of a garage that is worked in: where cars were rolled over it, where feet go along the bench, what has dripped, and tape for a car to be put down on. */
function worked(k: Kit, c: number, back: number, main: boolean, tape: V3): void {
  const flat = (p: [number, number][], shades: number[], up = 0.0025): void => {
    const quad = p.map(([x, o]) => k.spot(c + x, PAVED + o, FLOOR + up)) as V3[];
    const dims = shades.map(d => SLAB.map(v => v * d) as V3);
    if (k.side > 0) [quad, dims].forEach(l => l.reverse());
    k.soup.shaded(quad, dims, 0.5);
  };
  // In from the lane and round, two and two.
  for (const [at, bend] of main ? [[3.1, -1.6], [4.55, -1.6]] : [[-3.2, 1.7], [-1.7, 1.7]]) {
    let last: [number, number] = [at, 0.45];
    for (let q = 1; q <= 4; q++) {
      const f = q / 4;
      const next: [number, number] = [at + bend * f * f, 0.45 + 2.6 * f];
      flat([[last[0] - 0.12, last[1]], [last[0] + 0.12, last[1]], [next[0] + 0.12, next[1]], [next[0] - 0.12, next[1]]], [0.52 + 0.12 * (q - 1), 0.52 + 0.12 * (q - 1), 0.52 + 0.12 * q, 0.52 + 0.12 * q].map(v => Math.min(1, v)));
      last = next;
    }
  }
  // Paler where they walk, along the back.
  const path = back - PAVED - 1.45;
  for (const [a, b] of [[-5.6, 0], [0, 5.6]]) for (const [f, g, lo, hi] of [[-0.3, 0, 1, 1.22], [0, 0.3, 1.22, 1]]) flat([[a, path + f], [b, path + f], [b, path + g], [a, path + g]], [lo, lo, hi, hi], 0.002);
  for (const [x, o, r, dark] of main ? [[-3.05, 2.55, 0.22, 0.4], [3.4, 3.7, 0.3, 0.55], [1.9, 2.75, 0.13, 0.35]] : [[1.3, 3.6, 0.34, 0.5], [-0.4, 1, 0.16, 0.4]]) under(k, c + x, PAVED + o, r, r * 0.75, dark);
  if (!main) return;
  for (const [x, w] of [[-2.55, 1], [2.45, -1]]) for (const [o, g] of [[2.3, 1], [4.7, -1]]) {
    k.block(c + x + w * 0.17, PAVED + o, FLOOR, 0.4, 0.006, 0.06, tape, 0.7, 0, 't');
    k.block(c + x, PAVED + o + g * 0.17, FLOOR, 0.06, 0.006, 0.4, tape, 0.7, 0, 't');
  }
}

/** What is left lying about where people work: a jack, tins and rags on the bench, a drawer nobody shut, a lead across the floor to a lamp that stands by the car. */
function litter(k: Kit, x: number, back: number): void {
  const { block, post } = k;
  k.one(AS_ONE.bits, () => {
    // The lead, a metre at a time, and the lamp.
    const lead = [[2.9, 5.0], [2.2, 4.75], [1.5, 4.6], [0.6, 4.72], [-0.2, 4.6]].map(([a, o]) => [x + a, PAVED + o]);
    for (let q = 1; q < lead.length; q++) {
      const [[a, o], [b, p]] = [lead[q - 1], lead[q]];
      const quad: [V3, V3, V3, V3] = [k.spot(a, o - 0.018, FLOOR + 0.012), k.spot(b, p - 0.018, FLOOR + 0.012), k.spot(b, p + 0.018, FLOOR + 0.012), k.spot(a, o + 0.018, FLOOR + 0.012)];
      if (k.side < 0) quad.reverse();
      k.soup.quad(...quad, [0.6, 0.2, 0.02], 0.6, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    }
    post(x - 0.2, PAVED + 4.6, FLOOR, 0.02, 1.35, [0.55, 0.42, 0.04], 5);
    block(x - 0.2, PAVED + 4.6, FLOOR, 0.44, 0.03, 0.44, [0.55, 0.42, 0.04], 0.5);
    block(x - 0.2, PAVED + 4.5, FLOOR + 1.33, 0.36, 0.2, 0.09, [0.55, 0.42, 0.04], 0.5);
    block(x - 0.2, PAVED + 4.45, FLOOR + 1.36, 0.3, 0.14, 0.01, [3, 2.8, 2.3], 0.5, 2, 'f');
    // A jack on two wheels, pushed aside with its handle up.
    block(x + 3.35, PAVED + 2.35, FLOOR + 0.05, 0.75, 0.07, 0.22, RED, 0.4);
    for (const f of [-0.14, 0.14]) wheel(k, x + 3.65, PAVED + 2.35 + f, FLOOR + 0.07, 'o', 0.07, 0.05, { faces: [-1] });
    for (let q = 0; q < 4; q++) block(x + 2.97 - 0.05 * q, PAVED + 2.35, FLOOR + 0.1 + 0.2 * q, 0.035, 0.21, 0.035, STEEL, 0.4, 0.8, 'fe');
    block(x + 2.8, PAVED + 2.35, FLOOR + 0.9, 0.04, 0.04, 0.34, DARK, 0.6);
    // Tins, a bottle and a rag; and the drawer.
    for (const [a, r, tall, c] of [[-0.42, 0.045, 0.16, [0.1, 0.2, 0.42]], [-0.3, 0.035, 0.22, [0.6, 0.6, 0.56]], [-0.2, 0.05, 0.11, [0.5, 0.33, 0.03]]] as [number, number, number, V3][]) post(x + a - 2.2, back - 0.5, 0.88, r, tall, c, 7);
    block(x - 1.75, back - 0.72, 0.88, 0.3, 0.02, 0.22, [0.42, 0.14, 0.1], 0.95);
    block(x - 2.2, back - 1.02, 0.52, 0.74, 0.12, 0.34, [0.26, 0.27, 0.28], 0.4);
    block(x - 2.2, back - 1.02, 0.6, 0.66, 0.045, 0.28, DARK, 0.7, 0, 't');
    for (let q = 0; q < 5; q++) block(x - 2.45 + q * 0.12, back - 1.02, 0.645, 0.03, 0.01, 0.2, STEEL, 0.3, 0.9, 't');
  });
}

/** Last week's car with a sheet over it: the shape of one, and nothing to tell. */
function sheeted(k: Kit, x: number, o: number, c: V3): void {
  // Along it from the nose: half its width and how high it is there.
  const ribs = [[2.05, 0.3, 0.42], [1.5, 0.42, 0.58], [0.75, 0.6, 0.78], [0.2, 0.72, 0.86], [-0.45, 0.8, 1.12], [-1.1, 0.78, 1.0], [-1.75, 0.62, 0.86], [-2.15, 0.56, 0.98]];
  const over = ([a, w, up]: number[], q: number): V3 => k.spot(x + a, o + [-1.16, -0.92, -0.38, 0.38, 0.92][q] * w, [0.03, up * 0.66, up, up, up * 0.66][q] + FLOOR);
  k.one(AS_ONE.car, () => {
    for (let e = 1; e < ribs.length; e++) for (let q = 1; q < 5; q++) {
      const p: [V3, V3, V3, V3] = [over(ribs[e - 1], q - 1), over(ribs[e], q - 1), over(ribs[e], q), over(ribs[e - 1], q)];
      if (k.side < 0) p.reverse();
      // Folds that fall from the edge: every other length of it a little darker.
      k.soup.quad(...p, c.map(v => v * (e % 2 ? 1 : 0.86) * (q === 1 ? 0.8 : 1)) as V3, 0.9);
    }
    for (const [e, way] of [[0, 1], [ribs.length - 1, -1]]) {
      const p: [V3, V3, V3, V3] = [over(ribs[e], 0), over(ribs[e], 1), over(ribs[e], 3), k.spot(x + ribs[e][0], o + ribs[e][1], FLOOR)];
      if (way * k.side > 0) p.reverse();
      k.soup.quad(...p, c.map(v => v * 0.8) as V3, 0.9);
    }
  });
}

/** An engine on its stand, ten or twelve trumpets up. */
function engine(k: Kit, x: number, o: number): void {
  const { block, post } = k;
  under(k, x, o, 0.8, 0.6, 0.4);
  for (const e of [-0.4, 0.4]) for (const f of [-0.28, 0.28]) block(x + e, o + f, FLOOR, 0.04, 0.6, 0.04, RED, 0.5, 0, 'fe');
  block(x, o, 0.62, 0.95, 0.05, 0.62, RED, 0.4, 0, 'fte');
  k.one(AS_ONE.car, () => {
    block(x, o, 0.68, 0.72, 0.26, 0.34, [0.16, 0.16, 0.155], 0.45, 0.6);
    for (const f of [-0.16, 0.16]) block(x, o + f, 0.9, 0.7, 0.17, 0.17, [0.2, 0.2, 0.2], 0.4, 0.6);
    for (const f of [-0.09, 0.09]) for (let q = 0; q < 4; q++) post(x - 0.26 + q * 0.17, o + f, 1.05, 0.035, 0.13, STEEL, k.lite ? 4 : 6, 0.05);
    for (let q = 0; q < 4; q++) block(x - 0.26 + q * 0.17, o - 0.32, 0.74, 0.05, 0.2, 0.05, [0.36, 0.28, 0.2], 0.35, 0.8, 'fe');
  });
}

// ---- what is in them -------------------------------------------------------------------

/** A screen that faces the garages. */
export const screen = (k: Kit, boards: Soup, x: number, o: number, up: number, w: number, tall: number, shows: 'times' | 'traces' | 'lap'): void => turned(k, boards, x, o, up, w, tall, flatUv(shows));
/** A set of the time: a deep case that narrows to the back, with its face towards the garages. */
export function set(k: Kit, boards: Soup, x: number, o: number, up: number, w: number, shows: 'times' | 'traces' | 'lap', vents = false): void {
  const tall = w * 0.82;
  k.block(x, o, up + 0.02, w, tall, 0.1, CASE, 0.55, 0, 'fbte');
  k.block(x, o - 0.13, up + 0.05, w * 0.82, tall * 0.8, 0.18, CASE, 0.55, 0, 'fte');
  if (vents) for (let q = 0; q < 4; q++) k.block(x, o - 0.222, up + 0.1 + q * tall * 0.15, w * 0.55, 0.012, 0.006, DARK, 0.7, 0, 'f');
  screen(k, boards, x, o + 0.053, up + 0.065, w * 0.84, tall * 0.8, shows);
}

/** The two walls beside a bay, `low` painted to the height of a bench, the pillars in front of them with its number, and its tubes. */
function room(k: Kit, c: number, n: number, low: V3, trim: V3, end: boolean): void {
  k.lit(() => {
    for (const way of [1, -1]) {
      const x = c - way * (BAY / 2 - 0.25);
      for (const [a, b] of [[-0.02, 0.9], [0.9, 2.4], [2.4, 4.2], [4.2, DEEP]]) for (const [lo, hi, col] of [[0, 1.05, low], [1.05, 1.14, trim], [1.14, 2.3, PLASTER], [2.3, HIGH, PLASTER]] as [number, number, V3][]) {
        const p: [V3, V3, V3, V3] = [k.spot(x, PAVED + a, lo), k.spot(x, PAVED + b, lo), k.spot(x, PAVED + b, hi), k.spot(x, PAVED + a, hi)];
        // Facing into the bay.
        if (way * k.side > 0) p.reverse();
        k.soup.quad(...p, col, col === low ? 0.4 : 0.8);
      }
    }
    // Tubes in their trays, a little of each hidden by the next beam.
    for (const o of TUBES) for (let e = -4.8; e < 5; e += 2.4) {
      k.block(c + e, PAVED + o, HANG + 0.045, 2.1, 0.07, 0.34, [0.5, 0.5, 0.48], 0.5, 0, 'fu');
      if (k.lite) k.block(c + e, PAVED + o, HANG + 0.03, 1.95, 0.02, 0.17, [2.2, 2.1, 1.87], 0.5, 2, 'u');
      else for (const f of [-0.08, 0.08]) k.block(c + e, PAVED + o + f, HANG, 1.95, 0.04, 0.045, [3.3, 3.15, 2.8], 0.5, 2, 'fu');
    }
    // Beams between them, and the pipe the air comes along.
    for (const e of [-3.6, 0, 3.6]) k.block(c + e, PAVED + DEEP / 2, HIGH - 0.2, 0.14, 0.2, DEEP, [0.3, 0.3, 0.29], 0.7, 0, 'fue');
    k.block(c, PAVED + 0.55, HIGH - 0.32, BAY - 0.5, 0.05, 0.05, [0.08, 0.18, 0.5], 0.4, 0, 'fu');
  });
  for (const e of end ? [-1, 1] : [-1]) {
    const x = c + (e * BAY) / 2;
    k.block(x, PAVED - 0.03, 0, 0.62, HIGH, 0.34, low, 0.45, 0, 'fe');
    k.block(x, PAVED - 0.035, 1.05, 0.63, 0.09, 0.35, trim, 0.45, 0, 'fe');
    k.block(x, PAVED - 0.04, 2.38, 0.5, 0.56, 0.34, WHITE, 0.6, 0, 'fe');
    if (e < 0 || n > 1) figures(k, e < 0 ? n : n - 1, x, PAVED - 0.222, 2.46, 0.4, [0.03, 0.03, 0.035]);
  }
  // A wet tread at the door, where the lane ends.
  k.block(c, PAVED - 0.22, 0, BAY - 0.6, 0.035, 0.09, STEEL, 0.4, 0.8, 'ft');
}

/** As light as anything thin may be in there. */
const SHADE = 0.35;
/** Overalls on a hook, seen flat against a wall that faces along the road. */
function hung(k: Kit, x: number, o: number, way: number, paint: V3, trim: V3): void {
  const flat = (a: number, b: number, lo: number, hi: number, c: V3, in_ = 0): void => {
    const p: [V3, V3, V3, V3] = [k.spot(x + way * 0.07, o + a, lo), k.spot(x + way * 0.07, o + b, lo), k.spot(x + way * 0.05, o + b - in_, hi), k.spot(x + way * 0.05, o + a + in_, hi)];
    if (way * k.side > 0) p.reverse();
    k.soup.quad(...p, c, 0.9);
  };
  flat(-0.19, 0.19, 1.05, 1.62, paint);
  flat(-0.2, 0.2, 1.62, 1.7, trim, 0.03);
  flat(-0.17, 0.17, 1.7, 1.8, trim, 0.11);
  flat(-0.17, -0.015, 0.42, 1.05, paint);
  flat(0.015, 0.17, 0.42, 1.05, paint);
  // The sleeves in shade, whatever they are of: white ones are lines a pixel wide from the lane, and glitter as a car goes by.
  const sleeve = trim.map(v => v * Math.min(1, SHADE / Math.max(...trim))) as V3;
  flat(-0.27, -0.2, 1.12, 1.66, sleeve, 0.02);
  flat(0.2, 0.27, 1.12, 1.66, sleeve, 0.02);
}

/** A rack of wheels against a wall that faces along the road. */
function racked(k: Kit, x: number, way: number, from: number, trim: V3, count = 4): void {
  const long = count * 0.9 - 0.1;
  for (const e of [-0.4, long - 0.4]) for (const f of [0.08, 0.5]) k.block(x + way * f, PAVED + from + e, FLOOR, 0.04, 1.9, 0.04, [0.12, 0.12, 0.125], 0.5, 0, 'fe');
  for (const up of [0.2, 1.08]) {
    for (const f of [0.1, 0.44]) k.block(x + way * f, PAVED + from + long / 2 - 0.4, up, 0.04, 0.04, long, trim, 0.4, 0.2, 'te');
    for (let q = 0; q < count; q++) wheel(k, x + way * 0.29, PAVED + from + q * 0.9, up + 0.36, 'x', 0.335, up > 1 ? 0.3 : 0.4, { rim: q % 3 ? [0.34, 0.33, 0.3] : [0.42, 0.36, 0.2], faces: [way] });
  }
}

/** Something flat with a little depth to it, against the back wall: its picture in front, the top and ends in one paint. */
function front(k: Kit, boards: Soup, what: Flat, x: number, o: number, up: number, wide: number, tall: number, deep: number, c: V3, tint?: V3): void {
  k.block(x, o + deep / 2, up, wide, tall, deep, c, 0.5, 0, up + tall > 1.75 ? 'e' : 'te');
  facing(k, boards, x, o - 0.004, up, wide, tall, flatUv(what), tint);
}
/** Front wings and flaps on arms, one over another. */
function wings(k: Kit, x: number, back: number, count: number, paint: V3, trim: V3): void {
  for (let q = 0; q < count; q++) {
    const up = 1.32 + q * 0.42;
    k.block(x, back - 0.32, up, 1.5, 0.03, 0.42, q === 1 ? trim : paint, 0.3, 0, 'ftu');
    for (const e of [-0.76, 0.76]) k.block(x + e, back - 0.32, up - 0.08, 0.02, 0.2, 0.46, q === 1 ? paint : trim, 0.3, 0, 'fe');
    k.block(x, back - 0.12, up - 0.04, 0.06, 0.04, 0.26, STEEL, 0.4, 0.8, 'e');
  }
}
/**
 * How each team keeps its garage, from 0, where a thing is left where it was last used, to 1, where it has a place with
 * its outline painted on the wall. It says what is missing from the tool board, what the chests are painted in and what
 * lies about; and those with `other` hands hang the board the other way round.
 */
export const KEPT: Record<TeamId, { neat: number; other: boolean }> = {
  albion: { neat: 1, other: false }, didcot: { neat: 0.8, other: true }, rossa: { neat: 0.3, other: false }, verdant: { neat: 0.5, other: true },
  tyrone: { neat: 0.9, other: false }, azur: { neat: 0.55, other: false }, emerald: { neat: 0.1, other: true }, faenza: { neat: 0.4, other: false }
};
/** What is missing from a tool board, as places on its picture: across and down, and how wide and high, as shares of it. */
const LOANS = [[0.415, 0.06, 0.055, 0.5], [0.535, 0.06, 0.045, 0.46], [0.75, 0.06, 0.13, 0.42], [0.86, 0.06, 0.1, 0.26], [0.17, 0.06, 0.09, 0.5]] as const;

/** The board over the bench: in a frame of the team's own where somebody saw to it, and with gaps where nobody brings things back. */
function tools(k: Kit, boards: Soup, x: number, back: number, id: TeamId): void {
  const { neat, other } = KEPT[id];
  const [wide, tall, up] = [3.3, 1.08, 1.2];
  const [u0, v0, u1, v1] = flatUv('tools');
  if (neat > 0.6) k.block(x, back - 0.045, up - 0.05, wide + 0.1, tall + 0.1, 0.01, coloursOf(id).trim, 0.5, 0, 'f');
  facing(k, boards, x, back - 0.06, up, wide, tall, other ? [u1, v0, u0, v1] : [u0, v0, u1, v1]);
  for (const [a, b, w, h] of LOANS.slice(0, Math.round((1 - neat) * LOANS.length))) {
    const across_ = (a + w / 2 - 0.5) * (other ? -1 : 1) * -k.side * wide;
    k.block(x + across_, back - 0.064, up + (1 - b - h) * tall, w * wide, h * tall, 0.004, [0.016, 0.03, 0.025], 0.8, 0, 'f');
  }
}
/** What tells one garage from the next on the floor and the trolley: slack in one, tape and tins in line in another. */
function manner(k: Kit, id: TeamId, c: number, back: number): void {
  const { neat } = KEPT[id];
  const { block, post } = k;
  const { trim } = coloursOf(id);
  const rag: V3 = [0.42, 0.14, 0.1];
  k.one(AS_ONE.bits, () => {
    if (neat < 0.35) {
      // A wheel left lying by the wall with somebody's cup on it, an air line across the floor and a rag that fell off the trolley.
      wheel(k, c - 5.2, PAVED + 1.25, FLOOR + 0.17, 'up', 0.33, 0.34);
      post(c - 5.3, PAVED + 1.2, FLOOR + 0.34, 0.035, 0.09, [0.55, 0.53, 0.48], 6);
      const line = [[4.6, DEEP - 0.9], [3.9, 4.1], [4.3, 3.2], [3.6, 2.3], [4.1, 1.6], [4.7, 1.9], [4.4, 2.4], [3.8, 2.1]];
      for (let q = 1; q < line.length; q++) {
        const [[a, o], [b, e]] = [line[q - 1], line[q]];
        const far = Math.hypot(b - a, e - o);
        const [nx, no] = [((e - o) / far) * 0.016, (-(b - a) / far) * 0.016];
        const quad: [V3, V3, V3, V3] = [k.spot(c + a - nx, PAVED + o - no, FLOOR + 0.012), k.spot(c + b - nx, PAVED + e - no, FLOOR + 0.012), k.spot(c + b + nx, PAVED + e + no, FLOOR + 0.012), k.spot(c + a + nx, PAVED + o + no, FLOOR + 0.012)];
        k.soup.quad(...quad, [0.03, 0.1, 0.32], 0.6, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      }
    }
    if (neat < 0.6) {
      block(c - 4.2, PAVED + 1.72, FLOOR, 0.34, 0.03, 0.24, rag, 0.95, 0, 'fte');
      block(c - 4.95, PAVED + 2.3, FLOOR + 0.42, 0.02, 0.36, 0.2, rag, 0.95, 0, 'fe');
      for (const [a, o, tall] of [[3.05, 1.05, 0.3], [3.38, 0.92, 0.22]]) block(c + a, PAVED + DEEP - o, FLOOR, 0.3, tall, 0.26, [0.36, 0.27, 0.16], 0.9);
    } else {
      // Its corner of the floor taped off, and everything that pours in one row.
      for (const [x, o, l, d] of [[-4.55, 1.72, 1.7, 0.06], [-5.4, 2.4, 0.06, 1.42], [-3.7, 2.4, 0.06, 1.42]]) block(c + x, PAVED + o, FLOOR, l, 0.006, d, trim, 0.7, 0, 't');
      for (let q = 0; q < 5; q++) post(c + 2.75 + q * 0.2, back - 0.3, FLOOR, 0.075, 0.26, q % 2 ? trim : [0.5, 0.5, 0.48], 7);
    }
  });
}

/** The bench along the back wall with everything to hand over it, from `x` on for five metres. */
function bench(k: Kit, boards: Soup, x: number, back: number, own: boolean, id: TeamId): void {
  const { block } = k;
  under(k, x, back - 0.6, 2.9, 0.62, 0.35);
  block(x, back - 0.6, 0.82, 5, 0.06, 0.8, [0.32, 0.33, 0.35], 0.3, 0.6, 'fte');
  // All of one colour where somebody ordered them together, and as they came where nobody did.
  const { trim } = coloursOf(id);
  const { neat } = KEPT[id];
  const own_ = trim.map(v => v * 1.6 + 0.12) as V3;
  for (const e of [-2.2, 0, 2.2]) front(k, boards, neat > 0.6 || e ? 'drawers' : 'chest', x + e, back - 0.86, FLOOR, 0.8, 0.78, 0.62, neat > 0.6 ? trim : [0.26, 0.27, 0.28], neat > 0.6 ? own_ : undefined);
  tools(k, boards, x + 0.2, back, id);
  facing(k, boards, x - 2, back - 0.06, 1.62, 0.46, 0.46, flatUv('clock'));
  if (own) facing(k, boards, x + 2.25, back - 0.06, 1.4, 0.5, 0.75, flatUv('list'));
  k.one(AS_ONE.bits, () => {
    // A vice, and a toolbox with its lid up.
    block(x + 2.1, back - 0.86, 0.88, 0.14, 0.1, 0.24, [0.05, 0.13, 0.3], 0.4);
    block(x + 2.1, back - 0.99, 0.95, 0.2, 0.09, 0.05, [0.05, 0.13, 0.3], 0.4);
    block(x + 2.1, back - 1.1, 0.94, 0.025, 0.025, 0.2, STEEL, 0.3, 0.8);
    block(x + 1.1, back - 0.62, 0.88, 0.7, 0.2, 0.34, RED, 0.4, 0, 'fe');
    block(x + 1.1, back - 0.62, 1.06, 0.64, 0.005, 0.28, DARK, 0.8, 0, 't');
    block(x + 1.1, back - 0.44, 1.08, 0.7, 0.26, 0.03, RED, 0.4, 0, 'fte');
    for (const e of [-0.2, 0.02, 0.19]) block(x + 1.1 + e, back - 0.64, 1.05, 0.05, 0.09 + 0.1 * Math.abs(e), 0.05, e > 0 ? [0.55, 0.42, 0.04] : STEEL, 0.4);
    for (let q = 0; q < 3; q++) block(x - 2.2 + q * 0.36, back - 0.46, 0.88, 0.1 + 0.05 * q, 0.14 + 0.07 * (q % 2), 0.12, q % 2 ? [0.55, 0.42, 0.04] : [0.35, 0.36, 0.38], 0.4);
  });
}
/** Shelves to the height of a man, full. */
function shelves(k: Kit, boards: Soup, x: number, back: number, wide: number, c: V3): void {
  under(k, x, back - 0.3, wide * 0.62, 0.42, 0.4);
  front(k, boards, 'stores', x, back - 0.5, FLOOR + 0.12, wide, wide * 0.25, 0.45, c);
  front(k, boards, 'stores', x, back - 0.5, FLOOR + 0.12 + wide * 0.25, wide, wide * 0.25, 0.45, c);
}

/**
 * The team's two bays. `inside` is what stands in the first of them that somebody works at, and is `paddock.ts`'s, which
 * also says how the people are shared out (`way`): it goes with one of four ways to fit a garage out, so that no two teams
 * side by side have the same one. The player's has something more on its walls, being the only one there is time to look at.
 */
export function buildGarage(k: Kit, id: TeamId, bays: { c: number; end: boolean }[], signs: Soup, boards: Soup, way = 0, mine = false): void {
  const { paint, trim } = coloursOf(id);
  const { low, band } = wallsOf(id);
  const rank = TEAM_IDS.indexOf(id);
  const uv = nameUv(rank);
  const [one, two] = SPONSOR[TEAMS[id].code].map(b => stripUv(STRIP[b] ?? 0));
  const back = PAVED + DEEP;
  const { block } = k;
  const cloth: V3 = band.map(v => 0.12 + v * 0.45) as V3;
  for (const { c, end } of bays) {
    const main = c === 0;
    room(k, c, 2 * rank + (main ? 2 : 1), low, band, end);
    k.lit(() => {
      block(c, back - 0.05, 0, BAY - 0.5, 1.05, 0.06, low, 0.4, 0, 'f');
      block(c, back - 0.06, 1.05, BAY - 0.5, 0.09, 0.08, band, 0.5, 0, 'ft');
      // A chequered edge to the floor, and a drain down the middle.
      const [much, wide] = k.lite ? [15, 0.8] : [30, 0.4];
      for (let q = 0; q < much; q++) for (const e of [0, 1]) if ((q + e) % 2) block(c - 6 + wide / 2 + q * wide, PAVED + 0.12 + e * 0.2, FLOOR - 0.01, wide, 0.014, 0.2, q % 4 > 1 ? paint : trim, 0.5, 0, 't');
      block(c, PAVED + 0.62, FLOOR - 0.01, BAY - 0.6, 0.013, 0.1, [0.06, 0.06, 0.065], 0.5, 0.5, 't');
      if (!k.lite) worked(k, c, back, main, [0.55, 0.42, 0.04]);
      /** The wall ahead of the bay, or the one behind it. */
      const wall = (e: number): number => c + e * (BAY / 2 - 0.25);
      const clothes = (e: number, count: number): void => {
        const x = wall(e);
        block(x - e * 0.03, PAVED + 0.95 + (count - 1) * 0.27, 1.78, 0.03, 0.05, count * 0.54, [SHADE, SHADE, SHADE], 0.8, 0, 'fe');
        for (let q = 0; q < count; q++) hung(k, x, PAVED + 0.95 + q * 0.54, -e, trim.map(v => v * (q % 2 ? 0.7 : 0.85)) as V3, q % 2 ? (paint.map(v => v + 0.04) as V3) : trim);
      };
      const lockers = (x: number, wide_: number): void => front(k, boards, 'locker', x, back - 0.5, FLOOR, wide_, 1.86, 0.45, [0.2, 0.21, 0.22]);
      if (main) {
        under(k, -1.55, PAVED + 1.35, 0.85, 0.5, 0.35);
        spare(k, id, 0.15, PAVED + 3.5, 0.24);
        if (mine && !k.lite) litter(k, c, back);
        else if (!k.lite) manner(k, id, c, back);
        if (way === 0) {
          // Shelves along the back, wheels on one side.
          shelves(k, boards, c - 3, back, 3.6, trim);
          wings(k, c + 1, back, 2, paint, trim);
          facing(k, boards, c - 0.35, back - 0.06, 1.6, 0.46, 0.46, flatUv('clock'));
          racked(k, wall(1), -1, 1.7, trim, 4);
          lockers(c + 4, 3);
        } else if (way === 1) {
          bench(k, boards, c - 2.2, back, mine, id);
          wings(k, c + 1.7, back, 2, paint, trim);
          under(k, c + 4.2, back - 0.75, 1.6, 0.7, 0.35);
          for (const [e, up] of [[3.5, 4], [4.28, 3], [5.06, 2]]) stack(k, c + e, back - 0.6, up);
          clothes(1, 4);
        } else if (way === 2) {
          bench(k, boards, c - 2.2, back, mine, id);
          lockers(c + 1.9, 2.4);
          racked(k, wall(1), -1, 1.7, trim, 3);
          front(k, boards, 'spares', c + 4.4, back - 0.4, 1.5, 2, 0.5, 0.35, trim);
        } else {
          lockers(c - 4.1, 3.4);
          wings(k, c - 1.1, back, 3, paint, trim);
          front(k, boards, 'chest', c + 1.4, back - 0.7, FLOOR, 1.5, 1.05, 0.6, [0.3, 0.05, 0.04]);
          front(k, boards, 'chest', c + 3, back - 0.7, FLOOR, 1.5, 1.05, 0.6, [0.3, 0.05, 0.04]);
          facing(k, boards, c + 2.2, back - 0.06, 1.6, 0.5, 0.5, flatUv('clock'));
          for (const e of [4.5, 5.3]) stack(k, c + e, back - 0.55, e < 5 ? 4 : 3);
          clothes(1, 3);
        }
        // Its engine cover on a trolley by the door.
        under(k, c - 4.55, PAVED + 2.55, 0.85, 0.6, 0.35);
        front(k, boards, 'drawers', c - 4.55, PAVED + 2.25, FLOOR, 1.1, 0.75, 0.6, low);
        block(c - 4.55, PAVED + 2.55, FLOOR + 0.75, 1.16, 0.05, 0.66, DARK, 0.6);
        const cover = coat(TEAMS[id]);
        hull(k, c - 4.5, PAVED + 2.55, FLOOR + 0.8, [[0.52, 0.27, 0, 0.36], [0.2, 0.26, 0, 0.35], [-0.2, 0.2, 0, 0.27], [-0.62, 0.07, 0, 0.12]], (a, out, high, top) => new THREE.Color(cover(a - 1, high + 0.5, out, top)).toArray() as V3, 1);
        // The drivers' numbers, each where the other can see it.
        if (mine) DRIVERS.slice(rank * 2, rank * 2 + 2).forEach((d, q) => figures(k, d.number, c + [5.7, -5.5][q] * k.side, back - 0.07, 1.32, 0.62, q ? band : low[0] + low[1] + low[2] < 0.12 ? band : low));
      } else {
        if (way === 0) {
          // Last week's car under a sheet, and what wheels are left.
          under(k, c - 0.6, PAVED + 2.8, 2.5, 1.05, 0.25);
          sheeted(k, c - 0.6, PAVED + 2.8, cloth);
          for (const [e, up] of [[4.2, 4], [5, 3]]) stack(k, c + e, back - 0.6, up);
          lockers(c - 3.6, 2.8);
          clothes(-1, 4);
          front(k, boards, 'spares', c + 1.2, back - 0.4, 1.45, 2.8, 0.7, 0.35, trim);
        } else if (way === 1) {
          // Wheels stood ready by the dozen, and an engine.
          for (const o of [1.5, 2.35]) under(k, c - 1.8, PAVED + o, 1.7, 0.42, 0.3);
          for (const o of [1.5, 2.35]) row(k, c - 0.6, PAVED + o, 6);
          engine(k, c + 2.8, PAVED + 2.2);
          racked(k, wall(-1), 1, 1.7, trim, 4);
          shelves(k, boards, c + 1.4, back, 3.6, trim);
          clothes(1, 4);
        } else if (way === 2) {
          // Engines, and the hoist that puts them in.
          engine(k, c - 2.6, PAVED + 2);
          engine(k, c + 0.4, PAVED + 2.4);
          for (const f of [1.6, 3.2]) {
            block(c + 0.4, PAVED + f, FLOOR, 1.7, 0.07, 0.08, [0.55, 0.42, 0.04], 0.5);
            for (const e of [-0.72, 0.72]) block(c + 0.4 + e, PAVED + f, FLOOR, 0.07, 2.3, 0.07, [0.55, 0.42, 0.04], 0.5, 0, 'fe');
          }
          for (const f of [1.6, 3.2]) block(c + 0.4, PAVED + f, 2.3, 1.6, 0.09, 0.08, [0.55, 0.42, 0.04], 0.5);
          block(c + 0.4, PAVED + 2.4, 2.38, 0.1, 0.1, 1.7, [0.55, 0.42, 0.04], 0.5);
          block(c + 0.4, PAVED + 2.4, 1.25, 0.03, 1.13, 0.03, STEEL, 0.4, 0.8, 'fe');
          block(c + 0.4, PAVED + 2.4, 1.95, 0.2, 0.26, 0.18, RED, 0.4);
          bench(k, boards, c - 2.6, back, false, id);
          for (const [e, up] of [[3.4, 3], [4.2, 4], [5, 2]]) stack(k, c + e, back - 0.6, up);
          clothes(1, 4);
        } else {
          racked(k, wall(1), -1, 1.4, trim, 4);
          racked(k, wall(-1), 1, 1.4, trim, 4);
          shelves(k, boards, c - 2.4, back, 3.8, trim);
          bench(k, boards, c + 2.9, back, false, id);
          under(k, c - 0.2, PAVED + 2.2, 2.6, 0.45, 0.3);
          row(k, c + 1.6, PAVED + 2.2, 4, 0.9);
        }
      }
    });
    // The name on the back wall over everybody's heads, and the backers on the walls beside it.
    facing(k, signs, c + (main ? 0.1 : 0), back - 0.1, 2.3, 3.4, 0.85, uv);
    for (const e of [-3.9, 3.9]) facing(k, boards, c + e, back - 0.1, 2.46, 3.9, 0.49, e * k.side > 0 ? one : two);
    for (const w of [1, -1]) across(k, boards, c - w * (BAY / 2 - 0.25 - 0.02), PAVED + 2.7, 2.36, 4.6, 0.58, w, w > 0 ? one : two);
  }
}

/** Where no building fits: a team's cloth on poles, against the barrier and out over the head of whoever works beside it. */
export function buildAwning(k: Kit, id: TeamId, signs: Soup, boards: Soup): void {
  const { paint, trim } = coloursOf(id);
  const rank = TEAM_IDS.indexOf(id);
  const uv = nameUv(rank);
  const [one, two] = SPONSOR[TEAMS[id].code].map(b => stripUv(STRIP[b] ?? 0));
  const o = PAVED + 0.04;
  const [front, eaves, ridge] = [PAVED - 1.45, 2.62, 3.1];
  const { soup, side, spot, block, post } = k;
  const pale: V3 = [0.62, 0.61, 0.56];
  const stripe = trim[0] + trim[1] + trim[2] > 1.7 ? paint : trim;
  // Cloth stays dry to look at, and lets some of its own light through.
  const was = soup.lamp;
  soup.lamp = () => 0.16;
  // In three lengths, so that it follows the barrier and the booms over the car have their gap.
  for (const [a, b] of [[-7.4, -2.5], [-2.5, 2.5], [2.5, 7.4]]) {
    const over = a === -2.5 ? PAVED - 0.62 : front;
    for (const x of [a, b]) post(x, o + 0.05, 0, 0.03, ridge, STEEL, 6);
    // In front it stands on its outer end alone and hangs from a bar: wings are carried by where the other pole would be.
    if (a !== -2.5) {
      const x = a < 0 ? a + 0.05 : b - 0.05;
      block((a + b) / 2, over + 0.05, eaves - 0.05, b - a, 0.05, 0.05, STEEL, 0.3, 0.8);
      post(x, over + 0.05, 0, 0.024, eaves, STEEL, 6);
      // A foot heavy enough to stand in the wind.
      block(x, over + 0.05, 0, 0.34, 0.09, 0.34, DARK, 0.8);
    }
    const parts = 8;
    for (let q = 0; q < parts; q++) {
      const [x0, x1] = [a + ((b - a) * q) / parts, a + ((b - a) * (q + 1)) / parts];
      const c = q % 2 ? pale : stripe;
      const roof: [V3, V3, V3, V3] = [spot(x0, o + 0.05, ridge), spot(x1, o + 0.05, ridge), spot(x1, over, eaves), spot(x0, over, eaves)];
      if (side < 0) roof.reverse();
      soup.quad(...roof, c, 0.85);
      // The hem, cut in tongues.
      const mid = (x0 + x1) / 2;
      for (const [p, r] of [[x0, mid], [mid, x1]]) soup.quad(spot(p, over, eaves), spot(r, over, eaves), spot(r, over, eaves - (p === x0 ? 0.24 : 0.16)), spot(p, over, eaves - (p === x0 ? 0.16 : 0.24)), c, 0.85);
      // The cloth behind, plain below and in the team's colours above.
      const cloth = (lo: number, hi: number, col: V3): void => soup.quad(spot(x0, o, lo), spot(x1, o, lo), spot(x1, o, hi), spot(x0, o, hi), col, 0.85);
      cloth(0.25, 1.15, q % 4 === 1 ? [paint[0] * 0.8, paint[1] * 0.8, paint[2] * 0.8] : paint);
      cloth(1.15, 1.24, trim);
      cloth(1.24, ridge, pale);
    }
    const mid = (a + b) / 2;
    if (a === -2.5) facing(k, signs, mid, o - 0.03, 1.34, 4.4, 1.1, uv);
    else facing(k, boards, mid, o - 0.03, 1.72, 4.5, 0.56, a * side > 0 ? one : two);
    // Two tubes under each roof: it is what the light on wet ground comes from.
    if (a !== -2.5) for (const x of [mid - 1.1, mid + 1.1]) {
      block(x, PAVED - 0.7, 2.66, 1.7, 0.05, 0.16, [0.5, 0.5, 0.48], 0.5, 0, 'fbeu');
      block(x, PAVED - 0.7, 2.63, 1.6, 0.035, 0.05, [3.3, 3.15, 2.8], 0.5, 2, 'fbeu');
    }
    // What stands along the foot of it.
    if (a === -2.5) continue;
    const e = a < 0 ? -1 : 1;
    block(e * 6.75, PAVED - 0.34, 0, 0.95, 0.82, 0.5, paint, 0.35);
    for (const up of [0.2, 0.4, 0.6]) block(e * 6.75, PAVED - 0.6, up, 0.85, 0.02, 0.02, STEEL, 0.3, 0.8);
    block(e * 6.75, PAVED - 0.34, 0.82, 1, 0.05, 0.55, DARK, 0.6);
    block(e * 6.6, PAVED - 0.34, 0.87, 0.4, 0.2, 0.3, [0.5, 0.06, 0.05], 0.4);
  }
  soup.lamp = was;
}

/** Who else has a bay: shut, half shut with a light on, a tyre maker's fitters, the scrutineers, or the doctor. */
export type Tenant = 'shut' | 'ajar' | 'tyres' | 'checks' | 'doctor';
export const TENANTS: Tenant[] = ['tyres', 'ajar', 'checks', 'shut', 'doctor'];

/** A shutter across a bay, or `wide` across what is left at an end of the building that is not a whole one. */
export const shutter = (k: Kit, c: number, from: number, wide = BAY - 0.5): void => {
  k.block(c, PAVED + 0.12, from, wide, HIGH - from, 0.06, [0.46, 0.47, 0.48], 0.45, 0.4, 'fbu');
  for (let up = Math.max(0.2, from); up < HIGH; up += 0.2) k.block(c, PAVED + 0.12, up, wide, 0.025, 0.1, [0.33, 0.34, 0.35], 0.5, 0.4, 'fu');
};

/** A bay let to somebody who is not a team, `n` its number. */
export function buildTenant(k: Kit, what: Tenant, n: number, end: boolean, boards: Soup): void {
  const { block, post } = k;
  const back = PAVED + DEEP;
  const low: V3 = what === 'doctor' ? [0.6, 0.6, 0.58] : what === 'tyres' ? [0.42, 0.3, 0.02] : [0.06, 0.12, 0.26];
  const trim: V3 = what === 'doctor' ? [0.5, 0.03, 0.03] : [0.6, 0.6, 0.57];
  room(k, 0, n, what === 'shut' ? [0.4, 0.4, 0.39] : low, trim, end);
  if (what === 'shut' || what === 'ajar') {
    shutter(k, 0, what === 'shut' ? 0 : 1.35);
    figures(k, n, 0, PAVED + 0.05, 1.75, 0.9, [0.06, 0.1, 0.24]);
  }
  if (what === 'shut') return;
  k.lit(() => {
    block(0, back - 0.05, 0, BAY - 0.5, 1.05, 0.06, low, 0.45, 0, 'f');
    block(0, back - 0.06, 1.05, BAY - 0.5, 0.09, 0.08, trim, 0.5, 0, 'ft');
    if (what === 'tyres' || what === 'ajar') {
      // Tyres in stacks to the ceiling, and the machine they are put on with.
      under(k, -2.6, back - 0.6, 3.3, 0.6, 0.35);
      for (let e = 0; e < 7; e++) stack(k, -5 + e * 0.8, back - 0.6, 5 - (e % 3));
      if (what === 'ajar') return;
      shelves(k, boards, 3.1, back, 3.6, [0.42, 0.3, 0.02]);
      racked(k, BAY / 2 - 0.25, -1, 1.7, trim);
      racked(k, -(BAY / 2 - 0.25), 1, 1.7, trim);
      for (const e of [0.9, 3.2]) {
        under(k, e + 0.1, PAVED + 2.9, 0.75, 0.6, 0.35);
        block(e, PAVED + 2.9, FLOOR, 0.6, 0.62, 0.6, RED, 0.4);
        block(e, PAVED + 2.9, 0.65, 0.2, 0.06, 0.2, STEEL, 0.3, 0.8);
        wheel(k, e, PAVED + 2.9, 0.86, 'up', 0.33, 0.3, { arc: [0, 1] });
        block(e + 0.48, PAVED + 2.9, FLOOR, 0.1, 1.7, 0.1, DARK, 0.5);
        block(e + 0.24, PAVED + 2.9, 1.66, 0.56, 0.08, 0.08, DARK, 0.5);
      }
      under(k, -3.4, PAVED + 1.1, 1.7, 0.45, 0.3);
      row(k, -2.2, PAVED + 1.1, 4, 0.7);
    } else if (what === 'checks') {
      // The plate cars are weighed on, four pads in it, with the gauge they are run under and a desk.
      block(0, PAVED + 2.6, FLOOR, 5.4, 0.12, 2.4, [0.25, 0.3, 0.36], 0.5, 0.4, 'fte');
      facing(k, boards, 0, PAVED + 1.39, FLOOR + 0.01, 5.4, 0.1, [flatUv('hazard')[0], flatUv('hazard')[1], flatUv('hazard')[2], flatUv('hazard')[3]]);
      for (const e of [-1.5, 1.42]) for (const f of [-0.85, 0.85]) block(e, PAVED + 2.6 + f, FLOOR + 0.12, 0.6, 0.02, 0.5, [0.6, 0.5, 0.05], 0.5, 0, 't');
      for (const f of [-1.25, 1.25]) block(-2.2, PAVED + 2.6 + f, FLOOR, 0.08, 1.2, 0.08, RED, 0.4);
      block(-2.2, PAVED + 2.6, FLOOR + 1.12, 0.08, 0.08, 2.5, RED, 0.4);
      under(k, 4.2, PAVED + 2.2, 0.7, 1.1, 0.35);
      block(4.2, PAVED + 2.2, 0.72, 0.8, 0.05, 1.8, [0.3, 0.2, 0.1], 0.6);
      for (const f of [1.4, 3]) block(4.2, PAVED + f, FLOOR, 0.7, 0.7, 0.05, [0.3, 0.2, 0.1], 0.6, 0, 'fe');
      block(4.2, PAVED + 1.8, 0.77, 0.4, 0.33, 0.44, CASE, 0.55);
      facing(k, boards, 4.2, PAVED + 1.57, 0.8, 0.34, 0.27, flatUv('times'));
      // The board everybody's figures go up on, and the big read-out of the scales.
      facing(k, boards, -4.2, back - 0.08, 1.2, 0.9, 1.05, flatUv('list'));
      facing(k, boards, 3.1, back - 0.08, 1.25, 1.35, 1, flatUv('times'));
      front(k, boards, 'locker', -2.6, back - 0.5, FLOOR, 1.9, 0.95, 0.45, [0.2, 0.21, 0.22]);
    } else ambulance(k, boards);
    if (what === 'doctor') {
      // The stretcher, with a blanket and a pillow on it, and the fire crew's bottles against the wall.
      const [x, o] = [-3.2, PAVED + 2.3];
      under(k, x, o, 1.1, 0.5, 0.35);
      k.one(AS_ONE.wheel, () => {
        for (const e of [-0.7, 0.7]) for (const f of [-0.22, 0.22]) block(x + e, o + f, FLOOR, 0.045, 0.62, 0.045, STEEL, 0.4, 0.8, 'fe');
        block(x, o - 0.22, 0.24, 1.4, 0.04, 0.04, STEEL, 0.4, 0.8, 'ft');
      });
      block(x, o, 0.62, 1.9, 0.09, 0.6, WHITE, 0.8, 0, 'fte');
      block(x + 0.2, o, 0.7, 1.3, 0.035, 0.63, [0.36, 0.05, 0.04], 0.9, 0, 'fte');
      block(x - 0.72, o, 0.71, 0.3, 0.08, 0.42, WHITE, 0.9, 0, 'fte');
      for (let q = 0; q < 4; q++) {
        const [e, f] = [-5.4 + q * 0.27, back - 0.3];
        post(e, f, FLOOR, 0.1, 0.72, [0.5, 0.03, 0.025], k.lite ? 5 : 8);
        post(e, f, FLOOR + 0.72, 0.1, 0.14, [0.5, 0.03, 0.025], k.lite ? 5 : 8, 0.035);
        block(e, f, FLOOR + 0.86, 0.05, 0.08, 0.05, DARK, 0.4);
      }
      block(-5, back - 0.4, 0.55, 1.15, 0.05, 0.02, DARK, 0.8, 0, 'f');
      facing(k, boards, -3.2, back - 0.08, 1.25, 1.05, 1.05, flatUv('cross'));
    }
  });
  if (what === 'tyres') for (const e of [-3, 3]) facing(k, boards, e, back - 0.1, 2.4, 5, 0.62, stripUv(13));
  if (what === 'checks') facing(k, boards, 0, back - 0.1, 2.4, 5, 0.62, stripUv(3));
}

/** Backed in, ready to go: its bonnet to the lane end of the bay ahead, and its two back doors open. */
function ambulance(k: Kit, boards: Soup): void {
  const { block, spot, soup } = k;
  const [x, o, WAY] = [1.9, PAVED + 3.1, k.side];
  const w = 0.95;
  const [body, glass, red]: V3[] = [[0.56, 0.56, 0.54], [0.03, 0.04, 0.05], [0.5, 0.03, 0.03]];
  under(k, x, o, 2.9, 1.25, 0.25);
  /** One side of it from a list of places, ahead and up, on the lane's side, and what joins it to the other. */
  const flank = (p: [number, number][], c: V3, rough = 0.3, out = 0): void => {
    const q = p.map(([a, up]) => spot(x + a, o - w - out, up)) as [V3, V3, V3, V3];
    if (WAY < 0) q.reverse();
    soup.quad(...q, c, rough);
  };
  const over = (a: [number, number], b: [number, number], c: V3, rough = 0.3, in_ = 0, lift = 0): void => {
    const q: [V3, V3, V3, V3] = [spot(x + a[0], o - w + in_, a[1] + lift), spot(x + b[0], o - w + in_, b[1] + lift), spot(x + b[0], o + w - in_, b[1] + lift), spot(x + a[0], o + w - in_, a[1] + lift)];
    if (WAY > 0) q.reverse();
    soup.quad(...q, c, rough);
  };
  // Van, cab and bonnet from the side, the arches cut out by painting the wheels' dark over them.
  flank([[-2.3, 0.42], [0.95, 0.42], [0.95, 2.02], [-2.3, 2.02]], body);
  flank([[0.95, 0.42], [1.5, 0.42], [1.5, 1.1], [0.95, 2.02]], body);
  flank([[1.5, 0.42], [2.3, 0.42], [2.28, 0.92], [1.5, 1.1]], body);
  over([2.3, 0.42], [2.28, 0.92], body);
  over([2.28, 0.92], [1.5, 1.1], body);
  over([1.5, 1.1], [0.95, 2.02], glass, 0.08, 0.07, 0.004);
  over([1.5, 1.1], [0.95, 2.02], body);
  over([0.95, 2.02], [-2.3, 2.02], body);
  flank([[0.5, 1.2], [1.36, 1.2], [0.98, 1.84], [0.5, 1.84]], glass, 0.08, 0.004);
  flank([[-0.55, 1.35], [0.3, 1.35], [0.3, 1.84], [-0.55, 1.84]], glass, 0.08, 0.004);
  flank([[-2.3, 0.82], [2.29, 0.82], [2.285, 0.95], [-2.3, 0.95]], red, 0.35, 0.004);
  // Its door, its handle, a lamp, and the cross on its side.
  for (const a of [0.42, 1.42]) flank([[a, 0.5], [a + 0.015, 0.5], [a + 0.015, a > 1 ? 1.12 : 1.95], [a, a > 1 ? 1.12 : 1.95]], [0.08, 0.08, 0.08], 0.6, 0.005);
  flank([[0.5, 1.02], [0.66, 1.02], [0.66, 1.06], [0.5, 1.06]], DARK, 0.4, 0.01);
  flank([[2.12, 0.62], [2.3, 0.62], [2.29, 0.78], [2.12, 0.78]], [0.6, 0.55, 0.42], 0.1, 0.006);
  for (const [a, b] of [[0.3, 0.1], [0.1, 0.3]]) flank([[-1.45 - a, 1.45 - b], [-1.45 + a, 1.45 - b], [-1.45 + a, 1.45 + b], [-1.45 - a, 1.45 + b]], red, 0.4, 0.006);
  for (const a of [-1.45, 1.62]) {
    flank([[a - 0.42, 0.4], [a + 0.42, 0.4], [a + 0.32, 0.78], [a - 0.32, 0.78]], [0.012, 0.012, 0.013], 0.9, 0.005);
    wheel(k, x + a, o - w + 0.08, 0.36, 'o', 0.33, 0.2, { faces: [-1] });
  }
  // The lamps on the roof, and the doors at the back stood open.
  block(x + 0.6, o, 2.02, 0.2, 0.14, 1.2, [0.05, 0.12, 0.7], 0.2);
  for (const f of [-1, 1]) block(x - 2.62, o + f * (w - 0.02), 0.5, 0.62, 1.45, 0.05, body, 0.3, 0, 'fbte');
  over([-2.29, 0.5], [-2.29, 1.95], [0.02, 0.02, 0.022], 0.9);
  facing(k, boards, x - 2.62, o - w - 0.012, 1.2, 0.4, 0.4, flatUv('cross'));
}
