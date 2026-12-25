/**
 * A wheel change, second by second: where the old wheel, the new one, the gun and
 * the three people at that corner are. No drawing in here, so that a test can
 * hold it to the one rule that matters, which is that nothing passes through
 * anything else (`tests/games/grandprix-change.test.ts`).
 *
 * Every place is measured from the hub: `x` towards the near end of the car,
 * where the gunner kneels, `y` up from the ground, `z` out from the car.
 */
import { clamp } from '../engine/math';

export type P3 = [number, number, number];

export const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
export const mix = (a: P3, b: P3, q: number): P3 => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];

/** Each corner is a beat behind the one before. */
export const LAG = 0.04;
/** The car's own wheel is off it between these, and it is the crew's wheels that are drawn. */
export const OFF = 1.14;
export const ON = 2.12;
export const wheelOff = (e: number, corner: number): boolean => e - corner * LAG > OFF && e - corner * LAG < ON;

/** From the middle of the gun to the end of its socket, and to the butt. */
export const GUN = { nose: 0.29, tail: 0.165, r: 0.07 };
/** How far out from the middle of the wheel its nut is, for a front and a rear. */
const NUT = { front: 0.135, rear: 0.17 };

/** As far as a hand gets from its owner's middle, leaning over. */
export const REACH = 0.82;

export interface Post {
  x: number;
  z: number;
  /** Turned from facing the car, towards its near end. */
  turn: number;
  hip: number;
  lean: number;
  /** Their hands, the one nearer the end of the car first, or null when they have nothing to do. */
  hands: [P3, P3] | null;
}

export interface Corner {
  old: { at: P3; tip: number } | null;
  fresh: { at: P3; turn: number } | null;
  gun: { at: P3; turn: number };
  gunner: Post;
  puller: Post;
  fitter: Post;
}

/** `e` seconds into a stop, at the `corner`th wheel. `y` is the height of the hub, `r` and `half` the wheel's size, `close` how far in the crew may stand. */
export function wheelwork(e: number, corner: number, rear: boolean, y: number, r: number, half: number, close: number): Corner {
  const q = e - corner * LAG;
  const nut = (rear ? NUT.rear : NUT.front) + GUN.nose;
  const first = smooth(0.5, 0.66, q) - smooth(0.98, 1.1, q);
  const again = smooth(2.16, 2.3, q) - smooth(2.82, 2.95, q);
  const on = Math.max(first, again);
  // Between the two it waits beside the wheel, not in front of it: a wheel has to come past.
  const rest: P3 = [r + 0.3, y + 0.1, nut + 0.15];
  // Straight back off the nut before it goes to the side, and straight on to it.
  const back = Math.min(1, on * 2);
  const gunAt: P3 = [rest[0] * (1 - back), rest[1] + (y - rest[1]) * back, rest[2] - Math.max(0, on - 0.5) * 2 * 0.15];
  if (on > 0.97) gunAt[1] += Math.sin(q * 190) * 0.004;
  const done = q > 3;
  const grip = (at: P3): [P3, P3] => [[at[0] + r + 0.05, at[1] + 0.04, at[2] + 0.03], [at[0] - r - 0.05, at[1] + 0.04, at[2] + 0.03]];

  // Off: straight out along the axle, back a pace with it, then over on to its face.
  const out = smooth(OFF, 1.52, q);
  const down = smooth(1.56, 2.0, q);
  const away = 1.02 + half;
  const lies: P3 = [0.1 * down, (y + 0.05 * out) * (1 - down) + (half + 0.01) * down + Math.sin(down * Math.PI) * 0.07, away * out + 0.42 * down];
  const free = q > 2.15;
  // A step ahead of the wheel, or it would be through their shins, but never further than their arms.
  const backs = clamp(away * smooth(OFF - 0.05, 1.45, q), lies[2], lies[2] + 0.1) + half + 0.4;

  // On: in from the side while the old one is going down, square to the axle, and home along it.
  const across = smooth(1.42, 1.8, q);
  const home = smooth(1.8, ON, q);
  const start: P3 = [-(2 * r + 0.2), Math.max(r + 0.03, y - 0.02), half + 0.46];
  const ready: P3 = [0, y, half + 0.3];
  const brings = mix(mix(start, ready, across), [0, y, 0], home);
  const letGo = q > 2.42;

  return {
    old: q > OFF ? { at: lies, tip: down } : null,
    fresh: q < ON ? { at: brings, turn: 0.3 * (1 - across) } : null,
    gun: { at: gunAt, turn: 0.55 * (1 - back) },
    gunner: {
      x: r + 0.33, z: 0.62 + 0.55 * (1 - close), turn: -0.62, hip: done ? 0.9 : 0.5, lean: done ? 0.03 : 0.2 + on * 0.24,
      hands: [[gunAt[0] + 0.05, gunAt[1] - 0.12, gunAt[2] + 0.07], [gunAt[0] - 0.02, gunAt[1] + 0.05, gunAt[2] - 0.05]]
    },
    puller: {
      x: lies[0] - (free ? 0.35 : 0), z: backs + (q < OFF ? 0.7 * (1 - close) : 0), turn: 0,
      hip: free ? 0.92 : down > 0.1 ? 0.62 : out > 0.8 ? 0.84 : 0.66, lean: free ? 0.04 : down > 0.1 ? 0.75 : out > 0.8 ? 0.2 : 0.42,
      hands: free ? null : down > 0.5 ? [[lies[0] + r + 0.02, lies[1] + 0.04, lies[2] + 0.06], [lies[0] - r - 0.02, lies[1] + 0.04, lies[2] + 0.06]] : grip(q < OFF ? [0, y, half * 0.5] : lies)
    },
    fitter: {
      x: letGo ? -0.8 : brings[0] - 0.18, z: Math.max(brings[2] + half + 0.3, 0.62) + (letGo ? 0.3 : 0) + 0.5 * (1 - close) * (letGo ? 1 : 0.3), turn: letGo ? 0 : -0.4,
      hip: letGo ? 0.92 : 0.68, lean: letGo ? 0.04 : 0.42, hands: letGo ? null : grip(brings)
    }
  };
}
