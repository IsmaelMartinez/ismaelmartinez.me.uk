/**
 * The garages from inside: walls, a pale floor and tubes along the ceiling, and what teams keep in them. All of it goes
 * into the circuit's own soups, light included, so the lot costs no draw call. Where a building does not fit there is an
 * awning against the barrier instead. Everything is in a box's own metres, `x` ahead of its middle, `o` beyond the pit
 * wall, `up` from the ground, for pits on either side of the road.
 */
import * as THREE from 'three';
import type { CarPart } from './assets';
import { stripUv } from './boards';
import { beside, type Soup, type V3 } from './build';
import { clustered, LOOK } from './cars';
import { coat, SPONSOR, wingColour } from './livery';
import { nameUv } from './pitlane';
import { PAVED } from '../pits';
import { DRIVERS, TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { DS, type Track } from '../track';
import { clamp } from '../../engine/math';

export const STEEL: V3 = [0.42, 0.43, 0.45];
export const DARK: V3 = [0.05, 0.05, 0.055];
export const WHITE: V3 = [0.7, 0.7, 0.68];
export const CASE: V3 = [0.3, 0.29, 0.26];
export const RUBBER: V3 = [0.022, 0.022, 0.024];
const PLASTER: V3 = [0.43, 0.42, 0.385];
const SLAB: V3 = [0.2, 0.203, 0.202];
/** Two bays to a team, one behind its box and one beside it for the stores; how deep and how high one is, and where its floor lies. */
export const BAY = 12.5;
const DEEP = 5.8;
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
  return (0.2 + 0.06 * nu + sum) * shut * shut * (3 - 2 * shut);
}

export interface Kit {
  soup: Soup;
  side: 1 | -1;
  /** On a phone round things have fewer corners. */
  lite: boolean;
  h: number;
  spot(x: number, o: number, up?: number): V3;
  /** `long` along the road, `deep` across it. */
  block(x: number, o: number, up: number, long: number, tall: number, deep: number, c: V3, rough?: number, metal?: number, whole?: boolean): void;
  post(x: number, o: number, up: number, r: number, tall: number, c?: V3, sides?: number, top?: number): void;
  /** Puts what `make` builds under the lamps of a garage. */
  lit(make: () => void): void;
}

/** What to build with round a place `s` metres from the line. */
export function kitAt(t: Track, soup: Soup, side: 1 | -1, s: number, h: number, lite = false): Kit {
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
    return lampsOn(dx * ox + dz * oz, y - door[1] - climb * (dx * fx + dz * fz), nx * ox + nz * oz, ny, nx * fx + nz * fz);
  };
  return {
    soup, side, lite, h, spot,
    block(x, o, up, long, tall, deep, c, rough = 0.5, metal = 0, whole = true) {
      const p = spot(x, o, up);
      soup.box(p[0], p[1], p[2], h, long, tall, deep, c, rough, metal, !whole || up < 0.75);
    },
    post(x, o, up, r, tall, c = STEEL, sides = 7, top = r) {
      soup.pole(...spot(x, o, up), r, tall, c, 0.4, c === STEEL ? 0.8 : 0.1, sides, top);
    },
    lit(make) {
      const was = soup.lamp;
      soup.lamp = lamp;
      make();
      soup.lamp = was;
    }
  };
}

/** The colours a team paints its things: never as white or as black as a lamp or a hole. */
export function coloursOf(id: TeamId): { paint: V3; trim: V3 } {
  const team = TEAMS[id];
  const base = new THREE.Color(team.base).toArray() as V3;
  const second = new THREE.Color(team.second === team.base ? team.accent : team.second).toArray() as V3;
  const sum = (c: V3): number => c[0] + c[1] + c[2];
  return { paint: sum(base) > 2.2 ? [0.62, 0.62, 0.6] : base.map(c => Math.max(0.03, c)) as V3, trim: sum(second) > 2.2 ? [0.6, 0.6, 0.58] : second.map(c => Math.max(0.02, c)) as V3 };
}

/** The backers' strips on the sheet of boards (`boards.ts`), by name. */
const STRIP: Record<string, number> = { TORRANO: 0, 'OLIO SOL': 1, KESTREL: 2, NOVA: 3, MERIDIAN: 4, HALCYON: 5, BRAVA: 6, ELEKTRON: 7, PICO: 8, ARGENT: 9, SOLVANA: 10, LLUNA: 11 };

/** A sheet of the signs or the boards, hung between two places as whoever reads it has them: left and right. */
function plate(soup: Soup, left: V3, right: V3, tall: number, [u0, v0, u1, v1]: number[]): void {
  const hi = (p: V3): V3 => [p[0], p[1] + tall, p[2]];
  soup.quad(left, right, hi(right), hi(left), [1, 1, 1], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
}
/** Hung facing the lane, `x` its middle. */
export function facing(k: Kit, soup: Soup, x: number, o: number, up: number, wide: number, tall: number, uv: number[]): void {
  const e = (k.side * wide) / 2;
  plate(soup, k.spot(x + e, o, up), k.spot(x - e, o, up), tall, uv);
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
export function buildShell(t: Track, soup: Soup, side: 1 | -1, q: number, h: number): void {
  const mid = kitAt(t, soup, side, (q + LENGTH / 2) * DS, h);
  mid.lit(() => {
    for (let e = 0; e < LENGTH; e += 2) {
      const at = (o: number, up: number): [V3, V3] => [beside(t, q + e, side, o, up), beside(t, q + e + 2, side, o, up)];
      const strip = (from: [number, number], to: [number, number], c: V3, rough: number, n: V3): void => {
        const [a, b] = at(...from);
        const [d, f] = at(...to);
        // Wound so that it faces the way it is said to.
        const quad: [V3, V3, V3, V3] = [a, b, f, d];
        const [ux, uy, uz, vx, vy, vz] = [f[0] - a[0], f[1] - a[1], f[2] - a[2], d[0] - b[0], d[1] - b[1], d[2] - b[2]];
        if ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0) quad.reverse();
        soup.quad(...quad, c, rough);
      };
      const rows = [-0.18, 0.5, 1.3, 2.3, 3.4, 4.6, DEEP];
      const back: V3 = [Math.sin(h) * side, 0, -Math.cos(h) * side];
      for (let k = 1; k < rows.length; k++) {
        strip([PAVED + rows[k - 1], FLOOR], [PAVED + rows[k], FLOOR], SLAB, 0.42, [0, 1, 0]);
        strip([PAVED + rows[k - 1], HIGH], [PAVED + rows[k], HIGH], [0.2, 0.2, 0.195], 0.9, [0, -1, 0]);
      }
      for (const [lo, hi] of [[0, 0.7], [0.7, 1.5], [1.5, 2.3], [2.3, HIGH]]) strip([PAVED + DEEP - 0.01, lo], [PAVED + DEEP - 0.01, hi], PLASTER, 0.8, back);
    }
  });
}

/** Wheels: `axis` is which way it faces, along the road, across it or up, and `faces` which of its two sides anybody can see. */
type Axis = 'x' | 'o' | 'up';
function wheel(k: Kit, x: number, o: number, up: number, axis: Axis, r: number, w: number, tread: V3 = RUBBER, rim: V3 = [0.3, 0.29, 0.27], faces: readonly number[] = axis === 'up' ? [1] : [1, -1]): void {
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
  for (let q = 0; q < n; q++) {
    const [a, b] = [(q / n) * Math.PI * 2, ((q + 1) / n) * Math.PI * 2];
    quad([at(a, r, -w / 2), at(b, r, -w / 2), at(b, r, w / 2), at(a, r, w / 2)], [out(a), out(b), out(b), out(a)], tread, 0.8);
    for (const f of faces) {
      const n1 = face(f);
      const all = [n1, n1, n1, n1];
      quad([at(a, r, (f * w) / 2), at(b, r, (f * w) / 2), at(b, r * 0.56, (f * w) / 2), at(a, r * 0.56, (f * w) / 2)], [...all], [tread[0] * 0.8 + 0.006, tread[1] * 0.8 + 0.006, tread[2] * 0.8 + 0.006], 0.7);
      if (q % 2 === 0) quad([at(a, r * 0.56, f * w * 0.4), at(b, r * 0.56, f * w * 0.4), at(b + (b - a), r * 0.56, f * w * 0.4), at(0, 0, f * w * 0.3)], [...all], q % 4 ? rim : [rim[0] * 0.55, rim[1] * 0.55, rim[2] * 0.55], 0.35, 0.6);
    }
  }
}

/** The soft dark patch under something that stands on the floor. */
function under(k: Kit, x: number, o: number, rx: number, ro: number, dark: number): void {
  const n = 16;
  const ring = (q: number, r: number): V3 => k.spot(x + Math.cos((q / n) * Math.PI * 2) * rx * r, o + Math.sin((q / n) * Math.PI * 2) * ro * r, FLOOR + 0.004);
  const dim: V3 = [SLAB[0] * dark, SLAB[1] * dark, SLAB[2] * dark];
  for (let q = 0; q < n; q++) {
    const quad: [V3, V3, V3, V3] = [ring(q, 0.55), ring(q + 1, 0.55), ring(q + 1, 1), ring(q, 1)];
    const c = [dim, dim, SLAB, SLAB];
    if (k.side > 0) [quad, c].forEach(l => l.reverse());
    k.soup.shaded(quad, c, 0.42);
    if (q % 2) continue;
    const lid: [V3, V3, V3, V3] = [ring(q, 0.55), ring(q + 1, 0.55), ring(q + 2, 0.55), k.spot(x, o, FLOOR + 0.004)];
    if (k.side < 0) lid.reverse();
    k.soup.quad(...lid, dim, 0.42);
  }
}

// ---- the spare car ---------------------------------------------------------------------

/** A car as something that stands about: corners, which way they face, what they are made of. In quads, four corners each. */
interface Still {
  at: Float32Array;
  facing: Float32Array;
  /** Nought for the team's paint, or its own colour with roughness and metalness. */
  look: (readonly number[] | null)[];
  shade: Float32Array;
}
const stills = new WeakMap<object, Still>();
/** The car at arm's length, its wheels and its nose off, run together into as few quads as will still look like one. */
export function stillOf(car: Map<string, CarPart[]>, lite = false): Still {
  const had = stills.get(car);
  if (had) return had;
  const out = { at: [] as number[], facing: [] as number[], look: [] as Still['look'], shade: [] as number[] };
  for (const part of ['body_far', 'tail_far']) for (const { geometry, material } of car.get(part) ?? []) {
    const g = clustered(geometry, lite ? 0.06 : 0.034);
    const [p, n, c] = [g.attributes.position, g.attributes.normal, g.attributes.color];
    const index = g.index!.array;
    // Two triangles with a side in common and much the same face go down as one quad.
    const sides = new Map<number, number>();
    const done = new Uint8Array(index.length / 3);
    const key = (a: number, b: number): number => a * 65536 + b;
    for (let f = 0; f < done.length; f++) for (let q = 0; q < 3; q++) sides.set(key(index[f * 3 + q], index[f * 3 + ((q + 1) % 3)]), f * 3 + q);
    for (let f = 0; f < done.length; f++) {
      if (done[f]) continue;
      done[f] = 1;
      let four: number[] = [index[f * 3], index[f * 3 + 1], index[f * 3 + 2], index[f * 3 + 2]];
      for (let q = 0; q < 3; q++) {
        const [a, b, d] = [index[f * 3 + q], index[f * 3 + ((q + 1) % 3)], index[f * 3 + ((q + 2) % 3)]];
        const other = sides.get(key(b, a));
        if (other === undefined || done[Math.floor(other / 3)]) continue;
        const g_ = Math.floor(other / 3);
        done[g_] = 1;
        four = [a, index[g_ * 3 + ((other % 3) + 2) % 3], b, d];
        break;
      }
      for (const v of four) {
        out.at.push(p.getX(v), p.getY(v), p.getZ(v));
        out.facing.push(n.getX(v), n.getY(v), n.getZ(v));
        out.shade.push(c ? c.getX(v) : 1);
      }
      out.look.push(material === 'paint' ? null : (LOOK[material] ?? LOOK.carbon));
    }
    g.dispose();
  }
  const still = { at: new Float32Array(out.at), facing: new Float32Array(out.facing), look: out.look, shade: new Float32Array(out.shade) };
  stills.set(car, still);
  return still;
}

/** Stands the spare car in a garage, `lift` off the floor, nose ahead. */
function spare(k: Kit, still: Still, team: TeamId, x: number, o: number, lift: number): void {
  // Its number, on the end of the wing that is towards the lane.
  let end = 0;
  for (let q = 0; q < still.at.length; q += 3) if (still.at[q] < -1.95 && still.at[q + 1] > 0.5) end = Math.max(end, Math.abs(still.at[q + 2]));
  const plate = new THREE.Color(wingColour(TEAMS[team])).toArray();
  const wing = plate[0] * 0.3 + plate[1] * 0.6 + plate[2] * 0.1;
  figures(k, DRIVERS[TEAM_IDS.indexOf(team) * 2].number, x - 2.09, o - end - 0.012, FLOOR + lift + 0.5, 0.2, wing > 0.3 ? [0.03, 0.03, 0.035] : WHITE);
  const [c, s] = [Math.cos(k.h), Math.sin(k.h)];
  const colour = coat(TEAMS[team]);
  const mixed = new Map<string, V3>();
  const paint = (hex: string): V3 => mixed.get(hex) ?? mixed.set(hex, new THREE.Color(hex).toArray() as V3).get(hex)!;
  const base = k.spot(x, o, FLOOR + lift);
  const { at, facing: way, look, shade } = still;
  for (let q = 0; q < look.length; q++) {
    const p: V3[] = [];
    const n: V3[] = [];
    let [mx, my, mz, up, dim] = [0, 0, 0, 0, 0];
    for (let e = q * 4; e < q * 4 + 4; e++) {
      const [a, b, d] = [at[e * 3], at[e * 3 + 1], at[e * 3 + 2]];
      p.push([base[0] + c * a - s * d, base[1] + b, base[2] + s * a + c * d]);
      const [na, nb, nd] = [way[e * 3], way[e * 3 + 1], way[e * 3 + 2]];
      n.push([c * na - s * nd, nb, s * na + c * nd]);
      [mx, my, mz, up, dim] = [mx + a / 4, my + b / 4, mz + d / 4, up + nb / 4, dim + shade[e] / 4];
    }
    const made = look[q];
    const v = made ? (made as unknown as V3) : paint(colour(mx, my, mz, up > 0.6));
    k.soup.quad(p[0], p[1], p[2], p[3], [v[0] * dim, v[1] * dim, v[2] * dim], made ? made[3] : 0.25, made ? made[4] : 0, undefined, n as [V3, V3, V3, V3]);
  }
  for (const e of [-1.15, 1.05]) {
    k.block(x + e, o, FLOOR, 0.5, 0.04, 0.6, STEEL, 0.4, 0.7);
    for (const f of [-0.2, 0.2]) k.block(x + e, o + f, FLOOR + 0.04, 0.05, lift + 0.02, 0.05, [0.5, 0.05, 0.04], 0.4);
    k.block(x + e, o, FLOOR + lift + 0.04, 0.12, 0.035, 0.56, [0.5, 0.05, 0.04], 0.4);
  }
}

// ---- what is in them -------------------------------------------------------------------

/** A screen, `glow` the colour of its figures: lines of times, some longer than others. It faces the garages. */
export function screen(k: Kit, x: number, o: number, up: number, w: number, tall: number, glow: V3, lines = 6): void {
  k.block(x, o, up, w, tall, 0.004, [0.012, 0.02, 0.03], 0.15, 0, false);
  const step = tall / (lines + 1);
  for (let q = 0; q < lines; q++) {
    const y = up + tall - step * (q + 1.1);
    k.block(x - k.side * w * 0.36, o + 0.003, y, w * 0.12, step * 0.5, 0.003, [0.5, 0.5, 0.46], 0.4, 2, false);
    k.block(x - k.side * w * 0.02, o + 0.003, y, w * (0.34 + 0.12 * Math.sin(q * 2.3 + x * 5)), step * 0.5, 0.003, glow, 0.4, 2, false);
    if (q % 3 !== 1) k.block(x + k.side * w * 0.35, o + 0.003, y, w * 0.14, step * 0.5, 0.003, q ? glow : [0.6, 0.08, 0.05], 0.4, 2, false);
  }
}
/** A set of the time: a deep case that narrows to the back, with its face towards the garages. */
export function set(k: Kit, x: number, o: number, up: number, w: number, glow: V3): void {
  const tall = w * 0.82;
  k.block(x, o, up + 0.02, w, tall, 0.1, CASE, 0.55);
  k.block(x, o - 0.13, up + 0.05, w * 0.82, tall * 0.8, 0.18, CASE, 0.55);
  for (let q = 0; q < 4; q++) k.block(x, o - 0.222, up + 0.1 + q * tall * 0.15, w * 0.55, 0.012, 0.006, DARK, 0.7, 0, false);
  screen(k, x, o + 0.052, up + 0.065, w * 0.84, tall * 0.8, glow);
}

/** The two walls beside a bay, `low` painted to the height of a bench, the pillars in front of them with its number, and its tubes. */
function room(k: Kit, c: number, n: number, low: V3, trim: V3, end: boolean): void {
  k.lit(() => {
    for (const way of [1, -1]) {
      const x = c - way * (BAY / 2 - 0.25);
      for (const [a, b] of [[-0.02, 0.9], [0.9, 2.2], [2.2, 3.6], [3.6, DEEP]]) for (const [lo, hi, col] of [[0, 1.05, low], [1.05, 1.14, trim], [1.14, 2.2, PLASTER], [2.2, HIGH, PLASTER]] as [number, number, V3][]) {
        const p: [V3, V3, V3, V3] = [k.spot(x, PAVED + a, lo), k.spot(x, PAVED + b, lo), k.spot(x, PAVED + b, hi), k.spot(x, PAVED + a, hi)];
        // Facing into the bay.
        if (way * k.side > 0) p.reverse();
        k.soup.quad(...p, col, col === low ? 0.4 : 0.8);
      }
    }
    // Tubes in their trays, a little of each hidden by the next beam.
    for (const o of TUBES) for (let e = -4.8; e < 5; e += 2.4) {
      k.block(c + e, PAVED + o, HANG + 0.04, 2.1, 0.07, 0.34, [0.5, 0.5, 0.48], 0.5, 0, false);
      for (const f of [-0.08, 0.08]) k.block(c + e, PAVED + o + f, HANG, 1.95, 0.04, 0.045, [3.3, 3.15, 2.8], 0.5, 2, false);
    }
    // Beams between them, and the pipe the air comes along.
    for (const e of [-3.6, 0, 3.6]) k.block(c + e, PAVED + DEEP / 2, HIGH - 0.2, 0.14, 0.2, DEEP, [0.3, 0.3, 0.29], 0.7, 0, false);
    k.block(c, PAVED + 0.55, HIGH - 0.32, BAY - 0.5, 0.05, 0.05, [0.08, 0.18, 0.5], 0.4, 0, false);
  });
  for (const e of end ? [-1, 1] : [-1]) {
    const x = c + (e * BAY) / 2;
    k.block(x, PAVED - 0.03, 0, 0.62, HIGH, 0.34, low, 0.45, 0, false);
    k.block(x, PAVED - 0.035, 1.05, 0.63, 0.09, 0.35, trim, 0.45, 0, false);
    k.block(x, PAVED - 0.04, 2.38, 0.5, 0.56, 0.34, WHITE, 0.6, 0, false);
    if (e < 0 || n > 1) figures(k, e < 0 ? n : n - 1, x, PAVED - 0.222, 2.46, 0.4, [0.03, 0.03, 0.035]);
  }
  // A wet tread at the door, where the lane ends.
  k.block(c, PAVED - 0.22, 0, BAY - 0.6, 0.035, 0.09, STEEL, 0.4, 0.8);
}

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
  flat(-0.27, -0.2, 1.12, 1.66, trim, 0.02);
  flat(0.2, 0.27, 1.12, 1.66, trim, 0.02);
}

/** A rack of wheels against a wall that faces along the road. */
function racked(k: Kit, x: number, way: number, from: number, trim: V3): void {
  for (const e of [-0.4, 3.1]) for (const f of [0.08, 0.5]) k.post(x + way * f, PAVED + from + e, FLOOR, 0.022, 1.9, [0.12, 0.12, 0.125], 5);
  for (const up of [0.2, 1.08]) {
    for (const f of [0.1, 0.44]) k.block(x + way * f, PAVED + from + 1.35, up, 0.04, 0.04, 3.5, trim, 0.4, 0.2, false);
    for (let q = 0; q < 4; q++) wheel(k, x + way * 0.29, PAVED + from + q * 0.9, up + 0.36, 'x', 0.335, up > 1 ? 0.3 : 0.4, RUBBER, q % 3 ? [0.34, 0.33, 0.3] : [0.42, 0.36, 0.2], [way]);
  }
}

/** The team's two bays. `inside` is what stands in the first of them that somebody works at, and is `paddock.ts`'s. */
export function buildGarage(k: Kit, id: TeamId, bays: { c: number; end: boolean }[], signs: Soup, boards: Soup, car: Still | null): void {
  const { paint, trim } = coloursOf(id);
  const rank = TEAM_IDS.indexOf(id);
  const uv = nameUv(rank);
  const [one, two] = SPONSOR[TEAMS[id].code].map(b => stripUv(STRIP[b] ?? 0));
  const back = PAVED + DEEP;
  const { block, post } = k;
  for (const { c, end } of bays) {
    const main = c === 0;
    room(k, c, 2 * rank + (main ? 2 : 1), paint, trim, end);
    k.lit(() => {
      block(c, back - 0.05, 0, BAY - 0.5, 1.05, 0.06, paint, 0.4);
      block(c, back - 0.06, 1.05, BAY - 0.5, 0.09, 0.08, trim);
      // A chequered edge to the floor, a drain down the middle, and where oil has been.
      for (let q = 0; q < 30; q++) for (const e of [0, 1]) if ((q + e) % 2) block(c - 5.8 + q * 0.4, PAVED + 0.12 + e * 0.2, FLOOR - 0.01, 0.4, 0.014, 0.2, q % 4 > 1 ? paint : trim, 0.5);
      block(c, PAVED + 0.62, FLOOR - 0.01, BAY - 0.6, 0.013, 0.1, [0.06, 0.06, 0.065], 0.5, 0.5);
      for (const [x, o, r] of [[1.6, 2.2, 0.3], [-2.4, 1.9, 0.22], [3.4, 1.1, 0.16], [-0.4, 0.9, 0.12]]) under(k, c + x, PAVED + o, r, r * 0.8, 0.6);
      // What keeps all this on the ground, there being no sun in here to do it.
      under(k, c - 2.2, back - 0.6, 2.9, 0.62, 0.35);
      under(k, c + 3.2, back - 0.75, 1.6, 0.7, 0.35);
      // A bench with drawers under it, and what hangs over it: tools on a board, wings on arms, crates on a shelf.
      block(c - 2.2, back - 0.6, 0.82, 5, 0.06, 0.8, [0.32, 0.33, 0.35], 0.3, 0.6);
      for (const e of [-4.4, -2.2, 0]) {
        block(c + e, back - 0.55, FLOOR, 0.7, 0.78, 0.62, trim, 0.35);
        for (const up of [0.2, 0.4, 0.6]) block(c + e, back - 0.88, up, 0.62, 0.015, 0.03, STEEL, 0.3, 0.8);
      }
      block(c - 2.2, back - 0.05, 1.2, 3.2, 1.05, 0.05, [0.1, 0.12, 0.17], 0.7);
      for (let q = 0; q < 14; q++) {
        const x = c - 3.6 + q * 0.215;
        const long = 0.16 + 0.34 * Math.abs(Math.sin(q * 1.9 + c));
        block(x, back - 0.085, 2.12 - long, 0.035 + 0.03 * (q % 3), long, 0.02, STEEL, 0.3, 0.9);
        block(x, back - 0.09, 2.12 - long, 0.05, long * 0.4, 0.03, q % 4 ? [0.5, 0.04, 0.03] : DARK, 0.5);
      }
      for (let q = 0; q < (main ? 2 : 3); q++) {
        block(c + 1.9, back - 0.32, 1.32 + q * 0.42, 1.5, 0.03, 0.42, q === 1 ? trim : paint, 0.3);
        for (const e of [-0.76, 0.76]) block(c + 1.9 + e, back - 0.32, 1.24 + q * 0.42, 0.02, 0.2, 0.46, q === 1 ? paint : trim, 0.3);
        block(c + 1.9, back - 0.12, 1.28 + q * 0.42, 0.06, 0.04, 0.26, STEEL, 0.4, 0.8);
      }
      block(c + 4.5, back - 0.32, 1.72, 1.9, 0.04, 0.5, STEEL, 0.4, 0.7);
      for (let q = 0; q < 4; q++) block(c + 3.8 + q * 0.46, back - 0.32, 1.76, 0.4, 0.24 + 0.07 * (q % 2), 0.4, q % 3 ? paint : [0.32, 0.33, 0.35], 0.6);
      block(c - 1.2, back - 0.6, 0.88, 0.9, 0.22, 0.4, [0.5, 0.06, 0.05], 0.4);
      for (let q = 0; q < 5; q++) block(c - 4.4 + q * 0.42, back - 0.42, 0.88, 0.1 + 0.05 * (q % 3), 0.14 + 0.07 * (q % 2), 0.12, q % 2 ? [0.55, 0.42, 0.04] : [0.35, 0.36, 0.38], 0.4);
      for (let e = 0; e < 3; e++) for (let up = 0; up < 4 - e; up++) wheel(k, c + 2.5 + e * 0.78, back - 0.75, FLOOR + 0.18 + up * 0.37, 'up', 0.335, 0.355, RUBBER, [0.4, 0.4, 0.42], up === 3 - e ? [1] : []);
      // One wall has the wheels and the other what people wear.
      const rack = main ? 1 : -1;
      racked(k, c + rack * (BAY / 2 - 0.25), -rack, 1.7, trim);
      const wall = c - rack * (BAY / 2 - 0.25);
      block(wall + rack * 0.03, PAVED + 1.75, 1.78, 0.03, 0.05, 2.1, STEEL, 0.4, 0.8);
      for (let q = 0; q < 4; q++) hung(k, wall, PAVED + 0.95 + q * 0.54, rack, [trim[0], trim[1], trim[2]].map(v => v * (q % 2 ? 0.7 : 0.85)) as V3, q % 2 ? [paint[0] + 0.04, paint[1] + 0.04, paint[2] + 0.04] : trim);
      // A cabinet, with a trolley of drawers beside it.
      block(wall + rack * 0.3, PAVED + 3.9, FLOOR, 0.55, 1.75, 1.1, trim, 0.35);
      for (const o of [3.64, 4.16]) block(wall + rack * 0.585, PAVED + o, FLOOR + 0.9, 0.02, 0.2, 0.03, STEEL, 0.3, 0.9);
      if (main) {
        under(k, 0.1, PAVED + 3.5, 2.35, 1, 0.22);
        under(k, c - 4.55, PAVED + 2.55, 0.85, 0.6, 0.35);
        under(k, -1.55, PAVED + 1.35, 0.85, 0.5, 0.35);
        if (car) spare(k, car, id, 0.15, PAVED + 3.5, 0.24);
        // Its engine cover against the bench, and a trolley with the bottles.
        block(c - 4.55, PAVED + 2.55, FLOOR, 1.1, 0.75, 0.6, paint, 0.35);
        for (const up of [0.2, 0.36, 0.52]) block(c - 4.55, PAVED + 2.245, FLOOR + up, 1, 0.02, 0.02, STEEL, 0.3, 0.8);
        block(c - 4.55, PAVED + 2.55, FLOOR + 0.75, 1.16, 0.05, 0.66, DARK, 0.6);
      } else {
        // Wheels stood ready by the dozen, and an engine on its stand.
        for (const o of [1.5, 2.35]) under(k, c - 2.15, PAVED + o, 2.1, 0.42, 0.3);
        under(k, c + 2.6, PAVED + 2.2, 0.8, 0.6, 0.4);
        under(k, c + 4.15, PAVED + 1.6, 0.75, 0.6, 0.35);
        for (let q = 0; q < 6; q++) for (const o of [1.5, 2.35]) wheel(k, c - 0.6 - q * 0.62, PAVED + o, FLOOR + 0.335, 'x', 0.33, q % 2 ? 0.3 : 0.42, RUBBER, [0.34, 0.33, 0.3], k.lite && q % 5 ? [] : [1, -1]);
        const [x, o] = [c + 2.6, PAVED + 2.2];
        for (const e of [-0.4, 0.4]) for (const f of [-0.28, 0.28]) post(x + e, o + f, FLOOR, 0.02, 0.62, [0.5, 0.05, 0.04], 5);
        block(x, o, 0.62, 0.95, 0.05, 0.62, [0.5, 0.05, 0.04], 0.4);
        block(x, o, 0.68, 0.72, 0.26, 0.34, [0.16, 0.16, 0.155], 0.45, 0.6);
        for (const f of [-0.16, 0.16]) {
          block(x, o + f, 0.9, 0.7, 0.17, 0.17, [0.2, 0.2, 0.2], 0.4, 0.6);
          for (let q = 0; q < 4; q++) post(x - 0.26 + q * 0.17, o + f * 0.55, 1.05, 0.035, 0.13, STEEL, 8, 0.05);
          for (let q = 0; q < 4; q++) block(x - 0.26 + q * 0.17, o + f * 2, 0.74, 0.05, 0.2, 0.05, [0.36, 0.28, 0.2], 0.35, 0.8);
        }
        block(x + 1.6, PAVED + 1.6, FLOOR, 0.9, 0.55, 0.7, [0.3, 0.2, 0.1], 0.8);
        block(x + 1.55, PAVED + 1.6, FLOOR + 0.55, 0.7, 0.4, 0.55, paint, 0.6);
      }
    });
    // The name on the back wall over everybody's heads, and the backers on the walls beside it.
    facing(k, signs, c + (main ? 0.1 : 0), back - 0.1, 2.3, 3.4, 0.85, uv);
    for (const e of [-3.9, 3.9]) facing(k, boards, c + e, back - 0.1, 2.46, 3.9, 0.49, e * k.side > 0 ? one : two);
    for (const way of [1, -1]) across(k, boards, c - way * (BAY / 2 - 0.25 - 0.02), PAVED + 2.7, 2.36, 4.6, 0.58, way, way > 0 ? one : two);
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
      block(x, PAVED - 0.7, 2.66, 1.7, 0.05, 0.16, [0.5, 0.5, 0.48], 0.5, 0, false);
      block(x, PAVED - 0.7, 2.63, 1.6, 0.035, 0.05, [3.3, 3.15, 2.8], 0.5, 2, false);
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
  k.block(c, PAVED + 0.12, from, wide, HIGH - from, 0.06, [0.46, 0.47, 0.48], 0.45, 0.4, false);
  for (let up = Math.max(0.2, from); up < HIGH; up += 0.2) k.block(c, PAVED + 0.12, up, wide, 0.025, 0.1, [0.33, 0.34, 0.35], 0.5, 0.4);
};

/** A bay let to somebody who is not a team, `n` its number. */
export function buildTenant(k: Kit, what: Tenant, n: number, end: boolean, boards: Soup): void {
  const { block, post, spot } = k;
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
    block(0, back - 0.05, 0, BAY - 0.5, 1.05, 0.06, low, 0.45);
    block(0, back - 0.06, 1.05, BAY - 0.5, 0.09, 0.08, trim);
    if (what === 'tyres' || what === 'ajar') {
      // Tyres in the maker's paint, in stacks to the ceiling, and the machine they are put on with.
      for (let e = 0; e < 7; e++) for (let up = 0; up < 5 - (e % 3); up++) wheel(k, -5 + e * 0.8, back - 0.6, FLOOR + 0.19 + up * 0.38, 'up', 0.335, 0.37, RUBBER, [0.4, 0.4, 0.42], up === 4 - (e % 3) ? [1] : []);
      racked(k, BAY / 2 - 0.25, -1, 1.7, trim);
      racked(k, -(BAY / 2 - 0.25), 1, 1.7, trim);
      for (const e of [0.9, 3.2]) {
        block(e, PAVED + 2.9, FLOOR, 0.6, 0.75, 0.6, [0.5, 0.05, 0.04], 0.4);
        post(e, PAVED + 2.9, 0.78, 0.05, 0.2, STEEL, 8);
        wheel(k, e, PAVED + 2.9, 0.98, 'up', 0.33, 0.3);
        block(e + 0.42, PAVED + 2.9, FLOOR, 0.1, 1.7, 0.1, DARK, 0.5);
        block(e + 0.2, PAVED + 2.9, 1.66, 0.5, 0.08, 0.08, DARK, 0.5);
      }
      for (let q = 0; q < 5; q++) wheel(k, -4.6 + q * 0.6, PAVED + 1.1, FLOOR + 0.335, 'x', 0.33, 0.36);
    } else if (what === 'checks') {
      // The plate cars are weighed on, four pads in it, with the gauge they are run under and a desk.
      block(0, PAVED + 2.6, FLOOR, 5.4, 0.12, 2.4, [0.25, 0.3, 0.36], 0.5, 0.4);
      for (const e of [-1.5, 1.42]) for (const f of [-0.85, 0.85]) block(e, PAVED + 2.6 + f, FLOOR + 0.12, 0.6, 0.02, 0.5, [0.6, 0.5, 0.05], 0.5);
      for (const f of [-1.25, 1.25]) block(-2.2, PAVED + 2.6 + f, FLOOR, 0.08, 1.2, 0.08, [0.5, 0.05, 0.04], 0.4);
      block(-2.2, PAVED + 2.6, FLOOR + 1.12, 0.08, 0.08, 2.5, [0.5, 0.05, 0.04], 0.4);
      block(4.2, PAVED + 2.2, 0.72, 0.8, 0.05, 1.8, [0.3, 0.2, 0.1], 0.6);
      for (const f of [1.4, 3]) block(4.2, PAVED + f, FLOOR, 0.7, 0.7, 0.05, [0.3, 0.2, 0.1], 0.6);
      block(4.2, PAVED + 1.8, 0.77, 0.4, 0.33, 0.44, CASE, 0.55);
      block(-3.6, back - 0.6, 0, 3, 0.95, 0.7, [0.3, 0.31, 0.33], 0.4);
    } else {
      // An ambulance backed in, a stretcher, and the fire crew's bottles.
      block(1.6, PAVED + 3.3, 0.35, 4.6, 0.75, 1.9, [0.66, 0.66, 0.64], 0.3);
      block(0.75, PAVED + 3.3, 1.1, 2.9, 0.85, 1.8, [0.66, 0.66, 0.64], 0.3);
      block(2.55, PAVED + 3.3, 1.1, 0.75, 0.6, 1.6, [0.03, 0.04, 0.05], 0.1);
      block(1.6, PAVED + 3.3, 0.78, 4.62, 0.14, 1.92, [0.55, 0.03, 0.03], 0.35);
      block(1.9, PAVED + 3.3, 1.95, 0.2, 0.12, 1.2, [0.05, 0.12, 0.7], 0.2);
      for (const e of [0.2, 3.1]) for (const f of [-0.85, 0.85]) wheel(k, e, PAVED + 3.3 + f, 0.36, 'o', 0.33, 0.2);
      block(-3.4, PAVED + 2.2, 0.62, 1.9, 0.09, 0.6, [0.6, 0.6, 0.57], 0.8);
      for (const e of [-4.1, -2.7]) for (const f of [-0.22, 0.22]) post(e, PAVED + 2.2 + f, FLOOR, 0.018, 0.6);
      for (let q = 0; q < 6; q++) post(-5.3 + q * 0.3, back - 0.4, FLOOR, 0.1, 0.95, [0.55, 0.03, 0.025], 9, 0.08);
      for (const [w, tall] of [[1.2, 0.4], [0.4, 1.2]]) k.soup.quad(...(([a, b]) => [spot(-3.5 + a, back - 0.09, 2.2 - b), spot(-3.5 - a, back - 0.09, 2.2 - b), spot(-3.5 - a, back - 0.09, 2.2 + b), spot(-3.5 + a, back - 0.09, 2.2 + b)] as [V3, V3, V3, V3])([w / 2, tall / 2]), [0.6, 0.03, 0.03], 0.6);
    }
  });
  if (what === 'tyres') for (const e of [-3, 3]) facing(k, boards, e, back - 0.1, 2.4, 5, 0.62, stripUv(13));
  if (what === 'checks') facing(k, boards, 0, back - 0.1, 2.4, 5, 0.62, stripUv(3));
}
