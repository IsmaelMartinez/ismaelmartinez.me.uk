/**
 * How the people in the stands got there: their cars, in rows on whatever yard or field lies flat behind the barriers, and
 * where a race is a week under canvas, their tents and caravans. A handful of instanced draws for the whole circuit.
 */
import * as THREE from 'three';
import type { CircuitId } from '../circuits';
import { noise2 } from '../track';
import type { Site } from './around';
import { Soup, type V3 } from './build';
import { COVER } from './land';
import { drained } from './slim';

/** Where they camp. */
const CAMPS: readonly CircuitId[] = ['silverstone', 'spa', 'hockenheim', 'hungaroring', 'magnycours', 'monza'];
/** What people drove in 1992, white, silver and red before anything else. */
const PAINTS: V3[] = [[0.72, 0.72, 0.7], [0.72, 0.72, 0.7], [0.42, 0.43, 0.45], [0.42, 0.43, 0.45], [0.42, 0.035, 0.03], [0.42, 0.035, 0.03], [0.035, 0.07, 0.2], [0.12, 0.2, 0.32], [0.04, 0.12, 0.08], [0.45, 0.38, 0.26], [0.03, 0.03, 0.035], [0.3, 0.32, 0.3], [0.5, 0.36, 0.05]];
const CANVAS: V3[] = [[0.1, 0.2, 0.42], [0.5, 0.2, 0.04], [0.09, 0.22, 0.12], [0.55, 0.5, 0.36], [0.45, 0.06, 0.05], [0.2, 0.32, 0.42]];
const LINEN: V3 = [0.78, 0.76, 0.7];

/** A row either side of a drive, and how far apart the cars stand in it, m. */
const SPACE = 2.75;
const ACROSS = 5.6;
/** Blocks of cars to a circuit, and cars to a row. */
const [BLOCKS, BLOCKS_LITE] = [26, 6];
const ROW = 9;
const TRIES = 320;
/** Nothing is parked nearer to the road than this. */
const NEAR = 38;

export interface Spot { x: number; y: number; z: number; turn: number; paint: V3; kind: 'car' | 'tent' | 'van'; long: number }

/** A saloon of the day, some fifty quads or `plain` some thirty, with its face to +x; what is painted is white here and gets its colour with its place. */
export function saloon(plain = false): THREE.BufferGeometry {
  const soup = new Soup();
  const GLASS: V3 = [0.035, 0.045, 0.055];
  const DARK: V3 = [0.03, 0.03, 0.032];
  /** Half a section of the body at `x`: half its width and where it begins and ends. */
  const prism = (cuts: [x: number, w: number, lo: number, hi: number][], c: V3, rough: number, top = true): void => {
    for (let e = 1; e < cuts.length; e++) {
      const [[x0, w0, l0, h0], [x1, w1, l1, h1]] = [cuts[e - 1], cuts[e]];
      soup.quad([x0, l0, w0], [x1, l1, w1], [x1, h1, w1], [x0, h0, w0], c, rough);
      soup.quad([x1, l1, -w1], [x0, l0, -w0], [x0, h0, -w0], [x1, h1, -w1], c, rough);
      if (top) soup.quad([x0, h0, w0], [x1, h1, w1], [x1, h1, -w1], [x0, h0, -w0], c, rough);
    }
    const [a, b] = [cuts[0], cuts[cuts.length - 1]];
    soup.quad([a[0], a[2], -a[1]], [a[0], a[2], a[1]], [a[0], a[3], a[1]], [a[0], a[3], -a[1]], c, rough);
    soup.quad([b[0], b[2], b[1]], [b[0], b[2], -b[1]], [b[0], b[3], -b[1]], [b[0], b[3], b[1]], c, rough);
  };
  const SHELL: [number, number, number, number][] = [[-2.1, 0.78, 0.36, 0.84], [-1.5, 0.83, 0.28, 0.93], [0.75, 0.83, 0.28, 0.9], [1.7, 0.8, 0.28, 0.8], [2.12, 0.72, 0.36, 0.66]];
  prism(plain ? SHELL.filter((_, k) => k % 2 === 0) : SHELL, [1, 1, 1], 0.28);
  // The glasshouse, and over it the roof with its pillars.
  prism([[-1.55, 0.74, 0.92, 0.94], [-1, 0.64, 0.92, 1.36], [0.28, 0.64, 0.9, 1.38], [1, 0.74, 0.88, 0.9]], GLASS, 0.12);
  prism([[-1.02, 0.65, 1.35, 1.4], [0.3, 0.65, 1.36, 1.42]], [1, 1, 1], 0.28);
  if (!plain) for (const x of [-0.35]) for (const e of [-1, 1]) soup.quad([x, 0.92, 0.745 * e], [x + 0.09, 0.92, 0.745 * e], [x + 0.09, 1.38, 0.66 * e], [x, 1.38, 0.66 * e], [1, 1, 1], 0.4);
  for (const x of [-1.32, 1.3]) for (const e of [-1, 1]) {
    const at = (k: number): V3 => [x + Math.cos((k * Math.PI) / 4 + 0.39) * 0.31, 0.3 + Math.sin((k * Math.PI) / 4 + 0.39) * 0.31, 0.845 * e];
    if (plain) {
      soup.quad(at(0), at(2), at(4), at(6), DARK, 0.9);
      continue;
    }
    soup.quad(at(0), at(1), at(2), at(3), DARK, 0.9);
    soup.quad(at(0), at(3), at(4), at(7), DARK, 0.9);
    soup.quad(at(4), at(5), at(6), at(7), DARK, 0.9);
  }
  // Lamps, plates and bumpers.
  if (!plain) for (const e of [-1, 1]) {
    soup.quad([2.13, 0.52, 0.66 * e], [2.13, 0.52, 0.34 * e], [2.13, 0.64, 0.34 * e], [2.13, 0.64, 0.66 * e], [0.9, 0.9, 0.86], 0.15);
    soup.quad([-2.11, 0.56, 0.7 * e], [-2.11, 0.56, 0.4 * e], [-2.11, 0.72, 0.4 * e], [-2.11, 0.72, 0.7 * e], [0.5, 0.03, 0.02], 0.25);
  }
  if (!plain) for (const [x, w] of [[2.17, 0.74], [-2.16, 0.8]]) soup.box(x, 0.32, 0, 0, 0.12, 0.17, w * 2, DARK, 0.7);
  // The dark under it, which is what sets it on the ground.
  soup.quad([-2.1, 0.04, -0.86], [-2.1, 0.04, 0.86], [2.1, 0.04, 0.86], [2.1, 0.04, -0.86], [0.012, 0.012, 0.012], 1, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  return soup.geometry();
}

/** A ridge tent with its door to +x, a little under two metres high. */
export function tent(): THREE.BufferGeometry {
  const soup = new Soup();
  const [l, w, h]: V3 = [1.7, 1.25, 1.55];
  for (const e of [-1, 1]) {
    soup.quad([-l * e, 0, w * e], [l * e, 0, w * e], [l * e * 0.92, h, 0], [-l * e * 0.92, h, 0], [1, 1, 1], 0.95);
    soup.quad([l * e, 0, w * e], [l * e, 0, -w * e], [l * e * 0.92, h, 0], [l * e * 0.92, h, 0], [0.86, 0.86, 0.86], 0.95);
  }
  soup.quad([l + 0.02, 0, 0.42], [l + 0.02, 0, -0.42], [l * 0.94, h * 0.85, 0], [l * 0.94, h * 0.85, 0], [0.05, 0.05, 0.05], 1);
  return soup.geometry();
}

/** A small caravan. */
export function caravan(): THREE.BufferGeometry {
  const soup = new Soup();
  soup.box(0, 0.5, 0, 0, 4.4, 1.85, 2.1, [1, 1, 1], 0.4);
  soup.box(0, 0.86, 0, 0, 4.42, 0.12, 2.12, [0.35, 0.16, 0.06], 0.5);
  soup.box(0, 0.2, 0, 0, 0.7, 0.5, 2, [0.03, 0.03, 0.03], 0.9);
  for (const e of [-1, 1]) for (const [x, l] of [[-1.2, 1], [0.9, 1.4]]) soup.quad([(x - l / 2) * e, 1.25, 1.07 * e], [(x + l / 2) * e, 1.25, 1.07 * e], [(x + l / 2) * e, 1.9, 1.07 * e], [(x - l / 2) * e, 1.9, 1.07 * e], [0.05, 0.06, 0.07], 0.2);
  soup.quad([2.22, 1.2, 0.8], [2.22, 1.2, -0.8], [2.22, 1.9, -0.8], [2.22, 1.9, 0.8], [0.05, 0.06, 0.07], 0.2);
  return soup.geometry();
}

/** Where everybody has left what they came in. `room` says whether a place is off everything that is built. */
export function parkings(s: Site, room: (x: number, z: number) => boolean): Spot[] {
  const { t, land } = s;
  if (t.def.street === 'riviera') return [];
  const camp = CAMPS.includes(t.id);
  const spots: Spot[] = [];
  const blocks: number[][] = [];
  const half = [(ROW * SPACE) / 2, ACROSS * 1.5];
  const most = s.lite ? BLOCKS_LITE : BLOCKS;
  // Each a golden share of the lap on from the last, so that however few there are they are spread over all of it.
  for (let k = 0; k < TRIES && blocks.length < most; k++) {
    const [i, turn] = [Math.floor(((k * 0.618034) % 1) * t.n), k % 5];
    const side = noise2(i * 0.31, turn * 5 + 2) < 0.5 ? -1 : 1;
    const out = (side < 0 ? t.wallL : t.wallR)[i] + NEAR + turn * 34 + noise2(i * 0.7, turn) * 30;
    const [cx, cz] = [t.x[i] - t.tz[i] * side * out, t.z[i] + t.tx[i] * side * out];
    if (blocks.some(b => Math.hypot(b[0] - cx, b[1] - cz) < 62)) continue;
    const road = t.nearest(cx, cz);
    if (road.i >= 0 && road.dist < NEAR) continue;
    const a = Math.atan2(t.tz[i], t.tx[i]) + (noise2(i, 9) - 0.5) * 0.6;
    const at = (e: number, f: number): [number, number] => [cx + Math.cos(a) * e - Math.sin(a) * f, cz + Math.sin(a) * e + Math.cos(a) * f];
    let [fits, field] = [true, 0];
    const level = s.groundAt(cx, cz);
    for (let e = -half[0]; fits && e <= half[0]; e += half[0] / 4) for (let f = -half[1]; f <= half[1]; f += half[1] / 3) {
      const [x, z] = at(e, f);
      const kind = land.coverAt(x, z);
      if (kind === COVER.grass || kind === COVER.field) field++;
      else if (kind !== COVER.yard && kind !== COVER.paved && kind !== COVER.town) fits = false;
      if (!room(x, z) || Math.abs(s.groundAt(x, z) - level) > 1.3) fits = false;
    }
    if (!fits) continue;
    blocks.push([cx, cz]);
    // On a meadow half of the blocks are a camp, where that is the custom.
    const tents = camp && field > 20 && noise2(i * 0.9, turn + 40) > 0.45;
    for (const row of [-1, 1]) for (let k = 0; k < ROW; k++) {
      const dice = (n: number): number => Math.abs(Math.sin(i * 12.9898 + k * 78.233 + row * 41.7 + n * 37.719) * 43758.5453) % 1;
      if (dice(0) < 0.13) continue;
      const [x, z] = at((k - (ROW - 1) / 2) * SPACE + (dice(1) - 0.5) * (tents ? 1.2 : 0.35), row * (ACROSS + (dice(2) - 0.5) * (tents ? 2.5 : 0.7)));
      const nose = a + (row * Math.PI) / 2 + (dice(3) - 0.5) * (tents ? 1.4 : 0.07);
      const kind = !tents || (dice(4) < 0.3 && k % 2) ? 'car' : dice(4) > 0.86 ? 'van' : 'tent';
      const paints = kind === 'car' ? PAINTS : kind === 'van' ? [LINEN] : CANVAS;
      spots.push({ x, y: s.groundAt(x, z), z, turn: -nose, paint: paints[Math.floor(dice(5) * paints.length)], kind, long: 0.88 + dice(6) * 0.2 });
    }
    // The rows have the ground to themselves, and lie in their own shade.
    for (let e = -half[0]; e <= half[0]; e += 3) for (let f = -half[1]; f <= half[1]; f += 3) s.take(...at(e, f));
    if (!tents) for (const row of [-1, 1]) s.shade([[-half[0], -2], [half[0], -2], [half[0], 2], [-half[0], 2]].map(([e, f]) => at(e, row * ACROSS + f)), 1);
  }
  return spots;
}

/** So many metres of the country to a draw, or everything would be sent for whatever is in the picture. */
const PLOT = 900;

/** All of them, in as few draws as there are kinds and parts of the circuit with any. */
export function visitors(s: Site, spots: readonly Spot[], add: (o: THREE.Object3D) => void): void {
  const [m, q, up, v, one] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3(), new THREE.Vector3()];
  for (const [kind, shape] of [['car', saloon], ['tent', tent], ['van', caravan]] as const) {
    const plots = new Map<string, Spot[]>();
    for (const p of spots) {
      if (p.kind !== kind) continue;
      const key = s.lite || kind !== 'car' ? '' : `${Math.floor(p.x / PLOT)},${Math.floor(p.z / PLOT)}`;
      plots.set(key, [...(plots.get(key) ?? []), p]);
    }
    for (const plot of plots.values()) {
      const mesh = new THREE.InstancedMesh(shape(s.lite), s.mats.propsMany, plot.length);
      const colours = new Float32Array(plot.length * 3);
      const box = new THREE.Box3();
      plot.forEach((p, k) => {
        mesh.setMatrixAt(k, m.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.turn), one.set(p.long, 0.97 + p.long * 0.04, 1)));
        colours.set(p.paint, k * 3);
        box.expandByPoint(v);
      });
      mesh.instanceColor = new THREE.InstancedBufferAttribute(colours, 3);
      mesh.boundingSphere = mesh.geometry.boundingSphere = box.expandByScalar(3).getBoundingSphere(new THREE.Sphere());
      for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a.onUpload(() => {
        const was = a.array;
        a.array = was.slice(0, 0) as typeof was;
        drained(was);
      });
      mesh.matrixAutoUpdate = false;
      mesh.receiveShadow = true;
      add(mesh);
    }
  }
}
