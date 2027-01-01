/**
 * What stands along the slip roads, beyond their barriers: a few things of each country's own, so that the way in to the pits
 * at Imola is not the one at Silverstone. Nobody looks at them for long, at eighty and more, and they are there to be known by.
 */
import type { CircuitId, TreeKind } from '../circuits';
import { laneOf, outerAt, pitWall } from '../pits';
import { DS, noise2, type Track } from '../track';
import type { Soup, V3 } from './build';
import { chevronsOf, pointers } from './pitlane';

type Wall = { kind: 'wall'; high: number; body: V3; cap: V3; band?: V3; stones?: number; ivy?: V3 };
type Thing = Wall
  | { kind: 'fence'; colour: V3; high: number; gap: number }
  | { kind: 'bales' }
  | { kind: 'logs' }
  | { kind: 'hedge'; colour: V3; high: number }
  | { kind: 'aloes'; colour: V3; flower?: V3 }
  | { kind: 'banners'; colours: [V3, V3][] }
  | { kind: 'tubs'; colour: V3 }
  | { kind: 'trees'; trees: TreeKind; tall: number; every: number };

const TILE: V3 = [0.42, 0.13, 0.06];
const LIME: V3 = [0.66, 0.63, 0.57];
/** What there is on the way in and on the way out. A thing is behind the ones before it. */
const ALONG: Record<Exclude<CircuitId, 'monaco'>, [Thing[], Thing[]]> = {
  kyalami: [
    [{ kind: 'wall', high: 1.45, body: [0.36, 0.25, 0.16], cap: [0.42, 0.31, 0.21], stones: 0.5 }, { kind: 'aloes', colour: [0.12, 0.2, 0.12], flower: [0.75, 0.16, 0.03] }],
    [{ kind: 'aloes', colour: [0.12, 0.2, 0.12], flower: [0.75, 0.16, 0.03] }, { kind: 'trees', trees: 'thorn', tall: 7, every: 34 }]
  ],
  mexico: [
    [{ kind: 'wall', high: 1.9, body: [0.72, 0.16, 0.2], cap: [0.85, 0.5, 0.08], band: [0.85, 0.5, 0.08] }, { kind: 'aloes', colour: [0.16, 0.27, 0.22] }],
    [{ kind: 'aloes', colour: [0.16, 0.27, 0.22] }, { kind: 'trees', trees: 'cypress', tall: 9, every: 22 }]
  ],
  interlagos: [
    [{ kind: 'wall', high: 1.8, body: LIME, cap: [0.03, 0.2, 0.09], band: [0.75, 0.5, 0.03] }, { kind: 'trees', trees: 'palm', tall: 9, every: 24 }],
    [{ kind: 'hedge', colour: [0.0588, 0.0868, 0.028], high: 1.5 }, { kind: 'trees', trees: 'palm', tall: 9, every: 28 }]
  ],
  montmelo: [
    [{ kind: 'wall', high: 1.6, body: [0.62, 0.42, 0.22], cap: TILE, stones: 0.2 }, { kind: 'trees', trees: 'cypress', tall: 10, every: 13 }],
    [{ kind: 'trees', trees: 'cypress', tall: 10, every: 13 }]
  ],
  imola: [
    [{ kind: 'wall', high: 2.1, body: [0.4, 0.34, 0.26], cap: [0.46, 0.4, 0.31], stones: 0.45, ivy: [0.05, 0.085, 0.025] }, { kind: 'trees', trees: 'cypress', tall: 12, every: 17 }],
    [{ kind: 'wall', high: 1.5, body: [0.4, 0.34, 0.26], cap: [0.46, 0.4, 0.31], stones: 0.45, ivy: [0.05, 0.085, 0.025] }]
  ],
  montreal: [
    [{ kind: 'banners', colours: [[[0.6, 0.03, 0.03], [0.85, 0.85, 0.83]], [[0.85, 0.85, 0.83], [0.05, 0.14, 0.4]]] }, { kind: 'trees', trees: 'maple', tall: 9, every: 20 }],
    [{ kind: 'fence', colour: [0.34, 0.2, 0.1], high: 1.5, gap: 0.5 }, { kind: 'trees', trees: 'maple', tall: 9, every: 24 }]
  ],
  magnycours: [
    [{ kind: 'bales' }, { kind: 'trees', trees: 'poplar', tall: 15, every: 12 }],
    [{ kind: 'hedge', colour: [0.063, 0.093, 0.03], high: 1.5 }, { kind: 'trees', trees: 'poplar', tall: 15, every: 14 }]
  ],
  silverstone: [
    [{ kind: 'bales' }, { kind: 'fence', colour: [0.82, 0.82, 0.8], high: 1.75, gap: 0.24 }],
    [{ kind: 'fence', colour: [0.82, 0.82, 0.8], high: 1.6, gap: 0.24 }, { kind: 'trees', trees: 'oak', tall: 9, every: 32 }]
  ],
  hockenheim: [
    [{ kind: 'logs' }, { kind: 'trees', trees: 'pine', tall: 17, every: 8 }],
    [{ kind: 'trees', trees: 'pine', tall: 17, every: 9 }]
  ],
  hungaroring: [
    [{ kind: 'fence', colour: [0.3, 0.17, 0.08], high: 1.7, gap: 0.3 }, { kind: 'trees', trees: 'maple', tall: 7, every: 15 }],
    [{ kind: 'bales' }, { kind: 'trees', trees: 'maple', tall: 7, every: 22 }]
  ],
  spa: [
    [{ kind: 'logs' }, { kind: 'trees', trees: 'fir', tall: 18, every: 8 }],
    [{ kind: 'wall', high: 1.5, body: [0.25, 0.25, 0.25], cap: [0.32, 0.32, 0.31], stones: 0.4, ivy: [0.03, 0.08, 0.025] }, { kind: 'trees', trees: 'fir', tall: 17, every: 11 }]
  ],
  monza: [
    [{ kind: 'hedge', colour: [0.0504, 0.0744, 0.024], high: 1.9 }, { kind: 'trees', trees: 'poplar', tall: 17, every: 11 }],
    [{ kind: 'hedge', colour: [0.0504, 0.0744, 0.024], high: 1.6 }]
  ],
  estoril: [
    [{ kind: 'wall', high: 2, body: LIME, cap: TILE, band: [0.02, 0.1, 0.42] }, { kind: 'trees', trees: 'umbrella', tall: 10, every: 26 }],
    [{ kind: 'wall', high: 1.6, body: LIME, cap: TILE, band: [0.02, 0.1, 0.42] }]
  ],
  suzuka: [
    [{ kind: 'banners', colours: [[[0.72, 0.03, 0.03], [0.86, 0.86, 0.84]], [[0.86, 0.86, 0.84], [0.72, 0.03, 0.03]], [[0.04, 0.1, 0.4], [0.86, 0.86, 0.84]], [[0.8, 0.52, 0.03], [0.05, 0.05, 0.05]]] }, { kind: 'trees', trees: 'maple', tall: 7, every: 14 }],
    [{ kind: 'hedge', colour: [0.0546, 0.0806, 0.026], high: 1.4 }, { kind: 'trees', trees: 'maple', tall: 7, every: 17 }]
  ],
  adelaide: [
    [{ kind: 'tubs', colour: [0.7, 0.7, 0.67] }, { kind: 'trees', trees: 'maple', tall: 8, every: 17 }],
    [{ kind: 'tubs', colour: [0.7, 0.7, 0.67] }]
  ]
};

export interface Wayside {
  t: Track;
  P: (i: number) => Soup;
  /** On a phone there are fewer trees and stouter leaves: nothing smooths the edges of either there. */
  lite?: boolean;
  /** The place `out` metres beyond the wall at a distance from the line, on the pits' side, as x and z. */
  spot(u: number, out: number): [number, number];
  groundAt(x: number, z: number): number;
  /** Nothing else is there, and nothing has to be seen past it. */
  free(x: number, z: number): boolean;
  /** How far a crown reaches, as a share of how tall the tree is. */
  crown(kind: TreeKind): number;
  /** A tree of about this height. */
  plant(x: number, z: number, kind: TreeKind | 'shrub', tall: number): void;
}

/** From where to where, in metres from the line, each side of the garages has such things: from where the road begins to widen to where it is as it was. */
export function waysides(t: Track): [[number, number], [number, number]] {
  const L = laneOf(t);
  return [[L.open + 6, -128], [118, Math.min(L.on + 10, L.shut - 6)]];
}

/** How far something that runs along may stand clear of a dip in the ground. As much of it as that is under it, and more. */
const HUMP = 0.7;

/** Metres beyond the barrier: the first of them stands clear of the signs there, whose feet are within one and a half. */
export const BACK = [2.7, 6.2] as const;

export function buildWayside(w: Wayside): void {
  const { t, P } = w;
  if (t.id === 'monaco') return;
  const stand = (u: number, k: number, more = 0): V3 => {
    const [x, z] = w.spot(u, outerAt(t, u) - pitWall(t, u) + BACK[k] + more);
    return [x, w.groundAt(x, z), z];
  };
  const L = laneOf(t);
  /** Whether something as tall as a stack would hide a board there from whoever has to read it. */
  const hides = (u: number): boolean => pointers(t).some(p => u > p - 45 && u < p + 3);
  const I = (u: number): number => Math.round(u / DS);
  waysides(t).forEach(([from, to], way) => ALONG[t.id as keyof typeof ALONG][way].forEach((thing, k, things) => {
    /** The same throw of the dice on every visit. */
    const chance = (u: number, q: number): number => noise2(u * 7.31 + way * 90 + 0.5, q * 13.7 + k * 5 + 0.5);
    /** Lengths of something that runs along, from joint to joint, wherever there is room for one. */
    const lengths = (long: number, put: (u: number, a: V3, b: V3, n: V3, first: boolean, last: boolean) => void): void => {
      // Never before a building, and no odd bits: a wall is a dozen metres at least, or it is rubble.
      const open = (u: number): boolean => u >= from && u + long <= to && [0, 6].every(o => [stand(u, k, o), stand(u + long, k, o)].every(p => w.free(p[0], p[2])));
      for (let u = from; u + long <= to;) {
        let end = u;
        while (open(end)) end += long;
        // Whoever built it kept its top as straight as the ground allows, and did not follow it up and down over every hump.
        const level = (v: number): V3 => {
          const p = stand(v, k);
          let sum = 0;
          for (let o = -4; o <= 4; o++) sum += stand(Math.min(end, Math.max(u, v + o * 5)), k)[1];
          return [p[0], Math.min(p[1] + HUMP, Math.max(p[1] - 0.25, sum / 9)), p[2]];
        };
        if (end - u >= 12) for (let v = u; v < end; v += long) {
          const [a, b, c] = [level(v), level(v + long), stand(v, k, 1)];
          const l = Math.hypot(c[0] - a[0], c[2] - a[2]);
          put(v, a, b, [(a[0] - c[0]) / l, 0, (a[2] - c[2]) / l], v === u, v + long === end);
        }
        u = end + long;
      }
    };
    const lift = (p: V3, y: number, n?: V3, out = 0): V3 => [p[0] + (n ? n[0] * out : 0), p[1] + y, p[2] + (n ? n[2] * out : 0)];
    /** A length of wall: its face, its top, and its ends where it has any. */
    const course = (soup: Soup, a: V3, b: V3, n: V3, thick: number, lo: number, hi: number, c: V3, rough: number, first: boolean, last: boolean): void => {
      const [p, q] = [lift(a, 0, n, -thick), lift(b, 0, n, -thick)];
      soup.quad(lift(a, lo), lift(b, lo), lift(b, hi), lift(a, hi), c, rough, 0, undefined, [n, n, n, n]);
      soup.quad(lift(a, hi), lift(b, hi), lift(q, hi), lift(p, hi), c, rough, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
      if (first) soup.quad(lift(p, lo), lift(a, lo), lift(a, hi), lift(p, hi), c, rough);
      if (last) soup.quad(lift(b, lo), lift(q, lo), lift(q, hi), lift(b, hi), c, rough);
    };
    const shade = (c: V3, by: number): V3 => c.map(v => v * by) as V3;
    switch (thing.kind) {
      case 'wall':
        lengths(4, (u, a, b, n, first, last) => {
          const soup = P(I(u));
          course(soup, a, b, n, 0.35, -0.8 - HUMP, thing.high, shade(thing.body, thing.stones ? 0.72 : 1), 0.95, first, last);
          course(soup, lift(a, 0, n, 0.07), lift(b, 0, n, 0.07), n, 0.49, thing.high, thing.high + 0.14, thing.cap, 0.85, first, last);
          const at = (f: number, y: number, out: number): V3 => [a[0] + (b[0] - a[0]) * f + n[0] * out, a[1] + (b[1] - a[1]) * f + y, a[2] + (b[2] - a[2]) * f + n[2] * out];
          const patch = (f0: number, f1: number, y0: number, y1: number, out: number, c: V3): void => soup.quad(at(f0, y0, out), at(f1, y0, out), at(f1, y1, out), at(f0, y1, out), c, 0.95, 0, undefined, [n, n, n, n]);
          if (thing.band) {
            // Tiles above the barrier, where they are seen, with a lozenge to every metre, and a pier to every bay.
            const [lo, hi] = [thing.high * 0.57, thing.high * 0.8];
            patch(0, 1, lo, hi, 0.012, thing.band);
            for (let q = 0; q < 4; q++) {
              const [f, y] = [(q + 0.5) / 4, (lo + hi) / 2];
              soup.quad(at(f - 0.06, y, 0.024), at(f, lo + 0.05, 0.024), at(f + 0.06, y, 0.024), at(f, hi - 0.05, 0.024), LIME, 0.5, 0, undefined, [n, n, n, n]);
            }
            patch(0, 0.09, -0.5 - HUMP, thing.high, 0.05, shade(thing.body, 0.8));
          }
          // Stones as large as can be told apart from a car, in courses, each a little its own.
          if (thing.stones) {
            const rows = Math.round(thing.high / 0.42);
            for (let y = 0; y < rows; y++) for (let q = 0; q < 5; q++) {
              const [f, e] = [(q + (y % 2) * 0.5) / 5.5, chance(u + q, y)];
              patch(f + 0.012, f + 0.17, ((y + 0.08) * thing.high) / rows, ((y + 0.93) * thing.high) / rows, 0.02, shade(thing.body, 1 - thing.stones * 0.8 + thing.stones * 1.6 * e));
            }
          }
          // Ivy comes over the top and hangs in tongues, long and short, in clumps that thin out at their ends.
          if (thing.ivy) for (let q = 0; q < 16; q++) {
            const f = (q + chance(u + q, 60)) / 17;
            const m = u + f * 4;
            const much = (Math.sin(m * 0.23 + way * 2) + 0.7 * Math.sin(m * 0.61 + 1) - 0.25 + 0.5 * (chance(u + q, 70) - 0.5)) * 0.65;
            if (much < 0.08) continue;
            const [lo, wide, out] = [thing.high * (1 - Math.min(0.95, much)), 0.05 + 0.05 * chance(u + q, 80), 0.09 + (q % 4) * 0.01];
            const sway = 0.05 * (chance(u + q, 90) - 0.5);
            soup.quad(at(f + sway - wide * 0.25, lo, out), at(f + sway + wide * 0.25, lo + 0.04, out), at(f + wide, thing.high + 0.17, out), at(f - wide, thing.high + 0.2, out), shade(thing.ivy, 0.65 + 0.9 * chance(u + q, 100)), 0.95, 0, undefined, [n, n, n, n]);
          }
        });
        break;
      case 'fence':
        lengths(2, (u, a, b, n) => {
          const soup = P(I(u));
          const across = (f0: number, f1: number, y0: number, y1: number, out: number): void => {
            const p = (f: number, y: number): V3 => [a[0] + (b[0] - a[0]) * f + n[0] * out, a[1] + (b[1] - a[1]) * f + y, a[2] + (b[2] - a[2]) * f + n[2] * out];
            soup.quad(p(f0, y0), p(f1, y0), p(f1, y1), p(f0, y1), shade(thing.colour, out ? 1 : 0.8), 0.8, 0, undefined, [n, n, n, n]);
          };
          for (const y of [thing.high * 0.3, thing.high * 0.78]) across(0, 1, y, y + 0.11, 0);
          // The pales as wide as the gaps would have them read from the road: narrower ones are a grey haze at best, and crawl at worst.
          const count = Math.round(2 / thing.gap);
          soup.whole = 0.6;
          for (let q = 0; q < count; q++) across((q + 0.2) / count, (q + 0.8) / count, 0.12 - HUMP, thing.high - 0.08 * (q % 2), 0.05);
          soup.whole = 0;
        });
        break;
      case 'bales':
        lengths(4, (u, a, b, n) => {
          if (hides(u) || chance(u, 1) < 0.42) return;
          const soup = P(I(u));
          const turn = Math.atan2(b[2] - a[2], b[0] - a[0]);
          const [ex, ez] = [Math.cos(turn), Math.sin(turn)];
          // Three high shows above the barrier, and here and there somebody has thrown one more on top.
          const high = chance(u, 2) > 0.7 ? 4 : 3;
          for (let y = 0; y < high; y++) for (let q = y >= 2 ? 1 : 0; q < 5 - Math.max(2, y); q++) {
            const e = chance(u + q, 9 + y);
            const f = (q + 0.5) / 3 + (y % 2) * 0.05;
            const deep = 0.55 + 0.12 * (e - 0.5);
            const c = shade([0.44, 0.33, 0.16], 0.72 + 0.5 * chance(u + q, 3 + y));
            const [x, h, z] = [a[0] + (b[0] - a[0]) * f - n[0] * deep, a[1] + (b[1] - a[1]) * f - HUMP * Number(!y) + y * 0.46, a[2] + (b[2] - a[2]) * f - n[2] * deep];
            soup.box(x, h, z, turn + 0.09 * (e - 0.5), 1.18, 0.44 + HUMP * Number(!y), 0.7, c, 0.97, 0);
            if (y < 2) continue;
            // What can be seen of them: cut straw in flakes, each its own shade, pressed between two strings.
            const mark = (e0: number, e1: number, y0: number, y1: number, out: number, by: V3): void => {
              const p = (e: number, v: number): V3 => [x + ex * e + n[0] * out, h + v, z + ez * e + n[2] * out];
              soup.quad(p(e0, y0), p(e1, y0), p(e1, y1), p(e0, y1), by, 1, 0, undefined, [n, n, n, n]);
            };
            soup.whole = 0.25;
            for (let j = 0; j < 7; j++) {
              const w = 1.1 / 7;
              mark(-0.55 + j * w + 0.012, -0.55 + (j + 1) * w, 0.02, 0.42, 0.385, shade(c, 0.7 + 0.55 * chance(u + q + j * 0.37, 30 + y)));
            }
            if (!w.lite) for (const j of [-0.28, 0.28]) mark(j - 0.018, j + 0.018, 0, 0.44, 0.4, [0.12, 0.07, 0.03]);
            soup.whole = 0;
          }
        });
        break;
      case 'logs':
        // Cut in the wood behind and stacked by the road, their ends to it.
        for (let u = from + 8; u < to - 6; u += 22) {
          const c = stand(u, k, 1.2);
          if (hides(u) || ![[-3, 0], [3, 0], [0, 2]].every(([e, o]) => {
            const p = stand(u + e, k, 1.2 + o);
            return w.free(p[0], p[2]);
          })) continue;
          const [a, b] = [stand(u - 1, k, 1.2), stand(u + 1, k, 1.2)];
          const along = [(b[0] - a[0]) / 2, (b[2] - a[2]) / 2];
          const inner = stand(u, k);
          const l = Math.hypot(c[0] - inner[0], c[2] - inner[2]);
          const n: V3 = [(inner[0] - c[0]) / l, 0, (inner[2] - c[2]) / l];
          for (let y = 0; y < 5; y++) for (let q = 0; q < 8 - y; q++) {
            const e = (q - (7 - y) / 2) * 0.56;
            const r = 0.25 + 0.05 * chance(u + q, y);
            const ring = (s: number, out: number): V3 => {
              const g = (s / 8) * Math.PI * 2;
              return [c[0] + along[0] * (e + Math.cos(g) * r) + n[0] * out, c[1] + 0.27 + y * 0.48 + Math.sin(g) * r, c[2] + along[1] * (e + Math.cos(g) * r) + n[2] * out];
            };
            const wood = shade([0.62, 0.41, 0.2], 0.75 + 0.45 * chance(u + q, 20 + y));
            for (let s = 0; s < 8; s += 2) P(I(u)).quad(lift(c, 0.27 + y * 0.48).map((v, j) => v + (j === 1 ? 0 : along[j >> 1] * e + n[j] * 1.2)) as V3, ring(s, 1.2), ring(s + 1, 1.2), ring(s + 2, 1.2), wood, 0.9, 0, undefined, [n, n, n, n]);
            // Only those on the outside of the heap have a side to be seen.
            if (y === 4 || !q || q === 7 - y) for (let s = 0; s < 5; s++) P(I(u)).quad(ring(s, 1.2), ring(s, -1.4), ring(s + 1, -1.4), ring(s + 1, 1.2), [0.12, 0.08, 0.055], 0.97);
          }
        }
        break;
      case 'hedge':
        lengths(4, (u, a, b, n, first, last) => {
          const c = shade(thing.colour, 0.85 + 0.3 * chance(u, 1));
          course(P(I(u)), a, b, n, 1.1, -0.5 - HUMP, thing.high, c, 1, first, last);
          // Cut by hand, from many small leaves: lighter where the shears have been, darker where they have not.
          const face = (f0: number, f1: number, y0: number, y1: number, out: number, by: number): void => {
            const p = (e: number, v: number): V3 => [a[0] + (b[0] - a[0]) * e + n[0] * out, a[1] + (b[1] - a[1]) * e + v, a[2] + (b[2] - a[2]) * e + n[2] * out];
            P(I(u)).quad(p(f0, y0), p(f1, y0), p(f1, y1), p(f0, y1), shade(c, by), 1, 0, undefined, [n, n, n, n]);
          };
          // One bush beside the next, each its own green and its own height of new growth, thin and dark at the foot.
          for (let q = 0; q < 4; q++) {
            const own = 0.74 + 0.55 * chance(u + q, 5);
            const top = thing.high * (0.8 + 0.12 * chance(u + q, 6));
            face(q / 4, (q + 1) / 4, 0.35 * thing.high, top, 0.012, own);
            face(q / 4, (q + 1) / 4, top, thing.high, 0.012, own * 1.4);
            face(q / 4, (q + 1) / 4, -0.2 - HUMP, 0.35 * thing.high, 0.012, own * 0.62);
          }
          for (let q = 0; q < 14; q++) {
            const [f, y, l, h] = [chance(u, 10 + q) * 0.86, chance(u, 30 + q) * thing.high * 0.8, 0.05 + 0.09 * chance(u, 50 + q), 0.12 + 0.2 * chance(u, 70 + q)];
            const p = (e: number, v: number): V3 => [a[0] + (b[0] - a[0]) * e + n[0] * 0.03, a[1] + (b[1] - a[1]) * e + v, a[2] + (b[2] - a[2]) * e + n[2] * 0.03];
            P(I(u)).quad(p(f, y + h * 0.4), p(f + l * 0.6, y), p(f + l, y + h * 0.7), p(f + l * 0.4, y + h), shade(c, 0.8 + 0.42 * chance(u, 90 + q)), 1, 0, undefined, [n, n, n, n]);
          }
        });
        break;
      case 'aloes':
        for (let u = from + 3; u < to; u += 5.5) {
          const p = stand(u + 3 * chance(u, 1), k, chance(u, 2) * 1.6);
          if (chance(u, 3) < 0.22 || !w.free(p[0], p[2])) continue;
          const size = 1.1 + 0.8 * chance(u, 4);
          const soup = P(I(u));
          const spikes = w.lite ? 6 : 8;
          soup.whole = 0.5;
          for (let ring = 0; ring < 2; ring++) for (let q = 0; q < spikes; q++) {
            const g = ((q + ring * 0.5) / spikes) * Math.PI * 2;
            const [c, s] = [Math.cos(g), Math.sin(g)];
            const [out, up] = ring ? [0.42 * size, 0.95 * size] : [0.85 * size, 0.6 * size];
            const wide = (w.lite ? 0.2 : 0.13) * size;
            // A leaf is broad at the foot and comes to a point, and is folded along its middle.
            const foot = (e: number): V3 => [p[0] + c * 0.08 - s * wide * e, p[1], p[2] + s * 0.08 + c * wide * e];
            const tip: V3 = [p[0] + c * out, p[1] + up, p[2] + s * out];
            const mid: V3 = [p[0] + c * out * 0.5, p[1] + up * 0.42, p[2] + s * out * 0.5];
            const tone = shade(thing.colour, 0.8 + 0.5 * chance(u + q, 40 + ring));
            soup.quad(foot(-1), mid, tip, tip, tone, 0.6);
            soup.quad(mid, foot(1), tip, tip, shade(tone, 0.8), 0.6);
          }
          if (thing.flower && chance(u, 6) > 0.45) {
            soup.pole(p[0], p[1] + 0.4 * size, p[2], w.lite ? 0.05 : 0.03, 0.9 * size, [0.2, 0.16, 0.08], 0.9, 0, 4);
            soup.pole(p[0], p[1] + 1.25 * size, p[2], 0.1, 0.55 * size, thing.flower, 0.8, 0, 5, 0.02);
          }
          soup.whole = 0;
        }
        break;
      case 'banners':
        // A pole with an arm at the top and the cloth hung from both, one after another down the road.
        for (let u = Math.max(from + 4, L.off + 10), q = 0; u < to - 2; u += 7, q++) {
          const p = stand(u, k);
          // None right behind the arrows round the bend, which would hang on the cloth as part of its pattern.
          if (!w.free(p[0], p[2]) || chevronsOf(t).some(c => u > c.u - 1 && u < c.u + 12)) continue;
          const [lo, hi] = thing.colours[q % thing.colours.length];
          const [a, b] = [stand(u - 1, k), stand(u, k, -1)];
          // Square to whoever comes along, turned a little to them.
          const l = Math.hypot(b[0] - p[0], b[2] - p[2]);
          const way: V3 = [(b[0] - p[0]) / l, 0, (b[2] - p[2]) / l];
          const e = Math.hypot(p[0] - a[0], p[2] - a[2]);
          const on: V3 = [(p[0] - a[0]) / e, 0, (p[2] - a[2]) / e];
          const swing = 0.1 + 0.25 * chance(u, 2);
          const c = (s: number, y: number, out: number): V3 => [p[0] + way[0] * s + on[0] * out, p[1] + y, p[2] + way[2] * s + on[2] * out];
          const soup = P(I(u));
          soup.whole = 0.8;
          soup.pole(p[0], p[1] - 0.4, p[2], 0.045, 5.2, [0.75, 0.75, 0.73], 0.5, 0, 5);
          for (const [y0, y1, colour] of [[1.35, 3.9, lo], [3.9, 4.7, hi]] as const) for (const back of [0, 1]) {
            const s = [y0, y1].map(y => swing * (1 - (y - 1.35) / 3.35) ** 2);
            const f = [c(0.05, y0, s[0] * 0.3), c(0.95, y0, s[0]), c(0.95, y1, s[1]), c(0.05, y1, s[1] * 0.3)] as const;
            if (back) soup.quad(f[1], f[0], f[3], f[2], colour, 0.85);
            else soup.quad(f[0], f[1], f[2], f[3], colour, 0.85);
          }
          soup.whole = 0;
        }
        break;
      case 'tubs':
        for (let u = from + 2; u < to; u += 5) {
          const p = stand(u, k, 0.4);
          if (hides(u) || !w.free(p[0], p[2])) continue;
          const soup = P(I(u));
          soup.whole = 0.6;
          soup.pole(p[0], p[1] - 0.2, p[2], 0.5, 1.0, thing.colour, 0.85, 0, 8, 0.72);
          soup.pole(p[0], p[1] + 0.8, p[2], 0.76, 0.12, shade(thing.colour, 0.85), 0.85, 0, 8);
          soup.lid(p[0], p[1] + 0.9, p[2], 0.75, [0.06, 0.045, 0.03], 1, 8);
          w.plant(p[0], p[2], 'shrub', 1.8 + 0.5 * chance(u, 1));
          soup.whole = 0;
        }
        break;
      case 'trees':
        // These and the banners begin past the board that points the way in, which has to be seen against the sky.
        for (let u = Math.max(from + 3, L.off + 10); u < to; u += thing.every * (w.lite ? 1.6 : 1)) {
          const tall = thing.tall * (0.85 + 0.3 * chance(u, 3));
          // No bough over the lane, where a camera would be in it.
          // On a phone, where there are banners before them, a good way behind: near to, both would be cut out of the bright sky with nothing to smooth their edges.
          const out = Math.max(BACK[1], tall * w.crown(thing.trees) * 1.6 + 1.6) + (w.lite && things.some(o => o.kind === 'banners') ? 16 : 0);
          const p = stand(u + (chance(u, 1) - 0.5) * thing.every * 0.35, 0, out - BACK[0] + chance(u, 2) * 2);
          if (w.free(p[0], p[2])) w.plant(p[0], p[2], thing.trees, tall);
        }
    }
  }));
}
