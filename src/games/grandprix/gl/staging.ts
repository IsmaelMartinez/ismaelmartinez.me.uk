/**
 * What the podium is built of and what each circuit has made of it: the steps with their stairs, the two halves of the wall behind them, the poles, and a
 * dressing of its own for every place. One shape with its colours in it, one sheet of words, and no more draws than that.
 */
import * as THREE from 'three';
import type { CircuitId } from '../circuits';
import { DEEP, STAIRS, STEPS } from '../ceremony';
import { lot } from '../claps';
import { POLES } from './feastfilms';

/** What stands about: flowers in boxes, a striped awning over the back, a steel arch with pennants, clipped trees in tubs, a balustrade, straw bales, lanterns on a string. */
type Prop = 'flowers' | 'awning' | 'arch' | 'tubs' | 'balustrade' | 'bales' | 'lanterns';
interface Dressing {
  /** The wall and the words on it, the steps' sides, the carpet, and the second colour of whatever is striped. */
  wall: string; ink: string; side: string; carpet: string; stripe: string;
  props: readonly Prop[];
  /** Which way along the road it faces, where the sun is not to decide that. */
  way?: 1 | -1;
}
export const DRESSINGS: Record<CircuitId, Dressing> = {
  kyalami: { wall: '#b5632c', ink: '#f4ead2', side: '#d9c9a5', carpet: '#7c1f16', stripe: '#e8b43a', props: ['tubs', 'bales'] },
  mexico: { wall: '#17705a', ink: '#f7ead0', side: '#d8c8a8', carpet: '#9d2417', stripe: '#d63a6a', props: ['flowers', 'lanterns'] },
  interlagos: { wall: '#1c6b3c', ink: '#f3df6a', side: '#cfccc2', carpet: '#20438a', stripe: '#f0c92c', props: ['arch'] },
  montmelo: { wall: '#a8231f', ink: '#f6d35a', side: '#d6cbb2', carpet: '#8d1711', stripe: '#f0c530', props: ['awning', 'tubs'] },
  imola: { wall: '#27476f', ink: '#eee9da', side: '#cbc6b8', carpet: '#a3150f', stripe: '#3f8a4c', props: ['flowers', 'arch'] },
  monaco: { wall: '#e9e3d2', ink: '#a8202b', side: '#ddd6c4', carpet: '#a3151a', stripe: '#a8202b', props: ['awning', 'balustrade', 'flowers'] },
  montreal: { wall: '#22418a', ink: '#eceae2', side: '#c9cac8', carpet: '#8d1820', stripe: '#c22a30', props: ['arch', 'tubs'] },
  magnycours: { wall: '#28508f', ink: '#efece2', side: '#cfccc2', carpet: '#22407c', stripe: '#c22b33', props: ['awning'] },
  silverstone: { wall: '#174a34', ink: '#efe6c8', side: '#d0ccbc', carpet: '#1c3f2d', stripe: '#d9c178', props: ['balustrade', 'tubs'] },
  hockenheim: { wall: '#3a3d43', ink: '#ece9e0', side: '#b9bbbb', carpet: '#a5181a', stripe: '#e0a820', props: ['arch'] },
  hungaroring: { wall: '#7e2430', ink: '#f0ead8', side: '#d5cfbf', carpet: '#1f5a38', stripe: '#2f7a4c', props: ['flowers', 'bales'] },
  spa: { wall: '#223a34', ink: '#f1d267', side: '#bfbdb2', carpet: '#8c1a16', stripe: '#c9a227', props: ['bales', 'arch'] },
  monza: { wall: '#8f1a18', ink: '#f2ecdc', side: '#d5cdb9', carpet: '#8b1613', stripe: '#1f6b3b', props: ['balustrade', 'tubs'] },
  estoril: { wall: '#1f5d7f', ink: '#f3e9cf', side: '#ded6c2', carpet: '#9a2016', stripe: '#d9b24a', props: ['tubs', 'awning'] },
  suzuka: { wall: '#e4e0d6', ink: '#a81c24', side: '#c8c6c0', carpet: '#a3171b', stripe: '#a81c24', props: ['arch', 'lanterns', 'flowers'] },
  adelaide: { wall: '#c46a24', ink: '#f5ecd6', side: '#d9ccb0', carpet: '#1f4a63', stripe: '#1f5d63', props: ['lanterns', 'tubs'] }
};

/** The two halves of the wall, between which the winner comes up. */
export const WALL = { from: 1.02, to: 4.35, top: 2.42, z: -DEEP / 2 - 0.42 } as const;

/** `lite` leaves the small things out that a phone would not show. */
export function buildStage(d: Dressing, lite: boolean, low: (x: number, z: number) => number): { solid: THREE.BufferGeometry; walls: THREE.BufferGeometry } {
  const [place, ink] = [[] as number[], [] as number[]];
  const at = new THREE.Vector3();
  const put = (g: THREE.BufferGeometry, colour: string, dim = 1): void => {
    const c = new THREE.Color(colour).multiplyScalar(dim);
    const flat = g.index ? g.toNonIndexed() : g;
    const p = flat.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      at.fromBufferAttribute(p, k);
      place.push(at.x, at.y, at.z);
      ink.push(c.r, c.g, c.b);
    }
    flat.dispose();
    g.dispose();
  };
  const box = (w: number, h: number, deep: number, x: number, y: number, z: number, colour: string, dim = 1, turn = 0): void => put(new THREE.BoxGeometry(w, h, deep).rotateZ(turn).translate(x, y, z), colour, dim);
  const rod = (a: THREE.Vector3, b: THREE.Vector3, wide: number, colour: string, dim = 1): void => {
    const g = new THREE.CylinderGeometry(wide, wide, a.distanceTo(b), lite ? 5 : 8, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    put(g, colour, dim);
  };
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const base = 0.7;
  const steel = '#9a9ea3';
  // ---- the steps, with a nosing round each tread, and the carpet
  for (const s of STEPS) {
    box(s.w - 0.02, s.h + base, DEEP, s.x, (s.h - base) / 2, 0, d.side);
    box(s.w - 0.02, 0.03, DEEP + 0.03, s.x, s.h + 0.012, 0, d.carpet);
    box(s.w + 0.02, 0.05, 0.03, s.x, s.h - 0.025, DEEP / 2 + 0.016, d.stripe);
  }
  STAIRS.forEach(({ risers, tread }, n) => {
    const h = STEPS[n].h;
    for (let k = 1; k < risers; k++) {
      const top = (h * (risers - k)) / risers;
      const off = (k - 0.5) * tread;
      const [w, deep, x, z] = n === 0 ? [1.5, tread, 0, -DEEP / 2 - off] : [tread, 1.15, (n === 1 ? -1 : 1) * (2.95 + off), 0];
      box(w, top + base, deep, x, (top - base) / 2, z, d.side, 0.93);
      box(n ? w + 0.02 : w - 0.3, 0.025, n ? deep - 0.25 : deep + 0.02, x, top + 0.012, z, d.carpet);
    }
    if (!n) return;
    // A rail for those two, behind them.
    const side = n === 1 ? -1 : 1;
    const [x0, x1] = [side * 2.98, side * (2.95 + risers * tread)];
    rod(V(x0, h, -0.6), V(x0, h + 0.92, -0.6), 0.02, steel);
    rod(V(x1, 0.1, -0.6), V(x1, 0.95, -0.6), 0.02, steel);
    rod(V(x0, h + 0.92, -0.6), V(x1, 0.95, -0.6), 0.022, steel);
  });
  // ---- what holds the wall up, and the poles for the flags
  for (const side of [-1, 1]) for (const q of [WALL.from, WALL.to]) box(0.09, WALL.top + 0.08, 0.09, side * q, WALL.top / 2, WALL.z - 0.06, '#24262b');
  for (const side of [-1, 1]) {
    box(WALL.to - WALL.from + 0.12, 0.07, 0.1, (side * (WALL.from + WALL.to)) / 2, WALL.top + 0.035, WALL.z - 0.044, d.stripe);
    box(WALL.to - WALL.from, WALL.top - 0.7, 0.05, (side * (WALL.from + WALL.to)) / 2, 0.7 + (WALL.top - 0.7) / 2, WALL.z - 0.03, '#24262b');
  }
  for (const p of POLES) {
    rod(V(p.x, 0, -2.75), V(p.x, p.top + 0.12, -2.75), 0.028, '#d6d6d2');
    put(new THREE.SphereGeometry(0.06, 8, 6).translate(p.x, p.top + 0.16, -2.75), '#c99a2c');
  }
  // ---- and what this place has made of it
  const bush = (x: number, y: number, z: number, r: number, colour: string, seed: number): void => {
    // Dark inside, and leaves all over it, every one in its own light.
    put(new THREE.IcosahedronGeometry(r * 0.84, 1).translate(x, y, z), colour, 0.42);
    const n = lite ? 130 : 300;
    for (let k = 0; k < n; k++) {
      const [up, round] = [1 - (2 * (k + 0.5)) / n, k * 2.39996];
      const [out, q, wide] = [Math.sqrt(1 - up * up), r * (0.84 + 0.2 * lot(k, seed)), (lite ? 0.085 : 0.058) * (0.75 + 0.5 * lot(seed, k))];
      put(new THREE.TetrahedronGeometry(wide).scale(1, 0.45, 1).rotateZ(lot(k, 3) * 2 - 1).rotateY(k).translate(x + q * out * Math.cos(round), y + q * up, z + q * out * Math.sin(round)), colour, 0.75 + 0.75 * lot(k, seed + 7) + 0.25 * up);
    }
  };
  const props: Record<Prop, () => void> = {
    flowers() {
      // In boxes along the front of the two lower steps, and at the feet of the wall.
      for (const side of [-1, 1]) for (const [x, y, z, w] of [[1.95, 0, DEEP / 2 + 0.14, 1.7], [3.9, 0, WALL.z + 0.32, 0.9]]) {
        const from = low(side * x, z);
        box(w, 0.26, 0.2, side * x, y + from + 0.13, z, '#4a3324');
        for (let k = 0; k < w * (lite ? 11 : 22); k++) {
          const [a, b, c] = [lot(k, x), lot(k, side + 5), lot(k, 9)];
          put(new THREE.TetrahedronGeometry(0.05 + 0.03 * c).rotateY(k).translate(side * x + (a - 0.5) * w, from + 0.28 + 0.1 * b, z + (c - 0.5) * 0.18), k % 3 ? '#38702c' : k % 2 ? d.stripe : '#efe9dc');
        }
      }
    },
    awning() {
      // One over the stairs on either side, for the flags want the sky between them.
      const n = lite ? 4 : 6;
      const [from, to] = [2.95, 5.35];
      const w = (to - from) / n;
      for (const side of [-1, 1]) {
        for (let k = 0; k < n; k++) {
          const x = side * (from + (k + 0.5) * w);
          const colour = k % 2 ? '#efebe0' : d.stripe;
          put(new THREE.BoxGeometry(w, 0.02, 1.9).rotateX(0.3).translate(x, 3.5, -1.95), colour);
          box(w, 0.18, 0.02, x, 3.13, -1.04, colour);
        }
        for (const x of [from + 0.05, to - 0.05]) {
          rod(V(side * x, 0, -1.1), V(side * x, 3.22, -1.1), 0.03, steel);
          rod(V(side * x, 0, -2.8), V(side * x, 3.76, -2.8), 0.03, steel);
        }
      }
    },
    arch() {
      const y = 4.12;
      for (const side of [-1, 1]) for (const q of [-0.16, 0.16]) for (const z of [-1.9, -1.58]) rod(V(side * 5.05 + q, 0, z), V(side * 5.05 + q, y + 0.36, z), 0.026, steel, 0.8);
      for (const z of [-1.9, -1.58]) for (const h of [y, y + 0.36]) rod(V(-5.2, h, z), V(5.2, h, z), 0.026, steel, 0.8);
      for (let k = 0; k < (lite ? 12 : 26); k++) {
        const step = 10.4 / (lite ? 12 : 26);
        const x = -5.2 + k * step;
        rod(V(x, k % 2 ? y : y + 0.36, -1.58), V(x + step, k % 2 ? y + 0.36 : y, -1.58), 0.016, steel, 0.7);
      }
      pennants(y - 0.04, -1.56);
    },
    tubs() {
      for (const side of [-1, 1]) for (const x of [4.75, 5.55]) {
        const y = low(side * x, -0.9);
        put(new THREE.CylinderGeometry(0.24, 0.19, 0.42, lite ? 8 : 14).translate(side * x, y + 0.21, -0.9), d.stripe);
        rod(V(side * x, y + 0.4, -0.9), V(side * x, y + 0.95, -0.9), 0.03, '#4c3826');
        bush(side * x, y + 1.25, -0.9, 0.36, '#2f5a26', x);
      }
    },
    balustrade() {
      // Stone, along the back edge either side of the wall and before it.
      for (const side of [-1, 1]) {
        const [a, b] = [4.55, 7.2];
        const y = low(side * 5.9, -1.1);
        box(b - a, 0.12, 0.26, (side * (a + b)) / 2, y + 0.92, -1.1, d.side, 1.02);
        box(b - a, 0.16, 0.26, (side * (a + b)) / 2, y + 0.08, -1.1, d.side, 0.95);
        for (const x of [a, b]) box(0.3, 1.1, 0.3, side * x, y + 0.55, -1.1, d.side);
        const n = lite ? 7 : 12;
        for (let k = 0; k < n; k++) put(new THREE.LatheGeometry([[0.05, 0.16], [0.085, 0.32], [0.045, 0.6], [0.07, 0.86]].map(([r, h]) => new THREE.Vector2(r, h)), lite ? 5 : 8).translate(side * (a + 0.3 + ((b - a - 0.6) * (k + 0.5)) / n), y, -1.1), d.side, 0.97);
      }
    },
    bales() {
      // Straw, each with its two strings.
      for (const side of [-1, 1]) for (const [k, [x, h, z]] of ([[5, 0, -0.7], [6, 0, -0.75], [5.5, 1, -0.72], [6.9, 0, -0.5]] as const).entries()) {
        const y = low(side * x, z) + 0.22 + h * 0.43;
        box(0.94, 0.42, 0.46, side * x, y, z, k % 2 ? '#97803f' : '#a68d48');
        for (const q of [-0.24, 0.24]) box(0.025, 0.43, 0.47, side * x + q, y, z, '#4a3f2b');
      }
    },
    lanterns() {
      // On a string from one side to the other, over the heads of those at the back.
      const n = lite ? 9 : 15;
      const y = (x: number): number => 4.45 + 0.022 * x * x;
      for (const side of [-1, 1]) rod(V(side * 5.6, 0, -1.7), V(side * 5.6, 5.3, -1.7), 0.03, steel);
      for (let k = 0; k <= n; k++) {
        const x = -5.6 + (11.2 * k) / n;
        if (k < n) rod(V(x, y(x), -1.7), V(x + 11.2 / n, y(x + 11.2 / n), -1.7), 0.014, '#4a463f');
        if (k && k < n) put(new THREE.SphereGeometry(0.14, lite ? 9 : 12, lite ? 7 : 9).scale(1, 1.15, 1).translate(x, y(x) - 0.2, -1.7), k % 2 ? d.stripe : '#efe3c4');
      }
    }
  };
  const pennants = (y: number, z: number): void => {
    const n = lite ? 14 : 26;
    for (let k = 0; k < n; k++) {
      const x = -4.9 + (9.8 * (k + 0.5)) / n;
      const g = new THREE.BufferGeometry();
      const w = 3.4 / n;
      g.setAttribute('position', new THREE.Float32BufferAttribute([x - w, y, z, x, y - 0.3, z + 0.03, x + w, y, z, x - w, y, z - 0.004, x + w, y, z - 0.004, x, y - 0.3, z + 0.026], 3));
      put(g, [d.stripe, '#efebe0', d.wall][k % 3]);
    }
  };
  for (const p of d.props) props[p]();
  const solid = new THREE.BufferGeometry();
  solid.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  solid.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3));
  solid.computeVertexNormals();
  // The printed side of either half, from below the feet of whoever stands before it up to his chest: the left half and then the right one of the sheet.
  const walls = new THREE.BufferGeometry();
  const [q, uv] = [[] as number[], [] as number[]];
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-WALL.to, -WALL.from] : [WALL.from, WALL.to];
    const [u0, u1] = side < 0 ? [0, 0.5] : [0.5, 1];
    for (const [x, y, u, v] of [[a, 0.7, u0, 0], [b, 0.7, u1, 0], [b, WALL.top, u1, 1], [a, 0.7, u0, 0], [b, WALL.top, u1, 1], [a, WALL.top, u0, 1]]) {
      q.push(x, y, WALL.z + 0.002);
      uv.push(u, v);
    }
  }
  walls.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  walls.computeVertexNormals();
  return { solid, walls };
}
