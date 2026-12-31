/** What comes off the engine, cut out of the car's own body, and what is seen where it was. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COVER, type P3 } from '../change';
import { laidOut } from './bodies';

/** Where the body is cut: along the car, and how high. */
const CUT = { back: -1.49, front: -0.85, low: 0.6 };

/**
 * The part of a shape that is on the kept side of every plane: `n` · p > `d`. Most triangles are wholly on one side, and go or stay as they are; only
 * those that a plane goes through are cut, and whatever their corners have, a new one on the cut has in between.
 */
export function cut(g: THREE.BufferGeometry, planes: readonly (readonly [P3, number])[]): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const n = at.count;
  const beyond = (i: number, k: number): number => at.getX(i) * planes[k][0][0] + at.getY(i) * planes[k][0][1] + at.getZ(i) * planes[k][0][2] - planes[k][1];
  /** Which of the planes each corner is on the wrong side of, a bit for each. */
  const wrong = new Uint8Array(n);
  for (let k = 0; k < planes.length; k++) for (let i = 0; i < n; i++) if (beyond(i, k) < 0) wrong[i] |= 1 << k;
  /** The new number of each old corner that is still there, and which old one each new one was. */
  const to = new Int32Array(n).fill(-1);
  const kept: number[] = [];
  const index: number[] = [];
  /** Those on a cut: the three corners each lies between, and how much of each it has. */
  const between: number[][] = [];
  const corner = (i: number): number => (to[i] < 0 ? (to[i] = kept.push(i) - 1) : to[i]);
  const list = g.index?.array;
  const count = list?.length ?? n;
  for (let t = 0; t < count; t += 3) {
    const three = [list ? list[t] : t, list ? list[t + 1] : t + 1, list ? list[t + 2] : t + 2];
    const [a, b, c] = [wrong[three[0]], wrong[three[1]], wrong[three[2]]];
    if (a & b & c) continue;
    if (!(a | b | c)) {
      index.push(corner(three[0]), corner(three[1]), corner(three[2]));
      continue;
    }
    let poly = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let k = 0; k < planes.length && poly.length; k++) {
      const [x, y, z] = three.map(i => beyond(i, k));
      const side = poly.map(p => p[0] * x + p[1] * y + p[2] * z);
      poly = poly.flatMap((p, q) => {
        const m = (q + 1) % poly.length;
        const part = side[q] / (side[q] - side[m]);
        return [...(side[q] >= 0 ? [p] : []), ...(side[q] * side[m] < 0 ? [p.map((v, w) => v + (poly[m][w] - v) * part)] : [])];
      });
    }
    if (poly.length < 3) continue;
    // The new ones are numbered from the far end until it is known how many of the old ones there are.
    const numbers = poly.map(p => (p.includes(1) ? corner(three[p.indexOf(1)]) : -between.push([...three, ...p])));
    for (let k = 2; k < poly.length; k++) index.push(numbers[0], numbers[k - 1], numbers[k]);
  }
  const all = kept.length + between.length;
  const out = new THREE.BufferGeometry();
  out.setIndex(new THREE.BufferAttribute(new (all > 65535 ? Uint32Array : Uint16Array)(index.map(i => (i < 0 ? kept.length - i - 1 : i))), 1));
  // Every one of them as it was stored, or the same paint would need another shader.
  for (const [name, a] of Object.entries(g.attributes)) {
    const { array, step, from } = laidOut(a);
    const own = new (array.constructor as Float32ArrayConstructor)(all * a.itemSize);
    const whole = !(array instanceof Float32Array);
    for (let q = 0; q < a.itemSize; q++) {
      for (let i = 0; i < kept.length; i++) own[i * a.itemSize + q] = array[kept[i] * step + from + q];
      between.forEach(([i, j, k, u, v, w], m) => {
        const is = array[i * step + from + q] * u + array[j * step + from + q] * v + array[k * step + from + q] * w;
        own[(kept.length + m) * a.itemSize + q] = whole ? Math.round(is) : is;
      });
    }
    out.setAttribute(name, new THREE.BufferAttribute(own, a.itemSize, a.normalized));
  }
  return out;
}

/** The cover as it lies on the engine, a hair proud of the body it was cut from. */
export const coverOff = (body: THREE.BufferGeometry): THREE.BufferGeometry => swell(cut(body, [[[1, 0, 0], CUT.back], [[-1, 0, 0], -CUT.front], [[0, 1, 0], CUT.low]]), 0.008);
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
