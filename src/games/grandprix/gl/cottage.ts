/**
 * What turns a box with a roof into somebody's house: a front door, a chimney, boards under the eaves, a lean-to or a garage
 * at one end, and a hedge or a wall round it. Only for the houses that anybody comes near, each by dice of its own.
 */
import type { Soup, V3 } from './build';
import type { Living } from './houses';

/** Storeys of the fronts in `facades.py`, metres, and the bays that go to one of their tiles. */
export const STOREY = 3;
const BAYS = 4;
const TILE = 12;

export interface House {
  foot: number[][];
  /** The level of its ground floor, that of its eaves and that of its ridge or flat roof. */
  floor: number;
  eaves: number;
  top: number;
  /** Which of its corners the first of its long sides begins at, for a house of four corners, and which way round they go. */
  first: number;
  turn: number;
  /** Whether it has a sloping roof. */
  ridge: boolean;
  roll: number;
  living: Living;
  coat: V3;
  roof: V3;
}

/**
 * The level a house stands on, so that no window is cut by the ground: over its highest corner, or on a steep slope a whole
 * number of storeys below that, which is a way in from the hill and another from the road.
 */
export const floorOf = (low: number, high: number): number => high + 0.25 - STOREY * Math.floor((high - low) / STOREY);
/** Its height in whole storeys, one at the least. */
export const storeys = (tall: number): number => STOREY * Math.max(1, Math.round(tall / STOREY));

const DOORS: V3[] = [[0.2, 0.09, 0.05], [0.08, 0.16, 0.11], [0.07, 0.1, 0.18], [0.3, 0.05, 0.045], [0.62, 0.6, 0.55]];
const HEDGE: V3 = [0.036, 0.06, 0.02];

/** `free` says whether anything else may be put on a place. */
export function furnish(soup: Soup, h: House, groundAt: (x: number, z: number) => number, free: (x: number, z: number) => boolean, lite: boolean): void {
  const { foot, floor, eaves, top, first, turn, living } = h;
  const { stack, edge, lean } = living.yard;
  const own = (k: number): number => (h.roll * 7919 * (k + 1) * 0.618034) % 1;
  const corner = (k: number): number[] => foot[(first + k + 4) % 4];
  /** A frame on side `k`: metres along it, up from the floor and out of the wall. */
  const side = (k: number): { long: number; at: (f: number, up: number, out: number) => V3 } => {
    const [p, q] = [corner(k), corner(k + 1)];
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const d = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
    return { long, at: (f, up, out) => [p[0] + d[0] * f + d[1] * turn * out, floor + up, p[1] + d[1] * f - d[0] * turn * out] };
  };
  /** A flat thing on a wall, its face alone. */
  const patch = (at: (f: number, up: number, out: number) => V3, f: number, up: number, l: number, tall: number, out: number, c: V3, rough = 0.6): void => {
    const e = turn > 0 ? 1 : -1;
    soup.quad(at(f + (l / 2) * e, up, out), at(f - (l / 2) * e, up, out), at(f - (l / 2) * e, up + tall, out), at(f + (l / 2) * e, up + tall, out), c, rough);
  };

  const [a, b] = [corner(0), corner(1)];
  const along = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const mid = [0, 1].map(k => foot.reduce((q, p) => q + p[k], 0) / foot.length);
  const deep = side(1).long;
  const wide = side(0).long;
  if (h.ridge && own(1) < stack) {
    const out = (own(2) < 0.5 ? -1 : 1) * wide * 0.36;
    soup.box(mid[0] + Math.cos(along) * out, top - 1.1, mid[1] + Math.sin(along) * out, along, 0.95, 2.1, 0.62, living.yard.brick);
  }
  if (lite) return;

  const front = own(3) < 0.5 ? 0 : 2;
  {
    // A door in place of one window, with its frame and a step.
    const { long, at } = side(front);
    const bays = Math.max(1, Math.round(long / TILE)) * BAYS;
    const f = ((Math.floor(own(4) * Math.min(2, bays - 1)) + bays / 2 - (bays > 2 ? 1 : 0) + 0.5) * long) / bays;
    const frame = h.coat.map(v => Math.min(0.8, v * 0.75 + 0.1)) as V3;
    patch(at, f, 0, Math.min(2.1, long / bays - 0.1), 2.65, 0.05, frame, 0.85);
    patch(at, f, 0, 1.05, 2.15, 0.08, DOORS[Math.floor(own(5) * DOORS.length)]);
    const [p, q, r, s] = [at(f - 0.9, -0.05, 0), at(f + 0.9, -0.05, 0), at(f + 0.9, -0.05, 1.1), at(f - 0.9, -0.05, 1.1)];
    const mat: V3 = [0.4, 0.39, 0.37];
    soup.quad(p, q, r, s, mat, 0.9, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    const low = (v: V3): V3 => [v[0], v[1] - 1.6, v[2]];
    soup.quad(low(s), low(r), r, s, mat);
    soup.quad(low(r), low(q), q, r, mat);
    soup.quad(low(p), low(s), s, p, mat);
  }
  if (h.ridge) {
    // The gutter board, and the shadow under it.
    for (const k of [0, 2]) {
      const { long, at } = side(k);
      patch(at, long / 2, eaves - floor - 0.42, long + 0.5, 0.36, deep * 0.035 + 0.03, h.coat.map(v => v * 0.3) as V3);
    }
  }
  if (own(6) < lean && deep > 4.5) {
    // At one end a lower roof, over a store or a car.
    const { long, at } = side(1);
    const [w, l] = [Math.min(long - 0.6, 5.6), 3.4];
    const probe = [at(long / 2, 0, l), at(0.5, 0, l), at(long - 0.5, 0, l)];
    if (probe.every(p => free(p[0], p[2]) && Math.abs(groundAt(p[0], p[2]) - floor) < 1.4)) {
      const [f0, f1] = [(long - w) / 2, (long + w) / 2];
      const wall = h.coat.map(v => v * 0.55) as V3;
      const [hi, lo] = [2.95, 2.35];
      const [p, q, r, s] = [at(f0, -2, 0), at(f1, -2, 0), at(f1, -2, l), at(f0, -2, l)];
      const up = (v: V3, y: number): V3 => [v[0], floor + y, v[2]];
      soup.quad(s, r, up(r, lo), up(s, lo), wall);
      soup.quad(p, s, up(s, lo), up(p, hi), wall);
      soup.quad(r, q, up(q, hi), up(r, lo), wall);
      soup.quad(at(f0 - 0.2, lo - 0.05, l + 0.3), at(f1 + 0.2, lo - 0.05, l + 0.3), at(f1 + 0.2, hi + 0.05, 0), at(f0 - 0.2, hi + 0.05, 0), h.roof, 0.85);
      patch((f, y, out) => at(f, y, l + out), long / 2, 0, Math.min(2.6, w - 1), 2.05, 0.05, DOORS[Math.floor(own(7) * DOORS.length)]);
    }
  }
  if (edge !== 'none') plot(soup, h, edge, own, side, groundAt, free);
}

/** The hedge, wall or fence round a garden, as far as there is room for one, with a way in at the front. */
function plot(soup: Soup, h: House, edge: 'hedge' | 'wall' | 'fence', own: (k: number) => number, side: (k: number) => { long: number; at: (f: number, up: number, out: number) => V3 }, groundAt: (x: number, z: number) => number, free: (x: number, z: number) => boolean): void {
  const [tall, thick, c]: [number, number, V3] = edge === 'hedge' ? [1.15 + own(8) * 0.6, 0.45, HEDGE] : edge === 'wall' ? [1.1 + own(8) * 0.5, 0.14, h.coat.map(v => v * 0.5) as V3] : [0.95, 0.04, [0.11, 0.09, 0.065]];
  const out = 5 + own(9) * 3;
  const gate = own(3) < 0.5 ? 0 : 2;
  const PART = 5;
  for (let k = 0; k < 4; k++) {
    const { long, at } = side(k);
    const from = -out;
    const n = Math.max(2, Math.round((long + out * 2) / PART));
    const spot = (e: number, off: number): V3 => {
      const p = at(from + ((long + out * 2) * e) / n, 0, out + off);
      return [p[0], groundAt(p[0], p[2]), p[2]];
    };
    for (let e = 0; e < n; e++) {
      if (k === gate && e === n >> 1) continue;
      const [p, q] = [spot(e, 0), spot(e + 1, 0)];
      if (!free(p[0], p[2]) || !free(q[0], q[2]) || !free((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) || Math.abs(p[1] - q[1]) > 2) continue;
      const up = (v: V3, y: number): V3 => [v[0], v[1] + y, v[2]];
      const [a0, a1, b0, b1] = [spot(e, -thick), spot(e + 1, -thick), spot(e, thick), spot(e + 1, thick)];
      const [s0, s1, t0, t1] = h.turn > 0 ? [b0, b1, a0, a1] : [a0, a1, b0, b1];
      soup.quad(up(s1, -0.4), up(s0, -0.4), up(s0, tall), up(s1, tall), c, 0.95);
      soup.quad(up(t0, -0.4), up(t1, -0.4), up(t1, tall), up(t0, tall), c, 0.95);
      soup.quad(up(s0, tall), up(t0, tall), up(t1, tall), up(s1, tall), edge === 'hedge' ? [0.055, 0.085, 0.03] : c, 0.95, 0, undefined, [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    }
  }
}
