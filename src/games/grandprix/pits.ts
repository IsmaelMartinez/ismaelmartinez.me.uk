/**
 * The pit lane: a road of its own beyond the wall of the start straight, the
 * same shape at every circuit. The rules drive cars down it and the renderer
 * paves it, both from here. DOM-free.
 */
import { clamp } from '../engine/math';
import { sampleAt, wrap, DS, type Track } from './track';

/** Metres from the start line, negative before it: where a car leaves the road, is in the lane, leaves it, and is back. */
export const LANE = { off: -222, in: -176, out: 112, on: 160 } as const;
/** The lane's middle and the boxes', metres beyond the wall, and how wide the paving is. */
const MIDDLE = 2.35;
export const BOX = 5.4;
export const PAVED = 8.8;
/** m/s: 100 km/h, brisker than the real thing so that a stop is never dull. */
export const PIT_LIMIT = 28;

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

/** Offset from the centreline of a car in the lane, `u` metres from the line; `box` is where it pulls in. */
export function laneOffset(t: Track, u: number, box: number): number {
  const wall = sampleAt(t, pitSide(t) < 0 ? t.wallL : t.wallR, (u + t.length) % t.length);
  const road = t.half - 1.6;
  const inside = u < 0 ? ease((u - LANE.off) / (LANE.in - LANE.off)) : 1 - ease((u - LANE.out) / (LANE.on - LANE.out));
  const pulled = ease(1 - (Math.abs(u - box) - 2) / 11);
  return pitSide(t) * (road + (wall + MIDDLE + (BOX - MIDDLE) * pulled - road) * inside);
}

/** Whether the wall at sample i stands open for cars to go in or come out. */
export function gateAt(t: Track, i: number): boolean {
  const u = fromLine(t, wrap(i, t.n) * DS);
  return (u > LANE.off + 8 && u < LANE.in + 2) || (u > LANE.out - 2 && u < LANE.on - 8);
}
