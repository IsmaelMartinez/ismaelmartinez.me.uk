/**
 * What a pit stop sounds like: the guns, the jacks, the wheels, the wings and the
 * people. `cues` is the whole of a stop as a list of sounds with their moments on the
 * crew's own clock (`workClock`), so nothing here runs on by itself: a pause, a late
 * crew or a board that stays down holds the sounds as it holds the work.
 *
 * Every sound is made once, sample by sample, and played back as a recording would
 * be. The first half of this file has no audio in it and is held by
 * `tests/games/grandprix-pitsound.test.ts`.
 */
import { clamp, seededRng } from '../engine/math';
import { luckOf, MANNERS, workClock } from './change';
import { stopTime, WHEELS, type Condition, type Job, type Part } from './damage';
import { PIT_LIMIT, pitSide } from './pits';
import type { PitStop, Session } from './race';

export type Noise =
  | 'loosen' | 'tighten' | 'jack' | 'drop' | 'thud' | 'hub' | 'click' | 'free' | 'seat' | 'slap' | 'set' | 'ratchet' | 'latch' | 'step' | 'board' | 'clap' | 'shout' | 'horn';

export interface Cue {
  noise: Noise;
  /** Seconds on the crew's clock. */
  at: number;
  /** -1 left to 1 right, as the driver sits. */
  pan: number;
  /** Playback rate, which is pitch and pace together. */
  rate: number;
  /** Against the usual level of that sound. */
  level: number;
}

/** All that decides what a stop sounds like. */
export interface Stop {
  jobs: readonly Job[];
  /** What was not there any more when it came in, and so is not taken off. */
  gone: readonly Part[];
  /** Seconds before the crew could start. */
  late: number;
  /** Which side the pits are on: 1 for the right. */
  side: 1 | -1;
  /** On its marks, which the crew think something of. */
  perfect: boolean;
  /** Which of `MANNERS` the corners have this time. */
  luck?: number;
}

export const goneOf = ({ parts }: Condition): Part[] => (Object.keys(parts) as Part[]).filter(p => !parts[p]);

/** How near its marks a car has to stop for the crew to clap it away, m. */
export const NEAT = 0.3;

/**
 * Moments of the work, as `change.ts` has them. A corner's are on the clock of that corner; a wing's are
 * counted from when the crew start for what comes off, and back from when it is done for what goes on.
 * The test holds them against the crew as it is drawn, so whoever moves the work is told what else to move.
 */
export const BEATS = {
  /** The jacks take the weight, and the car is back on the ground, counted back from when it may go: its nose, and its tail, which is first unless there was a wing to see to. */
  up: [0.58, 0.47], down: [1.32, 1.52, 1.26],
  /** The gun at work on the old nut, and on the new one. Each corner has its own time (`MANNERS`). */
  loosen: 0.5, tighten: 2.28,
  /** The old wheel on the ground, stood in the lane or laid by the garage, and the new one home on its hub. */
  thud: [1.96, 2.42], hub: 2.05,
  /** From when until when something behind a wheel is mended, if it is. */
  mend: 1.4,
  /** A front wing that has to come off first keeps the jack out for longer, and its end is down again before the new one comes: later by however long its wheels are mended. */
  front: { bent: [2, 4.08], gone: [0.58, 3.08] },
  /** Undone, free, whoever has the old one walks off with it, and it is put down: a front wing, a rear one. */
  undo: [0.42, 0.54, 0.67, 0.8], free: 1.03, away: [1.6, 2.9], set: [3.42, 3.66],
  /** The new one home, counted back from when that job is done; and from then on: fetched, done up, and slapped to see that it holds. */
  home: [2.02, 1.98], fetch: [[-3.1, -1.2], [-2, -1.1]], fix: [0.07, 0.11, 0.15, 0.19], slap: [[0.25, 0.4], [0.33, 0.48]],
  /** The engine's cover off it and, counted back from when the car may go, on it again; and slapped. */
  off: 1.1, on: 2.3, pat: [0.19, 0.34]
} as const;
/** How long tyres alone take. */
const TYRES = 4.4;

function listOf({ jobs, gone, late, side, perfect, luck = 0 }: Stop): Cue[] {
  const list: Cue[] = [];
  const add = (noise: Noise, at: number, pan = 0, rate = 1, level = 1): void => void list.push({ noise, at, pan, rate, level });
  const walk = (from: number, until: number, pan: number): void => {
    for (let k = 0; from + k * 0.19 < until; k++) add('step', from + k * 0.19, pan, k % 2 ? 1.04 : 0.95, 0.9);
  };
  const T = stopTime(jobs as Job[]);
  const find = (part: Job['part']): Job | undefined => jobs.find(j => j.part === part);

  // Feet: those who have to come to the car first, those who step in, and those who get out of its way.
  for (let k = 0; k * 0.15 < late; k++) add('step', -late + 0.02 + k * 0.15, 0.5 * side * (k % 2 ? 1 : 0.4), 0.95 + 0.07 * (k % 3), 1);
  for (let k = 0; k < 3; k++) add('step', 0.06 + k * 0.13, (k - 1) * 0.5, 1 + 0.06 * k, 0.8);
  for (let k = 0; k < 5; k++) add('step', T - 0.9 + k * 0.11, (k % 2 ? 0.7 : -0.7), 0.96 + 0.05 * k, 0.8);

  const nose = find('frontWing');
  // Front wheels that have to wait for a wing take the whole set of tyres longer.
  const wait = (find('tyres')?.seconds ?? TYRES) - TYRES;
  const mending = WHEELS.map((p, k) => Math.max(0, (find(p)?.seconds ?? 0) - TYRES - (k < 2 ? wait : 0)));
  const [up, down] = nose ? BEATS.front[gone.includes('frontWing') ? 'gone' : 'bent'] : [BEATS.up[0], T - BEATS.down[0]];
  add('jack', up, -0.1, 1.06);
  add('jack', BEATS.up[1], 0.1, 0.94, 0.8);
  add('drop', down + (nose ? Math.max(mending[0], mending[1]) : 0), -0.1, 1.05);
  add('drop', T - BEATS.down[find('rearWing') ? 2 : 1], 0.1, 0.93, 0.85);

  WHEELS.forEach((part, k) => {
    const rear = k > 1;
    // The crew's order runs lane side first, whichever side that is.
    const w = side > 0 ? k : k ^ 1;
    const [lag, longer] = MANNERS[luck][w];
    const pan = (k % 2 ? 1 : -1) * (rear ? 0.9 : 0.65);
    const pitch = [1.06, 0.97, 1.13, 0.91][k];
    const near = rear ? 0.8 : 1;
    const from = lag + (rear ? 0 : wait);
    const on = from + mending[k] + longer;
    const lost = gone.includes(part);
    if (!lost) {
      add('loosen', lag + BEATS.loosen, pan, pitch, near);
      add('thud', from + BEATS.thud[w % 2], pan, 0.94 + 0.12 * (pitch - 0.9), near);
    }
    // Whatever is behind the wheel is hammered straight before the new one can go on.
    if (mending[k]) for (let at = lost ? lag + 0.5 : from + BEATS.mend + 0.12; at < on + BEATS.mend - 0.2; at += 0.4) add('ratchet', at, pan, pitch, near);
    add('hub', on + BEATS.hub, pan, pitch, near);
    add('tighten', on + BEATS.tighten, pan, pitch, near);
  });

  (['frontWing', 'rearWing'] as const).forEach((part, k) => {
    const job = find(part);
    if (!job) return;
    const [rate, level] = k ? [0.88, 0.85] : [1, 1];
    const home = job.seconds - BEATS.home[k];
    // One of them at each end of it, a hair apart.
    const pair = (noise: Noise, at: number, wide: number): void => {
      add(noise, at, -wide, rate, level);
      add(noise, at + 0.035, wide, rate * 1.07, level);
    };
    if (!gone.includes(part)) {
      for (const at of BEATS.undo) pair('click', at, 0.3);
      add('free', BEATS.free, 0, rate, level);
      add('set', BEATS.set[k], 0.55 * side, rate, level);
      walk(BEATS.away[0], BEATS.away[1], 0.45 * side);
    }
    walk(Math.max(0.5, home + BEATS.fetch[k][0]), home + BEATS.fetch[k][1], 0.35 * side);
    add('seat', home, 0, rate, level);
    for (const at of BEATS.fix) pair('click', home + at, 0.3);
    for (const at of BEATS.slap[k]) pair('slap', home + at, 0.45);
  });

  const engine = find('engine');
  if (engine) {
    const bare = !nose && !find('rearWing');
    const [off, on] = bare ? [BEATS.off, T - BEATS.on] : [0.6, engine.seconds - 1.5];
    add('latch', off, 0, 1);
    for (let at = off + 0.7; at < on - 0.4; at += 0.62) add('ratchet', at, 0.15, 1.2, 0.8);
    add('latch', on, 0, 0.86);
    if (bare) for (const at of BEATS.pat) for (const s of [1, -1]) add('slap', on + at + 0.02 * s, 0.2 * s, 1.12, 0.8);
  }

  add('board', T, -0.2 * side);
  if (perfect) {
    add('shout', T + 0.18, 0.4 * side);
    const luck = seededRng(19);
    for (let k = 0; k < 18; k++) add('clap', T + 0.2 + k * 0.085 + luck() * 0.05, 0.25 * side + (luck() - 0.5), 0.86 + luck() * 0.3, (0.6 + 0.4 * luck()) * Math.min(1, (20 - k) / 9));
  }
  return list.sort((a, b) => a.at - b.at);
}

const lists = new WeakMap<Stop, Cue[]>();
/** Everything there is to hear in a stop, in order. Worked out once. */
export function cues(stop: Stop): readonly Cue[] {
  let list = lists.get(stop);
  if (!list) lists.set(stop, list = listOf(stop));
  return list;
}

const NONE: readonly Cue[] = [];
/** The sounds due after one moment of the crew's clock and up to another, the second included. */
export function due(stop: Stop, from: number, to: number): readonly Cue[] {
  let out: Cue[] | null = null;
  for (const c of cues(stop)) {
    if (c.at > to) break;
    if (c.at > from) (out ??= []).push(c);
  }
  return out ?? NONE;
}

/** A stop as far as it has been heard. */
interface Heard { stop: Stop; at: number; held: boolean }
/** Longer than this between two looks and what was missed is not made up for. */
const GAP = 0.5;

/**
 * Keeps up with the stops it is shown, a frame at a time, and says what each has given rise to since the last: every sound once,
 * and the horn whenever a board stays down. Once the car is off, the clock is the frames' own.
 */
export function createFollower(): (p: PitStop, health: Condition, side: 1 | -1, dt: number) => { cues: readonly Cue[]; from: number } {
  const seen = new WeakMap<PitStop, Heard>();
  return (p, health, side, dt) => {
    let h = seen.get(p);
    if (p.phase === 'in' || (!h && p.phase === 'out')) return { cues: NONE, from: 0 };
    const e = workClock(p);
    if (!h) {
      // Come upon half way, it is heard from there.
      const begun = -p.late - 1e-3;
      seen.set(p, h = { stop: { jobs: p.jobs, gone: goneOf(health), late: p.late, side, perfect: !p.given && Math.abs(p.off) <= NEAT, luck: luckOf(p.off) }, at: e - begun < GAP ? begun : e, held: false });
    }
    const to = p.phase === 'out' ? Math.max(h.at, stopTime(p.jobs)) + dt : e;
    const from = Math.max(h.at, to - GAP);
    h.at = Math.max(h.at, to);
    const list = due(h.stop, from, to);
    const calls = p.held && !h.held && p.phase === 'stop';
    h.held = p.held;
    return { cues: calls ? [...list, { noise: 'horn', at: to, pan: -0.5 * side, rate: 1, level: 1 }] : list, from };
  };
}

// ---- making them ---------------------------------------------------------------

/** Seconds of each, how loud its loudest moment is played, and the seed of whatever is random in it. */
const MAKE: Record<Noise, { last: number; level: number; make: (d: Desk) => void }> = {
  // It bites first, and spins up as the nut lets go.
  loosen: { last: 0.48, level: 0.62, make: d => {
    for (let t = 0; t < 0.21; t += 0.025 - 0.02 * t) d.hammer(t, 1);
    turbine(d, 0, 0.36, t => 420 + 1500 * Math.min(1, t / 0.3) ** 1.6, 0.5);
    d.puff(0.3, 5200, 0.7, 0.05, 0.4, 0.01);
  } },
  // It spins the nut home, hammers it tight, and lets its air go.
  tighten: { last: 0.66, level: 0.66, make: d => {
    turbine(d, 0, 0.5, t => (t < 0.09 ? 900 + 10000 * t : 1800 - 3300 * Math.min(0.34, t - 0.09)), 0.45);
    for (let t = 0.07; t < 0.45; t += 0.027 + 0.012 * t) d.hammer(t, 1.05);
    d.puff(0.48, 6000, 0.6, 0.05, 0.5, 0.008);
  } },
  jack: { last: 0.4, level: 0.55, make: d => {
    d.puff(0, 700, 0.8, 0.03, 1, 0.002);
    d.ring(0, 118, 0.06, 1.1);
    for (const [hz, l] of [[640, 0.5], [1480, 0.32], [2310, 0.2]]) d.ring(0.004, hz, 0.05, l);
    // The lever going over, and the end of its travel.
    d.puff(0.03, 1900, 1.2, 0.09, 0.35, 0.05);
    d.ring(0.23, 520, 0.03, 0.45);
    d.ring(0.23, 1710, 0.022, 0.25);
  } },
  drop: { last: 0.5, level: 0.95, make: d => {
    d.ring(0, 74, 0.09, 1.5, 0.72);
    d.puff(0, 330, 0.6, 0.05, 2.2, 0.002);
    d.puff(0.004, 950, 0.8, 0.018, 0.8, 0.001);
    // Springs, and all that is loose on it.
    d.ring(0.1, 88, 0.05, 0.5, 0.8);
    for (const [t, hz] of [[0.075, 1320], [0.11, 1910], [0.16, 1130]]) d.ring(t, hz, 0.018, 0.16);
  } },
  thud: { last: 0.42, level: 0.75, make: d => {
    d.ring(0, 104, 0.055, 1.3, 0.7);
    d.puff(0, 460, 0.7, 0.035, 2, 0.002);
    d.puff(0, 1500, 0.8, 0.012, 0.5, 0.001);
    // It is hollow, and falls twice.
    d.ring(0.002, 236, 0.04, 0.5);
    d.ring(0.13, 112, 0.04, 0.45, 0.8);
    d.puff(0.13, 520, 0.7, 0.025, 0.7, 0.002);
  } },
  hub: { last: 0.2, level: 0.42, make: d => {
    d.puff(0, 1800, 0.8, 0.006, 0.9, 0.0005);
    d.ring(0, 165, 0.03, 0.9);
    for (const [hz, l] of [[430, 0.7], [1140, 0.45], [2350, 0.25]]) d.ring(0, hz, 0.028, l);
  } },
  // A quarter turn: over, and home.
  click: { last: 0.09, level: 0.62, make: d => {
    for (const [t, l] of [[0, 0.6], [0.026, 1]]) {
      d.puff(t, 3600, 1.2, 0.003, 0.9 * l, 0.0004);
      for (const [hz, m] of [[1950, 0.5], [2900, 0.45], [4400, 0.25]]) d.ring(t, hz, 0.007, m * l);
    }
  } },
  free: { last: 0.3, level: 0.5, make: d => {
    d.puff(0, 1500, 0.8, 0.014, 1.2, 0.001);
    d.ring(0, 285, 0.045, 0.8);
    d.ring(0, 610, 0.03, 0.4);
    d.puff(0.05, 2100, 1, 0.05, 0.35, 0.02);
  } },
  seat: { last: 0.32, level: 0.62, make: d => {
    d.puff(0, 1200, 0.8, 0.01, 1, 0.0008);
    for (const [hz, l, q] of [[205, 1.1, 0.05], [470, 0.6, 0.04], [905, 0.35, 0.025]]) d.ring(0, hz, q, l);
    d.puff(0.055, 2300, 1, 0.006, 0.6, 0.0008);
    d.ring(0.055, 540, 0.025, 0.4);
  } },
  slap: { last: 0.18, level: 0.5, make: d => {
    d.puff(0, 1050, 0.7, 0.012, 1.6, 0.0008);
    d.ring(0, 255, 0.035, 0.7);
    d.ring(0, 530, 0.02, 0.3);
  } },
  set: { last: 0.34, level: 0.38, make: d => {
    for (const [t, l] of [[0, 1], [0.09, 0.6]]) {
      d.puff(t, 900, 0.8, 0.013, 1.1 * l, 0.001);
      d.ring(t, 310, 0.035, 0.6 * l);
      d.ring(t, 720, 0.02, 0.3 * l);
    }
  } },
  ratchet: { last: 0.3, level: 0.45, make: d => {
    for (let k = 0; k < 6; k++) {
      d.puff(k * 0.038, 3100, 1.3, 0.003, 0.9, 0.0004);
      d.ring(k * 0.038, 2250, 0.006, 0.4);
      d.ring(k * 0.038, 980, 0.008, 0.3);
    }
  } },
  latch: { last: 0.26, level: 0.42, make: d => {
    d.puff(0, 1300, 0.7, 0.014, 1.2, 0.001);
    d.ring(0, 340, 0.05, 0.6);
    d.ring(0, 1210, 0.03, 0.35);
    d.puff(0.08, 2800, 1, 0.004, 0.7, 0.0005);
  } },
  step: { last: 0.12, level: 0.32, make: d => {
    d.puff(0, 380, 0.7, 0.014, 1.4, 0.002);
    d.puff(0.035, 1500, 0.6, 0.016, 0.45, 0.008);
  } },
  // The lollipop going up in front of the driver.
  board: { last: 0.3, level: 0.3, make: d => {
    d.puff(0.05, 1100, 0.9, 0.05, 1, 0.05);
    d.puff(0.09, 2400, 0.9, 0.04, 0.5, 0.04);
  } },
  clap: { last: 0.12, level: 1.05, make: d => {
    for (const [t, l] of [[0, 0.5], [0.007, 0.7], [0.013, 1]]) d.puff(t, 1350, 1.1, t < 0.01 ? 0.003 : 0.02, l, 0.0005);
    d.puff(0.013, 2700, 0.8, 0.01, 0.5, 0.0005);
  } },
  // Three of them, and nothing that is a word.
  shout: { last: 0.55, level: 0.3, make: d => {
    [[172, 0, 0.42], [201, 0.05, 0.36], [226, 0.025, 0.4]].forEach(([hz, from, last]) => d.throat(from, last, hz));
  } },
  // Twice, and high, since the player has the revs up just then and an engine leaves little room below.
  horn: { last: 0.56, level: 0.65, make: d => {
    for (const [from, last] of [[0, 0.15], [0.24, 0.27]]) for (const [hz, l] of [[1245, 1], [1661, 0.8]]) d.reed(from, last, hz, l);
  } }
};

export const NOISES = Object.keys(MAKE) as Noise[];
export const levelOf = (n: Noise): number => MAKE[n].level;

/** The few things sounds are made of, each adding itself to what is there. Times and decays in seconds. */
interface Desk {
  /** Something struck, `bend` being how far its pitch falls. */
  ring(at: number, hz: number, decay: number, level: number, bend?: number): void;
  /** Air, or anything rough, through a band. */
  puff(at: number, hz: number, q: number, decay: number, level: number, rise: number): void;
  /** The same for as long as it is asked for. */
  rush(at: number, last: number, hz: number, q: number, level: number): void;
  /** One blow of a gun: a dog on an anvil, and the socket ringing. Made once, and struck again and again. */
  hammer(at: number, level: number): void;
  /** A tone that goes where it is told. */
  whine(at: number, last: number, hz: (t: number) => number, level: number): void;
  throat(at: number, last: number, hz: number): void;
  reed(at: number, last: number, hz: number, level: number): void;
}

/** Air through its vanes. */
function turbine(d: Desk, at: number, last: number, hz: (t: number) => number, level: number): void {
  d.whine(at, last, hz, 0.17 * level);
  d.rush(at, last, 3600, 0.6, 0.42 * level);
}

function deskOf(out: Float32Array, rate: number, seed: number): Desk {
  const rng = seededRng(seed);
  /** Nothing above what this many samples a second can hold. */
  const cap = (hz: number): number => Math.min(hz, rate * 0.42);
  const each = (at: number, last: number, f: (t: number, i: number) => number): void => {
    const from = Math.round(at * rate);
    const n = Math.min(out.length - from, Math.ceil(last * rate));
    for (let i = 0; i < n; i++) out[from + i] += f(i / rate, i);
  };
  /** A band-pass, a sample at a time. */
  const band = (hz: number, q: number): ((x: number) => number) => {
    const w = (2 * Math.PI * cap(hz)) / rate;
    const a = Math.sin(w) / (2 * q);
    const [b, c, g] = [(-2 * Math.cos(w)) / (1 + a), (1 - a) / (1 + a), a / (1 + a)];
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    return x => {
      const y = g * (x - x2) - b * y1 - c * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      return y;
    };
  };
  /** Up quickly, held, and away at the end. */
  const held = (t: number, last: number, up: number, away: number): number => clamp(t / up, 0, 1) * clamp((last - t) / away, 0, 1);
  let blow: Float32Array | null = null;
  return {
    hammer(at, level) {
      if (!blow) {
        blow = new Float32Array(Math.ceil(0.07 * rate));
        const d = deskOf(blow, rate, seed + 50);
        d.puff(0, 1700, 0.8, 0.005, 1.1, 0.0005);
        for (const [hz, l] of [[310, 0.5], [930, 0.42], [1760, 0.34], [2680, 0.2]]) d.ring(0, hz, 0.011, l);
      }
      // No two are quite as hard.
      const hard = level * (0.85 + 0.3 * rng());
      each(at, 0.07, (_, i) => blow![i] * hard);
    },
    rush(at, last, hz, q, level) {
      const through = band(hz, q);
      each(at, last, t => through(rng() * 2 - 1) * held(t, last, 0.02, 0.05) * level * 2);
    },
    ring(at, hz, decay, level, bend = 1) {
      let turn = 0;
      each(at, decay * 6, t => {
        turn += (2 * Math.PI * cap(hz) * (bend + (1 - bend) * Math.exp(-t / decay))) / rate;
        return Math.sin(turn) * Math.exp(-t / decay) * Math.min(1, t / 0.0006) * level;
      });
    },
    puff(at, hz, q, decay, level, rise) {
      const through = band(hz, q);
      each(at, rise + decay * 6, t => through(rng() * 2 - 1) * Math.min(1, t / rise) * Math.exp(-Math.max(0, t - rise) / decay) * level * 2);
    },
    whine(at, last, hz, level) {
      let turn = 0;
      each(at, last, t => {
        turn += (2 * Math.PI * cap(hz(t))) / rate;
        return (Math.sin(turn) + 0.5 * Math.sin(2 * turn) + 0.25 * Math.sin(3 * turn)) * held(t, last, 0.02, 0.05) * level;
      });
    },
    throat(at, last, hz) {
      const open = [band(720, 5), band(1180, 7), band(2600, 6)];
      let turn = rng();
      each(at, last, t => {
        turn += (hz * (0.92 + 0.3 * Math.sin((Math.PI * t) / last) + 0.012 * Math.sin(t * 39))) / rate;
        const x = (1 - 2 * (turn % 1)) + (rng() - 0.5) * 0.5;
        return (open[0](x) + 0.7 * open[1](x) + 0.3 * open[2](x)) * held(t, last, 0.05, 0.16);
      });
    },
    reed(at, last, hz, level) {
      const soft = band(hz * 1.6, 0.5);
      let turn = 0;
      each(at, last, t => {
        turn += hz / rate;
        return soft(1 - 2 * (turn % 1)) * held(t, last, 0.008, 0.02) * level;
      });
    }
  };
}

/** Samples a second they are made with: there is little in them above what that can hold, and it is half the work. */
const RATE = 24000;
/** One of them, as loud as it can be. Pure. */
export function bake(noise: Noise, rate = RATE): Float32Array<ArrayBuffer> {
  const { last, make } = MAKE[noise];
  const out = new Float32Array(Math.ceil(last * rate));
  make(deskOf(out, rate, 100 + NOISES.indexOf(noise)));
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  // The tops of the blows are rounded off, and the end is always nought.
  const drive = 1.6 / (peak || 1);
  const away = Math.max(1, Math.round(rate * 0.012));
  for (let i = 0; i < out.length; i++) out[i] = (Math.tanh(out[i] * drive) / Math.tanh(1.6)) * Math.min(1, (out.length - 1 - i) / away);
  return out;
}

// ---- playing them --------------------------------------------------------------

/** As many at once as there may be, and as many as somebody else's stop may bring it to. */
export const VOICES = 20;
const OTHERS = 9;
/** How far off another team's stop is still heard, m. */
const FAR = 60;

/** Whether the limiter is what holds this car: in the lane, at its speed, and not on the way down from a higher one. It takes the throttle away itself, so that says nothing. */
export const limited = (c: { pit: PitStop | null; vx: number; brake: number }): boolean => Boolean(c.pit) && c.pit!.phase !== 'stop' && c.brake < 0.3 && Math.abs(c.vx - PIT_LIMIT) < 0.8;

const baked = new Map<Noise, Float32Array<ArrayBuffer>>();
/** Makes them all beforehand, one at a time with room for everything else between. Needs no audio yet, so it can go on behind a loading screen. */
export async function bakeAll(): Promise<void> {
  for (const n of NOISES) {
    if (!baked.has(n)) baked.set(n, bake(n));
    await new Promise(r => setTimeout(r));
  }
}

export interface PitSound {
  /** Every frame the game runs, after its rules. */
  update(s: Session, dt: number, inside: boolean, level: number): void;
  /** Silence, at once. */
  cut(): void;
}

export function createPitSound(ctx: BaseAudioContext, out: AudioNode): PitSound {
  const follow = createFollower();
  const buffers = new Map<Noise, AudioBuffer>();
  const live: { source: AudioBufferSourceNode; gain: GainNode; until: number }[] = [];
  const desk = (hz: number): BiquadFilterNode => {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = hz;
    f.Q.value = 0.5;
    f.connect(out);
    return f;
  };
  /** Where the player's car stood when it was let go, and the crew still are. */
  let stood: { pit: PitStop; x: number; z: number } | null = null;
  const mine = desk(16000);
  const theirs = desk(3200);
  const get = (n: Noise): AudioBuffer => {
    let b = buffers.get(n);
    if (!b) {
      const data = baked.get(n) ?? bake(n);
      b = ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      buffers.set(n, b);
      baked.delete(n);
    }
    return b;
  };
  const play = (c: Cue, after: number, level: number, pan: number, to: AudioNode): void => {
    const buffer = get(c.noise);
    const at = ctx.currentTime + after;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = c.rate;
    const gain = ctx.createGain();
    gain.gain.value = level * c.level * levelOf(c.noise);
    const place = ctx.createStereoPanner();
    place.pan.value = clamp(pan, -1, 1);
    source.connect(gain).connect(place).connect(to);
    source.start(at);
    live.push({ source, gain, until: at + buffer.length / RATE / c.rate });
  };
  const count = (): number => {
    for (let k = live.length - 1; k >= 0; k--) if (live[k].until <= ctx.currentTime) live.splice(k, 1);
    return live.length;
  };
  return {
    update(s, dt, inside, level) {
      if (!s.pits) return;
      // One a frame from the first, for whatever was not made beforehand, so that none is made in the middle of a stop.
      if (buffers.size < NOISES.length) get(NOISES.find(n => !buffers.has(n))!);
      const me = s.cars[s.player];
      mine.frequency.setTargetAtTime(inside ? 2600 : 16000, ctx.currentTime, 0.05);
      s.cars.forEach((c, k) => {
        if (!c.pit || c.pit.phase === 'in') return;
        const own = k === s.player;
        if (own && (c.pit.phase === 'stop' || stood?.pit !== c.pit)) stood = { pit: c.pit, x: c.x, z: c.z };
        const at = own ? stood! : c;
        const d = Math.hypot(at.x - me.x, at.z - me.z);
        if (d > FAR) return;
        const { cues: list, from } = follow(c.pit, c.health, pitSide(s.track), dt);
        if (!list.length) return;
        const near = clamp(1 - d / 5, 0, 1);
        const side = clamp(Math.sin(Math.atan2(at.z - me.z, at.x - me.x) - me.a) * (1 - near), -0.9, 0.9);
        const loud = (level * (own ? 1 : 0.8)) / (1 + (d / 11) ** 1.25);
        for (const q of list) {
          // Nobody claps or sounds a horn for the player's sake at another box.
          if (!own && (q.noise === 'horn' || q.noise === 'clap' || q.noise === 'shout')) continue;
          if (count() >= (own ? VOICES : OTHERS)) break;
          // In a slow frame they are still as far apart as they should be.
          const after = clamp(q.at - from, 0, 0.1);
          // The horn is for the driver, helmet or none.
          if (q.noise === 'horn') play(q, after, level, q.pan, out);
          else play(q, after, loud * (inside ? 0.55 : 1), own ? q.pan * near + side : side, own ? mine : theirs);
        }
      });
    },
    cut() {
      if (!live.length) return;
      for (const { source, gain } of live) {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
        source.stop(ctx.currentTime + 0.06);
      }
      live.length = 0;
    }
  };
}
