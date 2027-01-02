/**
 * Recorded movement: what people really did in front of a motion capture, for the scenes after the flag. Arms set by hand were tried for months and looked
 * like a robot dancing, so those who stand about there wear a recording, and only a hand that holds something is told where to be. DOM-free.
 *
 * `scripts/grandprix/takes.mjs` cuts and packs the takes and says what is in a moment of one; `gl/figure.ts` puts one on. The recordings are the Carnegie Mellon
 * database's, credited in the how-to.
 */
import { clamp } from '../engine/math';

/** What the database asks to have said of it. */
export const MOTION_CREDIT = 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.';

/** Numbers to a moment, and where in it things are. */
export const WIDE = 63;
export const AT = { hips: 0, pelvis: 3, chest: 9, head: 15, arms: 21, legs: 45 } as const;
/** From one arm, and from one leg, to the other. */
export const [ARM, LEG] = [12, 9];

/** Somebody met by somebody who lays a hand on his shoulder, those two together; three ways to stand about; and a weight pressed from the chest to over the head. */
export type TakeName = 'met' | 'greets' | 'listens' | 'waits' | 'stands' | 'lifts';
export interface Recorded {
  fps: number;
  /** How long the legs of whoever it was are, hip to ankle. */
  legs: number;
  count: number;
  /** Its end runs into its beginning. */
  round: boolean;
  rows: Float32Array;
}
export type Takes = Record<TakeName, Recorded>;

/** What the packed file says of itself. */
export interface TakesHead { fps: number; step: number; takes: Record<TakeName, { first: number; count: number; legs: number; round?: boolean }> }
export const takesOf = ({ fps, step, takes }: TakesHead, rows: ArrayLike<number>): Takes => Object.fromEntries(Object.entries(takes).map(([name, t]) => [name, {
  fps, legs: t.legs, count: t.count, round: Boolean(t.round), rows: Float32Array.from({ length: t.count * WIDE }, (_, k) => rows[t.first * WIDE + k] * step)
}])) as Takes;

/** Where somebody stands and which way he faces, along (cos a, sin a). `flip` has him do it with the other hand. */
export interface Spot { x: number; z: number; a: number; flip?: boolean }

/** Where in a moment each vector comes from in one that is flipped: the left arm from the right one, and the legs the same. */
const other = (q: number): number => (q >= AT.legs ? AT.legs + ((q - AT.legs + LEG) % (2 * LEG)) : q >= AT.arms ? AT.arms + ((q - AT.arms + ARM) % (2 * ARM)) : q);

/** The moment `t` seconds into a take, by somebody who stands at `at`. One that does not go round stays at its end. */
export function moment(r: Recorded, t: number, at: Spot, out: Float32Array): Float32Array {
  const k = r.round ? (((t * r.fps) % r.count) + r.count) % r.count : clamp(t * r.fps, 0, r.count - 1);
  const a = Math.floor(k) * WIDE;
  const b = (r.round ? (Math.floor(k) + 1) % r.count : Math.min(r.count - 1, Math.floor(k) + 1)) * WIDE;
  const f = k % 1;
  const [ahead, left] = [Math.cos(at.a), Math.sin(at.a)];
  for (let q = 0; q < WIDE; q += 3) {
    const s = at.flip ? other(q) : q;
    const x = (r.rows[a + s] + (r.rows[b + s] - r.rows[a + s]) * f) * (at.flip ? -1 : 1);
    const z = r.rows[a + s + 2] + (r.rows[b + s + 2] - r.rows[a + s + 2]) * f;
    const place = q === AT.hips || q === AT.legs || q === AT.legs + LEG;
    out[q] = x * left + z * ahead + (place ? at.x : 0);
    out[q + 1] = r.rows[a + s + 1] + (r.rows[b + s + 1] - r.rows[a + s + 1]) * f;
    out[q + 2] = z * left - x * ahead + (place ? at.z : 0);
  }
  return out;
}

/** Turns the head so much further round, to his right as `a` grows: for whoever has somebody to look at. */
export function turnHead(row: Float32Array, by: number): void {
  const [c, s] = [Math.cos(by), Math.sin(by)];
  for (const q of [AT.head, AT.head + 3]) {
    const [x, z] = [row[q], row[q + 2]];
    row[q] = x * c - z * s;
    row[q + 2] = z * c + x * s;
  }
}
/** Lifts the chin so much, or lowers it if less than nought: for whoever looks up at a podium. */
export function lifts(row: Float32Array, by: number): void {
  const [c, s] = [Math.cos(by), Math.sin(by)];
  for (let k = 0; k < 3; k++) {
    const [up, front] = [row[AT.head + k], row[AT.head + 3 + k]];
    row[AT.head + k] = up * c - front * s;
    row[AT.head + 3 + k] = front * c + up * s;
  }
}
/** Has the head go along with the chest, and no more than `much` of what it did in the recording: whoever that was had other things to look at, and no camera. */
export function steadies(row: Float32Array, much: number): void {
  const on = Math.atan2(row[AT.chest + 5], row[AT.chest + 3]);
  const off = facesOf(row) - on;
  const yaw = on + Math.atan2(Math.sin(off), Math.cos(off)) * much;
  const pitch = Math.asin(clamp(row[AT.head + 4], -1, 1)) * much;
  const [c, s, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  // How far it hung to one side, out to its right.
  const roll = Math.asin(clamp(-row[AT.head] * Math.sin(facesOf(row)) + row[AT.head + 2] * Math.cos(facesOf(row)), -1, 1)) * much * 0.5;
  const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
  row[AT.head] = -sp * c * cr - s * sr;
  row[AT.head + 1] = cp * cr;
  row[AT.head + 2] = -sp * s * cr + c * sr;
  row[AT.head + 3] = cp * c;
  row[AT.head + 4] = sp;
  row[AT.head + 5] = cp * s;
}
/** Which way the head faces. */
export const facesOf = (row: Float32Array): number => Math.atan2(row[AT.head + 5], row[AT.head + 3]);

/** From 0 to 1 as a limb goes there by itself: no jolt at either end. */
export const eased = (from: number, to: number, t: number): number => {
  const f = clamp((t - from) / (to - from), 0, 1);
  return f * f * f * (f * (6 * f - 15) + 10);
};
