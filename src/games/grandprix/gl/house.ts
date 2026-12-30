/**
 * The pit building from outside: three storeys of it with the garages underneath (`garage.ts`). It is the thing most seen
 * in the pits, so each circuit has its own: colours, a pattern along the front, one of three upper floors, and its name on
 * the end that faces the way in.
 */
import { flatUv } from './boards';
import { beside, FRONT, sweep, type Finish, type Soup, type V3 } from './build';
import { facing, kitAt, type Built } from './garage';
import { PAVED } from '../pits';
import type { CircuitId } from '../circuits';
import { DS, type Track } from '../track';

export interface House {
  /** What is painted along the front and round the back, what it is painted on, and what is lettered on it: as a sheet is painted with them. */
  band: string;
  ground: string;
  ink: string;
  /** All one, by turns every twelve metres, two thin lines, or half and half. */
  pattern: 'solid' | 'turns' | 'lines' | 'halves';
  /** The walls, a tint on the sheeting; the doors; and the edge of the roof. */
  wall: V3;
  door: V3;
  edge: V3;
  /** Glass from end to end, windows in a wall, or an open balcony with the glass set back. */
  upper: 'glass' | 'windows' | 'balcony';
}

const PALE: V3 = [0.72, 0.72, 0.7];
const house = (band: string, ground: string, ink: string, pattern: House['pattern'], upper: House['upper'], wall: V3, door: V3, edge: V3 = PALE): House => ({ band, ground, ink, pattern, upper, wall, door, edge });

export const HOUSES: Record<CircuitId, House> = {
  kyalami: house('#c8601c', '#dcc9a0', '#fbf3df', 'solid', 'balcony', [0.8, 0.68, 0.5], [0.34, 0.12, 0.04], [0.42, 0.13, 0.04]),
  mexico: house('#c4327a', '#f0ece2', '#fff6f0', 'turns', 'windows', [0.9, 0.84, 0.78], [0.04, 0.26, 0.2], [0.05, 0.3, 0.22]),
  interlagos: house('#0f7a3d', '#f2ca2a', '#fbe04a', 'halves', 'glass', [0.86, 0.82, 0.68], [0.03, 0.2, 0.09], [0.72, 0.5, 0.04]),
  montmelo: house('#b4481a', '#e5bd62', '#fdf0cf', 'solid', 'windows', [0.88, 0.7, 0.44], [0.26, 0.07, 0.03], [0.4, 0.12, 0.04]),
  imola: house('#1c3f8f', '#f1efe6', '#ffffff', 'lines', 'balcony', [0.86, 0.84, 0.76], [0.03, 0.08, 0.28]),
  monaco: house('#b81f26', '#f4efe2', '#ffffff', 'turns', 'balcony', [0.92, 0.82, 0.66], [0.05, 0.2, 0.16]),
  montreal: house('#1d63b8', '#dfe8ef', '#ffffff', 'solid', 'glass', [0.72, 0.8, 0.88], [0.03, 0.12, 0.32], [0.08, 0.2, 0.46]),
  magnycours: house('#26469c', '#e9e9e6', '#ffffff', 'halves', 'glass', [0.76, 0.78, 0.82], [0.5, 0.05, 0.05], [0.4, 0.42, 0.45]),
  silverstone: house('#14264f', '#f1f0ea', '#ffffff', 'solid', 'windows', [0.8, 0.8, 0.78], [0.02, 0.04, 0.13]),
  hockenheim: house('#23262b', '#a9adb0', '#f4c414', 'halves', 'glass', [0.6, 0.62, 0.64], [0.03, 0.03, 0.035], [0.1, 0.1, 0.11]),
  hungaroring: house('#2f7a46', '#f0eee4', '#ffffff', 'lines', 'windows', [0.88, 0.86, 0.72], [0.4, 0.04, 0.04], [0.42, 0.05, 0.05]),
  spa: house('#5b3620', '#e6d8b8', '#f7ead0', 'solid', 'balcony', [0.56, 0.4, 0.27], [0.08, 0.16, 0.08], [0.16, 0.08, 0.045]),
  monza: house('#1f5a38', '#ddd3bb', '#f6eedb', 'solid', 'windows', [0.82, 0.76, 0.62], [0.03, 0.15, 0.08], [0.6, 0.56, 0.46]),
  estoril: house('#2a6ab0', '#f5f3ec', '#ffffff', 'lines', 'windows', [0.92, 0.91, 0.88], [0.04, 0.17, 0.42], [0.05, 0.2, 0.46]),
  suzuka: house('#c5161d', '#f3f2ee', '#ffffff', 'lines', 'glass', [0.88, 0.88, 0.88], [0.06, 0.07, 0.09]),
  adelaide: house('#14807e', '#e9d5a8', '#fff6dd', 'turns', 'balcony', [0.86, 0.72, 0.5], [0.02, 0.2, 0.2], [0.03, 0.24, 0.24])
};

/** A colour of a sheet as paint: linear light, and none of it whiter than paint is. */
export const paintOf = (hex: string): V3 => [1, 3, 5].map(k => {
  const v = parseInt(hex.slice(k, k + 2), 16) / 255;
  return 0.02 + 0.76 * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
}) as V3;

const GLASS: Finish = { color: [0.03, 0.045, 0.06], rough: 0.08, metal: 0.4 };
const STEEL: Finish = { color: [0.36, 0.375, 0.39], rough: 0.46, metal: 0.72 };
/** How the front is drawn before it is put as far back as the lane needs. */
const FACE = 8.2;

export interface HouseSite {
  t: Track;
  side: 1 | -1;
  P(i: number): Soup;
  boards(i: number): Soup;
  /** Hangs a length of a sheeted wall. */
  sheet(i: number, a: number[], b: number[], lo: [number, number], hi: [number, number], tile: number, tint: V3): void;
  heading(i: number): number;
  /** Height of the ground. */
  landAt(x: number, z: number): number;
  built: Built;
  /** For a phone, whose picture has a dot where another has four: what would be thinner than one for most of the straight is wider, fewer and nearer in colour to what is behind it, or it glitters. */
  lite: boolean;
}

export function buildHouse({ t, side, P, boards, sheet, heading, landAt, built, lite }: HouseSite): void {
  const it = HOUSES[t.id];
  const G = PAVED - FACE;
  const back = (shape: [number, number][]): [number, number][] => shape.map(([o, up]) => [o + G, up]);
  const [band, ground] = [paintOf(it.band), paintOf(it.ground)];
  const edge: Finish = { color: it.edge, rough: 0.6 };
  const wall: Finish = { color: it.wall.map(v => v * 0.8) as V3, rough: 0.8 };
  const near = (c: V3, to: V3, by: number): V3 => (lite ? (c.map((v, k) => v + (to[k] - v) * by) as V3) : c);
  const frame = near(it.edge, GLASS.color, 0.45);
  for (let q = built.from; q < built.to; q += 6) {
    if (!built.has(q)) continue;
    const along = (shape: [number, number][], finish: Finish[]): void => sweep(t, P, { from: q, span: 6, step: 2, side, shape: back(shape), finish });
    // The front over the doors.
    const [one, two]: Finish[] = [{ color: band, rough: 0.5 }, { color: ground, rough: 0.55 }];
    if (it.pattern === 'solid') along([[8, 3.3], [8, 4.2], [8.6, 4.2]], [one, edge]);
    else if (it.pattern === 'turns') along([[8, 3.3], [8, 4.2], [8.6, 4.2]], [q % 12 ? one : two, edge]);
    else if (it.pattern === 'halves') along([[8, 3.3], [8, 3.74], [8, 4.2], [8.6, 4.2]], [one, two, edge]);
    else along([[8, 3.3], [8, 3.5], [8, 3.68], [8, 3.86], [8, 4.04], [8, 4.2], [8.6, 4.2]], [two, one, two, one, two, edge]);
    // The floor above, in one of three ways.
    const post = (e: number, o: number, up: number, tall: number, wide: number, deep: number, c: V3): void => {
      const m = beside(t, q + e, side, G + o, up);
      P(q).box(m[0], m[1], m[2], heading(q + e), wide, tall, deep, c, 0.5, 0.2);
    };
    if (it.upper === 'windows') {
      along([[8.6, 4.2], [8.6, 6.8]], [wall]);
      for (let e = 1; e < 6; e += 2) {
        post(e, 8.56, 4.72, 1.52, 2.5, 0.1, near(it.edge, wall.color, 0.5));
        for (const w of lite ? [0] : [-0.6, 0.6]) {
          const m = beside(t, q + e, side, G + 8.5, 4.84);
          const h = heading(q + e);
          P(q).box(m[0] + Math.cos(h) * w, m[1], m[2] + Math.sin(h) * w, h, lite ? 2.16 : 1.06, 1.28, 0.05, GLASS.color, GLASS.rough, GLASS.metal);
        }
        if (!lite) post(e, 8.44, 4.62, 0.1, 2.7, 0.3, it.edge);
      }
    } else if (it.upper === 'glass') {
      along([[8.6, 4.2], [8.6, 6.8]], [GLASS]);
      for (let e = 0; e < 6; e += lite ? 3 : 1) post(e, 8.52, 4.2, 2.6, lite ? 0.24 : 0.09, 0.12, frame);
    } else {
      // Room to stand, behind a wall as high as a rail in the circuit's own colour.
      along([[8.05, 4.2], [8.05, 5.16], [8.17, 5.16], [8.17, 4.2], [10.3, 4.2], [10.3, 6.8]], [two, edge, two, { color: [0.3, 0.3, 0.29], rough: 0.85 }, GLASS]);
      for (let e = 0; e < 6; e += 2) {
        if (lite && e % 3) continue;
        post(e, 8.11, 5.1, 1.75, lite ? 0.24 : 0.16, 0.14, it.edge);
        post(e, 10.24, 4.2, 2.6, lite ? 0.2 : 0.09, 0.1, frame);
      }
    }
    if (it.upper !== 'balcony') {
      if (!lite) for (let e = 0; e < 6; e += 2) {
        const r = beside(t, q + e, side, G + 7.95, 4.2);
        P(q).pole(r[0], r[1], r[2], 0.03, 1, STEEL.color, 0.4, 0.8, 4);
      }
      if (!lite) along([[7.9, 5.16], [7.9, 5.24], [8.0, 5.24]], [STEEL]);
      // Boarded in rather than railed.
      else along([[7.95, 4.2], [7.95, 5.1], [8.02, 5.1]], [{ color: near(STEEL.color, wall.color, 0.6), rough: 0.7 }]);
    }
    along([[7.2, 6.8], [7.2, 7.3], [21, 7.7], [21, -3]], [edge, { color: [0.4, 0.41, 0.43], rough: 0.7 }, wall]);
    along([[7.2, 6.8], [it.upper === 'balcony' ? 10.3 : 8.6, 6.8]], [{ color: PALE, rough: 0.6 }]);
  }
  // The building's two ends: sheeted, with a way in and a window upstairs. The back gets doors and windows of its own.
  for (let q = built.from; q < built.to; q += 6) {
    if (!built.has(q)) continue;
    for (const [e, out] of [[0, -1], [6, 1]]) {
      if (built.has(q + (out < 0 ? -6 : 6))) continue;
      const i = q + e;
      const a = heading(i);
      const at = (o: number, up: number, by = 0): V3 => {
        const p = beside(t, i, side, G + o, up);
        return [p[0] + Math.cos(a) * out * (0.4 + by), p[1], p[2] + Math.sin(a) * out * (0.4 + by)];
      };
      const [c, d] = [at(7.7, 0), at(21.05, 0)];
      sheet(i, [c[0], c[2]], [d[0], d[2]], [c[1] - 1, d[1] - 3], [c[1] + 7.1, d[1] + 7.6], FRONT.steel, it.wall);
      const slab = (o: number, up: number, w: number, h: number, thick: number, colour: V3, rough = 0.6): void => {
        const p = at(o, up, thick / 2);
        P(i).box(p[0], p[1], p[2], a, thick, h, w, colour, rough, 0, false);
      };
      slab(14.4, 3.45, 13.5, 0.5, 0.16, band);
      slab(14.4, -0.5, 13.5, 1.1, 0.14, [0.42, 0.41, 0.39], 0.9);
      slab(10.4, 4.5, 3.6, 1.7, 0.12, it.edge);
      slab(10.4, 4.6, 3.4, 1.5, 0.15, GLASS.color, 0.12);
      slab(18.6, 0, 1.3, 2.4, 0.18, it.door);
      slab(11.6, 0, 4, 3, 0.18, [0.34, 0.35, 0.37], 0.5);
      for (let r = 0.5; r < 3; r += 0.5) slab(11.6, r, 4, 0.05, 0.21, [0.12, 0.12, 0.13]);
      // Whose building it is, for whoever comes down the slip road.
      const [l, r] = (out < 0) === (side > 0) ? [13.1, 20.5] : [20.5, 13.1];
      const [u0, v0, u1, v1] = flatUv('name');
      boards(i).quad(at(l, 4.55, 0.2), at(r, 4.55, 0.2), at(r, 5.82, 0.2), at(l, 5.82, 0.2), [1, 1, 1], 0.6, 0, [u0, v1, u1, v1, u1, v0, u0, v0]);
    }
    const [c, d] = [beside(t, q, side, G + 21.06, 0), beside(t, q + 6, side, G + 21.06, 0)];
    sheet(q, [c[0], c[2]], [d[0], d[2]], [c[1] - 3, d[1] - 3], [c[1] + 7.65, d[1] + 7.65], FRONT.steel, it.wall);
    // And it is a building from behind too: a concrete foot down to the ground, the same band, framed doors and windows, downpipes.
    const w = beside(t, q + 3, side, G + 21.1, 0);
    const h = heading(q + 3);
    const slab = (e: number, up: number, l: number, tall: number, thick: number, colour: V3, rough = 0.6): void =>
      P(q).box(w[0] + Math.cos(h) * e, w[1] + up, w[2] + Math.sin(h) * e, h, l, tall, thick, colour, rough, 0, false);
    const foot = Math.min(landAt(c[0], c[2]), landAt(d[0], d[2]), w[1]) - w[1] - 1;
    slab(0, foot, 12.05, 0.75 - foot, 0.16, [0.42, 0.41, 0.39], 0.9);
    slab(0, 3.6, 12.05, 0.5, 0.2, band);
    slab(0, 7.1, 12.1, 0.62, 0.3, it.edge);
    slab(0, 4.6, 8.3, 1.6, 0.14, PALE);
    slab(0, 4.7, 8, 1.4, 0.2, GLASS.color, 0.12);
    for (let e = -2.4; e < 3; e += 1.6) slab(e, 4.7, 0.09, 1.4, 0.26, PALE);
    const lines = it.door.map(v => v * 0.35) as V3;
    if (q % 12) {
      slab(0, 0, 4.1, 3.3, 0.22, PALE);
      slab(0, 0, 3.6, 3, 0.28, it.door, 0.5);
      for (let r = 0.5; r < 3; r += 0.5) slab(0, r, 3.6, 0.05, 0.31, lines);
    } else {
      slab(-3.4, 0, 1.4, 2.5, 0.22, PALE);
      slab(-3.4, 0, 1.1, 2.3, 0.28, it.door, 0.5);
      slab(2, 1.2, 3.4, 1.4, 0.2, PALE);
      slab(2, 1.3, 3.1, 1.2, 0.26, GLASS.color, 0.12);
    }
    P(q).pole(w[0] + Math.cos(h) * 5.7, w[1] + foot, w[2] + Math.sin(h) * 5.7, 0.09, 7.1 - foot, [0.2, 0.2, 0.205], 0.8, 0, 5);
    // Where the ground falls away the foot is a storey or more of retaining wall, poured in lifts between piers.
    if (foot < -2.5) {
      for (const e of [-6, -2, 2]) slab(e, foot, 0.8, -0.1 - foot, 0.24, [0.3, 0.29, 0.275], 0.9);
      slab(0, -2.1, 12.1, 2.05, 1.2, [0.42, 0.41, 0.39], 0.9);
      for (let up = -4.3; up > foot + 0.6; up -= 2.2) slab(0, up, 12.05, 0.1, 0.2, [0.17, 0.165, 0.155], 0.95);
    }
  }
  // Its name over the doors as well, where the let bays are.
  if (built.to - built.from > 60) {
    const u = (built.from + 12) * DS;
    const i = Math.floor(u / DS);
    const k = kitAt(t, P(i), side, u, heading(i));
    facing(k, boards(i), 0, G + 7.96, 3.32, 4.95, 0.86, flatUv('name'));
  }
}
