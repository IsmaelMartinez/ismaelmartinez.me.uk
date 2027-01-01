/** Geometry builders: quads, boxes and cross-sections swept along the road, sorted into chunks so that only what is in view is drawn. */
import * as THREE from 'three';
import { wrap, type Track } from '../track';
import { CORNER, drained, packed, settled } from './slim';

export type V3 = [number, number, number];

/** The light of the tubes in the garages, as a shader has it. */
export const LAMPLIGHT = 'vec3(1.00, 0.94, 0.82)';
/**
 * The finish of what stands under lamps: a metalness of 4 and more is paint or stone, of 8 and more bare metal, and what is
 * over that is the light on it, up to 1.9. `materials.ts` takes it apart again.
 */
export const underLamps = (metal: number, light: number): number => (metal > 0.35 ? 8 : 4) + 0.1 + Math.min(1.9, Math.max(0, light));

/** A growing list of quads with whatever attributes their material reads. */
export class Soup {
  /** The corners one after another, four to a quad, as `packed` reads them. */
  private list = new Float32Array(CORNER * 64);
  private n = 0;
  /** Quads that are to be judged by the size of the thing they are part of: a wall of tyres is seen long after one tread of it is not. */
  whole = 0;
  private parts = new Map<number, number>();
  /** While it is set, whatever goes in stands under a roof: how much lamplight falls on a place that faces a way. The finish carries it (`underLamps`). */
  lamp: ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => number) | null = null;

  /** Corners in order round the quad. Normals follow the winding unless given. */
  quad(a: V3, b: V3, c: V3, d: V3, color: V3 = [1, 1, 1], rough = 0.9, metal = 0, uv?: number[], normals?: [V3, V3, V3, V3]): void {
    const ux = c[0] - a[0];
    const uy = c[1] - a[1];
    const uz = c[2] - a[2];
    const vx = d[0] - b[0];
    const vy = d[1] - b[1];
    const vz = d[2] - b[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    if ((this.n + 4) * CORNER > this.list.length) {
      const more = new Float32Array(this.list.length * 2);
      more.set(this.list);
      drained(this.list);
      this.list = more;
    }
    if (this.whole) this.parts.set(this.n >> 2, this.whole);
    const { list } = this;
    const corners = [a, b, c, d];
    for (let k = 0; k < 4; k++) {
      const o = this.n++ * CORNER;
      const p = corners[k];
      list[o] = p[0];
      list[o + 1] = p[1];
      list[o + 2] = p[2];
      const m = normals?.[k];
      const s = m && m[0] * nx + m[1] * ny + m[2] * nz < 0 ? -1 : 1;
      list[o + 3] = m ? m[0] * s : nx;
      list[o + 4] = m ? m[1] * s : ny;
      list[o + 5] = m ? m[2] * s : nz;
      list[o + 6] = uv ? uv[k * 2] : 0;
      list[o + 7] = uv ? uv[k * 2 + 1] : 0;
      list[o + 8] = color[0];
      list[o + 9] = color[1];
      list[o + 10] = color[2];
      list[o + 11] = rough;
      list[o + 12] = this.lamp && metal < 1.5 ? underLamps(metal, this.lamp(p[0], p[1], p[2], list[o + 3], list[o + 4], list[o + 5])) : metal;
    }
  }

  /** A quad with a colour of its own at each corner. */
  shaded(p: [V3, V3, V3, V3] | V3[], c: V3[], rough = 0.9, metal = 0, uv?: number[]): void {
    this.quad(p[0], p[1], p[2], p[3], [1, 1, 1], rough, metal, uv);
    for (let k = 0; k < 4; k++) this.list.set(c[k], (this.n - 4 + k) * CORNER + 8);
  }

  /** A box standing on `y`, turned to heading `a`: `l` along it, `w` across it. */
  box(x: number, y: number, z: number, a: number, l: number, h: number, w: number, color: V3, rough = 0.9, metal = 0, skipBottom = true): void {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const at = (p: number, q: number, r: number): V3 => [x + c * p * l * 0.5 - s * r * w * 0.5, y + q * h, z + s * p * l * 0.5 + c * r * w * 0.5];
    const f = (p: V3, q: V3, r: V3, t: V3): void => this.quad(p, q, r, t, color, rough, metal);
    f(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1));
    f(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1));
    f(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1));
    f(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1));
    f(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1));
    if (!skipBottom) f(at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1));
  }

  /** An upright post with `sides` faces. */
  pole(x: number, y: number, z: number, r: number, h: number, color: V3, rough = 0.5, metal = 0.6, sides = 6, top = r): void {
    for (let k = 0; k < sides; k++) {
      const p = (k / sides) * Math.PI * 2;
      const q = ((k + 1) / sides) * Math.PI * 2;
      const n = (t: number): V3 => [Math.cos(t), 0, Math.sin(t)];
      this.quad(
        [x + Math.cos(q) * r, y, z + Math.sin(q) * r], [x + Math.cos(p) * r, y, z + Math.sin(p) * r],
        [x + Math.cos(p) * top, y + h, z + Math.sin(p) * top], [x + Math.cos(q) * top, y + h, z + Math.sin(q) * top],
        color, rough, metal, undefined, [n(q), n(p), n(p), n(q)]
      );
    }
  }

  /** A round lid for a pole or a stack of tyres. */
  lid(x: number, y: number, z: number, r: number, color: V3, rough = 0.85, sides = 8): void {
    const p = (k: number): V3 => [x + Math.cos((k / sides) * Math.PI * 2) * r, y, z + Math.sin((k / sides) * Math.PI * 2) * r];
    for (let k = 0; k < sides; k += 2) this.quad([x, y, z], p(k + 2), p(k + 1), p(k), color, rough, 0);
  }

  /** How many quads there are so far. */
  get quads(): number {
    return this.n >> 2;
  }

  get empty(): boolean {
    return !this.n;
  }

  /** What it has gathered, as a shape. It is empty again afterwards. */
  geometry(): THREE.BufferGeometry {
    const g = settled(packed(this.list, this.n, this.parts));
    drained(this.list);
    this.list = new Float32Array(CORNER * 4);
    this.n = 0;
    this.parts.clear();
    return g;
  }
}

/** Signal lamps: as many flat discs as there are, in one draw, each lit by the number of the lot it belongs to. */
export class Lamps {
  private corners: number[] = [];
  /** Which corners are each lot's, first and last. */
  private lots: [number, number][][] = [];
  private colours: THREE.BufferAttribute | null = null;

  /** A disc: its middle and the points round it, the first of them again at the end. */
  disc(lot: number, c: V3, ring: readonly V3[]): void {
    const from = this.corners.length / 3;
    for (let k = 1; k < ring.length; k++) this.corners.push(...c, ...ring[k], ...ring[k - 1]);
    (this.lots[lot] ??= []).push([from, this.corners.length / 3]);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.corners), 3));
    g.setAttribute('color', (this.colours = new THREE.BufferAttribute(new Float32Array(this.corners.length), 3).setUsage(THREE.DynamicDrawUsage)));
    return g;
  }

  light(lot: number, c: THREE.Color): void {
    const all = this.colours;
    const [first] = this.lots[lot];
    // Told every frame, and changed once in a while.
    if (!all || (all.getX(first[0]) === Math.fround(c.r) && all.getY(first[0]) === Math.fround(c.g) && all.getZ(first[0]) === Math.fround(c.b))) return;
    for (const [from, to] of this.lots[lot]) for (let k = from; k < to; k++) all.setXYZ(k, c.r, c.g, c.b);
    all.needsUpdate = true;
  }
}

/**
 * Keeps the boards along the barriers from being hung over one another: whoever asks first for a stretch has it, and the
 * boards that would lie across it are left out. Two in one place cut each other's letters in half, and one hung in front of
 * another at the same height does as much from any car that comes along, so that counts as one place too.
 */
export function frontage(n: number): (i: number, long: number, side: 1 | -1, out: number, up: number, tall: number) => boolean {
  const hung = new Map<number, [number, number, number][]>();
  return (i, long, side, out, up, tall) => {
    const at = Array.from({ length: long }, (_, e) => side * (wrap(i + e, n) + 1));
    const shared = (b: number[]): number => Math.min(up + tall, b[1] + b[2]) - Math.max(up, b[1]);
    if (at.some(k => hung.get(k)?.some(b => shared(b) > (Math.abs(b[0] - out) < 0.3 ? 0.03 : 0.3)))) return false;
    for (const k of at) hung.set(k, [...(hung.get(k) ?? []), [out, up, tall]]);
    return true;
  };
}

/** Samples to a chunk. */
export const CHUNK = 64;

/** One soup for each stretch of road, made on first use. */
export class Chunks {
  soups: Soup[] = [];
  /** `long` is how many samples go to one: more where little is in each, since a draw costs a phone more than the few triangles it leaves out. */
  constructor(readonly t: Track, readonly long = CHUNK) {}
  at(i: number): Soup {
    const k = Math.floor(wrap(i, this.t.n) / this.long);
    return (this.soups[k] ??= new Soup());
  }
  meshes(material: THREE.Material, into: THREE.Object3D, cast = false, receive = true, send?: (g: THREE.BufferGeometry) => void): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const s of this.soups) {
      if (!s || s.empty) continue;
      const m = new THREE.Mesh(s.geometry(), material);
      m.castShadow = cast;
      m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      into.add(m);
      send?.(m.geometry);
      out.push(m);
    }
    return out;
  }
}

/**
 * Several shapes as one, to be drawn at once: each with its near triangles first and then, as `userData.far` has it, those
 * it is drawn by from further off. The near ones of them all come first, and the far ones after.
 */
export function joined(shapes: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const near: number[] = [];
  const far: number[] = [];
  let base = 0;
  for (const g of shapes) {
    const [from, count] = (g.userData.far as [number, number] | undefined) ?? [g.index!.count, 0];
    for (let k = 0; k < from + count; k++) (k < from ? near : far).push(g.index!.getX(k) + base);
    base += g.getAttribute('position').count;
  }
  for (const name of Object.keys(shapes[0].attributes)) {
    const parts = shapes.map(g => g.getAttribute(name) as THREE.BufferAttribute);
    const all = new Float32Array(base * parts[0].itemSize);
    let at = 0;
    for (const p of parts) {
      all.set(p.array, at);
      at += p.array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, parts[0].itemSize));
  }
  const index = new (base > 65535 ? Uint32Array : Uint16Array)(near.length + far.length);
  index.set(near);
  index.set(far, near.length);
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.userData.far = [near.length, far.length];
  out.setDrawRange(0, near.length);
  return out;
}

export interface Finish {
  color: V3;
  rough?: number;
  metal?: number;
}

export interface Sweep {
  from: number;
  /** Samples covered, and how many to a segment. */
  span: number;
  step?: number;
  side: 1 | -1;
  /** Cross-section: distance beyond the wall (negative is towards the road) and height above its foot. */
  shape: [number, number][];
  /** A finish for each segment of the shape (the last repeats). */
  finish: Finish[];
  /** UVs: repeats per metre along, and the v of every shape point. */
  uv?: { along: number; v: number[] };
  /** Close the ends. */
  cap?: boolean;
  /** Measure from the centreline instead of the wall, and from the road's height. */
  fromRoad?: boolean;
  /** Drop the lowest points this far into the ground. */
  flat?: boolean;
}

/** World point at sample i, offset beyond the wall and height above its foot. */
export function beside(t: Track, i: number, side: 1 | -1, out: number, up: number, fromRoad = false): V3 {
  const j = wrap(i, t.n);
  const wall = fromRoad ? 0 : side < 0 ? t.wallL[j] : t.wallR[j];
  const foot = fromRoad ? t.y[j] - side * out * t.bank[j] : side < 0 ? t.wallYL[j] : t.wallYR[j];
  const d = side * (wall + out);
  return [t.x[j] - t.tz[j] * d, foot + up, t.z[j] + t.tx[j] * d];
}

export function sweep(t: Track, into: (i: number) => Soup, o: Sweep): void {
  const step = o.step ?? 1;
  const { shape, side } = o;
  // Normals of each segment in the cross-section's own plane.
  const flat = shape.slice(1).map((p, k): [number, number] => {
    const dx = p[0] - shape[k][0];
    const dy = p[1] - shape[k][1];
    const l = Math.hypot(dx, dy) || 1;
    return [-dy / l, dx / l];
  });
  const normal = (i: number, k: number): V3 => {
    const j = wrap(i, t.n);
    return [-t.tz[j] * side * flat[k][0], flat[k][1], t.tx[j] * side * flat[k][0]];
  };
  for (let q = 0; q < o.span; q += step) {
    const i = o.from + q;
    const e = o.from + Math.min(o.span, q + step);
    const soup = into(i);
    for (let k = 0; k < shape.length - 1; k++) {
      const f = o.finish[Math.min(k, o.finish.length - 1)];
      const a = beside(t, i, side, shape[k][0], shape[k][1], o.fromRoad);
      const b = beside(t, e, side, shape[k][0], shape[k][1], o.fromRoad);
      const c = beside(t, e, side, shape[k + 1][0], shape[k + 1][1], o.fromRoad);
      const d = beside(t, i, side, shape[k + 1][0], shape[k + 1][1], o.fromRoad);
      const uv = o.uv && [q * 2 * o.uv.along * -side, o.uv.v[k], (e - o.from) * 2 * o.uv.along * -side, o.uv.v[k], (e - o.from) * 2 * o.uv.along * -side, o.uv.v[k + 1], q * 2 * o.uv.along * -side, o.uv.v[k + 1]];
      const n0 = normal(i, k);
      const n1 = normal(e, k);
      soup.quad(a, b, c, d, f.color, f.rough ?? 0.9, f.metal ?? 0, uv, [n0, n1, n1, n0]);
    }
  }
  if (o.cap) {
    const f = o.finish[0];
    for (const i of [o.from, o.from + o.span]) {
      const p = shape.map(([a, b]) => beside(t, i, side, a, b, o.fromRoad));
      for (let k = 1; k < p.length - 1; k++) into(i).quad(p[0], p[k], p[k + 1], p[k + 1], f.color, f.rough ?? 0.9, f.metal ?? 0);
    }
  }
}

/** Tiles on the sheet of building fronts, in the order `scripts/grandprix/facades.py` draws them. Each is 12 m square. */
export const FRONT = { shutters: 0, balconies: 1, plaster: 2, glass: 3, brick: 4, flats: 5, render: 6, steel: 7 } as const;
const FRONTS = 8;

/**
 * A length of wall between two points of the plan, papered with one of the
 * fronts at its true size. `lo` and `hi` are the heights at each end.
 */
export function wall(soup: Soup, a: number[], b: number[], lo: [number, number], hi: [number, number], tile: number, tint: V3, most = 12, normal?: V3): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const parts = Math.max(1, Math.min(most, tile === FRONT.steel ? Math.ceil(long / 12) : Math.round(long / 12)));
  // Steel sheet is cut to length; a front with windows is stretched a little instead.
  const wide = tile === FRONT.steel ? Math.min(1, long / parts / 12) : 1;
  const u0 = tile / FRONTS + 0.0006;
  const u1 = u0 + (1 / FRONTS - 0.0012) * wide;
  const foot = Math.min(...lo);
  const at = (f: number): { x: number; z: number; lo: number; hi: number } => ({ x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, lo: lo[0] + (lo[1] - lo[0]) * f, hi: hi[0] + (hi[1] - hi[0]) * f });
  for (let e = 0; e < parts; e++) {
    const p = at(e / parts);
    const q = at((e + 1) / parts);
    const v = (y: number): number => (y - foot) / 12;
    soup.quad([q.x, q.lo, q.z], [p.x, p.lo, p.z], [p.x, p.hi, p.z], [q.x, q.hi, q.z], tint, 0.8, 0, [u1, v(q.lo), u0, v(p.lo), u0, v(p.hi), u1, v(q.hi)], normal && [normal, normal, normal, normal]);
  }
}

/** The stone foot of a building: a course that follows the ground along the wall from `p` to `q`, `up` high, so that no window is ever cut off by a slope. With a `level` it goes up to that, to the floor of a house that stands level. `piece` metres of it go to one flat stone. */
export function plinth(soup: Soup, p: number[], q: number[], groundAt: (x: number, z: number) => number, up: number, color: V3, turn = 1, level = -Infinity, piece = 4): void {
  const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (long < 0.3) return;
  const [dx, dz] = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const [nx, nz] = [dz * turn, -dx * turn];
  const thick = 0.14;
  const parts = Math.max(1, Math.ceil(long / piece));
  const at = (e: number, out: number): [number, number, number] => {
    const f = Math.min(long + 0.12, Math.max(-0.12, (long * e) / parts + (e === 0 ? -0.12 : e === parts ? 0.12 : 0)));
    const [x, z] = [p[0] + dx * f, p[1] + dz * f];
    return [x + nx * out, groundAt(x + nx * 0.5, z + nz * 0.5), z + nz * out];
  };
  const over = (p: number[]): number => Math.max(p[1] + (level > -Infinity ? 0.12 : up), level);
  for (let e = 0; e < parts; e++) {
    const a = at(e, thick);
    const b = at(e + 1, thick);
    const c = at(e + 1, 0);
    const d = at(e, 0);
    soup.quad([a[0], a[1] - 2.5, a[2]], [b[0], b[1] - 2.5, b[2]], [b[0], over(b), b[2]], [a[0], over(a), a[2]], color, 0.9, 0, undefined, [[nx, 0, nz], [nx, 0, nz], [nx, 0, nz], [nx, 0, nz]]);
    soup.quad([a[0], over(a), a[2]], [b[0], over(b), b[2]], [c[0], over(b), c[2]], [d[0], over(a), d[2]], color, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  }
}

/** A square bar between two points. */
export function bar(soup: Soup, a: V3, b: V3, r: number, c: V3, metal = 0.3): void {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(dx, dy, dz) || 1;
  // Across it and level, then across both.
  const flat = Math.hypot(dx, dz);
  const [ux, uz] = flat / l < 0.01 ? [1, 0] : [dz / flat, -dx / flat];
  const [vx, vy, vz] = [(dy * uz) / l, (dz * ux - dx * uz) / l, (-dy * ux) / l];
  const at = (p: V3, k: number): V3 => {
    const e = k % 4 === 0 || k % 4 === 3 ? r : -r;
    const f = k % 4 < 2 ? r : -r;
    return [p[0] + ux * e + vx * f, p[1] + vy * f, p[2] + uz * e + vz * f];
  };
  for (let k = 0; k < 4; k++) soup.quad(at(a, k), at(a, k + 1), at(b, k + 1), at(b, k), c, 0.5, metal);
}
