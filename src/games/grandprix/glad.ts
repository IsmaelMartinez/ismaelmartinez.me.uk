/**
 * How glad a driver is in the car on the way round after the flag: what each arm does, and the helmet with it, as a plain function of
 * time and a seed. DOM-free. In the car's own metres: x ahead, y up, and z out from the middle on the side of the arm it is about.
 */
import { createLine, dice, shuffled, type Line } from './keys';

/** 1 for a third place or a second, 2 for a win, 3 for a title; 0 for points and -1 for none. */
export type Joy = -1 | 0 | 1 | 2 | 3;
/** Left and right, as the driver has them. */
export type Hand = 0 | 1;

export interface ArmPose {
  /** 0 on the wheel, 1 where the rest of this says. */
  off: number;
  /** The wrist. */
  x: number; y: number; z: number;
  /** Which way the palm faces, and where the elbow goes from the line between shoulder and wrist; neither has to be of any length. */
  px: number; py: number; pz: number;
  ex: number; ey: number; ez: number;
  /** The hand on its wrist: forwards from the palm's side of it, and towards the thumb, radians. */
  flex: number; side: number;
  /** Fingers from round a handle (0) to flat (1), and how much of that the first of them does by itself. */
  open: number; point: number;
  /** How far the shoulder is up and forward with it, 0 to 1. */
  lift: number;
}
const FREE: ArmPose = { off: 0, x: 0.22, y: 0.74, z: 0.22, px: 0.2, py: -0.2, pz: -1, ex: 0.7, ey: -0.4, ez: 0.6, flex: 0, side: 0, open: 0, point: 0, lift: 0 };
const PARTS = Object.keys(FREE) as (keyof ArmPose)[];
/** How fast each of them answers and how firmly: an arm is heavy, a hand comes after it, and nothing goes past the wheel it is put back on. */
const WEIGHT: Record<keyof ArmPose, [number, number]> = {
  off: [15, 1], x: [15, 0.7], y: [15, 0.62], z: [14, 0.66], px: [13, 0.9], py: [13, 0.9], pz: [13, 0.9], ex: [11, 1], ey: [11, 1], ez: [11, 1],
  flex: [15, 0.42], side: [13, 0.38], open: [17, 0.95], point: [17, 0.95], lift: [11, 0.75]
};

export interface GladPose {
  arms: [ArmPose, ArmPose];
  /** The helmet: turned to the right, nose up, and over to the right, radians. */
  turn: number; nod: number; tip: number;
  /** The first two fingers of each hand off the rim while the hand stays on it, 0 to 1. */
  flick?: [number, number];
}
export interface Glad {
  /** What was drawn for this race, in order: what it is, from when to when, and with which hand (2 for both). */
  acts: { what: Act; at: number; to: number; hand: Hand | 2 }[];
  /** Seconds in, and how much of a chance there is to let go of the wheel altogether, 0 to 1. What comes back is the same object each time. */
  at(t: number, free: number): GladPose;
  /** The last that was asked for. */
  pose: GladPose;
}

export type Act = 'pump' | 'punch' | 'wave' | 'one' | 'lid' | 'side' | 'shake' | 'arms' | 'claps' | 'hold' | 'point' | 'thanks' | 'shakes' | 'nods';

type Go = Partial<Record<keyof ArmPose, number>>;
interface Pen {
  arm(h: Hand, at: number, go: Go, quick?: number, firm?: number): void;
  turn: Line; nod: Line; tip: Line;
  roll(): number;
  /** From `a` to `b`, by chance. */
  some(a: number, b: number): number;
  /** How large it all is, and how quick. */
  size: number; pace: number;
}

/** How a fist is turned, an open hand to the people beside the road, and one that lies on something. */
const FIST: Go = { px: 0.25, py: -0.1, pz: -1, ex: 0.75, ey: -0.45, ez: 0.65, open: 0, point: 0, flex: 0, side: 0 };
const OPEN: Go = { px: 0.35, py: -0.1, pz: 1, ex: 0.6, ey: -0.6, ez: 0.7, open: 1, point: 0, flex: 0, side: 0 };
/** Up in front of the visor, where anything thrown upwards begins. */
const COCKED: Go = { off: 1, x: 0.2, y: 0.82, z: 0.23 };
/** As high as an arm goes. */
const TOP = { x: 0.07, y: 1.09, z: 0.25 };

/** Back to the wheel, over the rim of the cockpit and down on to it from above. */
function home(p: Pen, h: Hand, at: number): number {
  p.arm(h, at, { x: 0.2, y: 0.8, z: 0.22, lift: 0.2, flex: 0, side: 0, px: 0.1, py: -0.3, pz: -0.9 }, 11, 0.95);
  p.arm(h, at + 0.16, { open: 0.35, point: 0, ex: 0.3, ey: -0.8, ez: 0.4 }, 10, 1);
  p.arm(h, at + 0.24, { off: 0 }, 12, 1);
  p.arm(h, at + 0.36, { open: 0, lift: 0 }, 16, 1);
  return at + 0.62;
}
const mirror = (h: Hand): number => (h ? 1 : -1);

/** Each writes itself down from `at` on, for one hand, and says when it is over. */
const ACTS: Record<Act, (p: Pen, at: number, h: Hand) => number> = {
  /** Two to four with the fist, from the elbow, none as large as the one before it but perhaps the last. */
  pump(p, at, h) {
    const n = 2 + Math.floor(p.roll() * 2.4 * p.size);
    let t = at;
    p.arm(h, t, { ...FIST, ...COCKED, y: 0.79, lift: 0.1 }, 13);
    p.nod.to(t, -0.12);
    t += 0.24 / p.pace;
    for (let k = 0; k < n; k++) {
      const big = p.size * (k === n - 1 && p.roll() < 0.5 ? 1.05 : 1 - 0.13 * k) * p.some(0.92, 1.04);
      const up = 0.8 + 0.29 * Math.min(1.06, big);
      p.arm(h, t, { x: TOP.x + p.some(-0.02, 0.03), y: up, z: TOP.z + p.some(-0.03, 0.04), lift: 1, flex: -0.12 }, 19, 0.6);
      p.nod.to(t + 0.04, 0.2 * big, 12, 0.6);
      p.tip.to(t + 0.03, 0.07 * mirror(h) * big);
      t += p.some(0.24, 0.31) / p.pace;
      if (k === n - 1) break;
      // The elbow is pulled in and down, and that is the half of it one feels.
      p.arm(h, t, { x: 0.19, y: up - p.some(0.17, 0.24), z: 0.22, lift: 0.35, flex: 0.18 }, 17, 0.72);
      p.nod.to(t + 0.05, -0.1 * big, 13, 0.7);
      t += p.some(0.19, 0.27) / p.pace;
    }
    // Left up there for a moment, and still not quite at rest.
    const holds = p.some(0.25, 0.8) * p.size;
    for (let k = 1; k * 0.24 < holds; k++) p.arm(h, t + k * 0.24, { y: 1.06 + p.some(-0.03, 0.03), x: TOP.x + p.some(-0.02, 0.03) }, 12, 0.7);
    p.nod.to(t + holds * 0.6, 0.02);
    p.tip.to(t + holds, 0);
    return home(p, h, t + holds);
  },
  /** One and no more: drawn back for a long time and thrown as high as it goes, where it shakes. */
  punch(p, at, h) {
    p.arm(h, at, { ...FIST, ...COCKED, x: 0.24, y: 0.76, z: 0.2, flex: 0.25 }, 9, 0.95);
    p.nod.to(at + 0.05, -0.24, 8, 0.95);
    const t = at + p.some(0.38, 0.55) / p.pace;
    p.arm(h, t, { x: TOP.x - 0.01, y: TOP.y + 0.015 * p.size, z: 0.235, lift: 1, flex: -0.15 }, 24, 0.56);
    p.nod.to(t + 0.03, 0.27, 13, 0.55);
    const holds = p.some(0.7, 1.25);
    for (let k = 2; k * 0.13 < holds; k++) p.arm(h, t + k * 0.13, { x: TOP.x + (k % 2 ? 0.028 : -0.018) * p.some(0.5, 1.2), y: TOP.y - 0.012 * k * 0.3 }, 22, 0.6);
    p.nod.to(t + holds * 0.7, 0.05);
    return home(p, h, t + holds);
  },
  /** To the people on that side, from the elbow, the hand coming after it. */
  wave(p, at, h) {
    const n = 4 + Math.floor(p.roll() * 4);
    p.arm(h, at, { ...COCKED, ...FIST }, 12);
    let t = at + 0.14 / p.pace;
    p.arm(h, t, { ...OPEN, x: 0.12, y: 1.03, z: 0.3, lift: 0.85 }, 12, 0.7);
    p.turn.to(t, mirror(h) * p.some(0.42, 0.62), 8, 0.85);
    p.tip.to(t + 0.1, mirror(h) * 0.09);
    p.nod.to(t, 0.06);
    t += 0.26 / p.pace;
    const wide = p.some(0.085, 0.125) * (0.7 + 0.3 * p.size);
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? -1 : 1;
      const by = wide * p.some(0.82, 1.12) * (k > n - 3 ? 0.7 : 1);
      p.arm(h, t, { z: 0.31 + s * by, y: 1.05 - (s > 0 ? 0.045 : 0), x: 0.11 + p.some(-0.01, 0.02) }, 13, 0.7);
      p.arm(h, t + 0.09, { side: s * -0.4 }, 14, 0.5);
      t += p.some(0.2, 0.27) / p.pace;
    }
    p.arm(h, t, { side: 0 });
    p.turn.to(t, 0, 7, 0.9);
    p.tip.to(t, 0);
    return home(p, h, t + 0.05);
  },
  /** Number one, with the finger, and said again. */
  one(p, at, h) {
    p.arm(h, at, { ...FIST, ...COCKED }, 12);
    p.arm(h, at + 0.1, { point: 1, px: 0.9, pz: -0.25 }, 13);
    let t = at + 0.22 / p.pace;
    p.arm(h, t, { x: 0.12, y: 1.05, z: 0.235, lift: 0.9 }, 15, 0.62);
    p.nod.to(t, 0.14);
    t += p.some(0.4, 0.6);
    const n = 2 + Math.floor(p.roll() * 3);
    for (let k = 0; k < n; k++) {
      p.arm(h, t, { x: 0.2, y: 1.0, flex: 0.2 }, 18, 0.7);
      p.nod.to(t + 0.03, -0.03, 14);
      p.arm(h, t + 0.17 / p.pace, { x: 0.1, y: 1.07, flex: -0.1 }, 17, 0.6);
      p.nod.to(t + 0.2 / p.pace, 0.16, 12);
      t += p.some(0.34, 0.46) / p.pace;
    }
    p.nod.to(t + 0.2, 0);
    return home(p, h, t + p.some(0.3, 0.6));
  },
  /** On the top of the helmet with the flat of the hand. */
  lid(p, at, h) {
    p.arm(h, at, { off: 1, x: 0.2, y: 0.88, z: 0.27, open: 0.9, point: 0, px: -0.2, py: -1, pz: -0.3, ex: 0.7, ey: 0.1, ez: 0.8, lift: 0.7 }, 12, 0.9);
    let t = at + 0.24 / p.pace;
    p.arm(h, t, { x: 0, y: 0.98, z: 0.215, flex: 0.75 }, 13, 0.9);
    p.nod.to(t, -0.08);
    t += 0.2 / p.pace;
    const n = 2 + Math.floor(p.roll() * 3);
    for (let k = 0; k < n; k++) {
      p.arm(h, t, { y: 0.874, flex: 1.12 }, 21, 0.95);
      p.nod.to(t + 0.1, -0.17, 20, 0.6);
      p.tip.to(t + 0.1, mirror(h) * 0.05, 18, 0.6);
      p.arm(h, t + 0.16 / p.pace, { y: 0.98, flex: 0.7 }, 16, 0.8);
      p.nod.to(t + 0.2 / p.pace, -0.02);
      p.tip.to(t + 0.2 / p.pace, 0);
      t += p.some(0.3, 0.38) / p.pace;
    }
    p.arm(h, t, { x: 0.2, y: 0.95, z: 0.28, flex: 0 }, 12, 0.9);
    p.nod.to(t, 0);
    return home(p, h, t + 0.17);
  },
  /** On the side of the car, which has done it as much as anybody. */
  side(p, at, h) {
    p.arm(h, at, { off: 1, x: 0.19, y: 0.86, z: 0.3, open: 0.9, point: 0, px: 0, py: -1, pz: -0.15, ex: -0.1, ey: 0.7, ez: 0.6, lift: 0.6, flex: 0 }, 12, 0.9);
    p.turn.to(at, mirror(h) * 0.4, 8, 0.9);
    p.nod.to(at, -0.16);
    let t = at + 0.26 / p.pace;
    const n = 3 + Math.floor(p.roll() * 3);
    for (let k = 0; k < n; k++) {
      p.arm(h, t, { x: 0.17, y: 0.668, z: 0.31, flex: 0.1 }, 20, 0.97);
      p.arm(h, t + 0.15 / p.pace, { y: 0.67 + p.some(0.07, 0.12), flex: -0.18 }, 17, 0.8);
      t += p.some(0.27, 0.36) / p.pace;
    }
    p.arm(h, t - 0.04, { y: 0.88, z: 0.27, lift: 0.3 }, 12, 0.9);
    p.turn.to(t, 0, 8, 0.9);
    p.nod.to(t, 0);
    return home(p, h, t + 0.14);
  },
  /** A fist that is shaken, close by and fast. */
  shake(p, at, h) {
    p.arm(h, at, { ...FIST, ...COCKED, lift: 0.5 }, 13);
    let t = at + 0.2 / p.pace;
    p.arm(h, t, { x: 0.15, y: 0.99, z: 0.25, lift: 0.8 }, 14, 0.75);
    p.nod.to(t, 0.1);
    t += 0.2 / p.pace;
    const n = 7 + Math.floor(p.roll() * 6);
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 1 : -1;
      const by = p.size * p.some(0.7, 1.15) * (1 - 0.35 * (k / n));
      p.arm(h, t, { x: 0.15 + s * 0.05 * by, y: 1.0 + s * 0.03 * by, flex: -s * 0.2 }, 27, 0.62);
      p.nod.to(t + 0.04, 0.08 - s * 0.055 * by, 22, 0.6);
      t += p.some(0.1, 0.135);
    }
    p.nod.to(t, 0);
    return home(p, h, t + 0.08);
  },
  /** Both up, for as long as the car holds itself. */
  arms(p, at) {
    const holds = p.some(1.1, 2.1) * (0.6 + 0.4 * p.size);
    const t = at + 0.3 / p.pace;
    const flat = p.roll() < 0.4 ? 1 : 0;
    let end = 0;
    for (const h of [0, 1] as const) {
      const late = h ? 0.05 : 0;
      p.arm(h, at + late, { ...FIST, ...COCKED, y: 0.79 }, 12);
      p.arm(h, t + late, { x: 0.06, y: TOP.y - 0.01, z: 0.29, lift: 1, open: flat, px: 0.8, pz: -0.4 }, 17, 0.58);
      for (let k = 1; k * 0.33 < holds; k++) {
        const down = k % 2 ? 0.1 : 0;
        p.arm(h, t + late + k * 0.33 + p.some(0, 0.05), { y: TOP.y - 0.02 - down * p.some(0.7, 1.2), x: 0.07 + down * 0.6, z: 0.29 + p.some(-0.02, 0.04) }, 15, 0.6);
      }
      end = home(p, h, t + holds + late * 2);
    }
    p.nod.to(t, 0.26, 11, 0.6);
    for (let k = 1; k * 0.33 < holds; k++) p.nod.to(t + k * 0.33, k % 2 ? 0.08 : 0.24, 11, 0.7);
    p.nod.to(t + holds, 0);
    return end;
  },
  /** Applause over the wheel, for whoever is up there on the bank. */
  claps(p, at, side) {
    const n = 5 + Math.floor(p.roll() * 4);
    let t = at + 0.36 / p.pace;
    for (const h of [0, 1] as const) p.arm(h, at, { ...COCKED, px: 0.1, py: 0, pz: -1, ex: 0.6, ey: -0.5, ez: 0.8, open: 0.85, y: 0.94, x: 0.24, z: 0.17, lift: 0.7 }, 12, 0.9);
    p.turn.to(at, mirror(side) * 0.38, 7, 0.9);
    for (let k = 0; k < n; k++) {
      for (const h of [0, 1] as const) {
        p.arm(h, t, { z: 0.043, y: 0.965, x: 0.225 }, 24, 1);
        p.arm(h, t + 0.13, { z: p.some(0.12, 0.17), y: 0.945 }, 17, 0.9);
      }
      t += p.some(0.25, 0.31) / p.pace;
    }
    p.turn.to(t, 0);
    let end = 0;
    for (const h of [0, 1] as const) {
      p.arm(h, t, { z: 0.2 }, 14, 1);
      end = home(p, h, t + 0.1 + 0.04 * h);
    }
    return end;
  },
  /** Both hands to the helmet: it is true, then. */
  hold(p, at) {
    const holds = p.some(0.9, 1.7);
    let end = 0;
    for (const h of [0, 1] as const) {
      p.arm(h, at, { ...COCKED, y: 0.86, z: 0.27, open: 0.85, px: -0.1, py: 0, pz: -1, ex: 0.7, ey: -0.2, ez: 0.8, lift: 0.7, flex: 0 }, 11, 0.95);
      p.arm(h, at + 0.24, { x: 0, y: 0.85, z: 0.178, py: -0.5, flex: 0.5 }, 11, 1);
      end = home(p, h, at + 0.3 + holds + 0.05 * h);
    }
    const n = 2 + Math.floor(p.roll() * 2);
    for (let k = 0; k < n; k++) p.turn.to(at + 0.5 + (k * holds) / n, k === n - 1 ? 0 : (k % 2 ? 0.16 : -0.16), 9, 0.7);
    p.nod.to(at + 0.2, -0.14, 9, 0.9);
    p.nod.to(at + 0.3 + holds, 0.04);
    return end;
  },
  /** At somebody up there: you, and you. */
  point(p, at, h) {
    p.arm(h, at, { ...FIST, ...COCKED }, 12);
    p.arm(h, at + 0.1, { point: 1, px: 0.1, py: -1, pz: -0.1, ex: 0.4, ey: -0.7, ez: 0.4 }, 13);
    let t = at + 0.2 / p.pace;
    p.turn.to(t, mirror(h) * 0.6, 9, 0.85);
    p.nod.to(t, 0.1);
    const n = 2 + Math.floor(p.roll() * 2);
    for (let k = 0; k < n; k++) {
      p.arm(h, t, { x: 0.2 - 0.11 * k + p.some(-0.02, 0.02), y: 0.92, z: 0.47, lift: 0.8 }, 17, 0.62);
      t += p.some(0.36, 0.55) / p.pace;
      if (k < n - 1) p.arm(h, t, { x: 0.2, y: 0.9, z: 0.29, lift: 0.5 }, 13, 0.9);
      t += 0.17 / p.pace;
    }
    p.turn.to(t, 0, 8, 0.9);
    p.nod.to(t, 0);
    return home(p, h, t);
  },
  /** An open hand, held up once and not for long: thank you, or well raced. */
  thanks(p, at, h) {
    p.arm(h, at, { ...COCKED, ...FIST, open: 0.6 }, 9, 0.95);
    const t = at + 0.24 / p.pace;
    p.arm(h, t, { ...OPEN, x: 0.13, y: 0.98 + 0.04 * p.size, z: 0.28, lift: 0.7 }, 9, 0.85);
    p.turn.to(t, mirror(h) * 0.35, 6, 0.95);
    p.nod.to(t + 0.2, -0.1, 7);
    const holds = p.some(0.6, 1);
    p.arm(h, t + 0.45, { side: mirror(h) * 0.1, y: 0.97 }, 8, 0.8);
    p.turn.to(t + holds, 0, 6, 0.95);
    p.nod.to(t + holds, 0, 7);
    return home(p, h, t + holds);
  },
  /** Head down, up again, and a slow shake of it: so near, or nowhere near. Both hands stay where they are. */
  shakes(p, at) {
    p.nod.to(at, -0.3, 5, 1);
    const t = at + p.some(0.7, 1.1);
    p.nod.to(t, 0.02, 5, 1);
    const n = 3 + Math.floor(p.roll() * 2);
    for (let k = 0; k < n; k++) p.turn.to(t + 0.25 + k * 0.38, k === n - 1 ? 0 : k % 2 ? 0.2 : -0.22, 6.5, 0.9);
    return t + 0.25 + n * 0.38;
  },
  /** That will do. */
  nods(p, at) {
    const n = 2 + Math.floor(p.roll() * 2);
    for (let k = 0; k < n; k++) {
      p.nod.to(at + k * 0.36, -0.16 + 0.03 * k, 11, 0.8);
      p.nod.to(at + k * 0.36 + 0.17, 0.04, 11, 0.8);
    }
    p.nod.to(at + n * 0.36, 0);
    return at + n * 0.36 + 0.1;
  }
};
const TWO: readonly Act[] = ['arms', 'claps', 'hold'];
/** What it begins with, one after another from race to race, and what else there is, each kept for whom it suits. */
const FIRST: Record<Joy, readonly Act[]> = { [-1]: ['shakes', 'thanks', 'side', 'nods'], 0: ['pump', 'wave', 'thanks', 'side'], 1: ['pump', 'wave', 'side', 'shake'], 2: ['pump', 'arms', 'punch', 'shake'], 3: ['arms', 'hold', 'punch', 'pump'] };
const REST: Record<Joy, readonly Act[]> = {
  [-1]: ['thanks', 'shakes', 'side', 'nods', 'wave'],
  0: ['wave', 'side', 'nods', 'pump', 'thanks'],
  1: ['wave', 'side', 'pump', 'point', 'claps', 'lid'],
  2: ['pump', 'wave', 'one', 'lid', 'side', 'punch', 'shake', 'arms', 'point', 'wave'],
  3: ['pump', 'arms', 'one', 'lid', 'hold', 'punch', 'shake', 'arms', 'wave', 'side', 'one', 'claps', 'point']
};
type V3 = [number, number, number];
/** The arm as `createHands` in `gl/cars.ts` draws it: where it hangs from, and where its elbow and its wrist are with the hand on the wheel. */
export const SHOULDER: V3 = [-0.135, 0.545, 0.178];
const [ELBOW, WRIST]: V3[] = [[0.0698, 0.3838, 0.2044], [0.2765, 0.5428, 0.1795]];
const RAISED: V3 = [0.055, 0.06, -0.018];
const apart = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const [UPPER, FORE] = [apart(SHOULDER, ELBOW), apart(ELBOW, WRIST)];
const HANGS: V3 = (() => {
  const long = apart(SHOULDER, WRIST);
  const way = WRIST.map((v, k) => (v - SHOULDER[k]) / long);
  const along = way.reduce((sum, v, k) => sum + v * (ELBOW[k] - SHOULDER[k]), 0);
  const out = ELBOW.map((v, k) => v - SHOULDER[k] - way[k] * along);
  const much = Math.hypot(...out);
  return out.map(v => v / much) as V3;
})();
/** Down between the body and the side of the cockpit, where an elbow is out of its way. */
const INSIDE: V3 = [0.35, -1, -0.75];
const [root, elbow, hand]: V3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
/** Fills in the three joints of an arm that is asked to put its elbow that far in, 0 as it was written and 1 altogether. */
function bend(a: ArmPose, inside: number): void {
  const at: V3 = hand;
  [at[0], at[1], at[2]] = [a.x, a.y, a.z];
  let far = 0;
  for (let k = 0; k < 3; k++) {
    at[k] = WRIST[k] + (at[k] - WRIST[k]) * a.off;
    root[k] = SHOULDER[k] + RAISED[k] * a.lift * a.off;
    far += (at[k] - root[k]) ** 2;
  }
  const long = Math.sqrt(far);
  far = Math.min(long, (UPPER + FORE) * 0.999);
  const run = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - run * run));
  let [along, much] = [0, 0];
  for (let k = 0; k < 3; k++) {
    const asked = k === 0 ? a.ex : k === 1 ? a.ey : a.ez;
    elbow[k] = HANGS[k] + (asked + (INSIDE[k] - asked) * inside - HANGS[k]) * a.off;
    along += (elbow[k] * (at[k] - root[k])) / long;
  }
  for (let k = 0; k < 3; k++) {
    const way = (at[k] - root[k]) / long;
    elbow[k] -= way * along;
    much += elbow[k] ** 2;
    at[k] = root[k] + way * far;
  }
  much = Math.sqrt(much);
  for (let k = 0; k < 3; k++) elbow[k] = root[k] + ((at[k] - root[k]) / far) * run + (elbow[k] / much) * out;
}
/** How high the middle of an arm has to be that far out from the middle of the car, for its sleeve to lie on the rim of the cockpit or on the body beside it: measured on the model. */
const carAt = (z: number): number => (z < 0.195 ? 0 : z < 0.23 ? 0.69 : z < 0.32 ? 0.69 - (z - 0.23) * 1.9 : 0.52);
/** How far the arm would be in the car's side, metres. */
function sunk(a: ArmPose, inside: number): number {
  bend(a, inside);
  let most = 0;
  for (let k = 1; k <= 8; k++) {
    const f = k / 8;
    const above = root[1] + (elbow[1] - root[1]) * f;
    most = Math.max(most, carAt(root[2] + (elbow[2] - root[2]) * f) - above, carAt(elbow[2] + (hand[2] - elbow[2]) * f) - elbow[1] - (hand[1] - elbow[1]) * f);
  }
  return most;
}
/** An arm that would go through the side of the cockpit has its elbow drawn in, by no more than it takes. */
function clears(a: ArmPose): void {
  if (a.off < 0.02 || sunk(a, 0) <= 0) return;
  let [low, high] = [0, 1];
  for (let k = 0; k < 7; k++) {
    const mid = (low + high) / 2;
    if (sunk(a, mid) > 0) low = mid;
    else high = mid;
  }
  // One that is held up and out goes over the rim, and is left to.
  high *= Math.min(1, Math.max(0, 0.6 - 2 * a.ey));
  a.ex += (INSIDE[0] - a.ex) * high;
  a.ey += (INSIDE[1] - a.ey) * high;
  a.ez += (INSIDE[2] - a.ez) * high;
}
/** Where the elbow and the wrist of an arm come to be, for whoever wants to measure them. The same two each time. */
export function jointsOf(a: ArmPose): { root: V3; elbow: V3; hand: V3 } {
  bend(a, 0);
  return { root, elbow, hand };
}
/** For how many seconds it is written down. */
const LASTS = 32;
/** How large it all is, how quick, and how long the rests are. */
const SIZE: Record<Joy, number> = { [-1]: 0.35, 0: 0.5, 1: 0.7, 2: 1, 3: 1.05 };
const PACE: Record<Joy, number> = { [-1]: 0.62, 0: 0.8, 1: 0.84, 2: 1, 3: 1.1 };
const RESTS: Record<Joy, number> = { [-1]: 2.4, 0: 1.9, 1: 1.6, 2: 0.9, 3: 0.6 };
/** What the road is like, for whoever has it before them: when the car needs no hand on the wheel, and whom there is to wave at, on which side, all in seconds from the first of it. */
export interface Road { free?: readonly (readonly [number, number])[]; whom?: readonly { from: number; to: number; side: 1 | -1 }[] }
/** The longest of what takes both hands, and of raising them; and those that are for somebody. */
const [LONG, UPHELD] = [2.9, 2.1];
const FOR: readonly Act[] = ['wave', 'point', 'claps', 'thanks'];

/** `nth` is how many there have been before it: two in a row never begin alike. `stands` is the side of the road that most of the people are on, and `first` what it begins with. */
export function createGlad(seed: number, joy: Joy, nth = 0, stands: -1 | 0 | 1 = 0, first: readonly Act[] = [FIRST[joy][nth % FIRST[joy].length]], { free, whom = [] }: Road = {}): Glad {
  const roll = dice(seed);
  const lines = [0, 1].map(() => Object.fromEntries(PARTS.map(k => [k, createLine(FREE[k], ...WEIGHT[k])])) as Record<keyof ArmPose, Line>);
  const pen: Pen = {
    arm(h, at, go, quick, firm) {
      for (const k in go) lines[h][k as keyof ArmPose].to(at, go[k as keyof ArmPose]!, k === 'x' || k === 'y' || k === 'z' || k === 'off' ? quick : undefined, k === 'x' || k === 'y' || k === 'z' || k === 'off' ? firm : undefined);
    },
    turn: createLine(0, 8, 0.8), nod: createLine(0, 10, 0.75), tip: createLine(0, 9, 0.8), roll, some: (a, b) => a + (b - a) * roll(),
    size: SIZE[joy], pace: PACE[joy] * (0.92 + 0.16 * roll())
  };
  const acts: Glad['acts'] = [];
  let hand: Hand = roll() < 0.5 ? 0 : 1;
  let t = 0;
  let deck: Act[] = [...first];
  let was: Act | '' = '';
  /** Whether both hands can be off from then on, all through it. */
  const lets = (at: number, long = LONG): boolean => !free || free.some(([a, b]) => at >= a && at + long / pen.pace <= b);
  /** Nothing twice running, nor both hands off the wheel twice, nor at all where it has to be held. */
  const fits = (a: Act): boolean => a !== was && !(TWO.includes(a) && (TWO.includes(was as Act) || !lets(t, a === 'arms' ? UPHELD : LONG)));
  /** What takes both hands is what a win is remembered by: there is one early on, wherever the road lets go of the wheel for long enough. */
  let owed = free ? Math.max(0, joy - 1) : 0;
  while (t < LASTS) {
    let n = -1;
    if (owed && acts.length && !TWO.includes(was as Act)) {
      // One that is about to come is waited for.
      t = free!.find(([a, b]) => a > t && a < t + 1.3 && b - a >= UPHELD / pen.pace)?.[0] ?? t;
      if (lets(t)) n = deck.findIndex(a => TWO.includes(a));
      if (n < 0 && lets(t, UPHELD)) n = deck.push(lets(t) && roll() < 0.4 ? 'hold' : 'arms') - 1;
    }
    if (n < 0) n = deck.findIndex(fits);
    while (n < 0) {
      deck = shuffled(REST[joy], roll);
      n = deck.findIndex(fits);
    }
    const what: Act = deck.splice(n, 1)[0];
    if (owed && TWO.includes(what)) owed--;
    const to = FOR.includes(what) ? whom.find(q => t + 0.5 > q.from && t + 0.9 < q.to) : undefined;
    if (to) hand = to.side > 0 ? 1 : 0;
    else if (what === 'wave' && stands && roll() < 0.8) hand = stands > 0 ? 1 : 0;
    else if (acts.length && roll() < 0.68) hand = hand ? 0 : 1;
    const from = t;
    t = ACTS[what](pen, t, hand);
    acts.push({ what, at: from, to: t, hand: TWO.includes(what) ? 2 : hand });
    was = what;
    // A rest, with something for the head to do in it: looking about, a nod to himself, a shake of it.
    let rest = pen.some(0.25, 0.9) * RESTS[joy];
    // Not if it lasts until the road has no more room for both hands.
    if (owed && !TWO.includes(what) && !lets(t + rest, UPHELD) && lets(t + 0.1, UPHELD)) rest = 0.1;
    if (rest > 0.45) {
      if (roll() < 0.4) for (let k = 0; k < 3; k++) pen.nod.to(t + k * 0.2, k % 2 ? 0.03 : -0.13, 13, 0.75);
      else if (roll() < 0.5) for (let k = 0; k < 4; k++) pen.turn.to(t + k * 0.17, k === 3 ? 0 : k % 2 ? 0.2 : -0.2, 11, 0.8);
      else pen.turn.to(t, pen.some(-0.4, 0.4), 6, 0.9);
      pen.nod.to(t + rest, 0);
    }
    t += rest;
  }
  const pose: GladPose = { arms: [{ ...FREE }, { ...FREE }], turn: 0, nod: 0, tip: 0 };
  /** When both are off the wheel, and which of them stays on it where the car has to be steered. */
  const both = acts.filter(a => a.hand === 2);
  return {
    acts, pose,
    at(now, free) {
      for (let h = 0; h < 2; h++) for (const k of PARTS) pose.arms[h][k] = lines[h][k].at(now);
      for (const a of both) if (now >= a.at && now < a.to) {
        pose.arms[0].off *= free;
        // Arms up are still a cheer with one of them; a clap or a held head is nothing with half of it, and both go home.
        if (a.what !== 'arms') pose.arms[1].off *= free;
      }
      for (const a of pose.arms) {
        a.off = Math.min(1, Math.max(0, a.off));
        clears(a);
      }
      pose.turn = pen.turn.at(now);
      pose.nod = pen.nod.at(now);
      pose.tip = pen.tip.at(now);
      return pose;
    }
  };
}
