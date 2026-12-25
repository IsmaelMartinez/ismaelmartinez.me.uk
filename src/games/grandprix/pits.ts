/**
 * The pits: a slip road off the circuit, a lane of its own beyond the wall of
 * the start straight, and a slip road back. The rules drive cars down it and
 * the renderer paves it, both from here. DOM-free.
 */
import { clamp } from '../engine/math';
import { sampleAt, wrap, DS, type Track } from './track';

/**
 * Metres from the start line, negative before it: where a car may leave the
 * road, is beyond the wall, must be down to the limit, may speed up again, and
 * is back. Where the first two are is each circuit's own (`circuits.ts`).
 */
export interface Lane {
  off: number;
  lane: number;
  in: number;
  out: number;
  on: number;
}
const OUT = 112;
export const laneOf = (t: Track): Lane => {
  const [off, lane, on] = t.def.pit;
  return { off, lane, in: Math.max(lane, -150), out: OUT, on };
};
/** The lane's middle and the boxes', metres beyond the wall, half the lane's width, and how wide the paving is. */
export const MIDDLE = 4.1;
export const BOX = 8.7;
export const LANE_HALF = 2.9;
export const PAVED = 12.4;
/** m/s: 100 km/h, brisker than the real thing so that a stop is never dull. */
export const PIT_LIMIT = 28;
/** How far before its box a car swings out of the lane, and how far after it is back. It is straight for the last of it. */
export const SWING = [25, 7] as const;

/** Which side they are on, as at the real place: 1 is the right of a driver on the straight. */
export const pitSide = (t: Track): 1 | -1 => (t.def.pitsLeft ? -1 : 1);

/** Signed distance from the start line. */
export const fromLine = (t: Track, s: number): number => (s > t.length / 2 ? s - t.length : s);

/** Where a team's crew waits, in metres from the line. `rank` counts from 1. */
export const boxAt = (rank: number): number => 84 - (rank - 1) * 25;

const ease = (u: number): number => {
  const q = clamp(u, 0, 1);
  return q * q * (3 - 2 * q);
};
/** The same with no kink at either end, for the bends of the slip roads. */
const glide = (u: number): number => {
  const q = clamp(u, 0, 1);
  return q * q * q * (10 - 15 * q + 6 * q * q);
};
export const pitWall = (t: Track, u: number): number => sampleAt(t, pitSide(t) < 0 ? t.wallL : t.wallR, (u + t.length) % t.length);

/** How far from the centreline the middle of the lane is, on the pits' own side. */
export function lanePath(t: Track, u: number): number {
  const L = laneOf(t);
  const road = t.half - 1.7;
  const inside = u < 0 ? glide((u - L.off) / (L.lane - L.off)) : 1 - glide((u - L.out) / (L.on - L.out));
  return road + (pitWall(t, u) + MIDDLE - road) * inside;
}

/** Signed offset from the centreline of a car in the lane, `u` metres from the line; `box` is where it pulls in. */
export function laneOffset(t: Track, u: number, box: number): number {
  const pulled = ease((SWING[0] - Math.abs(u - box)) / (SWING[0] - SWING[1]));
  return pitSide(t) * (lanePath(t, u) + (BOX - MIDDLE) * pulled);
}

/** The outer edge of the pits' ground: a barrier along the slip roads, the garages between them. Never nearer than the circuit's own wall. */
export function outerAt(t: Track, u: number): number {
  const wall = pitWall(t, u);
  const L = laneOf(t);
  if (u <= L.off || u >= L.on) return wall;
  const wide = ease((u + 132) / 14) * (1 - ease((u - 106) / 14));
  return Math.max(wall, lanePath(t, u) + 3.7 + (PAVED - MIDDLE - 3.7) * wide);
}

/** Whether the wall between road and lane stands open there. */
export const openAt = (t: Track, u: number): boolean => outerAt(t, u) > pitWall(t, u) + 0.6 && lanePath(t, u) - 3.3 < pitWall(t, u);
export const gateAt = (t: Track, i: number): boolean => openAt(t, fromLine(t, wrap(i, t.n) * DS));

/** On the slip road or the lane itself, given an offset towards the pits. */
export function onLane(t: Track, u: number, d: number): boolean {
  const L = laneOf(t);
  if (u < L.off || u > L.on) return false;
  return Math.abs(d - lanePath(t, u)) < LANE_HALF + 0.3 || d > pitWall(t, u) + 0.3;
}

const paces = new WeakMap<Track, Float32Array>();
/** The speed to be doing in the lane: what its bends allow, wet or dry, the limit, and in time for both. */
export function lanePace(t: Track, u: number): number {
  const L = laneOf(t);
  if (u < L.off || u > L.on) return 90;
  let v = paces.get(t);
  if (!v) {
    const n = Math.ceil(L.on - L.off) + 1;
    v = new Float32Array(n);
    const side = pitSide(t);
    for (let k = 0; k < n; k++) {
      const at = L.off + k;
      const [a, b, c] = [-6, 0, 6].map(e => side * lanePath(t, clamp(at + e, L.off, L.on)));
      const road = sampleAt(t, t.k, (at + t.length) % t.length);
      const bend = Math.abs(road / Math.max(0.3, 1 - b * road) + (a - 2 * b + c) / 36);
      v[k] = Math.min(75, Math.sqrt((t.def.wet ? 7.5 : 12) / Math.max(1e-4, bend)), at >= L.in && at <= L.out ? PIT_LIMIT : 90);
    }
    for (let k = n - 2; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] ** 2 + 2 * (t.def.wet ? 10 : 17)));
    paces.set(t, v);
  }
  return v[clamp(Math.round(u - L.off), 0, v.length - 1)];
}
