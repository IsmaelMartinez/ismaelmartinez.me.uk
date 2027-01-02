/**
 * The end of a good race: the car stands at the board with its place on it, and its driver beside it with the crew round him, one of whom lays a hand on his
 * shoulder. Nobody climbs out, runs or waves: all of them wear recorded movement (`motion.ts`), and there is the one gesture. This says who stands where,
 * what is seen and what is heard; `gl/home.ts` only draws it. DOM-free.
 *
 * In metres round the car: x ahead, y up and z towards the garages, whichever side those are on.
 */
import { clamp } from '../engine/math';
import type { Hold, Take } from './gl/figure';
import { dice, shuffled } from './keys';
import { AT, eased, moment, WIDE, type Spot, type Takes } from './motion';

export type P3 = [number, number, number];
export type Place = 1 | 2 | 3;

/** From the wheel of a car in the lane to that of the next one behind it. */
export const APART = 7.6;
/** Where the boards stand beside the noses of the three. */
export const BOARD = { x: 2.05, z: 1.7 } as const;
/** The middle between the driver and whoever greets him. */
export const MEET = { x: -0.1, z: 2.05 } as const;
/** Where the others stand about: clear of the wheels, the board and the camera, whichever way round the two of them are. */
const ROUND = [[-1.25, 1.42], [-0.72, 1.14], [0.42, 1.14], [1.0, 1.42]] as const;
/** What they do there, and from how far into it, so that no two are at the same place in the same take. */
const DOES = [['listens', 0], ['waits', 1.4], ['listens', 3.1], ['stands', 4.2]] as const;
/** The driver, whoever greets him, and the rest. */
export const PEOPLE = 2 + ROUND.length;
/** When the hand sets off for the shoulder and when it lies there. */
export const LANDS = [0.3, 1.15] as const;
/** Where it lies: so far out from the joint and over it, and which way its fingers dip. */
const LIES = { out: 0.12, up: 0.045, dips: 0.02 } as const;

interface Standing extends Spot { take: 'listens' | 'waits' | 'stands'; from: number }
export interface Arrival {
  place: Place;
  /** Seconds until the picture goes on to the podium. */
  lasts: number;
  /** The two of them the other way round. */
  flip: boolean;
  others: Standing[];
}

export function createArrival(seed: number, place: Place): Arrival {
  const roll = dice(seed + 77);
  const flip = roll() < 0.5;
  const does = shuffled(DOES, roll);
  return {
    place, flip, lasts: 4.15,
    others: ROUND.map(([x, z], n) => ({ x, z, a: Math.atan2(MEET.z - z, MEET.x - x), take: does[n][0], from: does[n][1], flip: roll() < 0.5 }))
  };
}

const room = Array.from({ length: PEOPLE }, () => new Float32Array(WIDE));
/** What the `n`th of them does `t` seconds in: the driver is 0. What comes back is good until the next time he is asked for. */
export function wornBy(p: Arrival, takes: Takes, n: number, t: number): Take & { hold?: [Hold | null, Hold | null] } {
  if (n < 2) {
    const r = takes[n ? 'greets' : 'met'];
    return { row: moment(r, t, { ...MEET, a: p.flip ? Math.PI : 0, flip: p.flip }, room[n]), legs: r.legs, grip: [0.6, 0.6] };
  }
  const o = p.others[n - 2];
  const r = takes[o.take];
  return { row: moment(r, t + o.from, o, room[n]), legs: r.legs, grip: [0.6, 0.6] };
}
/** The hand on the driver's shoulder, for whoever greets him: `shoulder` is the nearer one of his, and `row` what the other is doing. */
export function laid(p: Arrival, row: Float32Array, shoulder: P3, t: number): [Hold | null, Hold | null] {
  const [x, z] = [row[AT.hips] - shoulder[0], row[AT.hips + 2] - shoulder[2]];
  const far = Math.hypot(x, z);
  const [ux, uz] = [x / far, z / far];
  const hold: Hold = { at: [shoulder[0] + ux * LIES.out, shoulder[1] + LIES.up, shoulder[2] + uz * LIES.out], much: eased(LANDS[0], LANDS[1], t), along: [-ux, LIES.dips, -uz] };
  return HAND === (p.flip ? 1 : 0) ? [hold, null] : [null, hold];
}
/** The hand it was in the recording, and the shoulder it was laid on: 0 the left. */
export const HAND: number = 1;
export const SHOULDER: number = 0;

// ---- the pictures and the sounds ------------------------------------------------------

export interface Shot { from: number; eye: P3; eye2: P3; at: P3; at2: P3; /** Half of how much of the car's length has to be in it, metres, and half its height. */ wide: number; tall: number }
/** The two of them, and then all of it from straight across the lane, where neither of them stands in front of the other: the car, its board and everybody round him. Each is one slow move. */
export const shotsOf = (p: Arrival): Shot[] => {
  const q = p.flip ? -1 : 1;
  const { x, z } = MEET;
  return [
    { from: 0, eye: [x + q * 0.62, 1.5, z + 1.95], eye2: [x + q * 0.5, 1.5, z + 1.8], at: [x, 1.27, z - 0.05], at2: [x, 1.3, z - 0.05], wide: 0.95, tall: 0.62 },
    { from: 2.35, eye: [0.75, 1.5, 6.1], eye2: [0.6, 1.45, 5.8], at: [0.5, 0.98, 1], at2: [0.45, 1, 1], wide: 2.2, tall: 1.2 }
  ];
};

const between = (a: P3, b: P3, f: number): P3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
/** Where one stands for it at `t`, in the car's own metres, and with what lens: as much of it in the picture however the screen is held. */
export function viewAt(p: Arrival, shots: readonly Shot[], t: number, aspect: number, calm = false): { shot: number; eye: P3; at: P3; fov: number } {
  let shot = 0;
  while (shot < shots.length - 1 && t >= shots[shot + 1].from) shot++;
  const it = shots[shot];
  const f = clamp((t - it.from) / ((shots[shot + 1]?.from ?? p.lasts) - it.from), 0, 1);
  // For whoever is calm the camera stands still.
  const [eye, at] = [between(it.eye, it.eye2, calm ? 0.5 : f), between(it.at, it.at2, calm ? 0.5 : f)];
  const far = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
  return { shot, eye, at, fov: clamp((Math.max(Math.atan(it.tall / far), Math.atan(it.wide / far / Math.min(aspect, 1.78))) * 360) / Math.PI, 16, 66) };
}

export type Noise = 'tick' | 'slap' | 'roar';
/** What is to be heard, and when: the stands, an engine that cools, and the hand on the shoulder. */
export const noisesOf = (): { at: number; what: Noise }[] => [{ at: 0.05, what: 'roar' }, { at: 0.5, what: 'tick' }, { at: 0.95, what: 'tick' }, { at: LANDS[1] - 0.12, what: 'slap' }, { at: 1.7, what: 'tick' }, { at: 2.9, what: 'tick' }];
/** How stirred the people in the stands are by it, from 0 to 1. */
export const stirsAt = (p: Arrival, t: number): number => 1 - 0.3 * eased(1, p.lasts, t) * (p.place === 1 ? 1 : 1.5);
