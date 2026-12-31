/**
 * What the three on the podium do, and those at the foot of it: a programme drawn from the race's own seed, and then a plain function of
 * it and of the time. DOM-free. In the podium's own metres: x to the right of whoever is looking, z towards them.
 */
import type { P3, Pose } from './gl/figure';
import { claps, CUPPED, lot } from './claps';
import { createLine, dice, shuffled, type Line } from './keys';
import { clamp } from '../engine/math';

/** Winner, second, third: where each step is, how high and how wide. */
export const STEPS = [{ x: 0, h: 1.42, w: 1.9 }, { x: -1.95, h: 1.16, w: 2 }, { x: 1.95, h: 1, w: 2 }] as const;
/** How high each of the cups is, where its ears are from the middle, and how far up: the winner's and the two smaller ones. */
export const CUPS = [{ tall: 0.56, ear: 0.263, up: 0.385 }, { tall: 0.36, ear: 0.17, up: 0.25 }, { tall: 0.36, ear: 0.17, up: 0.25 }] as const;
/** The bottle: how long it is, and where the hand is that has its neck. */
export const BOTTLE = { long: 0.43, neck: 0.31, wide: 0.052 } as const;
/** Seconds in at which the cup goes up. */
export const LIFT = 1.5;

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** 1 from `a` until `b`, and `by` seconds from one to the other. */
const during = (a: number, b: number, by: number, v: number): number => smooth(a, a + by, v) * (1 - smooth(b, b + by, v));
const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Something that goes from one value to another in so many seconds and is then there. */
interface Ramp {
  to(at: number, long: number, to: number): void;
  at(t: number): number;
}
function createRamp(first = 0): Ramp {
  /** When, for how long and by how much, three to a step: it is asked for in every picture, and leaves nothing behind. */
  const list: number[] = [];
  let end = first;
  return {
    to(at, long, to) {
      if (to !== end) list.push(at, long, to - end);
      end = to;
    },
    at(t) {
      let v = first;
      // One may be told to begin before the last has.
      for (let k = 0; k < list.length; k += 3) if (t > list[k]) v += list[k + 2] * smooth(list[k], list[k] + list[k + 1], t);
      return Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v;
    }
  };
}
/** Off the ground at `at` for `long` seconds, `high` at the most, and down again `rise` higher than it began. */
interface Leap { at: number; long: number; high: number; rise: number }
const airborne = (list: readonly Leap[], t: number): number => {
  let y = 0;
  for (const l of list) {
    if (t <= l.at) break;
    const q = Math.min(1, (t - l.at) / l.long);
    y += l.rise * q + 4 * q * (1 - q) * (l.high - l.rise / 2);
  }
  return y;
};
const airtime = (high: number): number => 2 * Math.sqrt((2 * high) / 9.81);

/** A hand with nothing in it: how much it goes by this, where it is (ahead, up from the step, and out to its own side), and how shut it is. */
interface Free { much: Ramp; ahead: Line; up: Line; out: Line; grip: Line }
interface Part {
  /** How far his cup is over his head, how far it stands on the step, and how far he has it by one ear at his side; how far he is bent down. */
  up: Ramp; stood: Ramp; carried: Ramp; bent: Ramp;
  /** The winner's alone: held up by its stem in one hand, brought to his lips, and swung to his left. */
  single: Ramp; kiss: Ramp; swing: Line;
  /** From when to when he has the bottle in his hands. */
  has: [number, number][]; takes: Ramp; shakes: Ramp; opens: Ramp; pitch: Line; sip: Ramp;
  x: Ramp; z: Ramp; turn: Ramp; leaps: Leap[]; hip: Line; lean: Line; run: Ramp;
  hands: [Free, Free];
  /** What he looks at, and how far that goes before anything else he would. */
  sees: [Line, Line, Line]; minds: Ramp;
  smile: Line; open: Line;
}
/** One of the two hands the winner gives: whose it is, and from when to when they hold. */
interface Shake { n: 1 | 2; from: number; to: number }
/** Which picture it is from `at` on: 0 the way in, 1 all three close, or upright 1, 2 and 3 for each by himself; 11 the same with less of a move, 4 the whole of it, 5 the bottles, 6 and 7 the second's hand and the third's, 8 the three on one step, and 9 and 10 their people on the left and on the right. */
interface Shot { at: number; what: number }
export interface Ceremony {
  parts: [Part, Part, Part];
  shakes: Shake[];
  /** When all three stand on the winner's step with their arms round one another. */
  photos: [number, number][];
  /** When cups go up, what those below are beside themselves for, and when the foam goes to them. */
  lifts: number[]; roars: number[]; showers: [number, number][];
  /** What gets the stands on their feet: from when to when, and how much of it there is. `stirOf` reads them. */
  stirs: { from: number; to: number; much: number }[];
  shots: { wide: Shot[]; tall: Shot[] };
  /** From `from` on it goes round, until `until`. */
  from: number; until: number;
  /** What was drawn, in order. */
  told: string[];
}

type Move = 'fist' | 'wave' | 'finger' | 'point' | 'heart' | 'hip' | 'shake';
const SHOULDER = 1.4;

/** `title` is for the champion's own: longer up there, and wilder. */
export function createCeremony(seed: number, title = false): Ceremony {
  const roll = dice(seed);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const one = <T,>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
  const free = (): Free => ({ much: createRamp(), ahead: createLine(0.05, 11, 0.72), up: createLine(0.82, 12, 0.64), out: createLine(0.24, 11, 0.7), grip: createLine(0.75, 14, 1) });
  const parts = [0, 1, 2].map((): Part => ({
    up: createRamp(), stood: createRamp(), carried: createRamp(), bent: createRamp(), single: createRamp(), kiss: createRamp(), swing: createLine(0, 5, 0.75),
    has: [], takes: createRamp(), shakes: createRamp(), opens: createRamp(), pitch: createLine(0.52, 7, 0.9), sip: createRamp(),
    x: createRamp(), z: createRamp(), turn: createRamp(), leaps: [], hip: createLine(0, 15, 0.7), lean: createLine(0, 8, 0.8), run: createRamp(),
    hands: [free(), free()], sees: [createLine(0, 9, 1), createLine(2, 9, 1), createLine(6, 9, 1)], minds: createRamp(), smile: createLine(0.45, 6, 1), open: createLine(0, 9, 0.8)
  })) as [Part, Part, Part];
  const c: Ceremony = { parts, shakes: [], photos: [], lifts: [], roars: [], showers: [], stirs: [], shots: { wide: [{ at: 0, what: 0 }], tall: [{ at: 0, what: 0 }] }, from: 0, until: 0, told: [] };
  /** What is in their hands: a cup, a bottle or nothing; the winner may have set his down before the other two. */
  const have: ('cup' | 'bottle' | '')[] = ['cup', 'cup', 'cup'];
  const show = (at: number, wide: number, tall = wide): void => {
    for (const [list, what] of [[c.shots.wide, wide], [c.shots.tall, tall]] as const) {
      // Whatever would have come a moment before it, or after, gives way.
      while (list.length > 1 && list[list.length - 1].at > at - 0.8) list.pop();
      if (list[list.length - 1].what !== what) list.push({ at, what });
    }
  };

  const stirs = (from: number, to: number, much: number): void => void c.stirs.push({ from, to, much });

  /** Down to the step for what stands there, and for putting down what is in his hands. Says when he is up again. */
  const swap = (n: number, t: number, to: 'cup' | 'bottle' | ''): number => {
    const p = parts[n];
    if (have[n] === to) return t;
    p.bent.to(t, 0.7, 1);
    p.bent.to(t + 0.95, 0.7, 0);
    const set = t + 0.8;
    if (have[n] === 'cup') {
      p.stood.to(t + 0.1, 0.7, 1);
      p.carried.to(set + 0.05, 0.05, 0);
    }
    if (have[n] === 'bottle') {
      p.takes.to(t, 0.75, 0);
      p.has[p.has.length - 1][1] = t + 0.75;
    }
    if (to === 'cup') p.stood.to(set, 0.75, 0);
    if (to === 'bottle') {
      p.has.push([set, Infinity]);
      p.takes.to(set, 0.75, 1);
    }
    have[n] = to;
    return t + 1.65;
  };
  /** Off his feet, from a dip that is seen coming, and down into his knees. */
  const hop = (n: number, at: number, high: number, rise = 0, long = airtime(high)): number => {
    const p = parts[n];
    p.hip.to(at - 0.24, -0.085, 13, 0.9);
    p.lean.to(at - 0.24, 0.1);
    p.hip.to(at - 0.04, 0.012, 24, 0.9);
    p.lean.to(at - 0.04, -0.03);
    p.leaps.push({ at, long, high, rise });
    p.hip.to(at + long, -0.07 - high * 0.12, 24, 0.9);
    p.hip.to(at + long + 0.13, 0, 11, 0.62);
    p.lean.to(at + long, 0);
    return at + long;
  };
  const FREE = { ahead: 0.05, up: 0.82, out: 0.24 };
  const hand = (n: number, h: 0 | 1, at: number, go: { ahead?: number; up?: number; out?: number; grip?: number }, quick?: number, firm?: number): void => {
    const f = parts[n].hands[h];
    for (const k of ['ahead', 'up', 'out'] as const) if (go[k] !== undefined) f[k].to(at, go[k]!, quick, firm);
    if (go.grip !== undefined) f.grip.to(at, go.grip);
  };
  const minds = (n: number, at: number, until: number, x: number, y: number, z: number): void => {
    const p = parts[n];
    [x, y, z].forEach((v, k) => p.sees[k].to(at, v));
    p.minds.to(at, 0.3, 1);
    p.minds.to(until, 0.4, 0);
  };
  /** One thing done with one free hand; it says when that is over, the hand on its way down. */
  const move = (n: number, h: 0 | 1, at: number, what: Move, size = 1): number => {
    const p = parts[n];
    p.hands[h].much.to(at, 0.3, 1);
    let t = at;
    if (what === 'fist') {
      const times = 1 + Math.floor(roll() * 3);
      hand(n, h, t, { ahead: 0.3, up: 1.22, out: 0.2, grip: 1 }, 10, 0.95);
      p.open.to(t + 0.3, 0.6 * size);
      t += some(0.3, 0.42);
      for (let k = 0; k < times; k++) {
        hand(n, h, t, { ahead: 0.12, up: 1.96 - 0.05 * k, out: 0.26 + some(-0.03, 0.05) }, 17, 0.58);
        p.hip.to(t + 0.02, 0.014, 16);
        t += some(0.26, 0.36);
        if (k < times - 1) hand(n, h, t, { ahead: 0.24, up: some(1.5, 1.64), out: 0.24 }, 14, 0.8);
        p.hip.to(t, 0, 12);
        t += some(0.2, 0.28);
      }
      t += some(0.1, 0.6);
    } else if (what === 'shake') {
      hand(n, h, t, { ahead: 0.28, up: 1.55, out: 0.26, grip: 1 }, 11, 0.9);
      p.open.to(t + 0.2, 0.55);
      t += 0.4;
      for (let k = 0, m = 6 + Math.floor(roll() * 5); k < m; k++) {
        hand(n, h, t, { up: 1.6 + (k % 2 ? 0.085 : -0.06) * some(0.7, 1.15), ahead: 0.28 + (k % 2 ? -0.05 : 0.04) }, 24, 0.65);
        t += some(0.11, 0.15);
      }
    } else if (what === 'wave') {
      const way = one([-1, 1]);
      const high = some(1.72, 1.9);
      minds(n, t, t + 2.2, STEPS[n].x + way * some(3, 6), some(1.4, 2.6), 7);
      hand(n, h, t, { ahead: 0.2, up: high, out: 0.36, grip: 0.12 }, 11, 0.75);
      p.lean.to(t, -0.02);
      t += 0.4;
      for (let k = 0, m = 5 + Math.floor(roll() * 4); k < m; k++) {
        hand(n, h, t, { out: 0.38 + (k % 2 ? -0.13 : 0.12) * some(0.8, 1.15), up: high - (k % 2 ? 0 : 0.04) }, 13, 0.72);
        t += some(0.2, 0.28);
      }
    } else if (what === 'finger') {
      hand(n, h, t, { ahead: 0.24, up: 1.5, out: 0.24, grip: 1 }, 11, 0.9);
      t += 0.28;
      hand(n, h, t, { ahead: 0.1, up: 1.95, out: 0.25 }, 14, 0.62);
      t += some(0.5, 0.8);
      for (let k = 0, m = 1 + Math.floor(roll() * 3); k < m; k++) {
        hand(n, h, t, { ahead: 0.24, up: 1.86 }, 15, 0.7);
        hand(n, h, t + 0.18, { ahead: 0.08, up: 1.97 }, 15, 0.6);
        t += some(0.4, 0.55);
      }
    } else if (what === 'point') {
      // At somebody down there, the arm out along the way he looks, and a second time at somebody else.
      const way = h ? -1 : 1;
      for (let k = 0, m = 1 + Math.floor(roll() * 2); k < m; k++) {
        const x = STEPS[n].x + way * some(1.5, 3.5);
        minds(n, t, t + 0.9, x, 1.4, 4);
        hand(n, h, t, { ahead: 0.3, up: 1.36, out: 0.2, grip: 0.9 }, 11, 0.9);
        hand(n, h, t + 0.24, { ahead: 0.56, up: 1.45 + some(-0.08, 0.06), out: 0.24 + some(0, 0.16) }, 17, 0.62);
        p.smile.to(t, 0.95);
        t += some(0.85, 1.2);
      }
    } else if (what === 'heart') {
      // Flat on his chest, and a look upwards or at them all.
      hand(n, h, t, { ahead: 0.19, up: 1.34, out: -0.07, grip: 0.15 }, 8, 0.95);
      minds(n, t + 0.3, t + 1.8, STEPS[n].x + some(-1, 1), one([1.5, 4.6]), 5);
      p.lean.to(t + 0.4, 0.09, 6, 1);
      for (let k = 0; k < 2; k++) {
        hand(n, h, t + 0.75 + k * 0.4, { ahead: 0.235 }, 18, 0.9);
        hand(n, h, t + 0.92 + k * 0.4, { ahead: 0.19 }, 20, 0.95);
      }
      t += some(1.8, 2.5);
      p.lean.to(t, 0, 6, 1);
    } else {
      hand(n, h, t, { ahead: 0.02, up: 1.02, out: 0.23, grip: 0.5 }, 8, 1);
      t += some(1.2, 2.2);
    }
    p.open.to(t, 0);
    hand(n, h, t, { ...FREE, grip: 0.75 }, 7, 0.95);
    return t + 0.35;
  };
  /** One after another with that hand, with a rest between two, until `until`. */
  const busy = (n: number, h: 0 | 1, from: number, until: number, list: readonly Move[], rest = 0.6): void => {
    let deck: Move[] = [];
    let was: Move | '' = '';
    for (let t = from; t < until - 1.1;) {
      if (!deck.length) deck = shuffled(list, roll);
      const k = Math.max(0, deck.findIndex(m => m !== was));
      [was] = deck.splice(k, 1);
      t = move(n, h, t, was) + some(0.1, 1) * rest;
    }
    parts[n].hands[h].much.to(until - 0.3, 0.45, 0);
  };
  const outer = (n: number): 0 | 1 => (n === 1 ? 1 : 0);

  /** Up with the cups: each when he comes to it and in his own way. `ends` is when each of them has his down again. */
  /** From when on the winner's cup is clear of his face. */
  let clears = 0;
  const lift = (t: number, first: boolean): number[] => {
    c.lifts.push(t);
    c.roars.push(t);
    const ends = [0, 0, 0];
    const p = parts[0];
    ends[0] = t + some(4.3, 5.4) + Number(title);
    const how = one(first ? ['both', 'swings', 'one'] : ['both', 'swings', 'one', 'kiss']);
    c.told.push(`lift ${how}`);
    let from = t;
    if (how === 'kiss' || (first && title)) {
      // To his lips first, off to one side of his face, and from there up.
      p.kiss.to(t, 0.8, 1);
      p.kiss.to(t + 1.9, 0.7, 0);
      minds(0, t + 0.2, t + 1.9, 0.5, 2.9, 0.35);
      p.smile.to(t + 0.7, 0.3);
      p.smile.to(t + 1.9, 1);
      from = t + 2;
      ends[0] += 1.6;
    }
    p.hip.to(from - 0.3, -0.05, 10, 1);
    p.hip.to(from + 0.12, 0.01, 10, 0.7);
    clears = from + 1.1;
    p.up.to(from, 0.8, 1);
    p.up.to(ends[0], 0.8, 0);
    // Not for the kiss, but for the cup as it goes up.
    stirs(from, ends[0], 1);
    p.open.to(from + 0.2, 0.7);
    p.open.to(from + 1.6, 0.25);
    p.smile.to(from, 1);
    if (how === 'one') {
      p.single.to(from + 0.9, 0.55, 1);
      p.single.to(ends[0] - 0.75, 0.55, 0);
      busy(0, 1, from + 1.1, ends[0] - 0.7, ['fist', 'wave', 'shake', 'finger'], 0.2);
    } else if (how === 'swings') {
      let side = one([-1, 1]);
      for (let q = from + 1; q < ends[0] - 0.9; q += some(0.62, 0.8)) {
        p.swing.to(q, side * some(0.12, 0.2), 6, 0.7);
        p.lean.to(q, -0.03);
        side = -side;
      }
      p.swing.to(ends[0] - 0.9, 0, 9, 1);
    } else for (let q = from + some(1, 1.4), k = 0; k < 2 && q < ends[0] - 0.9; q += some(0.55, 0.8), k++) hop(0, q, 0.055);
    for (const n of [1, 2] as const) {
      const at = t + (first ? 0.9 + n * 0.5 : some(0.2, 1.1) + n * 0.2);
      ends[n] = ends[0] + (n === 1 ? 0.4 : 1.6) + some(0, 0.8);
      parts[n].up.to(at, 0.75, 1);
      parts[n].up.to(ends[n], 0.75, 0);
      parts[n].smile.to(at, n === 1 ? 0.55 : 0.95);
      parts[n].open.to(at + 0.2, n === 1 ? 0.15 : 0.6);
      parts[n].open.to(at + 1.4, 0.1);
      const inner = outer(n) ? 0 : 1;
      busy(n, inner, at + (n === 1 ? 0.35 : 0.9), ends[n] - 0.1, n === 1 ? ['wave', 'hip', 'point', 'heart', 'fist'] : ['fist', 'wave', 'shake', 'point', 'heart']);
    }
    return ends;
  };
  /** The winner gives each of the others his hand. */
  const greet = (ends: number[]): number => {
    const down = Math.max(ends[0] + 0.4, 0);
    swap(0, down, '');
    const order = (roll() < 0.6 ? [1, 2] : [2, 1]) as (1 | 2)[];
    let last = 0;
    order.forEach((n, k) => {
      parts[n].carried.to(ends[n] + 0.4, 0.7, 1);
      const from = Math.max(k ? last + 0.9 : down + 1.8, ends[n] + 1.6);
      last = from + some(0.95, 1.35);
      c.shakes.push({ n, from, to: last });
      parts[n].open.to(from, n === 1 ? 0.2 : 0.55);
      parts[n].smile.to(from, 0.9);
      parts[0].open.to(from + 0.1, 0.5);
      parts[0].open.to(last, 0.1);
      parts[n].open.to(last, 0);
    });
    // Whoever is waiting, or has had his, has a hand free as long as his cup is by the ear.
    for (const { n, from, to } of c.shakes.slice(-2)) {
      const list: Move[] = ['wave', 'fist', 'point', 'heart', 'shake'];
      if (from - ends[n] > 4.2) busy(n, 1, ends[n] + 1.2, from - 1, list, 0.3);
      if (last - to > 1.5) busy(n, 1, to + 1, last + 1.6, list, 0.3);
    }
    c.told.push(order[0] === 1 ? 'hands' : 'hands turned');
    return last + 1.6;
  };
  /** From when on each of them has nothing to do any more. Nobody waits for the other two with his arms hanging. */
  const ready = [0, 0, 0];
  const all = (t: number): number => (ready.fill(t), t);
  /** Each puts down what he has and picks up the next thing as soon as he can; says when each of them is up again. */
  const each = (t: number, to: 'cup' | 'bottle' | ''): number[] => [0, 1, 2].map(n => swap(n, Math.max(ready[n], t - 2.5) + n * 0.17 + some(0, 0.14), to));
  const allDown = (t: number, to: 'cup' | 'bottle' | ''): number => Math.max(...each(t, to));

  /** All three on the winner's step for the photograph. */
  const photo = (t0: number): number => {
    const down = each(t0, '');
    const t = Math.max(...down);
    const near = 0.585;
    let there = 0;
    for (const n of [1, 2] as const) {
      const p = parts[n];
      const way = n === 1 ? 1 : -1;
      const rise = STEPS[0].h - STEPS[n].h;
      const at = t + (n === 1 ? 0 : some(0.25, 0.6));
      // To the foot of the high step, and up on to it.
      p.turn.to(at, 0.4, way * -1.1);
      p.run.to(at, 0.15, 1);
      p.x.to(at + 0.05, 0.75, way * 0.57);
      const long = 0.44;
      const up = at + 0.98;
      hop(n, up, 0.17 + rise / 2, rise, long);
      p.x.to(up, long, -way * near - STEPS[n].x);
      p.run.to(up + long, 0.2, 0);
      p.turn.to(up + long * 0.8, 0.5, way * -0.12);
      hand(n, 0, up - 0.15, { ahead: 0.25, up: 1.15, out: 0.35 });
      hand(n, 1, up - 0.15, { ahead: 0.25, up: 1.15, out: 0.35 });
      there = Math.max(there, up + long);
    }
    // The winner has them come up to him.
    busy(0, one([0, 1]), Math.max(down[0], t - 1.4), there + 0.15, ['point', 'wave', 'fist'], 0.1);
    const from = there + 0.25;
    const until = from + some(4.4, 6) + Number(title);
    c.photos.push([from, until]);
    c.told.push('photo');
    for (const n of [0, 1, 2]) {
      parts[n].smile.to(from, 1);
      if (n) busy(n, outer(n), from + some(0.4, 1), until, ['fist', 'finger', 'wave', 'shake']);
    }
    // All at once, or nearly.
    if (roll() < 0.75) {
      let q = from + some(1.6, 2.4);
      for (let k = 0, m = 2 + Math.floor(roll() * 2); k < m && q < until - 0.8; k++, q += 0.56) for (const n of [0, 1, 2]) hop(n, q + n * 0.035, 0.085 + 0.012 * n);
      for (const n of [0, 1, 2]) {
        parts[n].open.to(from + 1.6, 0.6);
        parts[n].open.to(q + 0.4, 0.1);
      }
      stirs(from + 1.6, q, 0.85);
    }
    show(from - 0.7, 8);
    for (const n of [1, 2] as const) {
      const p = parts[n];
      const way = n === 1 ? 1 : -1;
      const rise = STEPS[n].h - STEPS[0].h;
      const at = until + 0.5 + (n === 1 ? some(0.2, 0.5) : 0);
      p.turn.to(at - 0.35, 0.5, way * 0.7);
      p.run.to(at - 0.3, 0.2, 1);
      hop(n, at, 0.05, rise, 0.4);
      p.x.to(at, 0.4, way * 0.62);
      p.x.to(at + 0.42, 0.8, 0);
      p.turn.to(at + 0.6, 0.7, 0);
      p.run.to(at + 1, 0.3, 0);
      ready[n] = at + 1.25;
    }
    ready[0] = until + 0.45;
    show(until + 0.35, 4);
    return Math.max(...ready);
  };
  /** The bottles: at one another, at those below, and what is left down the throat. */
  const spray = (t0: number): number => {
    const t = allDown(t0, 'bottle') + 0.75;
    show(t - 0.6, 5);
    stirs(t, t + 2.2, 1);
    const [war, rain] = [some(3.2, 4.4), some(2.4, 3.6)];
    const turned = roll() < 0.5;
    const stages: ['war' | 'rain', number][] = turned ? [['rain', rain], ['war', war]] : [['war', war], ['rain', rain]];
    let q = t;
    for (const n of [0, 1, 2]) {
      const p = parts[n];
      p.shakes.to(t - 0.75, 0.12, 1);
      p.opens.to(t + n * 0.09, 0.15, 1);
      p.shakes.to(t + n * 0.09, 0.2, 0.35);
      p.smile.to(t, 1);
      p.open.to(t, 0.6);
      p.hands[0].much.to(t - 1, 0.1, 0);
      p.hands[1].much.to(t - 1, 0.1, 0);
    }
    for (const [what, long] of stages) {
      if (what === 'war') {
        for (const n of [1, 2] as const) {
          const way = n === 1 ? 1 : -1;
          parts[n].x.to(q - 0.7, 0.6, way * 0.42);
          parts[n].turn.to(q - 0.7, 0.6, -way * 1.05);
          parts[n].x.to(q + long, 0.6, 0);
          parts[n].turn.to(q + long, 0.6, 0);
          for (let k = q; k < q + long - 0.4; k += some(0.5, 0.9)) parts[n].pitch.to(k, some(0.42, 0.66));
        }
        // The winner gets most of it, ducks, and gives it back to one and then the other.
        let side = one([-1, 1]);
        for (let k = q; k < q + long - 0.5; k += some(0.9, 1.3)) {
          parts[0].turn.to(k, 0.55, side * some(0.5, 0.85));
          parts[0].hip.to(k + 0.2, -some(0.03, 0.09), 9, 0.7);
          parts[0].lean.to(k + 0.2, some(0.06, 0.2));
          parts[0].pitch.to(k, some(0.38, 0.62));
          side = -side;
        }
      } else {
        c.showers.push([q, q + long]);
        stirs(q, q + long, 0.9);
        for (const n of [0, 1, 2]) {
          let side = one([-1, 1]);
          for (let k = q + 0.1 * n; k < q + long - 0.4; k += some(0.7, 1.1)) {
            parts[n].turn.to(k, 0.65, side * some(0.25, 0.6));
            parts[n].pitch.to(k, some(0.27, 0.5));
            side = -side;
          }
          parts[n].lean.to(q, 0.12);
          minds(n, q, q + long - 0.3, STEPS[n].x * 1.4 + some(-1, 1), 1, 4);
        }
      }
      for (const n of [0, 1, 2]) {
        parts[n].turn.to(q + long, 0.5, 0);
        parts[n].hip.to(q + long, 0);
        parts[n].lean.to(q + long, 0);
      }
      q += long + 0.35;
    }
    const dry = q + 0.3;
    for (const n of [0, 1, 2]) {
      parts[n].opens.to(dry - 0.9 + n * 0.1, 0.8, 0);
      parts[n].shakes.to(dry - 0.2, 0.2, 0);
      parts[n].open.to(dry, 0.1);
      parts[n].pitch.to(dry, 0.52);
    }
    c.told.push(turned ? 'spray below' : 'spray');
    show(dry + 0.1, 1, 4);
    ready.fill(dry + 0.3);
    // One or two of them have a drink of what is left, and somebody shows that there is none.
    const thirsty = shuffled([0, 1, 2], roll).slice(0, 1 + Math.floor(roll() * 2));
    // The others look at whoever drinks, and shake theirs once more to hear whether there is anything in it.
    for (const n of [0, 1, 2]) if (!thirsty.includes(n)) {
      const at = dry + some(0.5, 1.6);
      minds(n, at - 0.4, at + 2.6, STEPS[thirsty[0]].x, STEPS[thirsty[0]].h + 1.7, 0.3);
      parts[n].pitch.to(at, some(0.7, 0.95));
      parts[n].shakes.to(at + 0.35, 0.15, some(0.5, 0.8));
      parts[n].shakes.to(at + some(1, 1.4), 0.2, 0);
      parts[n].pitch.to(at + 1.7, 0.52);
      parts[n].hip.to(at + 0.4, -0.03);
      parts[n].hip.to(at + 1.7, 0);
      ready[n] = at + 1.9;
    }
    for (const n of thirsty) {
      const at = dry + some(0.2, 0.9);
      const long = some(1.3, 2.1);
      parts[n].sip.to(at, 0.6, 1);
      parts[n].lean.to(at + 0.3, -0.09);
      minds(n, at + 0.2, at + 0.5 + long, STEPS[n].x, 7, 4);
      parts[n].lean.to(at + long + 0.4, 0);
      parts[n].sip.to(at + long + 0.5, 0.55, 0);
      parts[n].open.to(at + 0.4, 0.3);
      parts[n].open.to(at + long + 0.6, 0.1);
      ready[n] = at + long + 1.2;
      c.told.push(`drink ${n}`);
    }
    return Math.max(...ready);
  };
  /** Nothing in their hands, and each does what comes into his head. */
  const loose = (t0: number): number => {
    const down = each(t0, '');
    const t = Math.max(...down);
    const until = t + some(5, 7) + 2 * Number(title);
    show(t - 0.6, 1, 4);
    c.told.push('loose');
    for (const n of [0, 1, 2]) {
      const p = parts[n];
      let q = down[n] - 0.35 + some(0, 0.3);
      let was = '';
      while (q < until - 0.9) {
        const what = one((['jump', 'one', 'both', 'clap', 'two'] as const).filter(k => k !== was));
        was = what;
        if (what === 'jump') {
          for (const h of [0, 1] as const) {
            p.hands[h].much.to(q, 0.3, 1);
            hand(n, h, q, { ahead: 0.26, up: 1.12, out: 0.24, grip: 1 }, 11, 0.95);
          }
          p.open.to(q + 0.3, 0.7);
          const m = 2 + Math.floor(roll() * 2);
          let at = q + 0.42;
          for (let k = 0; k < m; k++) {
            for (const h of [0, 1] as const) hand(n, h, at - 0.06 + h * 0.03, { ahead: 0.1, up: 1.9 + some(-0.06, 0.06), out: 0.3 }, 17, 0.6);
            const lands = hop(n, at, some(0.08, 0.15));
            for (const h of [0, 1] as const) hand(n, h, lands + 0.02, { up: some(1.55, 1.72), ahead: 0.2 }, 12, 0.8);
            at = lands + some(0.28, 0.36);
          }
          stirs(q + 0.4, at, n ? 0.7 : 0.8);
          q = at + 0.1;
          p.open.to(q, 0.1);
          for (const h of [0, 1] as const) hand(n, h, q, { ...FREE, grip: 0.7 }, 8, 0.95);
        } else if (what === 'both') {
          // Both arms out to all of them, and slowly up.
          for (const h of [0, 1] as const) {
            p.hands[h].much.to(q, 0.3, 1);
            hand(n, h, q, { ahead: 0.26, up: 1.2, out: 0.5, grip: 0.15 }, 7, 0.95);
            hand(n, h, q + 0.7, { ahead: 0.14, up: 1.8, out: 0.46 }, 5, 0.9);
          }
          p.lean.to(q + 0.6, -0.07, 5, 1);
          minds(n, q + 0.4, q + 2, STEPS[n].x + some(-2, 2), 3.6, 6);
          q += some(2, 2.8);
          p.lean.to(q, 0, 6, 1);
          for (const h of [0, 1] as const) hand(n, h, q, { ...FREE, grip: 0.7 }, 8, 0.95);
        } else if (what === 'clap') {
          // For somebody else up there.
          const who = n ? 0 : one([1, 2]);
          for (const h of [0, 1] as const) p.hands[h].much.to(q, 0.35, 1);
          p.turn.to(q, 0.5, clamp((STEPS[n].x - STEPS[who].x) * 0.25, -0.4, 0.4));
          let at = q + 0.35;
          minds(n, q, q + 2, STEPS[who].x, STEPS[who].h + 1.6, 0.2);
          for (const h of [0, 1] as const) hand(n, h, q, { ahead: 0.36, up: 1.3 + (h ? 0 : CUPPED), out: 0.12, grip: 0.12 }, 11, 0.95);
          for (let k = 0, m = 6 + Math.floor(roll() * 5); k < m; k++) {
            for (const h of [0, 1] as const) {
              hand(n, h, at, { out: 0.03 }, 26, 1);
              hand(n, h, at + 0.12, { out: some(0.09, 0.14) }, 18, 0.9);
            }
            at += some(0.24, 0.3);
          }
          q = at;
          p.turn.to(q, 0.5, 0);
          for (const h of [0, 1] as const) hand(n, h, q, { ...FREE, grip: 0.7 }, 8, 0.95);
        } else {
          // One hand, and the other on the hip or doing something of its own as well.
          const h = one([0, 1] as const);
          const m = one(['fist', 'wave', 'finger', 'point', 'heart', 'shake'] as const);
          const ends = move(n, h, q, m);
          if (what === 'two') move(n, h ? 0 : 1, q + some(0.1, 0.4), one(['hip', 'fist', 'hip']));
          q = ends;
        }
        q += some(0.1, 0.55);
      }
      for (const h of [0, 1] as const) p.hands[h].much.to(q, 0.4, 0);
      ready[n] = q + 0.15;
    }
    return Math.max(...ready);
  };

  // ---- one after another
  const greets = (at: number, ends: number[]): number => {
    const done = all(greet(ends));
    const [a, b] = c.shakes.slice(-2);
    const turn = (a.to + b.from) / 2 - 0.1;
    // Close on all three, or upright on one after the other: the winner for longest.
    const [from, to] = [Math.max(at + 2.6, clears), a.from - 0.35];
    c.shots.wide.push({ at: from, what: 1 });
    [1, 2, 3].forEach((what, k) => c.shots.tall.push({ at: from + (to - from) * [0, 0.46, 0.73][k], what }));
    c.shots.tall.push({ at: to, what: a.n === 1 ? 6 : 7 }, { at: turn, what: b.n === 1 ? 6 : 7 });
    show(b.to + 0.4, 4);
    return done;
  };
  let t = greets(LIFT, lift(LIFT, true));
  let was = '';
  for (let turn = 0; turn < 4; turn++) {
    const acts = shuffled(['photo', 'spray', 'loose'], roll);
    if (acts[0] === was) acts.reverse();
    // The bottles are what everybody waits for, and come early the first time.
    if (!turn && acts[2] === 'spray') [acts[1], acts[2]] = [acts[2], acts[1]];
    for (const act of acts) {
      was = act;
      if (act === 'photo') t = photo(t);
      else if (act === 'spray') t = spray(t);
      else t = loose(t);
      // Now and then the picture goes to those who are looking up.
      if (roll() < 0.7) {
        const side = roll() < 0.5 ? 9 : 10;
        show(t, side);
        c.roars.push(t + 0.1);
        t += some(0.2, 0.5);
        show(t + 2.4, 4);
      }
    }
    t = all(allDown(t + 0.2, 'cup') + 1.6);
    if (!turn) c.from = t;
    c.until = t;
    const at = t + 0.3;
    const ends = lift(at, false);
    if (roll() < 0.5) t = greets(at, ends);
    else {
      show(Math.max(at + 1.6, clears), 11, 4);
      for (const n of [1, 2]) parts[n].carried.to(ends[n] + 0.4, 0.7, 1);
      t = all(Math.max(...ends) + 1.4);
      show(t, 4);
    }
  }
  return c;
}

/** Where in all that a moment is. */
export const roundOf = (c: Ceremony, time: number): number => (time < c.until ? time : c.from + ((time - c.from) % (c.until - c.from)));
/** How much of a feast it is for the stands at that moment, 0 to 1: they talk and clap until something is done for them, are up for it within half a second, and take their time to sit down. */
export function stirOf(c: Ceremony, time: number): number {
  const u = roundOf(c, time);
  let most = 0;
  for (const s of c.stirs) if (u > s.from - 0.1 && u < s.to + 2) most = Math.max(most, s.much * smooth(s.from - 0.1, s.from + 0.4, u) * (1 - smooth(s.to, s.to + 2, u)));
  return 0.35 + 0.65 * most;
}
/** Which picture it is, and since when it has been. */
export const podiumShot = (c: Ceremony, time: number, tall: boolean): number => shotAt(c, time, tall).what;
export function shotAt(c: Ceremony, time: number, tall: boolean): { what: number; from: number; to: number } {
  const u = roundOf(c, time);
  const list = tall ? c.shots.tall : c.shots.wide;
  let k = 0;
  while (k + 1 < list.length && list[k + 1].at <= u) k++;
  let from = k;
  while (from > 0 && list[from - 1].what === list[k].what) from--;
  let to = k + 1;
  while (to < list.length && list[to].what === list[k].what) to++;
  return { what: list[k].what, from: list[from].at, to: list[to]?.at ?? c.until };
}

/** Somebody on his step: where he stands and what he does, with his cup and his bottle, whose foot is at `at` and whose neck points along `way`. In the podium's axes. */
export interface Winner {
  pose: Pose;
  up: number;
  cup: { at: P3; tilt: number; turn: number };
  bottle: { at: P3; way: P3; open: number };
}
/** What the winner, the second and the third do, `time` seconds in, and nothing else goes into it. */
export function celebrates(c0: Ceremony, n: number, time: number): Winner {
  const u = roundOf(c0, time);
  const s = STEPS[n];
  const c = CUPS[n];
  const p = c0.parts[n];
  /** The side of the step that is not the winner's. */
  const out = n === 1 ? -1 : 1;
  const [up, bent, carried, stood, takes, sip] = [p.up, p.bent, p.carried, p.stood, p.takes, p.sip].map(r => r.at(u));
  const reach = [0, 0];
  let now: Shake | null = null;
  for (const k of c0.shakes) {
    reach[k.n - 1] += during(k.from - 0.95, k.to, 0.95, u);
    if (u > k.from - 0.95 && u < k.to + 0.95 && (!now || u > (now.to + k.from) / 2 - 0.1)) now = k;
  }
  const [one, two] = reach;
  const meets = n ? reach[n - 1] : one + two;
  /** On his way between his place and the winner, or the winner between the two of them. */
  const goes = 4 * meets * (1 - meets);
  const high = airborne(p.leaps, u);
  /** What the three have round one another. */
  let round = 0;
  for (const [a, b] of c0.photos) round += during(a - 0.35, b, 0.45, u);
  // ---- where he stands, and which way he faces: towards whoever has his hand, and later towards whoever gets it. Nobody's weight is ever quite at rest.
  const shifts = 0.028 * Math.sin(time * 0.71 + n * 2.3) + 0.014 * Math.sin(time * 1.63 + n);
  const x = (n ? s.x - out * 0.62 * meets : 0.56 * (two - one)) + p.x.at(u) + shifts * (1 - bent) * (1 - meets) + 0.035 * round * Math.sin(time * 1.9);
  const z = 0.06 * meets + p.z.at(u);
  const a = Math.PI / 2 - up * (n ? 0.12 * Math.sin(time * 0.6 + n) : 0.18 * Math.sin((time - LIFT) * 0.8)) + (n ? out * 0.95 * meets : 0.95 * (one - two)) + p.turn.at(u);
  // ---- down to set one thing on the step and pick up the other
  /** What is in his hands: the bottle, or his cup if anything. */
  const has = p.has.some(([from, to]) => u >= from && u < to);
  const hip = 0.932 - 0.34 * bent + p.hip.at(u) + Math.sin(time * 1.5 + n * 2.1) * 0.006;
  const lean = 0.02 - (n ? 0 : 0.07 * up) + 0.62 * bent + (n ? 0.05 : 0.2) * meets + p.lean.at(u) + 0.05 * round;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const h0 = s.h + high;
  const put = (left: number, y: number, ahead: number): P3 => [x + cos * ahead + sin * left, h0 + y, z + sin * ahead - cos * left];
  // ---- the cup, in his own axes: to the left, up and ahead; first before his chest or over his head
  let at: P3;
  let tilt = 0;
  const single = p.single.at(u);
  // The big one goes up and down on his left, so that his face is never behind it.
  if (n) {
    // It leaves the chest forwards, so that it does not brush past the face, and goes up in the outer hand with its foot swung in from the arm.
    tilt = -out * (0.41 * up + 0.45 * Math.sin(Math.PI * up) + 0.05 * up * Math.sin(time * 2.7 + n));
    const ear: P3 = [out * (c.ear + 0.3 * up + 0.18 * Math.sin(Math.PI * up)), 1.24 + up * (0.68 + 0.03 * Math.sin(time * 2.1 + n)), 0.36 - up * 0.2 + 0.1 * Math.sin(Math.PI * up)];
    const [tc, ts] = [Math.cos(tilt), Math.sin(tilt)];
    at = [ear[0] - out * c.ear * tc + c.up * ts, ear[1] - out * c.ear * ts - c.up * tc, ear[2]];
  } else {
    const swing = p.swing.at(u);
    at = [0.6 * Math.max(0, Math.sin(Math.PI * up)) ** 0.6 + swing + 0.2 * single, 0.88 + (1 - (1 - up) ** 1.25) * (1.05 + Math.sin(time * 3.4) * 0.03 + Math.sin(time * 1.3) * 0.02) - Math.abs(swing) * 0.2 + 0.02 * single, 0.42 - up * 0.26];
    tilt = -swing * 1.1;
    at = mix(at, [0.365, 1.13, 0.26], p.kiss.at(u));
  }
  // The other two then have theirs by the ear on their left, for as long as somebody has the right hand or it is going down on the step.
  // The second man has it by his hip, or the winner would shake his hand inside the bowl.
  at = mix(at, [n === 1 ? 0.35 : 0.15, 0.8 + 0.01 * Math.sin(time * 2), n === 1 ? 0.05 : 0.33], carried);
  // Out and round, clear of the arm that has it and of his face.
  at[2] += (n === 1 ? 0.27 : 0.2) * Math.sin(Math.PI * carried);
  if (n === 1) at[1] -= 0.1 * Math.sin(Math.PI * carried);
  at[0] += out * 0.16 * Math.sin(Math.PI * carried);
  tilt = tilt * (1 - carried) - 0.06 * carried;
  const DOWN: P3 = [0.32, 0.03, 0.46];
  at = mix(at, DOWN, stood);
  // Down past his chest, and not through it.
  at[2] += 0.16 * Math.sin(Math.PI * stood) * Number(!n);
  at[0] += 0.3 * Math.sin(Math.PI * stood) * Number(!n);
  /** It stands there, and he may be anywhere. */
  const alone = has || stood === 1;
  tilt *= 1 - stood;
  const cup = { at: put(...at), tilt, turn: Math.PI / 2 - a };
  if (alone) cup.at = [s.x + DOWN[0], s.h + DOWN[1], DOWN[2]];
  if (alone) cup.turn = 0;
  const ears = ([1, -1] as const).map((q): P3 => {
    const [tc, ts] = [Math.cos(tilt), Math.sin(tilt)];
    return put(at[0] + q * c.ear * tc - c.up * ts, at[1] + q * c.ear * ts + c.up * tc, at[2]);
  });
  // ---- the bottle, on the step at his right foot until he has it by the neck
  const opens = p.opens.at(u);
  // From out before him to upside down at his lips, by way of straight up.
  const steep = (1 - sip) * (p.pitch.at(u) + 0.04 * Math.sin(time * 2.3 + n)) + sip * (Math.PI + 0.36);
  const way: P3 = [cos * Math.cos(steep) * takes, Math.sin(steep) * takes + 1 - takes, sin * Math.cos(steep) * takes];
  const long = Math.hypot(...way);
  for (let q = 0; q < 3; q++) way[q] /= long;
  const NECK: P3 = [-0.3, 0.03 + BOTTLE.neck, 0.46];
  const lips: P3 = [-0.01, 1.625, 0.245];
  const neck = put(...mix(NECK, mix([-0.06, 1.2 + 0.05 * Math.sin(time * 34) * p.shakes.at(u), 0.4], lips, sip), takes));
  const held = has ? neck : ([s.x + NECK[0], s.h + NECK[1], NECK[2]] as P3);
  const bottle = { at: held.map((v, q) => v - way[q] * BOTTLE.neck) as P3, way: has ? way : ([0, 1, 0] as P3), open: opens };
  // ---- the hands
  let left: P3 | null;
  let right: P3 | null;
  let grip: [number, number];
  const own = p.hands.map((f, k) => ({ much: f.much.at(u), at: put((k ? -1 : 1) * f.out.at(u), f.up.at(u), f.ahead.at(u)), grip: clamp(f.grip.at(u), 0, 1) }));
  if (has) {
    // One round the neck with the thumb over it, and the other under its foot once it is up.
    right = neck;
    left = takes > 0.6 ? (bottle.at.map((v, q) => v + way[q] * 0.05) as P3) : bent > 0.4 ? put(0.3, 0.55, 0.32) : null;
    grip = [0.55, 0.9];
  } else if (n && !carried && !stood) {
    // Held by both its ears in front of the chest; up it goes in the outer hand, and the other one has the time for something else.
    const [mine, his] = out > 0 ? ears : [ears[1], ears[0]];
    const other = own[out > 0 ? 1 : 0];
    const rests = mix(his, put(-out * 0.24, 0.82, 0.05), smooth(0, 0.35, up));
    const does = mix(rests, other.at, other.much);
    const loose = up < 0.2 ? 0.8 : 0.75 + (other.grip - 0.75) * other.much;
    [left, right] = out > 0 ? [mine, does] : [does, mine];
    grip = out > 0 ? [0.85, loose] : [loose, 0.85];
  } else if (!n && !carried && !stood) {
    [left, right] = [put(...mix([at[0] + 0.185, at[1] + 0.03, at[2]], [at[0] + 0.05, at[1] + 0.13, at[2] + 0.01], single)), put(at[0] - 0.185, at[1] + 0.03, at[2])];
    right = mix(right, own[1].at, own[1].much);
    grip = [0.62 + 0.3 * single, 0.62 + (own[1].grip - 0.62) * own[1].much];
  } else if (alone) {
    // Nothing in his hands, or on his way down for it with both of them.
    left = own[0].much > 0.5 ? own[0].at : bent > 0.5 ? put(0.3, 0.6, 0.34) : null;
    right = own[1].much > 0.5 ? own[1].at : bent > 0.05 ? put(...mix([-0.2, 0.85, 0.2], NECK, bent)) : null;
    grip = [own[0].much > 0.5 ? own[0].grip : 0.6, own[1].much > 0.5 ? own[1].grip : 0.75];
  } else {
    left = ears[0];
    right = !n || (carried ? carried < 0.35 : true) ? ears[1] : own[1].much > 0.5 ? own[1].at : null;
    grip = [0.85, own[1].much > 0.5 && carried >= 0.35 ? own[1].grip : 0.75];
  }
  if (round > 0.5) {
    // Behind the neck of whoever is beside him, and on his far shoulder.
    const top = STEPS[0].h + SHOULDER + 0.05;
    if (!n) [left, right, grip] = [[0.6, top - 0.24 + airborne(c0.parts[2].leaps, u) - (STEPS[0].h - STEPS[2].h), -0.16], [-0.6, top - 0.24 + airborne(c0.parts[1].leaps, u) - (STEPS[0].h - STEPS[1].h), -0.16], [0.3, 0.3]];
    else {
      const on: P3 = [out * -0.13, top + airborne(c0.parts[0].leaps, u) - 0.03, -0.12];
      if (n === 1) [left, grip] = [on, [0.3, grip[1]]];
      else [right, grip] = [on, [grip[0], 0.3]];
    }
  }
  // His hand in another's: where they meet is the same for both, whoever's arm it is.
  if (now && meets > 0.02 && (!n || now.n === n) && u > now.from - 0.45 && u < now.to + 0.1) {
    const third = now.n === 2;
    const shake = 0.045 * Math.sin((u - now.from) * 15) * during(now.from, now.to - 0.35, 0.2, u);
    right = [third ? 0.94 : -0.94, (third ? 2.17 : 2.27) + shake, third ? 0.2 : 0.16];
    grip = [grip[0], 0.72];
    // And his other hand on the third man's arm; on the second's it would be in front of what is to be seen.
    if (!n) {
      left = third ? [1.27, 2.36, -0.17] : null;
      grip = [0.3, 0.72];
    }
  }
  // ---- what he sees, and what he makes of it
  const other = STEPS[n ? 0 : now?.n ?? 1];
  const beat = (time * 0.31 + n * 0.37) % 1;
  const greeted = meets > 0.3 || (n > 0 && one + two > 0.3);
  const war = Math.abs(p.turn.at(u)) > 0.3 && opens > 0.3;
  let look: P3 = bent > 0.35 ? put(0, 0, 0.5)
    : greeted ? [other.x * (n ? 1 : 0.68) + (n ? 0.5 * (two - one) : 0), other.h + 1.68, 0.1]
      : round > 0.4 ? [beat > 0.75 ? -out * 0.5 : Math.sin(time * 0.35 + n) * 1.5, 2.6, beat > 0.75 ? 1 : 7]
        : war ? (n ? [0, STEPS[0].h + 1.6, 0] : put(0, 1.7, 3))
          : n === 0 ? (up > 0.5 ? [Math.sin((time - LIFT) * 0.8) * 3.2, s.h + 2.4, 6] : alone ? [Math.sin(time * 0.47) * 3, 1.6, 6] : [0, s.h + 1.2, 0.7])
            : up < 0.4 && !alone && time > LIFT ? [s.x, s.h + 1, 0.6] : time < LIFT + 1.4 || beat > 0.72 ? [0, 2.9, 0.4] : [s.x - out * (beat > 0.4 ? 3 : -2.5), s.h + 1.5, 7];
  const minded = p.minds.at(u);
  if (minded > 0 && bent < 0.35 && !greeted) look = mix(look, [p.sees[0].at(u), p.sees[1].at(u), p.sees[2].at(u)], minded);
  const mood = { smile: clamp(p.smile.at(u), 0, 1), open: clamp(p.open.at(u) * (0.85 + 0.15 * Math.sin(time * 4.1 + n)), 0, 1) };
  return {
    up, cup, bottle,
    pose: { x, y: h0 + 0.02, z, a, hip, lean, step: 0, run: Math.max(0.09 * Math.min(1, goes * 1.5), 0.16 * p.run.at(u)), left, right, grip, look, mood }
  };
}

// ---- those at the foot of it --------------------------------------------------------
type Does = 'claps' | 'high' | 'fist' | 'arms' | 'jump' | 'film' | 'folds' | 'shout' | 'hug';
interface Turn { from: number; to: number; what: Does; with?: number }
export interface Fan {
  turns: Turn[];
  leaps: Leap[];
  hip: Line; lean: Line; turn: Line; near: Line;
  hands: [Free, Free];
  open: Line; smile: Line;
  seed: number;
}
/** What suits whom: some never stop, some stand with folded arms until it cannot be borne, and one is there to film it. */
const TEMPERS: readonly (readonly Does[])[] = [
  ['jump', 'arms', 'fist', 'claps', 'jump'], ['claps', 'high', 'jump', 'shout'], ['fist', 'claps', 'shout', 'fist'],
  ['folds', 'claps', 'folds', 'arms'], ['film', 'claps', 'film', 'film'], ['high', 'jump', 'claps', 'arms'], ['shout', 'fist', 'jump', 'claps']
];
/** A programme for each of so many, two and two of whom know one another. */
export function createFans(c: Ceremony, count: number, seed: number): Fan[] {
  const roll = dice(seed + 77);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const long = c.until + 6;
  const tempers = shuffled([...Array(count).keys()], roll);
  const fans = Array.from({ length: count }, (_, n): Fan => ({
    turns: [], leaps: [], hip: createLine(0, 15, 0.7), lean: createLine(0.03, 7, 0.9), turn: createLine(0, 6, 1), near: createLine(0, 4.2, 1),
    hands: [0, 1].map((): Free => ({ much: createRamp(), ahead: createLine(0.3, 11, 0.75), up: createLine(1.1, 12, 0.66), out: createLine(0.2, 11, 0.72), grip: createLine(0.6, 14, 1) })) as [Free, Free],
    open: createLine(0, 8, 0.85), smile: createLine(0.4, 6, 1), seed: seed + n * 13.7
  }));
  // Who falls round whose neck, and when: after a cup has gone up.
  const hugs: { a: number; b: number; at: number; to: number }[] = [];
  c.lifts.forEach((at, k) => {
    for (const side of [0, 1]) {
      const a = side + 4 * ((k + Math.floor(roll() * 2)) % Math.max(1, Math.floor(count / 4)));
      if (a + 2 < count && roll() < 0.8) {
        const from = at + some(1.4, 2.6);
        hugs.push({ a, b: a + 2, at: from, to: from + some(1.8, 2.8) });
      }
    }
  });
  fans.forEach((f, n) => {
    const temper = TEMPERS[tempers[n] % TEMPERS.length];
    const reach = (h: 0 | 1, at: number, ahead: number, up: number, out: number, grip?: number, quick?: number, firm?: number): void => {
      const q = f.hands[h];
      q.ahead.to(at, ahead, quick, firm);
      q.up.to(at, up, quick, firm);
      q.out.to(at, out, quick, firm);
      if (grip !== undefined) q.grip.to(at, grip);
    };
    const hands = (at: number, much: 0 | 1, which: readonly (0 | 1)[] = [0, 1]): void => which.forEach(h => f.hands[h].much.to(at, 0.25, much));
    const hop = (at: number, high: number): number => {
      const by = airtime(high);
      f.hip.to(at - 0.22, -0.08, 14, 0.9);
      f.hip.to(at - 0.03, 0.01, 24, 0.9);
      f.leaps.push({ at, long: by, high, rise: 0 });
      f.hip.to(at + by, -0.075, 24, 0.9);
      f.hip.to(at + by + 0.12, 0, 11, 0.65);
      return at + by;
    };
    const act = (what: Does, t: number, until: number): number => {
      f.smile.to(t, what === 'folds' ? 0.45 : some(0.7, 1));
      if (what === 'jump' || what === 'arms') {
        hands(t, 1);
        const jumps = what === 'jump';
        const shut = roll() < 0.6 ? 1 : 0.15;
        for (const h of [0, 1] as const) reach(h, t, 0.24, 1.2, 0.24, shut, 12, 0.9);
        f.open.to(t + 0.2, 0.75);
        let q = t + 0.32;
        while (q < until - 0.5) {
          for (const h of [0, 1] as const) reach(h, q - 0.05 + h * some(0, 0.08), 0.1 + some(0, 0.08), 1.84 + some(-0.08, 0.1), 0.27 + some(-0.03, 0.12), undefined, 16, 0.6);
          if (jumps || roll() < 0.25) {
            const lands = hop(q, some(0.06, 0.17));
            for (const h of [0, 1] as const) reach(h, lands, 0.18, some(1.5, 1.72), 0.26, undefined, 11, 0.8);
            q = lands + some(0.25, 0.42);
          } else {
            q += some(0.5, 1);
            for (const h of [0, 1] as const) reach(h, q - 0.3, 0.2, some(1.62, 1.8), 0.3, undefined, 9, 0.8);
          }
        }
        f.open.to(until - 0.4, 0.1);
        hands(until - 0.25, 0);
      } else if (what === 'fist' || what === 'shout') {
        const h = roll() < 0.75 ? 1 : 0;
        hands(t, 1, [h]);
        if (what === 'shout') {
          // Through both hands, to somebody up there.
          hands(t, 1);
          for (const k of [0, 1] as const) reach(k, t, 0.17, 1.57, 0.075, 0.45, 10, 0.95);
          f.lean.to(t + 0.25, 0.12);
          for (let q = t + 0.4; q < until - 0.5; q += some(0.5, 0.8)) {
            f.open.to(q, 1);
            f.hip.to(q, 0.02, 14);
            f.open.to(q + 0.33, 0.2);
            f.hip.to(q + 0.33, 0, 12);
          }
          f.lean.to(until - 0.4, 0.03);
          hands(until - 0.25, 0);
        } else {
          reach(h, t, 0.28, 1.3, 0.22, 1, 11, 0.9);
          let q = t + 0.3;
          while (q < until - 0.55) {
            reach(h, q, 0.16, 1.86 + some(-0.1, 0.1), 0.26, undefined, 17, 0.58);
            f.open.to(q, 0.7);
            q += some(0.24, 0.34);
            reach(h, q, 0.27, some(1.35, 1.6), 0.24, undefined, 13, 0.85);
            f.open.to(q, 0.25);
            q += some(0.18, 0.3) + (roll() < 0.25 ? some(0.3, 0.8) : 0);
          }
          hands(until - 0.25, 0, [h]);
        }
        f.open.to(until - 0.4, 0);
      } else if (what === 'film') {
        hands(t, 1);
        reach(1, t, 0.23, 1.6, 0.055, 0.85, 8, 1);
        reach(0, t, 0.27, 1.55, 0.03, 0.6, 8, 1);
        f.open.to(t, 0);
        hands(until - 0.25, 0);
      }
      f.turns.push({ from: t, to: until, what });
      return until;
    };
    const lifts = c.roars.map(at => at + some(-0.1, 0.75));
    let deck: Does[] = [];
    let was: Does | '' = '';
    let t = some(0, 0.5);
    f.turns.push({ from: 0, to: t, what: temper[0] === 'folds' ? 'folds' : 'claps' });
    while (t < long) {
      const hug = hugs.find(h => (h.a === n || h.b === n) && h.at > t - 1e-6);
      const cup = lifts.find(at => at > t - 1e-6);
      const next = Math.min(hug?.at ?? 1e9, cup ?? 1e9);
      if (hug && hug.at - t < 0.05) {
        const mate = hug.a === n ? hug.b : hug.a;
        f.turns.push({ from: hug.at, to: hug.to, what: 'hug', with: mate });
        f.near.to(hug.at, 1);
        f.near.to(hug.to - 0.45, 0);
        f.smile.to(hug.at, 1);
        f.open.to(hug.at + 0.3, 0.5);
        f.open.to(hug.to - 0.3, 0.1);
        // Up and down together.
        for (let q = hug.at + 0.75; q < hug.to - 0.7; q += 0.46) hop(q, 0.045);
        t = hug.to;
        continue;
      }
      if (cup !== undefined && cup - t < 0.05) {
        // Even whoever is filming it has an arm up for the cup, and only the camera stays where it is.
        t = temper[0] === 'film' ? act('film', cup, Math.min(cup + 3.5, (hug?.at ?? 1e9))) : act(roll() < 0.55 ? 'arms' : roll() < 0.6 ? 'jump' : 'fist', cup, Math.min(cup + some(1.6, 3.4), hug?.at ?? 1e9));
        continue;
      }
      if (!deck.length) deck = shuffled(temper, roll);
      const k = Math.max(0, deck.findIndex(d => d !== was));
      [was] = deck.splice(k, 1);
      const until = Math.min(next, t + (was === 'jump' ? some(1.4, 2.6) : was === 'folds' || was === 'film' ? some(3, 6) : some(1.8, 4.2)));
      if (until - t < 1.2) {
        f.turns.push({ from: t, to: until, what: 'claps' });
        t = until;
      } else t = act(was, t, until);
    }
  });
  return fans;
}
/** Where somebody down there has his place, and which way he faces. */
export interface Stood { x: number; y: number; z: number; a: number }
/** What the `n`th of them does; `films` while he has a camera at his eye. */
export function cheers(c: Ceremony, fans: readonly Fan[], places: readonly Stood[], n: number, time: number): Pose & { films: boolean } {
  const u = roundOf(c, time);
  const f = fans[n];
  const own = places[n];
  let k = 0;
  while (k + 1 < f.turns.length && f.turns[k + 1].from <= u) k++;
  const turn = f.turns[k];
  const near = clamp(f.near.at(u), 0, 1);
  let [x, z, a] = [own.x, own.z, own.a];
  const idle = lot(f.seed, 3) * 6;
  // From one foot to the other.
  x += 0.03 * Math.sin(time * (0.6 + 0.5 * lot(f.seed, 4)) + idle);
  if (near > 0) {
    const last = f.turns.slice(0, k + 1).reverse().find(q => q.what === 'hug');
    const mate = last?.with !== undefined ? places[last.with] : own;
    const [dx, dz] = [mate.x - own.x, mate.z - own.z];
    const far = Math.hypot(dx, dz) || 1;
    const go = near * (far - 0.3) * 0.5;
    [x, z] = [x + (dx / far) * go, z + (dz / far) * go];
    const to = Math.atan2(dz, dx);
    a += Math.atan2(Math.sin(to - a), Math.cos(to - a)) * near;
  }
  const y = own.y + airborne(f.leaps, u);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const put = (ahead: number, up: number, left: number): P3 => [x + cos * ahead + sin * left, y + up, z + sin * ahead - cos * left];
  const pose: Pose & { films: boolean } = {
    x, y, z, a, hip: 0.93 + f.hip.at(u) + 0.005 * Math.sin(time * 1.5 + idle), lean: f.lean.at(u), step: 0, run: 0.1 * 4 * near * (1 - near), left: null, right: null, grip: 0.5,
    look: turn.what === 'hug' && near > 0.5 ? put(1, 1.5, 0.3) : [Math.sin(time * 0.23 + idle) * 1.2, 2.75, 0.2], mood: { smile: clamp(f.smile.at(u), 0, 1), open: clamp(f.open.at(u), 0, 1) }, films: turn.what === 'film' && u - turn.from > 0.5 && turn.to - u > 0.3
  };
  const wet = c.showers.some(([from, to]) => u > from + 0.25 + 0.5 * lot(f.seed, 9) && u < to) && lot(f.seed, 8) < 0.45;
  const [l, r] = f.hands.map((h, q) => (h.much.at(u) > 0.5 ? put(h.ahead.at(u), h.up.at(u), (q ? -1 : 1) * h.out.at(u)) : null));
  if (wet && turn.what !== 'hug') {
    // It comes down on them, and half of them try to keep it off, laughing.
    pose.left = put(0.3, 1.62, 0.1);
    pose.right = put(0.26, 1.74, -0.12);
    pose.lean = 0.16;
    pose.look = put(1, 0.9, 0.5);
    pose.mood = { smile: 1, open: 0.5 };
    pose.films = false;
    pose.grip = 0.2;
  } else if (turn.what === 'hug') {
    if (near > 0.45) [pose.left, pose.right] = [put(0.38, 1.36, 0.1), put(0.36, 1.14, -0.13)];
    pose.grip = 0.25;
  } else if (l || r) {
    [pose.left, pose.right] = [l, r];
    pose.grip = [clamp(f.hands[0].grip.at(u), 0, 1), clamp(f.hands[1].grip.at(u), 0, 1)];
  } else if (turn.what === 'folds') pose.fold = true;
  else if (turn.what === 'claps' || turn.what === 'high') {
    // Palms a finger apart when together, each at his own pace, over the head or before the chest.
    const gap = claps(time, f.seed, 0.15);
    const up = turn.what === 'high' ? 1.72 + 0.1 * lot(f.seed, 5) : 1.18 + 0.1 * lot(f.seed, 6);
    pose.left = put(0.33, up + CUPPED, gap);
    pose.right = put(0.33, up, -gap);
    pose.grip = 0.12;
  }
  return pose;
}
