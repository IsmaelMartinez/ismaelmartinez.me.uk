/**
 * What the first metres beside a road are like, circuit by circuit: whose stone the tarmac and the gravel are, how old the
 * one is, how the kerbs were cast and painted, what the tyres are painted, and how the grass is kept. Pure, so that a test
 * can hold the sixteen of them apart, for `gl/materials.ts`, `gl/world.ts` and `gl/verge.ts`.
 */
import { BASE, speedProfile } from './car';
import type { CircuitId } from './circuits';
import { clamp } from '../engine/math';
import { DS, gapTo, wrap, type Track } from './track';

type V3 = [number, number, number];

export interface Trackside {
  /** What the plain tarmac's colour is multiplied by, how much its stones stand out (one is the middle), and how old it is: new is of one piece, old is patched, cracked and laid again in lengths. */
  tar: V3;
  coarse: number;
  age: number;
  /** The gravel: where it lies thin and where it lies deep. */
  grit: [V3, V3];
  /** The road's own kerb and the one for slow bends taken over the top of it, how long one block of paint is in metres, and how much of the paint is left. None is
   *  under three metres: a shorter one is gone again before the next picture at racing speed, and the whole length of the kerb flashes red and white. */
  kerb: { cast: Cast; tight: Cast; block: number; paint: number };
  /** Two colours for the stacks of tyres, and how many metres one lasts. */
  belt: { pair: [V3, V3]; long: number };
  /** The marshals' posts: how they are built, two colours of paint or cloth, and what the marshals wear. */
  post: { kind: 'tent' | 'hut' | 'tower' | 'stage'; paint: V3; second: V3; suit: V3; trim: V3 };
  /** How well the grass is kept: mown in bands at one, and rough with bare earth at nought. */
  kept: number;
}

/** Cross-sections of a kerb, metres out from the edge of the road and up. Every one is as wide as the next, since what a wheel feels goes by that. */
export const CASTS = {
  /** Bricks or concrete level with the road, as the oldest are. */
  flat: [[-0.12, 0.004], [0.06, 0.018], [0.50, 0.030], [1.1, 0.040], [1.22, -0.06]],
  /** A low rounded lip. */
  lip: [[-0.12, 0.004], [0.06, 0.035], [0.45, 0.075], [1.1, 0.05], [1.22, -0.06]],
  /** A steep one that drops away behind, for chicanes. */
  high: [[-0.12, 0.004], [0.10, 0.030], [0.72, 0.135], [1.1, 0.105], [1.22, -0.06]],
  /** The edge of a pavement, painted for the week. */
  street: [[-0.06, 0.004], [0.0, 0.085], [0.14, 0.105], [1.1, 0.105], [1.22, 0.02]]
} satisfies Record<string, [number, number][]>;
export type Cast = keyof typeof CASTS;

const WHITE: V3 = [0.68, 0.68, 0.65];
const RED: V3 = [0.62, 0.05, 0.04];
const BLUE: V3 = [0.04, 0.13, 0.42];
const YELLOW: V3 = [0.66, 0.45, 0.04];
const GREEN: V3 = [0.04, 0.24, 0.10];
const BLACK: V3 = [0.035, 0.035, 0.038];
const ORANGE: V3 = [0.72, 0.24, 0.03];
const NAVY: V3 = [0.03, 0.05, 0.16];
const KHAKI: V3 = [0.34, 0.29, 0.19];

export const TRACKSIDE: Record<CircuitId, Trackside> = {
  kyalami: { tar: [0.67, 0.64, 0.64], coarse: 0.6, age: 0.05, grit: [[0.250, 0.150, 0.080], [0.330, 0.215, 0.125]], kerb: { cast: 'lip', tight: 'high', block: 4, paint: 0.9 }, belt: { pair: [WHITE, BLUE], long: 6 }, post: { kind: 'tent', paint: GREEN, second: WHITE, suit: ORANGE, trim: WHITE }, kept: 0.2 },
  mexico: { tar: [1.51, 1.44, 1.35], coarse: 1.5, age: 1, grit: [[0.200, 0.165, 0.130], [0.275, 0.235, 0.190]], kerb: { cast: 'lip', tight: 'lip', block: 4, paint: 0.45 }, belt: { pair: [WHITE, GREEN], long: 8 }, post: { kind: 'stage', paint: WHITE, second: GREEN, suit: WHITE, trim: GREEN }, kept: 0.1 },
  interlagos: { tar: [1.43, 1.32, 1.24], coarse: 1.45, age: 0.95, grit: [[0.215, 0.125, 0.070], [0.300, 0.195, 0.120]], kerb: { cast: 'lip', tight: 'high', block: 4.5, paint: 0.6 }, belt: { pair: [YELLOW, GREEN], long: 6 }, post: { kind: 'tower', paint: YELLOW, second: GREEN, suit: YELLOW, trim: GREEN }, kept: 0.05 },
  montmelo: { tar: [1.31, 1.24, 1.14], coarse: 0.8, age: 0.12, grit: [[0.330, 0.285, 0.215], [0.420, 0.375, 0.295]], kerb: { cast: 'lip', tight: 'high', block: 3, paint: 0.95 }, belt: { pair: [RED, YELLOW], long: 4 }, post: { kind: 'hut', paint: WHITE, second: RED, suit: ORANGE, trim: NAVY }, kept: 0.6 },
  imola: { tar: [1.24, 1.11, 0.99], coarse: 1.1, age: 0.6, grit: [[0.255, 0.215, 0.165], [0.325, 0.285, 0.225]], kerb: { cast: 'lip', tight: 'high', block: 3, paint: 0.7 }, belt: { pair: [WHITE, RED], long: 4 }, post: { kind: 'tent', paint: WHITE, second: RED, suit: ORANGE, trim: WHITE }, kept: 0.5 },
  monaco: { tar: [1.22, 1.17, 1.10], coarse: 1.05, age: 0.9, grit: [[0.250, 0.220, 0.180], [0.320, 0.290, 0.240]], kerb: { cast: 'street', tight: 'street', block: 3, paint: 0.75 }, belt: { pair: [WHITE, RED], long: 4 }, post: { kind: 'stage', paint: WHITE, second: RED, suit: WHITE, trim: RED }, kept: 0.7 },
  montreal: { tar: [1.05, 1.04, 1.04], coarse: 1.2, age: 0.75, grit: [[0.200, 0.180, 0.155], [0.275, 0.250, 0.220]], kerb: { cast: 'flat', tight: 'high', block: 4, paint: 0.65 }, belt: { pair: [WHITE, BLUE], long: 8 }, post: { kind: 'tower', paint: WHITE, second: RED, suit: WHITE, trim: RED }, kept: 0.4 },
  magnycours: { tar: [0.62, 0.62, 0.63], coarse: 0.45, age: 0, grit: [[0.300, 0.277, 0.232], [0.385, 0.360, 0.308]], kerb: { cast: 'flat', tight: 'lip', block: 5, paint: 1 }, belt: { pair: [WHITE, BLUE], long: 6 }, post: { kind: 'hut', paint: WHITE, second: BLUE, suit: ORANGE, trim: WHITE }, kept: 1 },
  silverstone: { tar: [0.92, 0.91, 0.89], coarse: 1.0, age: 0.4, grit: [[0.265, 0.190, 0.110], [0.345, 0.260, 0.165]], kerb: { cast: 'flat', tight: 'lip', block: 3.5, paint: 0.7 }, belt: { pair: [WHITE, BLACK], long: 6 }, post: { kind: 'tower', paint: WHITE, second: GREEN, suit: ORANGE, trim: WHITE }, kept: 0.95 },
  hockenheim: { tar: [0.89, 0.89, 0.91], coarse: 1.1, age: 0.65, grit: [[0.255, 0.225, 0.165], [0.330, 0.295, 0.225]], kerb: { cast: 'flat', tight: 'high', block: 4, paint: 0.75 }, belt: { pair: [WHITE, RED], long: 8 }, post: { kind: 'hut', paint: YELLOW, second: BLACK, suit: ORANGE, trim: BLACK }, kept: 0.7 },
  hungaroring: { tar: [1.14, 1.08, 1.01], coarse: 0.95, age: 0.35, grit: [[0.270, 0.225, 0.160], [0.350, 0.300, 0.220]], kerb: { cast: 'flat', tight: 'lip', block: 4, paint: 0.7 }, belt: { pair: [WHITE, GREEN], long: 4 }, post: { kind: 'hut', paint: WHITE, second: GREEN, suit: ORANGE, trim: WHITE }, kept: 0.35 },
  spa: { tar: [0.87, 0.89, 0.93], coarse: 1.2, age: 0.7, grit: [[0.150, 0.148, 0.145], [0.225, 0.222, 0.218]], kerb: { cast: 'flat', tight: 'lip', block: 4.5, paint: 0.5 }, belt: { pair: [YELLOW, BLACK], long: 6 }, post: { kind: 'hut', paint: GREEN, second: WHITE, suit: ORANGE, trim: YELLOW }, kept: 0.3 },
  monza: { tar: [1.19, 1.07, 0.95], coarse: 1.2, age: 0.5, grit: [[0.250, 0.225, 0.185], [0.325, 0.300, 0.255]], kerb: { cast: 'flat', tight: 'high', block: 3, paint: 0.8 }, belt: { pair: [WHITE, GREEN], long: 4 }, post: { kind: 'tent', paint: GREEN, second: WHITE, suit: ORANGE, trim: RED }, kept: 0.85 },
  estoril: { tar: [1.35, 1.25, 1.11], coarse: 1.3, age: 0.6, grit: [[0.300, 0.225, 0.140], [0.390, 0.310, 0.205]], kerb: { cast: 'lip', tight: 'lip', block: 5, paint: 0.4 }, belt: { pair: [WHITE, RED], long: 8 }, post: { kind: 'stage', paint: KHAKI, second: WHITE, suit: KHAKI, trim: WHITE }, kept: 0.1 },
  suzuka: { tar: [0.73, 0.735, 0.76], coarse: 0.6, age: 0.15, grit: [[0.205, 0.195, 0.180], [0.285, 0.272, 0.252]], kerb: { cast: 'lip', tight: 'high', block: 3.5, paint: 0.95 }, belt: { pair: [WHITE, RED], long: 6 }, post: { kind: 'tower', paint: BLUE, second: WHITE, suit: WHITE, trim: BLUE }, kept: 0.95 },
  adelaide: { tar: [1.14, 1.04, 0.95], coarse: 1.15, age: 0.85, grit: [[0.265, 0.180, 0.110], [0.345, 0.250, 0.165]], kerb: { cast: 'street', tight: 'street', block: 3, paint: 0.8 }, belt: { pair: [WHITE, YELLOW], long: 6 }, post: { kind: 'tent', paint: YELLOW, second: WHITE, suit: WHITE, trim: ORANGE }, kept: 0.6 }
};

/** A ring of numbers run together over `wide` samples to either side, twice, so that there is no corner left in it. */
function blurred(ring: Float32Array, wide: number): Float32Array {
  const n = ring.length;
  let from = ring;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(n);
    let sum = 0;
    for (let q = -wide; q <= wide; q++) sum += from[wrap(q, n)];
    for (let i = 0; i < n; i++) {
      out[i] = sum / (2 * wide + 1);
      sum += from[wrap(i + wide + 1, n)] - from[wrap(i - wide, n)];
    }
    from = out;
  }
  return from;
}

/** Metres a second lost over the next sample's length, the harder the more. */
const slowing = (pace: Float32Array, i: number): number => (pace[i] ** 2 - pace[wrap(i + 1, pace.length)] ** 2) / (2 * DS);

/**
 * How much rubber lies on the racing line at every sample, from nought to one. The hardest stop of the lap is one, a corner
 * is by how hard it leans on the tyres, what drives out of a slow one leaves some too, and a straight has next to none. It
 * comes and goes over fifty metres, as it does where cars never brake at the same place twice.
 */
export function rubberOf(t: Track, pace = speedProfile(t, BASE)): Float32Array {
  const { n } = t;
  const laid = new Float32Array(n);
  let most = 1;
  let side = 1e-6;
  for (let i = 0; i < n; i++) {
    most = Math.max(most, slowing(pace, i));
    side = Math.max(side, Math.abs(t.lineK[i]) * pace[i] ** 2);
  }
  for (let i = 0; i < n; i++) {
    const a = slowing(pace, i);
    const brake = clamp(a / most, 0, 1);
    const lean = (Math.abs(t.lineK[i]) * pace[i] ** 2) / side;
    const drive = clamp(-a / 12, 0, 1) * clamp((48 - pace[i]) / 25, 0, 1);
    laid[i] = Math.max(brake ** 1.4, 0.75 * lean ** 1.5, 0.55 * drive);
  }
  const eased = blurred(laid, 9);
  const top = [...eased].sort((a, b) => b - a)[Math.floor(n * 0.015)];
  return eased.map(v => clamp(0.1 + (0.9 * v) / top, 0, 1));
}

const laidOn = new WeakMap<Track, Float32Array>();
/** The same again for whoever asks at every step: worked out once for a circuit. */
export function rubberOn(t: Track): Float32Array {
  let laid = laidOn.get(t);
  if (!laid) laidOn.set(t, (laid = rubberOf(t)));
  return laid;
}

/** Metres of bare earth beside the road or the kerb: where nobody looks after it, and how much more where cars run over it. */
export const BALD = { edge: 0.42, worn: 1.15 };

/** How much a verge is run over, nought to one: behind the kerbs a little, and most where cars leave a corner. `side` as everywhere. */
export function wornBeside(t: Track, side: 1 | -1): Float32Array {
  const worn = new Float32Array(t.n);
  const kerb = side < 0 ? t.kerbL : t.kerbR;
  for (let i = 0; i < t.n; i++) if (kerb[i]) worn[i] = 0.35;
  for (const c of t.corners) {
    // They run out of road on the outside, and cut the inside at the apex.
    if (c.dir !== side) for (let q = -2; q < 24; q++) worn[wrap(c.to + q, t.n)] = 1;
    else for (let q = -6; q <= 6; q++) worn[wrap(c.apex + q, t.n)] = 0.8;
  }
  return blurred(worn, 5);
}

/** Where cars stop hardest, the hardest first: the sample at which they begin to, the corner it is for and how much speed is lost. */
export function stopsOf(t: Track, pace = speedProfile(t, BASE)): { at: number; corner: number; lost: number }[] {
  const { n } = t;
  return t.corners.flatMap((c, corner) => {
    let at = c.from;
    for (let q = 0; q < 160 && pace[wrap(at - 1, n)] > pace[at]; q++) at = wrap(at - 1, n);
    const lost = pace[at] - pace[c.apex];
    return lost > 14 ? [{ at, corner, lost }] : [];
  }).sort((a, b) => b.lost - a.lost);
}

/** Metres between two marshals' posts, and how far one of them stands from the corner it is there for. */
export const APART = 230;
const MOST = 420;
/**
 * The samples where marshals stand, round the lap: before the bends, on the outside, where whoever comes sees them in good
 * time, and on a long straight half way along. `side` is the one they stand on.
 */
export function postsOf(t: Track): { i: number; side: 1 | -1; corner: number }[] {
  const { n } = t;
  const found: { i: number; side: 1 | -1; corner: number }[] = [];
  const near = (i: number, by: number): boolean => found.some(p => Math.abs(gapTo(i, p.i, n)) * DS < by);
  // The slow ones have the first choice.
  for (const k of t.corners.map((_, k) => k).sort((a, b) => t.corners[a].radius - t.corners[b].radius)) {
    const c = t.corners[k];
    const i = wrap(c.from - 15, n);
    if (!near(i, APART)) found.push({ i, side: -c.dir as 1 | -1, corner: k });
  }
  found.sort((a, b) => a.i - b.i);
  for (const [k, p] of [...found].entries()) {
    const next = found.length ? [...found][(k + 1) % found.length] : p;
    const gap = wrap(next.i - p.i, n) || n;
    const more = Math.floor((gap * DS) / MOST);
    for (let e = 1; e <= more; e++) {
      const i = wrap(p.i + Math.round((gap * e) / (more + 1)), n);
      if (!near(i, APART * 0.7)) found.push({ i, side: p.side, corner: -1 });
    }
  }
  return found.sort((a, b) => a.i - b.i);
}

/** What the boards before a corner count down through, metres. */
export const BRAKE_MARKS = [150, 100, 50] as const;

/**
 * The brake boards of a lap: where each stands, what it says and on which side. They count down to where the profile starts to
 * turn in, for the first corner of a run that is braked for: those after it have a count of their own only on road that
 * begins past its apex, or two counts would stand among one another and contradict each other.
 */
export function brakeBoards(t: Track, pace: Float32Array): { i: number; m: (typeof BRAKE_MARKS)[number]; side: 1 | -1 }[] {
  const { n } = t;
  const braked = t.corners.filter(c => {
    let peak = c.from;
    for (let q = 0; q < 160 && pace[wrap(peak - 1, n)] > pace[peak]; q++) peak = wrap(peak - 1, n);
    return pace[peak] - pace[c.apex] > 14;
  });
  return braked.flatMap((c, k) => {
    const last = braked[wrap(k - 1, braked.length)];
    const since = last === c ? n : wrap(c.from - last.apex, n);
    const set = BRAKE_MARKS.map(m => ({ i: wrap(c.from - Math.round(m / DS), n), m, side: -c.dir as 1 | -1 }))
      // Between linked bends there is no time to read one, and none is put up.
      .filter(b => b.m / DS < since && [0, 10, 20, 30].every(q => Math.abs(t.k[wrap(b.i - q, n)]) <= (q ? 0.012 : 0.006)));
    // One number by itself counts nothing down.
    return set.length > 1 ? set : [];
  });
}
