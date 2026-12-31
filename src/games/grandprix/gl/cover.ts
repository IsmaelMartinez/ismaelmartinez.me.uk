/** What comes off the engine, cut out of the car's own body, and what is seen where it was. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COVER, type P3 } from '../change';

/** Where the body is cut: along the car, and how high. */
const CUT = { back: -1.49, front: -0.85, low: 0.6 };

/** The part of a shape that is on the kept side of every plane: `n` · p > `d`. Whatever a corner has, a new one on the cut has in between. */
export function cut(g: THREE.BufferGeometry, planes: readonly (readonly [P3, number])[]): THREE.BufferGeometry {
  const names = Object.keys(g.attributes);
  const from = names.map(k => g.getAttribute(k));
  const sizes = from.map(a => a.itemSize);
  const wide = sizes.reduce((a, b) => a + b, 0);
  const at = sizes.slice(0, names.indexOf('position')).reduce((a, b) => a + b, 0);
  const corner = (i: number): number[] => from.flatMap(a => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  const all: number[] = [];
  const n = g.index ? g.index.count : g.getAttribute('position').count;
  for (let t = 0; t < n; t += 3) {
    let poly = [0, 1, 2].map(k => corner(g.index ? g.index.getX(t + k) : t + k));
    for (const [[x, y, z], d] of planes) {
      const side = poly.map(p => p[at] * x + p[at + 1] * y + p[at + 2] * z - d);
      const next: number[][] = [];
      poly.forEach((p, k) => {
        const m = (k + 1) % poly.length;
        if (side[k] >= 0) next.push(p);
        if (side[k] * side[m] < 0) next.push(p.map((v, q) => v + ((poly[m][q] - v) * side[k]) / (side[k] - side[m])));
      });
      poly = next;
      if (poly.length < 3) break;
    }
    for (let k = 2; k < poly.length; k++) all.push(...poly[0], ...poly[k - 1], ...poly[k]);
  }
  // Every one of them as it was stored, or the same paint would need another shader.
  const out = new THREE.BufferGeometry();
  const count = all.length / wide;
  let off = 0;
  names.forEach((name, k) => {
    const Kind = from[k].array.constructor as new (n: number) => Float32Array;
    const a = new THREE.BufferAttribute(new Kind(count * sizes[k]), sizes[k], from[k].normalized);
    for (let i = 0; i < count; i++) for (let q = 0; q < sizes[k]; q++) a.setComponent(i, q, all[i * wide + off + q]);
    out.setAttribute(name, a);
    off += sizes[k];
  });
  return out;
}

/** The cover as it lies on the engine, a hair proud of the body it was cut from. */
export function coverOff(body: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = cut(body, [[[1, 0, 0], CUT.back], [[-1, 0, 0], -CUT.front], [[0, 1, 0], CUT.low]]);
  return mergeVertices(swell(g, 0.008));
}
/** Out along its normals. */
function swell(g: THREE.BufferGeometry, by: number): THREE.BufferGeometry {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * by, p.getY(i) + n.getY(i) * by, p.getZ(i) + n.getZ(i) * by);
  return g;
}

/** One colour a corner and nothing else. */
const plain = (g: THREE.BufferGeometry, of: (x: number, y: number, z: number) => P3): THREE.BufferGeometry => {
  const b = new THREE.BufferGeometry();
  const h = g.index ? g.toNonIndexed() : g;
  const [p, n] = [h.getAttribute('position'), h.getAttribute('normal')];
  const [at, nor, col] = [0, 1, 2].map(() => new Float32Array(p.count * 3));
  for (let i = 0; i < p.count; i++) {
    at.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
    nor.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
    col.set(of(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
  }
  b.setAttribute('position', new THREE.BufferAttribute(at, 3));
  b.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  b.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return b;
};

/** The lining, which is a cover's own inside, and the airbox that lies right under it: in bare carbon, with the weave as no more than a shade and an alloy band round it at either end. Measured from `COVER`. */
export function lined(cover: THREE.BufferGeometry): { lining: THREE.BufferGeometry; box: THREE.BufferGeometry } {
  const [cx, cy] = COVER;
  const lining = swell(plain(cover, () => [0.035, 0.035, 0.035]), -0.006);
  // Its other face.
  for (const name of ['position', 'normal', 'color'] as const) {
    const a = lining.getAttribute(name);
    for (let i = 0; i < a.count; i += 3) {
      const [x, y, z] = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  const nor = lining.getAttribute('normal');
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));

  const box = swell(plain(cover, x => (x > CUT.front - 0.045 || x < CUT.back + 0.04 ? [0.42, 0.42, 0.43] : [0.05, 0.052, 0.058])), -0.004);
  return { lining: mergeVertices(lining.translate(-cx, -cy, 0)), box: mergeVertices(box.translate(-cx, -cy, 0)) };
}

/** What is under it on every car: two banks of cylinders with their leads and pipes. */
export function banks(): THREE.BufferGeometry {
  const STEEL: P3 = [0.55, 0.55, 0.56];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: P3, tilt = 0): THREE.BufferGeometry =>
    plain(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), () => c);
  const pipe = (points: P3[], r: number, c: P3): THREE.BufferGeometry =>
    plain(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 12, r, 6), () => c);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [1, -1]) {
    // The cam cover, its bolts, and a lead to each plug under it.
    parts.push(box(0.5, 0.075, 0.1, -1.13, 0.61, 0.185 * s, [0.55, 0.05, 0.035], 0.5 * s), box(0.4, 0.012, 0.035, -1.13, 0.655, 0.2 * s, STEEL, 0.5 * s));
    for (let k = 0; k < 5; k++) {
      const x = -0.93 - k * 0.1;
      parts.push(pipe([[x, 0.64, 0.23 * s], [x + 0.01, 0.71, 0.225 * s], [x + 0.03, 0.75, 0.17 * s], [-0.95 - k * 0.07, 0.785, 0.135 * s]], 0.009, [0.75, 0.36, 0.03]));
      parts.push(plain(new THREE.CylinderGeometry(0.016, 0.016, 0.03, 8).rotateX(0.5 * s).translate(x, 0.655, 0.225 * s), () => STEEL));
    }
    // The water pipe along it, back to the radiators.
    parts.push(pipe([[-0.86, 0.68, 0.15 * s], [-1.05, 0.79, 0.14 * s], [-1.25, 0.76, 0.115 * s], [-1.44, 0.65, 0.09 * s]], 0.017, STEEL));
  }
  const engine = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  return mergeVertices(engine.translate(-COVER[0], -COVER[1], 0));
}
