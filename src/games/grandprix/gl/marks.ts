/**
 * What cars have left on the road and beside it, laid down once at load: the black lines of those who locked a wheel, the
 * ruts of those who went on into the gravel, old oil and cement dust, patches and covers let into a town's streets. One
 * shape to a stretch, which darkens or lightens whatever it lies on, light and shadow and all.
 */
import * as THREE from 'three';
import { clamp, seededRng } from '../../engine/math';
import { DS, groundY, wrap, type Track } from '../track';
import { stopsOf, type Trackside } from '../trackside';
import { sent } from './slim';

/** What a mark is: rubber in threads, a soft blot, a square piece with an edge, or a rut. */
const KIND = { rubber: 0, blot: 1, piece: 2, rut: 3 } as const;
type Kind = keyof typeof KIND;
/** Metres from which nothing of it is left, and is not drawn. */
export const GONE = 150;
/** How a car leaves the road: straight on at first, as far as the road's own bend goes, and more and more across it. */
const BEND = 1.6;

interface Lot { pos: number[]; at: number[]; index: number[] }

/** Every stretch's shape, by where it begins. */
export function wearOf(t: Track, local: Trackside, long: number, lite: boolean): Map<number, THREE.BufferGeometry> {
  const lots = new Map<number, Lot>();
  const rng = seededRng((t.def.name.length * 7919 + t.def.name.charCodeAt(1) * 104729) >>> 0);
  const { n, half } = t;
  /**
   * A band along the road from sample `from`, `half` metres wide each way about `d(q)`, as strong as `much(q)`: less than
   * nought is darker. Each row lies on a row of the road's own corners, or it would sink into a bend between them.
   */
  const band = (kind: Kind, from: number, to: number, wide: number, d: (i: number) => number, much: (f: number) => number, step = 1): void => {
    const last = Math.ceil((to - from) / step);
    let lot: Lot | null = null;
    let key = -1;
    for (let q = 0; q <= last; q++) {
      const i = Math.min(to, from + q * step);
      const whole = Math.floor(i);
      const j = wrap(whole, n);
      const f = i - whole;
      const stretch = Math.floor(j / long);
      const row = (): void => {
        const { pos, at } = lot!;
        for (const e of [-1, 1]) {
          const c = d(i) + e * wide;
          const [k, s] = [wrap(j + 1, n), (j + f) * DS];
          const y = Math.abs(c) < half ? (t.y[j] - c * t.bank[j]) * (1 - f) + (t.y[k] - c * t.bank[k]) * f + 0.006 : groundY(t, s, c) + 0.012;
          pos.push((t.x[j] - t.tz[j] * c) * (1 - f) + (t.x[k] - t.tz[k] * c) * f, y, (t.z[j] + t.tx[j] * c) * (1 - f) + (t.z[k] + t.tx[k] * c) * f);
          at.push(e * wide * 100, much(q / last) * 1000, KIND[kind], wide * 100);
        }
      };
      if (stretch !== key || !lot) {
        // The one before is carried on as far as this row, so that there is no gap between the two.
        if (lot && q) join(lot, row);
        key = stretch;
        lot = lots.get(key) ?? { pos: [], at: [], index: [] };
        lots.set(key, lot);
        row();
      } else join(lot, row);
    }
  };
  const join = (lot: Lot, row: () => void): void => {
    const a = lot.pos.length / 3 - 2;
    row();
    lot.index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  };
  const line = (i: number): number => {
    const j = wrap(Math.floor(i), n);
    const f = i - Math.floor(i);
    return t.line[j] * (1 - f) + t.line[wrap(j + 1, n)] * f;
  };
  const step = lite ? 3 : 1;

  const stops = stopsOf(t);
  stops.forEach(({ at, corner }, k) => {
    const c = t.corners[corner];
    const outer = -c.dir;
    const room = wrap(c.from - at, n);
    const trap = outer < 0 ? t.trapL : t.trapR;
    const wall = outer < 0 ? t.wallL : t.wallR;
    const many = Math.round((k < 8 ? 7 : 4) * (lite ? 0.45 : 1));
    // The first goes on into the gravel, where there is any; in a big trap two more do.
    const beds = trap[wrap(c.from + 8, n)] ? Math.min(many, 3) : 0;
    for (let q = 0; q < many; q++) {
      const off = q < beds;
      // Both wheels of an axle, which neither bite nor let go together.
      const first = at + room * (0.1 + 0.6 * rng()) - 3;
      const length = 9 + rng() * (off ? 14 : 24);
      const aside = (rng() - 0.5) * 3.6;
      const slew = (rng() - 0.5) * 0.6;
      const dark = -(0.16 + 0.24 * rng());
      if (off) {
        // Straight on where the road turns: across the edge of it, over the grass and into the stones, until those stop the car.
        const from = c.from - 6 + q * 5 + rng() * 5;
        const start = clamp(line(from) + outer * rng() * 1.2, 0.8 - half, half - 0.8);
        const reach = Math.min(...[0, 8, 16, 24, 32].map(e => wall[wrap(Math.floor(from) + e, n)])) - half - 3.5;
        if (reach < 4) continue;
        const goes = 20 + rng() * 12;
        const path = (i: number): number => start + outer * (half + reach - outer * start) * clamp((i - from) / goes, 0, 1) ** BEND;
        const edge = from + goes * ((half + 0.2 - outer * start) / (half + reach - outer * start)) ** (1 / BEND);
        for (const e of [-0.85, 0.85]) {
          band('rubber', from - 5, edge, 0.11, i => (i < from ? start : path(i)) + e, f => dark * Math.min(1, f * 5), Math.min(2, step));
          band('rut', edge, from + goes, 0.15, i => path(i) + e, f => -0.42 * Math.min(1, (1 - f) * 6), Math.min(2, step));
        }
        continue;
      }
      for (const e of [-0.85, 0.85]) {
        const [a, b] = [first + rng() * 3, first + length - rng() * 5];
        if (rng() < 0.3) continue;
        band('rubber', a, b, 0.075 + 0.05 * rng(), i => line(i) + aside + e + slew * ((i - first) / length) ** 2 * 3, f => dark * Math.min(1, f * 6, (1 - f) * 4), step);
      }
    }
  });

  // Oil somebody dropped, dragged out along the line by everyone after, and the dust that was put on it.
  for (let q = 0; q < (lite ? 5 : 12); q++) {
    const i = rng() * n;
    const d = line(i) + (rng() - 0.5) * 2;
    const long = 2 + rng() * 5;
    band('blot', i, i + long, 0.3 + 0.5 * rng(), () => d, f => -0.34 * Math.sin(Math.PI * f) ** 0.6, 1);
    if (q % 3 === 0) band('blot', i - 3, i + long + 14, 0.9 + 0.5 * rng(), () => d, f => 0.30 * Math.min(1, f * 8) * (1 - f), step);
  }
  // Covers and the squares round them, and what was dug up between them: a town has its pipes under the road.
  // A phone does without: they are a stretch's worth of drawing each time for a thing the size of a table.
  if (lite) { /* Nothing. */ } else if (t.def.street) for (let i = 20 + rng() * 20; i < n; i += 18 + rng() * 26) {
    const d = (rng() - 0.5) * half * 1.5;
    const s = 0.45 + 0.35 * rng();
    band('piece', i, i + s, s, () => d, () => -0.26, s);
    band('piece', i + s * 0.28, i + s * 0.72, s * 0.45, () => d, () => -0.32, s * 0.44);
  } else for (let i = rng() * 90; i < n; i += 60 + (1.3 - local.age) * 160 * rng()) {
    // Out in the country now and then a square was cut out and filled, by the edge where lorries had broken it.
    const d = (rng() < 0.5 ? -1 : 1) * (half - 1.1 - rng());
    band('piece', i, i + 1.5 + 5 * rng() * local.age, 0.5 + 0.4 * rng(), () => d, () => -0.13, 1);
  }

  const out = new Map<number, THREE.BufferGeometry>();
  for (const [k, { pos, at, index }] of lots) {
    if (!index.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMark', new THREE.BufferAttribute(new Int16Array(at), 4));
    g.setIndex(index);
    out.set(k * long, sent(g));
  }
  return out;
}

/** Twice what is there times what this says, so that a half of it is nothing at all. */
export function createWear(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'wear', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, forceSinglePass: true, side: THREE.DoubleSide, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */ `
      attribute vec4 aMark; varying vec3 vMark; varying float vWide; varying float vAway;
      void main() {
        vec4 seen = modelViewMatrix * vec4(position, 1.0);
        vMark = vec3(aMark.x * 0.01, aMark.y * 0.001, aMark.z); vWide = aMark.w * 0.01; vAway = -seen.z;
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vMark; varying float vWide; varying float vAway;
      void main() {
        float px = fwidth(vMark.x) * 0.5 + 0.002, x = vMark.x / vWide;
        // Never thinner than a dot, only fainter.
        float rim = clamp((vWide - abs(vMark.x)) / px, 0.0, 1.0) * min(1.0, vWide / px);
        float soft = 1.0 - x * x, fine = 1.0 - smoothstep(0.012, 0.05, px);
        float threads = 1.0 - 0.45 * fine * (0.5 + 0.5 * sin(x * 13.0 + 2.0 * sin(x * 5.0)));
        float shape = vMark.z < 0.5 ? rim * threads : vMark.z < 1.5 ? soft * soft : vMark.z < 2.5 ? rim : rim * mix(1.0, 1.35 - 1.1 * abs(x) , fine);
        float much = vMark.y * shape * (1.0 - smoothstep(0.45, 0.9, vAway / ${GONE.toFixed(1)}));
        gl_FragColor = vec4(vec3(0.5 + 0.5 * much), 1.0);
      }`
  });
}
