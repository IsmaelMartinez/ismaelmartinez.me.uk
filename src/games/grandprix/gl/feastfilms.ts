/**
 * The pictures of the podium: where the camera is for each of them, in the podium's own metres, as a function of the ceremony, the time and the shape of
 * the screen. Without three.js, so that a test can hold what is to be seen in them.
 */
import { shotAt, STEPS, type Ceremony, type View } from '../ceremony';
import type { P3 } from './figure';
import { clamp } from '../../engine/math';

/** Where the player's car stands, whichever step the player is on: side on, its nose to the left. */
export const CAR = { x: -1.25, z: 3.1 } as const;

export interface Picture { what: View; since: number; from: P3; to: P3; fov: number }
const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
const far = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** For whoever has asked for less motion the camera stands where it was a second into each picture, and only turns. */
export function calmPicture(c: Ceremony, u: number, time: number, aspect: number, stand: -1 | 1): Picture {
  const now = picture(c, u, time, aspect, stand);
  const stood = picture(c, now.since + 1, 0, aspect, stand);
  return { ...now, from: stood.from, fov: stood.fov };
}

/** `u` is a moment of the programme and `time` the clock, which never goes back; `stand` is the side the people in the stands are on, -1 or 1. */
export function picture(c: Ceremony, u: number, time: number, aspect: number, stand: -1 | 1): Picture {
  const tall = aspect < 1;
  const { what, from: since, to: until } = shotAt(c, u, tall);
  const t = u - since;
  /** From nought at the cut to one when it is over, and to and fro for as long as it stands. */
  const v = smooth(since, until, u);
  const wide = Math.min(aspect, 1.78);
  /** So many metres to either side of the middle, and so many up and down, are in the picture; whichever asks for more has its way. */
  const shows = (from: P3, to: P3, half: number, high: number, least = 16, most = 66): Picture => ({ what, since, from, to, fov: clamp((Math.atan(Math.max(high, half / wide) / far(from, to)) * 360) / Math.PI, least, most) });
  const host = Math.max(0, c.story.mine);
  const [one] = STEPS;
  const { h } = one;
  /** A screen held upright has room for two abreast. Whoever it is about is one of them, or a second man would be out of his own podium for most of it: how far to his side it looks, nought when he has won, and how much there is to be seen to either side of that. */
  const aside = tall && host ? STEPS[host].x * 0.5 : 0;
  const two = (half: number): number => (aside ? Math.max(half, 1.32) : half);
  /** One of the three, from a little under his chin, his cup in the picture with him. */
  const alone = (n: number): Picture => {
    const s = STEPS[n];
    const k = clamp(t / 4, 0, 1.5) - 0.4;
    const lone = n ? 0.93 : 0.99;
    return shows([s.x + (n === 1 ? 0.95 : -0.95) + 0.25 * k, s.h + 1.05, 4.3], [s.x + [0, -0.08, 0.08][n], s.h + (n ? 1.38 : 1.52), 0.05], 0.62, lone);
  };
  switch (what) {
    case 'climb': {
      // Up the stairs behind and into the light, between the two halves of the wall.
      return shows([-1.5 + 0.5 * v + aside, 1.95 + 0.35 * v, 4.9], [aside, (aside ? 1.9 : 2.15) + 0.45 * v, -0.6], two(0.66), 1.3 - 0.12 * v);
    }
    case 'given': return tall ? shows([2.6 - 0.3 * v + aside, 2.15, 4.4], [aside || 0.35 - 0.3 * v, 1.95, 0.4], 1.5, 1.5) : shows([3.4 - 0.4 * v, 2.2, 4.3], [0.1, 1.9, 0.3], 2.35, 1.3);
    case 'one': return aside ? shows([aside * (0.5 + 0.2 * v), h + 0.6, 5.4], [aside, h + 0.85, 0], two(0), 1.2) : alone(0);
    case 'two': return alone(1);
    case 'three': return alone(2);
    case 'over': {
      // From behind the winner's shoulder: his people, the road and those in the stand.
      const k = clamp(t / 4, 0, 1.4);
      // An upright screen cannot hold a player who has not won from back there, and from behind him it loses the winner's cup just as it goes up: both from in front.
      if (aside) return shows([aside - stand * (0.5 - 0.15 * k), h + 0.8, 5.6], [aside, h + 1.05, 0], 1.55, 1.5);
      return tall ? shows([-stand * (0.55 - 0.1 * k), h + 2, -2.4], [stand * (stand < 0 ? 0.6 : 1.1), 2.4, 3.4], 1.2, 2.7, 30, 62) : shows([-stand * (1 - 0.25 * k), h + 1.95, -2.4], [stand * (1.6 + 0.4 * k), 2.45, 4], 3.4, 2.15, 30, 62);
    }
    case 'stand': {
      // Through a long lens from over the heads of those by the road.
      const k = Math.sin(t * 0.4) * 0.2;
      return shows([stand * 6.8, 4.1, 12.5], [k + aside, h + 0.85, 0], tall ? 1.5 : 3.1, 1.65, 8, 40);
    }
    case 'crew': {
      // Their faces, from beside the one they are looking up at.
      const s = STEPS[host];
      const k = smooth(0, 5, t);
      // Three ways to look at them, one after another: past his cup, and along the row of faces from either end of his step.
      const which = Math.abs(Math.floor(since * 2.7)) % 3;
      // On an upright screen over one shoulder or the other, or it is their picture and he is nowhere in it.
      if (tall) {
        const side = which ? -1 : 1;
        return shows([s.x + side * (0.62 - 0.1 * k), s.h + 2.05, -1.35], [s.x - side * 0.1, 1.5, 1.85], 0.8, 1.3, 20, 74);
      }
      if (which === 0) return shows([s.x + 0.98 - 0.1 * k, s.h + 1.15 - 0.12 * k, 0.55], [s.x - 0.1, 1.42, 1.75], 1.35, 0.75, 20, 74);
      const side = which === 1 ? 1 : -1;
      return shows([s.x + side * 1.3, s.h + (s.x ? 1.35 : 1.05) - 0.2 * k, 0.7], [s.x - side * (1 - 0.3 * k), 1.45, 1.95], 1.5, 0.8, 20, 74);
    }
    case 'bottles':
      // In among it while the bottles are open. The cups stand on everybody's left meanwhile, so the third man's is the furthest out, and lowest.
      return tall ? shows([0.9 - 0.5 * v, h + 0.5, 6.4], [aside || 0.05, h + 0.95, 0], 1.5, 1.45) : shows([1.9 - 1.1 * v, h + 0.35, 5.7], [0.22, h + 0.93, 0], 3, 1.4, 20, 60);
    case 'hit': return shows([-1.15 + 0.5 * v + aside, h + 0.95, aside ? 5.2 : 4.2], [aside, h + (aside ? 0.95 : 1.2), 0], tall ? two(0.78) : 1.45, tall ? 1.2 : 0.95);
    case 'rest': {
      const a = 0.5 * Math.sin(time * 0.12) - 0.1;
      return shows([Math.sin(a) * 9.4, 2.7, Math.cos(a) * 9.4], [tall ? aside * 1.1 + (aside ? 0.45 : 1.1) * Math.sin(time * 0.21) : 0, tall ? 1.8 : 1.85, 0.2], tall ? 1.7 : 4, tall ? 1.9 : 1.9);
    }
    case 'whole': {
      if (tall) {
        // Two of them at a time, from one side to the other: all three abreast are a strip across the middle of a screen that has height to spare. Over the car, which is out of the picture and not half in it.
        const over = smooth(0.2, Math.max(3, until - since) + 0.4, t);
        const side = aside ? Math.sign(aside) : Math.floor(since) % 2 ? 1 : -1;
        // Never so far to the other side that he is out of it.
        const k = aside ? 0.72 + 0.4 * (Math.floor(since) % 2 ? over : 1 - over) : 1.8 * over - 0.9;
        return shows([side * k * 0.6, 2.5, 5.7], [side * k, 2.05, 0], 1.32, 1.5, 24, 80);
      }
      const a = -0.12 + Math.sin(time * 0.16) * 0.14;
      return shows([Math.sin(a) * 10.4, 2.5, Math.cos(a) * 10.4], [0, 1.75, 0.3], 4.3, 2.1, 20, 74);
    }
    case 'close': {
      // From below and to one side, close enough for faces, and round to the other side.
      const k = smooth(Math.max(since, until - 6), until, u);
      return shows([-1.8 + k * 2.3, h + 0.55 + 0.25 * k, 5.6 - k * 0.7], [-0.02, h + 1.22 - 0.1 * k, 0], 2.95, 1.3, 20, 60);
    }
    default: {
      // One move in from the whole of it, the car in front and the steps still empty.
      const near = 1 - Math.exp(-t / 1.6);
      const a = -0.5 + near * 0.35;
      const d = tall ? 12.4 - near * 1.9 : 15 - near * 4.4;
      return shows([Math.sin(a) * d, 3.3 - near * 0.9, Math.cos(a) * d], [tall ? -0.4 : 0, tall ? 1.5 : 1.35, 0.4], tall ? 3.5 : 4.9, 1.9, 20, 74);
    }
  }
}
