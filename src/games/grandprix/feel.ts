/**
 * What the car tells whoever drives it, worked out once for the eye and the ear: how loud the air and the road are at a speed, how a
 * kerb beats, who is just going by, and what a hand feels. Pure, for `sound.ts`, `gl/camera.ts`, `gl/cars.ts` and `touch.ts`.
 */
import { clamp } from '../engine/math';
import { smooth } from './change';
import { gapTo, type Track } from './track';
import type { Racer } from './race';

/** Metres of kerb to one knock for the ear, and to one for the eye, which is a red block and a white one: 3 to 5 m as painted (`TRACKSIDE`), one figure for all. */
const RIB = 1;
const BLOCK = 4;
/** No faster than this can a picture show it, sixty of them a second and often fewer: beyond it only the sound goes on climbing. */
const SHOWN = 12;
/**
 * Which side of a car is on a kerb, -1 the left and 1 the right, or nought. Two wheels on it with the rest of the car still on the road is
 * how a kerb is used, and `surface` alone, which goes by the middle of the car, says nothing of that. Only the player's wheels are looked at
 * one by one; a rival is where its middle is.
 */
export function kerbOf(c: Pick<Racer, 'surface' | 'under' | 'place'>): -1 | 0 | 1 {
  if (c.surface === 'kerb') return c.place.d < 0 ? -1 : 1;
  if (c.surface !== 'road') return 0;
  const u = c.under;
  return u[1] === 'kerb' || u[3] === 'kerb' ? 1 : u[0] === 'kerb' || u[2] === 'kerb' ? -1 : 0;
}

/** Knocks a second. */
export const kerbHz = (v: number): number => Math.max(0, v) / RIB;
export const kerbSeen = (v: number): number => Math.min(SHOWN, Math.max(0, v) / BLOCK);

/** What lies under and round the player's own engine, as shares of one level. All of it is a function of the car as it is, so nothing here can click. */
export interface Beds {
  wind: number;
  windHz: number;
  road: number;
  roadHz: number;
  kerb: number;
  kerbHz: number;
  slide: number;
  slideHz: number;
  /** How narrow a band the slide is: a squeal on a dry road and a hiss on a wet one. */
  slideQ: number;
}
export const silent = (): Beds => ({ wind: 0, windHz: 500, road: 0, roadHz: 600, kerb: 0, kerbHz: 0, slide: 0, slideHz: 1100, slideQ: 9 });

type Moving = Pick<Racer, 'vx' | 'tow' | 'surface' | 'under' | 'place' | 'slide' | 'scrub' | 'spin' | 'lock'>;
/** Fills `out`, and hands it back. */
export function bedsOf(c: Moving, wet: boolean, inside: boolean, off: boolean, out: Beds): Beds {
  const pace = clamp(c.vx / 90, 0, 1.1);
  // In somebody's slipstream there is a hole in the air, and that is how one hears that one is in it.
  out.wind = 0.55 * pace ** 1.85 * (1 - 0.5 * clamp(c.tow, 0, 1)) * (inside ? 1.25 : 1);
  out.windHz = (460 + 1350 * pace) * (inside ? 1.2 : 1) * (1 - 0.6 * clamp(c.tow, 0, 1));
  out.road = off ? 0 : 0.38 * pace ** 1.6 * (c.surface === 'paving' ? 1.5 : 1);
  out.roadHz = 560 + 640 * pace;
  out.kerb = kerbOf(c) ? 1.5 * clamp(c.vx / 20, 0, 1) * (0.75 + 0.5 * pace) : 0;
  out.kerbHz = kerbHz(c.vx);
  // It begins as a murmur while there is still something to be done about it.
  const much = clamp((Math.max(c.slide, c.scrub * 0.85, c.spin * 0.7, c.lock * 0.9) - 0.2) * 1.35, 0, 1) * clamp(c.vx / 14, 0, 1);
  out.slide = off ? 0 : much ** 1.25 * (wet ? 1.7 : 6);
  out.slideHz = wet ? 2500 + 900 * much : 960 + 330 * much;
  out.slideQ = wet ? 1.4 : 9;
  return out;
}

/** What is left of the player's own engine once the air is roaring past it. */
export const airOver = (v: number): number => 1 - 0.2 * smooth(50, 88, v);
/** How much louder a car is this close, d metres, than by its distance alone; from forty metres on nothing is added, so that the field as a whole is no louder. */
export const closeBy = (d: number): number => 1 + 1.35 / (1 + (d / 9) ** 4);
/** And what is left of the player's own meanwhile. */
export const makesWay = (d: number): number => 1 - 0.27 * (1 - smooth(4, 9, d));

/** Seconds before two cars are level that the rush of air begins, so that it is at its loudest as they are. */
export const LEAD = 0.09;
/** A car goes by no closer to its last time than this, s, no wider than that, m, and no slower, m/s. */
const PASSING = { again: 1.5, wide: 5, slow: 3 } as const;
/**
 * Listens for cars going by, either way: `heard` is told on which side of the player it is, 1 for the right, how hard the air was
 * parted, 0 to 1, and which car it was. Positions are all it goes by, so that nobody has to tell it anything.
 */
export function createPassing(heard: (side: 1 | -1, much: number, car: number) => void): { step(t: Pick<Track, 'length'>, cars: readonly Racer[], player: number, dt: number): void; forget(): void } {
  const was: number[] = [];
  const since: number[] = [];
  return {
    step(t, cars, player, dt) {
      const me = cars[player];
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k];
        if (k === player) continue;
        since[k] = (since[k] ?? 9) + dt;
        const faster = me.vx - c.vx;
        const gap = gapTo(me.place.s, c.place.s, t.length) - faster * LEAD;
        const before = was[k] ?? NaN;
        was[k] = gap;
        // One that is somewhere else all of a sudden was put there.
        if (!(before * gap < 0) || Math.abs(before) > 8 || Math.abs(gap) > 8 || since[k] < PASSING.again) continue;
        const side = c.place.d - me.place.d;
        if (Math.abs(faster) < PASSING.slow || Math.abs(side) > PASSING.wide || Boolean(c.pit) !== Boolean(me.pit)) continue;
        since[k] = 0;
        heard(side < 0 ? -1 : 1, (0.35 + 0.65 * clamp((Math.abs(faster) - PASSING.slow) / 17, 0, 1)) * (1 - 0.07 * Math.abs(side)), k);
      }
    },
    forget() {
      was.length = since.length = 0;
    }
  };
}

/** The revs somebody `k` places from anywhere is playing with at the lights: little to begin with, and nearly all there is of them as the last of the five comes on. */
export function revving(k: number, lights: number, clock: number): number {
  const beat = Math.sin(clock * (4.1 + (k % 5) * 0.7) + k * 1.9) + 0.6 * Math.sin(clock * (7.3 + (k % 3)) + k);
  const up = clamp(lights / 5, 0, 1);
  return 5600 + 3400 * up + (700 + 900 * up) * beat;
}

// ---- what the picture does -------------------------------------------------------

/** A knock, `t` seconds after it: there in a twentieth of a second and gone in a quarter, one swing and no tremble. */
export const blowAt = (t: number): number => smooth(0, 0.045, t) * (1 - smooth(0.06, 0.27, t));

/**
 * Which way the player's car was knocked, ahead and to its right, one metre long: away from whoever is up against it, or from the wall it
 * is beside, or back, if it ran into something else. The knock itself does not say.
 */
export function blowFrom(t: Pick<Track, 'length' | 'wallL' | 'wallR'>, me: Racer, cars: readonly Racer[], out: [number, number]): [number, number] {
  let near = 1.5;
  out[0] = -1;
  out[1] = 0;
  for (const c of cars) {
    if (c === me || Boolean(c.pit) !== Boolean(me.pit)) continue;
    // In lengths and widths of a car: whichever is the greater is the way they met.
    const long = gapTo(me.place.s, c.place.s, t.length) / 5;
    const wide = (c.place.d - me.place.d) / 1.9;
    const off = Math.max(Math.abs(long), Math.abs(wide));
    if (off >= near) continue;
    near = off;
    const by = Math.hypot(long ** 3, wide ** 3) || 1;
    out[0] = -(long ** 3) / by;
    out[1] = -(wide ** 3) / by;
  }
  if (near < 1.5) return out;
  const side = me.place.d < 0 ? -1 : 1;
  if ((side < 0 ? t.wallL : t.wallR)[me.place.i] - Math.abs(me.place.d) < 2.8) {
    out[0] = -0.3;
    out[1] = -0.95 * side;
  }
  return out;
}

/** The boost's push, `t` seconds after it was pressed: whoever watches from behind is left a third of a metre further back for a moment, and the car lifts its nose. */
export const pushAt = (t: number): number => smooth(0, 0.13, t) * (1 - smooth(0.24, 0.85, t));

/** One block of a kerb under the wheels: up and down again as `turn` goes from one whole number to the next, and never below the road. */
export const thump = (turn: number): number => 0.5 - 0.5 * Math.cos(2 * Math.PI * turn);

/** How much of the ghost is left to see from near to far: it never stands between the driver and the road. */
const GHOST_FAINT = 0.05;
const ease = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 0 to 1, by the metres from the ghost to the player's car and from the ghost to whoever is looking: the nearer of the two has it. */
export const ghostShow = (car: number, eye: number): number => GHOST_FAINT + (1 - GHOST_FAINT) * Math.min(ease(4, 28, car), ease(7, 24, eye));
