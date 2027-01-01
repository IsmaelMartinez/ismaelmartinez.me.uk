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
  off: [15, 1], x: [14, 0.85], y: [14, 0.82], z: [13, 0.85], px: [13, 0.9], py: [13, 0.9], pz: [13, 0.9], ex: [11, 1], ey: [11, 1], ez: [11, 1],
  flex: [13, 0.75], side: [12, 0.75], open: [17, 0.95], point: [17, 0.95], lift: [11, 0.85]
};

export interface GladPose {
  arms: [ArmPose, ArmPose];
  /** The helmet: turned to the right, nose up, and over to the right, radians. */
  turn: number; nod: number; tip: number;
  /** The first two fingers of each hand off the rim while the hand stays on it, 0 to 1. */
  flick?: [number, number];
  /** An elbow that would go into the car's side is drawn in. For what is written here: the hand on the gear lever was laid on the model as it is. */
  clear?: boolean;
}
export interface Glad {
  /** What was drawn for this race, in order: what it is, from when to when, and with which hand (2 for both). */
  acts: { what: Act; at: number; to: number; hand: Hand | 2 }[];
  /** Seconds in, and how much of a chance there is to let go of the wheel altogether, 0 to 1. What comes back is the same object each time. */
  at(t: number, free: number): GladPose;
  /** The last that was asked for. */
  pose: GladPose;
}

export type Act = 'pump' | 'punch' | 'wave' | 'one' | 'arms' | 'point' | 'thanks' | 'shakes' | 'nods';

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

/** How a fist is turned, and an open hand to the people beside the road: either way the elbow goes well out, where its bend can be seen. */
const FIST: Go = { px: 0.25, py: -0.1, pz: -1, ex: 0.45, ey: -0.5, ez: 0.95, open: 0, point: 0, flex: 0, side: 0 };
const OPEN: Go = { px: 0.35, py: -0.1, pz: 1, ex: 0.45, ey: -0.55, ez: 0.9, open: 1, point: 0, flex: 0, side: 0 };
/** Up in front of the visor, where anything thrown upwards begins. */
const COCKED: Go = { off: 1, x: 0.2, y: 0.82, z: 0.23 };
/** As high as a hand goes with the elbow still a little bent: an arm quite straight is a drainpipe. */
const TOP = { x: 0.08, y: 1.06, z: 0.29 };

/** Back to the wheel, over the rim of the cockpit and down on to it from above. */
function home(p: Pen, h: Hand, at: number): number {
  p.arm(h, at, { x: 0.2, y: 0.8, z: 0.22, lift: 0.2, flex: 0, side: 0, px: 0.1, py: -0.3, pz: -0.9 }, 11, 0.95);
  p.arm(h, at + 0.16, { open: 0.35, point: 0, ex: 0.3, ey: -0.8, ez: 0.4 }, 10, 1);
  p.arm(h, at + 0.24, { off: 0 }, 12, 1);
  p.arm(h, at + 0.36, { open: 0, lift: 0 }, 16, 1);
  return at + 0.62;
}
const mirror = (h: Hand): number => (h ? 1 : -1);

/** A few good ones: whatever clapped, slapped or trembled looked like a toy, and hid the helmet. Each writes itself down from `at` on, for one hand, and says when it is over. */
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
      const up = 0.8 + 0.25 * Math.min(1.06, big);
      p.arm(h, t, { x: TOP.x + p.some(-0.02, 0.03), y: up, z: TOP.z + p.some(-0.02, 0.03), lift: 1, flex: -0.04 }, 16, 0.82);
      p.nod.to(t + 0.04, 0.2 * big, 12, 0.6);
      p.tip.to(t + 0.03, 0.07 * mirror(h) * big);
      t += p.some(0.24, 0.31) / p.pace;
      if (k === n - 1) break;
      // The elbow is pulled in and down, and that is the half of it one feels.
      p.arm(h, t, { x: 0.18, y: up - p.some(0.18, 0.23), z: 0.27, lift: 0.3, flex: 0.06 }, 15, 0.85);
      p.nod.to(t + 0.05, -0.1 * big, 13, 0.7);
      t += p.some(0.19, 0.27) / p.pace;
    }
    // Left up there for a moment.
    const holds = p.some(0.2, 0.45) * p.size;
    p.nod.to(t + holds * 0.6, 0.02);
    p.tip.to(t + holds, 0);
    return home(p, h, t + holds);
  },
  /** Drawn back for a long time and thrown up, and hauled down from the elbow once for good measure. */
  punch(p, at, h) {
    p.arm(h, at, { ...FIST, ...COCKED, x: 0.24, y: 0.76, z: 0.24, flex: 0.15 }, 9, 0.95);
    p.nod.to(at + 0.05, -0.24, 8, 0.95);
    const t = at + p.some(0.38, 0.55) / p.pace;
    p.arm(h, t, { x: TOP.x, y: TOP.y + 0.01 * p.size, z: TOP.z, lift: 1, flex: -0.06 }, 16, 0.8);
    p.nod.to(t + 0.03, 0.27, 13, 0.55);
    const pull = t + p.some(0.34, 0.46);
    p.arm(h, pull, { x: 0.17, y: 0.87, z: 0.31, lift: 0.4 }, 14, 0.85);
    p.nod.to(pull + 0.04, 0.02, 13, 0.7);
    p.arm(h, pull + 0.22, { x: TOP.x + 0.02, y: TOP.y - 0.03, z: TOP.z - 0.01, lift: 0.9 }, 15, 0.82);
    p.nod.to(pull + 0.26, 0.2, 13, 0.7);
    const end = pull + 0.22 + p.some(0.25, 0.4);
    p.nod.to(end - 0.1, 0.05);
    return home(p, h, end);
  },
  /** To the people on that side, from the elbow, the hand coming after it. */
  wave(p, at, h) {
    const n = 4 + Math.floor(p.roll() * 4);
    p.arm(h, at, { ...COCKED, ...FIST }, 12);
    let t = at + 0.14 / p.pace;
    p.arm(h, t, { ...OPEN, x: 0.12, y: 0.96, z: 0.27, lift: 0.8 }, 11, 0.85);
    p.turn.to(t, mirror(h) * p.some(0.42, 0.62), 8, 0.85);
    p.tip.to(t + 0.1, mirror(h) * 0.09);
    p.nod.to(t, 0.06);
    t += 0.26 / p.pace;
    const wide = p.some(0.085, 0.11) * (0.7 + 0.3 * p.size);
    // To and fro across upright: out to one side of it and no further, an open hand on a straight arm is a salute.
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? -1 : 1;
      const by = wide * p.some(0.82, 1.12) * (k > n - 3 ? 0.7 : 1);
      p.arm(h, t, { z: 0.26 + s * by, y: 0.97 - (s > 0 ? 0.04 : 0), x: 0.12 + p.some(-0.01, 0.02) }, 12, 0.85);
      p.arm(h, t + 0.09, { side: s * -0.18 }, 12, 0.85);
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
    p.arm(h, t, { x: 0.11, y: 1.03, z: 0.3, lift: 0.9 }, 14, 0.85);
    p.nod.to(t, 0.14);
    t += p.some(0.4, 0.6);
    const n = 2 + Math.floor(p.roll() * 3);
    for (let k = 0; k < n; k++) {
      p.arm(h, t, { x: 0.19, y: 0.93, lift: 0.4, flex: 0.06 }, 14, 0.85);
      p.nod.to(t + 0.03, -0.03, 14);
      p.arm(h, t + 0.17 / p.pace, { x: 0.1, y: 1.04, lift: 0.9, flex: -0.04 }, 14, 0.82);
      p.nod.to(t + 0.2 / p.pace, 0.16, 12);
      t += p.some(0.34, 0.46) / p.pace;
    }
    p.nod.to(t + 0.2, 0);
    return home(p, h, t + p.some(0.3, 0.6));
  },
  /**
   * Both up, and no two arms alike: one goes higher and further forward, the other after it, lower and wider. Then they take
   * turns, pulled down from the elbow and thrown up again, so that they never stand there as a letter V.
   */
  arms(p, at) {
    const holds = p.some(0.9, 1.5) * (0.6 + 0.4 * p.size);
    const t = at + 0.3 / p.pace;
    const flat = p.roll() < 0.4 ? 1 : 0;
    const lead = p.roll() < 0.5 ? 0 : 1;
    let end = 0;
    for (const h of [0, 1] as const) {
      const after = h !== lead;
      const late = after ? 0.16 : 0;
      const high = after ? { x: 0.07, y: 0.95, z: 0.36 } : { x: 0.1, y: 1.07, z: 0.27 };
      p.arm(h, at + late, { ...FIST, ...COCKED, y: 0.79 }, 11, 0.95);
      p.arm(h, t + late, { ...high, lift: after ? 0.6 : 1, open: flat, px: 0.8, pz: -0.4 }, 13, 0.85);
      for (let k = 1; k * 0.36 < holds; k++) {
        const down = (k % 2 === 1) !== after ? p.some(0.11, 0.15) : 0;
        p.arm(h, t + late + k * 0.36, { x: high.x + down * 0.6, y: high.y - down, lift: down ? 0.25 : after ? 0.6 : 1 }, 13, 0.85);
      }
      end = Math.max(end, home(p, h, t + holds + late));
    }
    p.nod.to(t, 0.26, 11, 0.6);
    for (let k = 1; k * 0.36 < holds; k++) p.nod.to(t + k * 0.36, k % 2 ? 0.08 : 0.24, 11, 0.7);
    p.nod.to(t + holds, 0);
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
      p.arm(h, t, { x: 0.2 - 0.11 * k + p.some(-0.02, 0.02), y: 0.92, z: 0.44, lift: 0.8 }, 14, 0.85);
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
/** What it begins with, one after another from race to race, and what else there is, each kept for whom it suits. */
const FIRST: Record<Joy, readonly Act[]> = { [-1]: ['shakes', 'thanks', 'nods', 'wave'], 0: ['pump', 'wave', 'thanks', 'nods'], 1: ['pump', 'wave', 'one', 'point'], 2: ['pump', 'arms', 'punch', 'wave'], 3: ['arms', 'punch', 'pump', 'one'] };
const REST: Record<Joy, readonly Act[]> = {
  [-1]: ['thanks', 'shakes', 'nods', 'wave'],
  0: ['wave', 'nods', 'pump', 'thanks'],
  1: ['wave', 'one', 'pump', 'point', 'thanks'],
  2: ['pump', 'wave', 'one', 'punch', 'arms', 'point', 'wave'],
  3: ['pump', 'arms', 'one', 'punch', 'arms', 'wave', 'one', 'point']
};
type V3 = [number, number, number];
/** The arm as `createHands` in `gl/cockpit.ts` draws it, the joints of `scripts/grandprix/arms.py`: where it hangs from, and where its elbow and its wrist are with the hand on the wheel. */
export const SHOULDER: V3 = [-0.135, 0.545, 0.178];
export const [ELBOW, WRIST]: V3[] = [[0.0698, 0.3838, 0.2044], [0.2765, 0.5428, 0.1795]];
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
const joints = { root, elbow, hand };
/** An arm is never quite straight: this is as far as a hand gets from its shoulder, which leaves the elbow at 150 degrees. */
const REACH = (UPPER + FORE) * Math.sin((150 * Math.PI) / 360);
/** How high the middle of an arm has to be that far out from the middle of the car, for its sleeve to lie on the rim of the cockpit or on the body beside it: measured on the model. The rim rises over two centimetres, not at once, or the elbow would with it. */
const carAt = (z: number): number => (z < 0.23 ? 0.69 * Math.min(1, Math.max(0, (z - 0.175) / 0.02)) : z < 0.32 ? 0.69 - (z - 0.23) * 1.9 : 0.52);
/** How far the arm is in the car's side, metres. */
function sunk(): number {
  let most = 0;
  for (let k = 1; k <= 8; k++) {
    const f = k / 8;
    const above = root[1] + (elbow[1] - root[1]) * f;
    most = Math.max(most, carAt(root[2] + (elbow[2] - root[2]) * f) - above, carAt(elbow[2] + (hand[2] - elbow[2]) * f) - elbow[1] - (hand[1] - elbow[1]) * f);
  }
  return most;
}
const [way, asked, tucked, turned]: V3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
/** What of `v` is square to the line from shoulder to wrist, one long. */
function square(v: V3): V3 {
  const along = v[0] * way[0] + v[1] * way[1] + v[2] * way[2];
  for (let k = 0; k < 3; k++) v[k] -= way[k] * along;
  const much = Math.hypot(v[0], v[1], v[2]);
  for (let k = 0; k < 3; k++) v[k] /= much;
  return v;
}
function place(pole: V3, run: number, out: number): void {
  for (let k = 0; k < 3; k++) elbow[k] = root[k] + way[k] * run + pole[k] * out;
}
/** Over how much of a sinking the elbow is drawn in altogether, metres. Measured over many races: at a third of this the elbow swings about, and at half as much again the arm is in the car's side. */
const GIVES = 0.14;
/**
 * Fills in the three joints of an arm whose wrist is on the wheel at `wheel`. An elbow that would go into the side of the
 * cockpit is swung round towards the ribs, and by as much as it is deep: swung, since a way half made between two poles can
 * be no way at all, and reckoned from the pose alone, since a search for the least of it that would do jumped about.
 */
function bend(a: ArmPose, wheel: V3, clear: boolean): void {
  let far = 0;
  for (let k = 0; k < 3; k++) {
    const to = k === 0 ? a.x : k === 1 ? a.y : a.z;
    hand[k] = wheel[k] + (to - wheel[k]) * a.off;
    root[k] = SHOULDER[k] + RAISED[k] * a.lift * a.off;
    way[k] = hand[k] - root[k];
    far += way[k] ** 2;
  }
  const long = Math.sqrt(far);
  far = Math.min(long, REACH);
  for (let k = 0; k < 3; k++) {
    way[k] /= long;
    hand[k] = root[k] + way[k] * far;
    const e = k === 0 ? a.ex : k === 1 ? a.ey : a.ez;
    asked[k] = HANGS[k] + (e - HANGS[k]) * a.off;
    tucked[k] = HANGS[k] + (INSIDE[k] - HANGS[k]) * a.off;
  }
  const run = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far);
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - run * run));
  place(square(asked), run, out);
  if (!clear) return;
  // One that is held up and out goes over the rim, and is left to.
  const deep = Math.min(1, sunk() / GIVES) * Math.min(1, Math.max(0, 0.6 - 2 * a.ey));
  if (deep <= 0) return;
  square(tucked);
  turned[0] = way[1] * asked[2] - way[2] * asked[1];
  turned[1] = way[2] * asked[0] - way[0] * asked[2];
  turned[2] = way[0] * asked[1] - way[1] * asked[0];
  const swing = Math.atan2(turned[0] * tucked[0] + turned[1] * tucked[1] + turned[2] * tucked[2], asked[0] * tucked[0] + asked[1] * tucked[1] + asked[2] * tucked[2]) * deep * deep * (3 - 2 * deep);
  for (let k = 0; k < 3; k++) asked[k] = asked[k] * Math.cos(swing) + turned[k] * Math.sin(swing);
  place(asked, run, out);
}
/** Where the shoulder, elbow and wrist of an arm come to be, each in its own terms of out from the middle, with the wrist on the wheel at `wheel`: for `gl/cockpit.ts` to draw, and whoever wants to measure. The same three each time. */
export function jointsOf(a: ArmPose, wheel: V3 = WRIST, clear = true): { root: V3; elbow: V3; hand: V3 } {
  bend(a, wheel, clear);
  return joints;
}
/** For how many seconds it is written down. */
const LASTS = 32;
/** How large it all is, how quick, and how long the rests are. */
const SIZE: Record<Joy, number> = { [-1]: 0.35, 0: 0.5, 1: 0.7, 2: 1, 3: 1.05 };
const PACE: Record<Joy, number> = { [-1]: 0.62, 0: 0.8, 1: 0.84, 2: 1, 3: 1.1 };
const RESTS: Record<Joy, number> = { [-1]: 2.4, 0: 1.9, 1: 1.6, 2: 0.9, 3: 0.6 };
/** What the road is like, for whoever has it before them: when the car needs no hand on the wheel, and whom there is to wave at, on which side, all in seconds from the first of it. */
export interface Road { free?: readonly (readonly [number, number])[]; whom?: readonly { from: number; to: number; side: 1 | -1 }[] }
/** The longest that both arms are up for, which is all that takes both hands; and those that are for somebody. */
const UPHELD = 2.1;
const FOR: readonly Act[] = ['wave', 'point', 'thanks'];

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
  const lets = (at: number): boolean => !free || free.some(([a, b]) => at >= a && at + UPHELD / pen.pace <= b);
  /** Nothing twice running, nor both hands off the wheel where it has to be held. */
  const fits = (a: Act): boolean => a !== was && !(a === 'arms' && !lets(t));
  /** What takes both hands is what a win is remembered by: there is one early on, wherever the road lets go of the wheel for long enough. */
  let owed = free ? Math.max(0, joy - 1) : 0;
  while (t < LASTS) {
    let n = -1;
    if (owed && acts.length && was !== 'arms') {
      // One that is about to come is waited for.
      t = free!.find(([a, b]) => a > t && a < t + 1.3 && b - a >= UPHELD / pen.pace)?.[0] ?? t;
      if (lets(t)) n = deck.indexOf('arms');
      if (n < 0 && lets(t)) n = deck.push('arms') - 1;
    }
    if (n < 0) n = deck.findIndex(fits);
    while (n < 0) {
      deck = shuffled(REST[joy], roll);
      n = deck.findIndex(fits);
    }
    const what: Act = deck.splice(n, 1)[0];
    if (owed && what === 'arms') owed--;
    const to = FOR.includes(what) ? whom.find(q => t + 0.5 > q.from && t + 0.9 < q.to) : undefined;
    if (to) hand = to.side > 0 ? 1 : 0;
    else if (what === 'wave' && stands && roll() < 0.8) hand = stands > 0 ? 1 : 0;
    else if (acts.length && roll() < 0.68) hand = hand ? 0 : 1;
    const from = t;
    t = ACTS[what](pen, t, hand);
    acts.push({ what, at: from, to: t, hand: what === 'arms' ? 2 : hand });
    was = what;
    // A rest, with something for the head to do in it: looking about, a nod to himself, a shake of it.
    let rest = pen.some(0.25, 0.9) * RESTS[joy];
    // Not if it lasts until the road has no more room for both hands.
    if (owed && what !== 'arms' && !lets(t + rest) && lets(t + 0.1)) rest = 0.1;
    if (rest > 0.45) {
      if (roll() < 0.4) for (let k = 0; k < 3; k++) pen.nod.to(t + k * 0.2, k % 2 ? 0.03 : -0.13, 13, 0.75);
      else if (roll() < 0.5) for (let k = 0; k < 4; k++) pen.turn.to(t + k * 0.17, k === 3 ? 0 : k % 2 ? 0.2 : -0.2, 11, 0.8);
      else pen.turn.to(t, pen.some(-0.4, 0.4), 6, 0.9);
      pen.nod.to(t + rest, 0);
    }
    t += rest;
  }
  const pose: GladPose = { arms: [{ ...FREE }, { ...FREE }], turn: 0, nod: 0, tip: 0, clear: true };
  /** When both are off the wheel, and which of them stays on it where the car has to be steered. */
  const both = acts.filter(a => a.hand === 2);
  return {
    acts, pose,
    at(now, free) {
      for (let h = 0; h < 2; h++) for (const k of PARTS) pose.arms[h][k] = lines[h][k].at(now);
      // Where the car has to be steered one hand goes home: arms up are still a cheer with the other.
      for (const a of both) if (now >= a.at && now < a.to) pose.arms[0].off *= free;
      for (const a of pose.arms) a.off = Math.min(1, Math.max(0, a.off));
      pose.turn = pen.turn.at(now);
      pose.nod = pen.nod.at(now);
      pose.tip = pen.tip.at(now);
      return pose;
    }
  };
}
