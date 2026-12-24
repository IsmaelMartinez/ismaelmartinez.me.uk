/** Geometry builders: quads, boxes and cross-sections swept along the road, sorted into chunks so that only what is in view is drawn. */
import * as THREE from 'three';
import { wrap, type Track } from '../track';

export type V3 = [number, number, number];

/** A growing list of quads with whatever attributes their material reads. */
export class Soup {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  fin: number[] = [];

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
    const corners = [a, b, c, d];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...corners[k]);
      if (normals) {
        const n = normals[k];
        const s = n[0] * nx + n[1] * ny + n[2] * nz < 0 ? -1 : 1;
        this.nor.push(n[0] * s, n[1] * s, n[2] * s);
      } else this.nor.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2]);
      this.fin.push(rough, metal);
      if (uv) this.uv.push(uv[k * 2], uv[k * 2 + 1]);
      else this.uv.push(0, 0);
    }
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

  /** A person standing at `y`, facing `a`. `pose` lifts the arms: 0 at the sides, 1 straight out ahead. */
  person(x: number, y: number, z: number, a: number, top: V3, trousers: V3, cap: V3, pose = 0, size = 1): void {
    const f = [Math.cos(a), Math.sin(a)];
    const at = (ahead: number, right: number, up: number): V3 => [x + (f[0] * ahead - f[1] * right) * size, y + up * size, z + (f[1] * ahead + f[0] * right) * size];
    /** A tapered, rounded limb between two points. */
    const limb = (p: V3, q: V3, r: number, s: number, c: V3, wide = 1): void => {
      const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
      const u = new THREE.Vector3(-f[1], 0, f[0]);
      const v = new THREE.Vector3().crossVectors(d, u).normalize();
      u.crossVectors(v, d);
      const n = 7;
      const ring = (o: V3, k: number, w: number): V3 => {
        const t = (k / n) * Math.PI * 2;
        const m = Math.cos(t) * w * wide * size;
        const h = Math.sin(t) * w * size;
        return [o[0] + u.x * m + v.x * h, o[1] + u.y * m + v.y * h, o[2] + u.z * m + v.z * h];
      };
      const out = (k: number): V3 => {
        const t = (k / n) * Math.PI * 2;
        return [u.x * Math.cos(t) + v.x * Math.sin(t), u.y * Math.cos(t) + v.y * Math.sin(t), u.z * Math.cos(t) + v.z * Math.sin(t)];
      };
      for (let k = 0; k < n; k++) this.quad(ring(p, k, r), ring(p, k + 1, r), ring(q, k + 1, s), ring(q, k, s), c, 0.9, 0, undefined, [out(k), out(k + 1), out(k + 1), out(k)]);
    };
    const skin: V3 = [0.42, 0.26, 0.18];
    const shoe: V3 = [0.03, 0.03, 0.03];
    for (const s of [-1, 1]) {
      limb(at(0.02 * s, 0.1 * s, 0.06), at(0, 0.09 * s, 0.88), 0.062, 0.088, trousers);
      limb(at(-0.07, 0.1 * s, 0.045), at(0.17, 0.115 * s, 0.04), 0.05, 0.04, shoe);
      const elbow = at(0.05 + 0.26 * pose, 0.27 * s, 1.14 + 0.12 * pose);
      limb(at(0, 0.21 * s, 1.41), elbow, 0.06, 0.048, top);
      limb(elbow, at(0.12 + 0.44 * pose, (0.24 - 0.1 * pose) * s, 0.9 + 0.36 * pose), 0.046, 0.036, pose > 0.5 ? top : skin);
    }
    limb(at(0, 0, 0.84), at(0, 0, 1.18), 0.115, 0.125, top, 1.35);
    limb(at(0, 0, 1.18), at(-0.01, 0, 1.44), 0.125, 0.1, top, 1.75);
    limb(at(-0.01, 0, 1.44), at(-0.01, 0, 1.5), 0.1, 0.05, top, 1.6);
    limb(at(0, 0, 1.48), at(0.01, 0, 1.58), 0.05, 0.05, skin);
    limb(at(0.015, 0, 1.54), at(0.015, 0, 1.66), 0.07, 0.098, skin);
    limb(at(0.01, 0, 1.655), at(0, 0, 1.73), 0.104, 0.1, cap);
    limb(at(0, 0, 1.73), at(-0.005, 0, 1.785), 0.1, 0.03, cap);
    limb(at(0.08, 0, 1.665), at(0.2, 0, 1.65), 0.05, 0.03, cap, 1.5);
  }

  get empty(): boolean {
    return !this.pos.length;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFin', new THREE.Float32BufferAttribute(this.fin, 2));
    return g;
  }
}

/** Samples to a chunk. */
export const CHUNK = 64;

/** One soup for each stretch of road, made on first use. */
export class Chunks {
  soups: Soup[] = [];
  constructor(readonly t: Track) {}
  at(i: number): Soup {
    const k = Math.floor(wrap(i, this.t.n) / CHUNK);
    return (this.soups[k] ??= new Soup());
  }
  meshes(material: THREE.Material, into: THREE.Object3D, cast = false, receive = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const s of this.soups) {
      if (!s || s.empty) continue;
      const m = new THREE.Mesh(s.geometry(), material);
      m.castShadow = cast;
      m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      into.add(m);
      out.push(m);
    }
    return out;
  }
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
