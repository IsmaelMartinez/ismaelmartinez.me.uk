/**
 * What the three on the podium do: a programme drawn from the race's own seed and from what happened in that race, and then a plain function of
 * it and of the time. DOM-free. In the podium's own metres: x to the right of whoever is looking, z towards them. Those at the foot of it are in `fans.ts`.
 *
 * It is short on purpose: up the stairs, the cups handed up, the cups in the air, the bottles, and by twenty seconds a rest that goes round unseen for as
 * long as anybody stays. Whoever is the player has his helmet on through all of it, its visor down: nobody is ever shown a face for him.
 */
import type { P3, Pose } from './gl/figure';
import { createLine, dice, shuffled, type Line } from './keys';
import { clamp } from '../engine/math';

/** Winner, second, third: where each step is, how high and how wide. */
export const STEPS = [{ x: 0, h: 1.42, w: 1.9 }, { x: -1.95, h: 1.16, w: 2 }, { x: 1.95, h: 1, w: 2 }] as const;
export const DEEP = 1.5;
/** The stairs: the winner's comes up from behind, the other two's from either side. How many risers and how deep each tread is. */
export const STAIRS = [{ risers: 6, tread: 0.27 }, { risers: 5, tread: 0.27 }, { risers: 4, tread: 0.27 }] as const;
/** How high each of the cups is, where its ears are from the middle, and how far up: the winner's and the two smaller ones. */
export const CUPS = [{ tall: 0.56, ear: 0.263, up: 0.385 }, { tall: 0.36, ear: 0.17, up: 0.25 }, { tall: 0.36, ear: 0.17, up: 0.25 }] as const;
/** The bottle: how long it is, and where the hand is that has its neck. */
export const BOTTLE = { long: 0.43, neck: 0.31, wide: 0.052 } as const;
/** How a drop flies: as fast as this out of an open bottle, most of it lost to the air within metres, and down. The shader in `gl/shower.ts` reads the same. */
export const FLIGHT = { speed: 6.4, drag: 1.7, falls: 3.4 } as const;
/** How far a drop has got after `age` seconds along each way it was thrown, before it falls. */
export const slowed = (age: number): number => (1 - Math.exp(-FLIGHT.drag * age)) / FLIGHT.drag;

/** What there is to tell of the race it was. Steps are 0 to 2, and -1 for somebody who is not up there. */
export interface Story {
  mine: number;
  /** The named rival, how far apart the two were at the flag in seconds, and whether their duel was settled there: 1 for the player, -1 against them. */
  rival: number;
  gap: number;
  duel: number;
  /** The first win there ever was, and how many places were made up since the start. */
  first: boolean;
  gained: number;
  wet: boolean;
  title: boolean;
  /** How tall each of them is, one being the figure as modelled. */
  tall: readonly [number, number, number];
}
export const PLAIN: Story = { mine: -1, rival: -1, gap: 9, duel: 0, first: false, gained: 0, wet: false, title: false, tall: [1, 1, 1] };

/** What somebody makes of his place: beside himself, glad, quietly proud, worn out, or wishing he were elsewhere; and whoever has beaten the player and lets it be seen. */
export type Temper = 'wild' | 'glad' | 'proud' | 'spent' | 'sulk' | 'crows';
/** How much of any smile and any shout it leaves, how much of a smile there is without a reason, and how soon he moves from one thing to the next. */
const TEMPERS: Record<Temper, { smile: number; open: number; least: number; rest: number }> = {
  wild: { smile: 1.15, open: 1.25, least: 0.55, rest: 0.4 }, glad: { smile: 1, open: 1, least: 0.4, rest: 0.6 }, proud: { smile: 0.72, open: 0.5, least: 0.22, rest: 0.9 },
  spent: { smile: 0.75, open: 0.7, least: 0.15, rest: 1.2 }, sulk: { smile: 0.3, open: 0.2, least: 0, rest: 1.4 }, crows: { smile: 1.1, open: 1.2, least: 0.6, rest: 0.4 }
};
export const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** 1 from `a` until `b`, and `by` seconds from one to the other. */
export const during = (a: number, b: number, by: number, v: number): number => smooth(a, a + by, v) * (1 - smooth(b, b + by, v));
const mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Something that goes from one value to another in so many seconds and is then there. */
export interface Ramp {
  to(at: number, long: number, to: number): void;
  at(t: number): number;
}
export function createRamp(first = 0): Ramp {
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
export interface Leap { at: number; long: number; high: number; rise: number }
export const airborne = (list: readonly Leap[], t: number): number => {
  let y = 0;
  for (const l of list) {
    if (t <= l.at) break;
    const q = Math.min(1, (t - l.at) / l.long);
    y += l.rise * q + 4 * q * (1 - q) * (l.high - l.rise / 2);
  }
  return y;
};
export const airtime = (high: number): number => 2 * Math.sqrt((2 * high) / 9.81);
/** A hand with nothing in it: how much it goes by this, where it is (ahead, up from the step, and out to its own side), and how shut it is. */
export interface Free { much: Ramp; ahead: Line; up: Line; out: Line; grip: Line }
interface Part {
  temper: Temper;
  /** On the stairs until then. */
  arrives: number;
  /** From whoever hands it up into his own hands. */
  given: Ramp; gives: number;
  /** How far his cup is over his head, and how far it stands on the step; how far he is bent down. */
  up: Ramp; stood: Ramp; bent: Ramp;
  /** The winner's alone: held up by its stem in one hand, and swung to his left. */
  single: Ramp; swing: Line;
  /** From when to when he has the bottle in his hands. */
  has: [number, number][]; takes: Ramp; shakes: Ramp; opens: Ramp; pitch: Line;
  /** Whom he sprays, one after another, and how much of his aim is at them. */
  aims: { at: number; who: number }[]; aimed: Ramp;
  x: Ramp; z: Ramp; turn: Ramp; leaps: Leap[]; hip: Line; lean: Line; run: Ramp;
  hands: [Free, Free];
  /** What he looks at, and how far that goes before anything else he would. */
  sees: [Line, Line, Line]; minds: Ramp;
  cock: Line;
  smile: Line; open: Line; laughs: Ramp; strain: Line;
}
/**
 * Which picture it is from `at` on. `wide` is the way in; `climb` the winner on the stairs, `given` the cups on their way up. `close` is all three, `one`, `two`
 * and `three` each by himself on an upright screen, `over` from behind the winner with the people and the stand before him, `stand` from up in it, `whole` the
 * three and what is round them, `crew` the faces of those below, `bottles` the bottles, `hit` whoever gets most of it, and `rest` how it ends.
 */
export type View = 'wide' | 'climb' | 'given' | 'close' | 'one' | 'two' | 'three' | 'over' | 'stand' | 'whole' | 'crew' | 'bottles' | 'hit' | 'rest';
interface Shot { at: number; what: View }
/** Something to be heard, and how far to one side. */
export interface Cue { at: number; what: 'cork' | 'fizz' | 'set' | 'step' | 'land' | 'pop'; x: number }
export interface Ceremony {
  story: Story;
  parts: [Part, Part, Part];
  /** Who has an eye for whom, from when to when. */
  talks: { a: number; b: number; from: number; to: number }[];
  /** From when on those below come up to the steps. */
  press: number;
  /** When cups go up, what those below are beside themselves for, when the two spray the winner, when paper is thrown up, and what is heard. */
  lifts: number[]; roars: number[]; wars: [number, number][]; bursts: [number, number]; cues: Cue[];
  /** What gets the stands on their feet: from when to when, and how much of it there is. `stirOf` reads them. */
  stirs: { from: number; to: number; much: number }[];
  shots: { wide: Shot[]; tall: Shot[] };
  /** From `from` on it goes round, until `until`: they talk, and wave now and then. */
  from: number; until: number;
  /** What was drawn, in order. */
  told: string[];
}

/** How high it is underfoot, on the stairs and on the steps: nought on the road. */
export function underfoot(x: number, z: number): number {
  const stair = (n: 0 | 1 | 2, off: number): number => {
    const { risers, tread } = STAIRS[n];
    const q = risers - off / tread;
    if (q <= 0) return 0;
    // From one tread to the next over the whole of the step: saved for the end of it, the body hops.
    const k = Math.min(risers, Math.floor(q) + smooth(0, 1, q - Math.floor(q)));
    return (k / risers) * STEPS[n].h;
  };
  if (z < -DEEP / 2) return stair(0, -DEEP / 2 - z);
  if (x < -STEPS[0].w / 2) return x > -2.95 ? STEPS[1].h : stair(1, -2.95 - x);
  if (x > STEPS[0].w / 2) return x < 2.95 ? STEPS[2].h : stair(2, x - 2.95);
  return STEPS[0].h;
}

/** Where a hand is when it has nothing to do. */
const FREE = { ahead: 0.05, up: 0.82, out: 0.24 };
/** Few of them, and each seen through. `tap` is what a man with his helmet on has instead of a face: his knuckles on it. */
type Move = 'fist' | 'wave' | 'finger' | 'point' | 'heart' | 'hip' | 'tap';
/** Where whoever hands the cups up stands, and how far in front of the step they are taken. */
const GIVEN = 0.98;
/** Held up to him, so that he stoops for it and does not squat: how high over his step, how much of a crouch is left, and how long before he has it his hands set off. */
const HIGH = 0.62;
const STOOPS = 0.85;
const REACHES = 0.8;
const TAKES = 0.25;
/** A cup is heavy and a body is not a lift: how long it takes to go down on the haunches and to come up with it. */
const PACE = { down: 1.45, rise: 1.52, arms: 1.3 } as const;
/** It is taken in to the chest and from there pressed, and comes down the same way, no faster: how far up the chest is, how long to there and how long the rest. */
const PRESS = { chest: 0.26, take: 0.6, up: 1.65, down: 2, slow: 2.55, rest: 0.7, last: 1 } as const;
const raise = (up: Ramp, at: number): void => {
  up.to(at, PRESS.take, PRESS.chest);
  up.to(at + PRESS.take - 0.05, PRESS.up, 1);
};
/** The winner's is the big one, and takes him longer to get down. */
const lower = (up: Ramp, at: number, big = false): void => {
  const long = big ? PRESS.slow : PRESS.down;
  up.to(at, long, PRESS.chest);
  up.to(at + long - 0.15, big ? PRESS.last : PRESS.rest, 0);
};
/** No hand is thrown so hard that it goes faster than this, metres a second. A short knock keeps its snap and a long way takes its time. */
const FASTEST = 2.6;
/** A figure asked to stand at 0.932 stands at what its legs give, `slack` lower, so a crouch takes that up at once or its first third is never seen. `deep` is what is seen, and any further down the figure puts a knee down, all at once. */
const SQUAT = { slack: 0.065, deep: 0.17 } as const;
/** The back comes after the hips, going down and coming up. */
const BACK_LAGS = 0.22;
/** Nearer its own shoulder than this a wrist folds the arm double and the elbow has no say where it goes: on its way past, a hand goes round in front. `at` is to the left, up and ahead of somebody of the usual height. */
const CLEAR = 0.32;
const roundShoulder = (at: P3, side: number, lean: number): P3 => [at[0], at[1], Math.max(at[2], 0.5 * lean + CLEAR * (1 - smooth(0.12, 0.55, Math.hypot(at[0] - side * 0.2, at[1] - 1.43))))];

/** What each of them makes of it, by his place and by what there is between him and the player. */
function tempersOf(story: Story, roll: () => number): [Temper, Temper, Temper] {
  const one = (...list: Temper[]): Temper => list[Math.floor(roll() * list.length)];
  const by = (n: number): Temper => {
    if (n === story.mine) return n === 0 ? (story.first || story.title || story.gained > 7 ? 'wild' : one('wild', 'wild', 'glad', 'spent')) : n === story.rival + 1 && story.duel < 0 ? 'spent' : one('glad', 'glad', 'proud', 'spent');
    if (n === story.rival) return story.mine < 0 ? 'glad' : n > story.mine ? (story.gap < 1 ? 'spent' : 'sulk') : 'crows';
    return n === 0 ? one('wild', 'glad', 'proud') : n === 1 ? one('proud', 'spent', 'sulk', 'glad') : one('wild', 'glad', 'glad', 'proud');
  };
  return [by(0), by(1), by(2)];
}

export function createCeremony(seed: number, story: Story = PLAIN): Ceremony {
  const roll = dice(seed);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const one = <T,>(list: readonly T[]): T => list[Math.floor(roll() * list.length)];
  const { mine, rival, title } = story;
  const tempers = tempersOf(story, roll);
  const free = (): Free => ({ much: createRamp(), ahead: createLine(0.05, 11, 0.72), up: createLine(0.82, 12, 0.64), out: createLine(0.24, 11, 0.7), grip: createLine(0.75, 14, 1) });
  const parts = [0, 1, 2].map((n): Part => ({
    temper: tempers[n], arrives: 0, given: createRamp(), gives: 0,
    up: createRamp(), stood: createRamp(), bent: createRamp(), single: createRamp(), swing: createLine(0, 5, 0.75),
    has: [], takes: createRamp(), shakes: createRamp(), opens: createRamp(), pitch: createLine(0.52, 7, 0.9), aims: [], aimed: createRamp(),
    // Up from behind, and up from either side, each of them facing the way he goes.
    x: createRamp([0, -3.2, 2.9][n]), z: createRamp(n ? 0 : -3), turn: createRamp([0, -Math.PI / 2, Math.PI / 2][n]),
    leaps: [], hip: createLine(0, 15, 0.7), lean: createLine(0, 8, 0.8), run: createRamp(),
    hands: [free(), free()], sees: [createLine(0, 9, 1), createLine(2, 9, 1), createLine(6, 9, 1)], minds: createRamp(), cock: createLine(0, 8, 1),
    smile: createLine(0.45, 6, 1), open: createLine(0, 9, 0.8), laughs: createRamp(), strain: createLine(0, 12, 1)
  })) as [Part, Part, Part];
  const c: Ceremony = {
    story, parts, talks: [], press: 0, lifts: [], roars: [], wars: [], bursts: [0, 0], cues: [], stirs: [],
    shots: { wide: [{ at: 0, what: 'wide' }], tall: [{ at: 0, what: 'wide' }] }, from: 0, until: 0, told: [...tempers]
  };
  /** What is in their hands: a cup, a bottle or nothing. */
  const have: ('cup' | 'bottle' | '')[] = ['', '', ''];
  const show = (at: number, wide: View, tall = wide): void => {
    for (const [list, what] of [[c.shots.wide, wide], [c.shots.tall, tall]] as const) {
      // Whatever would have come a moment before it, or after, gives way.
      while (list.length > 1 && list[list.length - 1].at > at - 1.2) list.pop();
      if (list[list.length - 1].what !== what) list.push({ at, what });
    }
  };
  const hears = (at: number, what: Cue['what'], x: number): void => void c.cues.push({ at, what, x });

  const stirs = (from: number, to: number, much: number): void => void c.stirs.push({ from, to, much });

  /** Down to the step for what stands there, and for putting down what is in his hands. Says when he is up again. */
  const swap = (n: number, t: number, to: 'cup' | 'bottle' | ''): number => {
    const p = parts[n];
    if (have[n] === to) return t;
    p.bent.to(t, 0.95, 1);
    p.bent.to(t + 1.1, 1.15, 0);
    const set = t + 1;
    if (have[n] === 'cup') {
      hears(t + 1, 'set', STEPS[n].x);
      p.stood.to(t + 0.1, 0.9, 1);
    }
    if (have[n] === 'bottle') {
      p.takes.to(t, 0.95, 0);
      p.has[p.has.length - 1][1] = t + 0.95;
    }
    if (to === 'cup') p.stood.to(set, 0.95, 0);
    if (to === 'bottle') {
      p.has.push([set, Infinity]);
      p.takes.to(set, 0.95, 1);
    }
    have[n] = to;
    return t + 2.25;
  };
  /** Off his feet, from a dip that is seen coming, and down into his knees. */
  const hop = (n: number, at: number, high: number, rise = 0, long = airtime(high)): number => {
    const p = parts[n];
    p.hip.to(at - 0.24, -0.085, 13, 0.9);
    p.lean.to(at - 0.24, 0.1);
    p.hip.to(at - 0.04, 0.012, 24, 0.9);
    p.lean.to(at - 0.04, -0.03);
    p.leaps.push({ at, long, high, rise });
    hears(at + long, 'land', STEPS[n].x);
    p.hip.to(at + long, -0.07 - high * 0.12, 24, 0.9);
    p.hip.to(at + long + 0.13, 0, 11, 0.62);
    p.lean.to(at + long, 0);
    return at + long;
  };
  const hand = (n: number, h: 0 | 1, at: number, go: { ahead?: number; up?: number; out?: number; grip?: number }, quick?: number, firm?: number): void => {
    const f = parts[n].hands[h];
    const far = Math.hypot(...(['ahead', 'up', 'out'] as const).map(k => (go[k] ?? f[k].last()) - f[k].last()));
    // A spring goes at its quickest by how far it has to go, how quick it is, and one part in e.
    const soft = Math.min(quick ?? 12, (FASTEST * Math.E) / Math.max(0.01, far));
    for (const k of ['ahead', 'up', 'out'] as const) if (go[k] !== undefined) f[k].to(at, go[k]!, soft, firm);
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
    p.hands[h].much.to(at, 0.55, 1);
    let t = at;
    if (what === 'fist') {
      const times = 1 + Math.floor(roll() * 3);
      hand(n, h, t, { ahead: 0.3, up: 1.22, out: 0.2, grip: 1 }, 10, 0.95);
      p.open.to(t + 0.3, 0.6 * size);
      t += some(0.3, 0.42);
      for (let k = 0; k < times; k++) {
        hand(n, h, t, { ahead: 0.14, up: 1.86 - 0.05 * k, out: 0.3 + some(-0.03, 0.05) }, 15, 0.75);
        p.hip.to(t + 0.02, 0.014, 16);
        t += some(0.26, 0.36);
        if (k < times - 1) hand(n, h, t, { ahead: 0.24, up: some(1.5, 1.64), out: 0.24 }, 14, 0.8);
        p.hip.to(t, 0, 12);
        t += some(0.2, 0.28);
      }
      t += some(0.1, 0.6);
    } else if (what === 'tap') {
      // Knuckles on the side of his own helmet, twice, the head laid over to meet them, and a nod to whoever is looking.
      hand(n, h, t, { ahead: 0.08, up: 1.7, out: 0.28, grip: 1 }, 9, 1);
      p.cock.to(t + 0.25, h ? 0.2 : -0.2);
      t += 0.6;
      for (let k = 0; k < 2; k++, t += 0.46) {
        hand(n, h, t, { out: 0.17 }, 20, 1);
        hand(n, h, t + 0.22, { out: 0.27 }, 20, 1);
      }
      p.cock.to(t, 0);
      minds(n, t, t + 0.35, STEPS[n].x, 0.6, 3);
      t += some(0.5, 0.8);
    } else if (what === 'wave') {
      const way = one([-1, 1]);
      const high = some(1.72, 1.82);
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
      // One finger up, and it stays there.
      hand(n, h, t, { ahead: some(0.08, 0.26), up: some(1.72, 1.86), out: some(0.26, 0.4) }, 11, 0.8);
      t += some(1.2, 1.7);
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
    // Let down, not dropped.
    hand(n, h, t, { ...FREE, grip: 0.75 }, 3.2, 1);
    return t + 0.65;
  };
  /** Everything there may be to do with a free hand, for somebody of his temper. */
  const suits = (n: number, list: readonly Move[]): readonly Move[] => ({ sulk: ['hip', 'wave'], spent: ['heart', 'wave', 'hip'], proud: ['wave', 'heart', 'finger', 'hip'] } as Partial<Record<Temper, Move[]>>)[tempers[n]] ?? list;
  /** One after another with that hand, with a rest between two, until `until`. */
  const busy = (n: number, h: 0 | 1, from: number, until: number, list: readonly Move[], rest = 0.6): void => {
    let deck: Move[] = [];
    let was: Move | '' = '';
    for (let t = from; t < until - 1.1;) {
      if (!deck.length) deck = shuffled(list, roll);
      const k = Math.max(0, deck.findIndex(m => m !== was));
      [was] = deck.splice(k, 1);
      t = move(n, h, t, was) + some(0.1, 1) * rest * (TEMPERS[tempers[n]].rest / 0.6);
    }
    parts[n].hands[h].much.to(until - 0.6, PACE.arms, 0);
  };
  const outer = (n: number): 0 | 1 => (n === 1 ? 1 : 0);
  const laughs = (n: number, from: number, to: number): void => {
    parts[n].laughs.to(from, 0.25, 1);
    parts[n].laughs.to(to, 0.4, 0);
    parts[n].smile.to(from, 1);
  };

  // ---- the beginning ------------------------------------------------------------
  const begins = (): number => {
    const goes = [1, -0.9, -1.2];
    for (const n of [2, 1, 0] as const) {
      const p = parts[n];
      const long = [2.3, 2.4, 2.5][n];
      if (n) p.x.to(goes[n], long, 0);
      else p.z.to(goes[n], long, 0);
      p.run.to(goes[n], 0.2, 1);
      p.arrives = goes[n] + long;
      p.run.to(p.arrives - 0.3, 0.3, 0);
      if (n) p.turn.to(p.arrives - 0.45, 0.6, 0);
      for (let k = Math.max(goes[n], 0) + 0.2; k < p.arrives; k += 0.4) hears(k, 'step', STEPS[n].x);
      stirs(Math.max(0, p.arrives - 0.7), p.arrives + 1.2, n ? 0.45 : 0.85);
      // Nobody gets to the top without a hand to them all. The player's is one wave, down again before he has a cup to think about.
      if (n === mine) {
        p.hands[1].much.to(p.arrives - 0.8, 0.9, 1);
        for (const [at, out] of [[-0.8, 0.34], [0, 0.14], [0.27, 0.5], [0.54, 0.2]]) hand(n, 1, p.arrives + at, { ahead: 0.2, up: 1.7, out, grip: 0.12 }, 12, 0.75);
        p.hands[1].much.to(p.arrives + 0.55, 1.1, 0);
      } else if (p.temper !== 'sulk') busy(n, 1, Math.max(0.1, p.arrives - 1.1), p.arrives + 1.3, ['wave', 'fist'], 0.2);
    }
    c.roars.push(parts[0].arrives - 0.2);
    show(parts[0].arrives - 1.75, 'climb');
    // The cups are handed up, the third's first and the winner's last.
    const t = parts[0].arrives + 0.1;
    for (const [k, n] of [2, 1, 0].entries()) {
      const p = parts[n];
      const at = t + 0.95 + k * 0.55;
      p.gives = at;
      p.given.to(at - TAKES, 0.75 + TAKES, 1);
      p.bent.to(at - PACE.down, PACE.down, STOOPS);
      // Straightening as he takes it: stopped at the bottom with it at arm's length, he is a man stuck.
      p.bent.to(at - 0.3, PACE.rise, 0);
      p.z.to(at - PACE.down, 0.8, 0.3);
      p.z.to(at + 0.1, 1, 0);
      p.smile.to(at, 1);
      have[n] = 'cup';
      stirs(at, at + 0.8, 0.6);
    }
    show(t + 0.25, 'given');
    return parts[0].gives + 1.1;
  };
  /** Up with the cups: each when he comes to it and in his own way. `ends` is when each of them has his down again. */
  const lift = (t: number): number[] => {
    c.lifts.push(t);
    c.roars.push(t);
    const ends = [0, 0, 0];
    const p = parts[0];
    ends[0] = t + some(3.1, 3.4) + Number(title) * 0.6;
    const how = one(['both', 'swings', 'one']);
    c.told.push(`lift ${how}`);
    const from = t;
    // In to the chest, and then the legs give and drive it up.
    p.hip.to(from + 0.15, -0.07, 9, 1);
    p.hip.to(from + 0.6, 0.012, 9, 0.8);
    // And once it is up it is still heavy: a give at the knees, and another.
    for (const k of [2.35, 2.95]) {
      p.hip.to(from + k, -0.045, 9, 1);
      p.hip.to(from + k + 0.28, 0, 9, 0.8);
    }
    c.bursts[0] = from + 1.1;
    hears(from + 1.1, 'pop', 0);
    show(from - 0.15, 'over');
    show(from + 2.6, 'close', (['one', 'two', 'three'] as const)[Math.max(0, mine)]);
    raise(p.up, from);
    lower(p.up, ends[0], true);
    stirs(from, ends[0] + 0.8, 1);
    p.open.to(from + 0.2, 0.7);
    p.open.to(from + 1.6, 0.25);
    p.smile.to(from, 1);
    if (how === 'one') {
      p.single.to(from + 1.35, 0.55, 1);
      p.single.to(ends[0] - 0.4, 0.55, 0);
      busy(0, 1, from + 1.4, ends[0], mine === 0 ? ['tap', 'fist', 'wave'] : ['fist', 'wave', 'point', 'finger'], 0.2);
    } else if (how === 'swings') {
      let side = one([-1, 1]);
      for (let q = from + 1.5; q < ends[0] - 0.4; q += some(0.62, 0.8)) {
        p.swing.to(q, side * some(0.12, 0.2), 6, 0.7);
        p.lean.to(q, -0.03);
        side = -side;
      }
      p.swing.to(ends[0] - 0.4, 0, 9, 1);
    } else for (let q = from + some(1.6, 1.9), k = 0; k < 2 && q < ends[0] - 0.3; q += some(0.55, 0.8), k++) hop(0, q, 0.055);
    for (const n of [1, 2] as const) {
      const sad = tempers[n] === 'sulk';
      const at = t + 0.4 + n * 0.3 + some(0, 0.2) + (sad ? 0.6 : 0);
      // Whoever would rather have the other one has his up for no longer than he must.
      ends[n] = sad ? at + 2.6 : ends[0] + 0.25 * n + some(0, 0.3);
      raise(parts[n].up, at);
      lower(parts[n].up, ends[n]);
      parts[n].smile.to(at, n === 1 ? 0.55 : 0.95);
      parts[n].open.to(at + 0.2, n === 1 ? 0.15 : 0.6);
      parts[n].open.to(at + 1.4, 0.1);
      const inner = outer(n) ? 0 : 1;
      busy(n, inner, at + (n === 1 ? 0.35 : 0.9), ends[n] + 0.5, n === mine ? ['tap', 'fist', 'wave'] : suits(n, n === 1 ? ['hip', 'heart'] : ['fist', 'wave', 'point', 'heart']));
    }
    return ends;
  };
  /** From when on each of them has nothing to do any more. Nobody waits for the other two with his arms hanging. */
  const ready = [0, 0, 0];
  /** Each puts down what he has and picks up the next thing as soon as he can; says when each of them is up again. */
  const each = (t: number, to: 'cup' | 'bottle' | ''): number[] => [0, 1, 2].map(n => swap(n, Math.max(ready[n], t - 2.5) + n * 0.17 + some(0, 0.14), to));

  /** The bottles: the two beside him at the winner, and he at the one and then the other. */
  const spray = (t0: number): number => {
    // The corks go as the last of them gets to his feet.
    const t = Math.max(...each(t0, 'bottle')) + 0.15;
    const until = t + some(2.5, 2.8);
    show(t - 0.9, 'bottles');
    show(t + 1.5, 'hit');
    stirs(t, until, 1);
    c.roars.push(t);
    c.wars.push([t, until]);
    c.bursts[1] = t + 0.2;
    hears(t + 0.2, 'pop', 0);
    for (const n of [0, 1, 2]) {
      const p = parts[n];
      p.shakes.to(t - 0.6, 0.12, 1);
      p.opens.to(t + n * 0.09, 0.15, 1);
      hears(t + n * 0.09, 'cork', STEPS[n].x);
      hears(t + n * 0.09 + 0.05, 'fizz', STEPS[n].x);
      p.shakes.to(t + n * 0.09, 0.2, 0.35);
      p.smile.to(t, 1);
      p.open.to(t, 0.6);
      laughs(n, t + some(0.3, 1), until);
      if (!n) continue;
      p.x.to(t - 0.7, 0.6, n === 1 ? 0.42 : -0.42);
      p.aims.push({ at: t - 0.8, who: 0 });
      p.aimed.to(t - 0.7, 0.55, 1);
      p.x.to(until, 0.6, 0);
      p.aimed.to(until, 0.6, 0);
      p.lean.to(t, -0.05);
    }
    // The winner gets most of it, and gives it back to one and then the other.
    const [p] = parts;
    let side = one([1, 2]);
    p.aimed.to(t - 0.2, 0.5, 1);
    for (let k = t; k < until - 0.5; k += some(1.15, 1.5)) {
      p.aims.push({ at: k, who: side });
      p.hip.to(k + 0.2, -some(0.05, 0.14), 9, 0.7);
      p.lean.to(k + 0.2, some(0.08, 0.22));
      side = 3 - side;
    }
    p.aimed.to(until, 0.6, 0);
    p.strain.to(t + 0.2, 0.9);
    p.strain.to(until - 0.4, 0);
    for (const n of [0, 1, 2]) {
      parts[n].hip.to(until, 0);
      parts[n].lean.to(until, 0);
      parts[n].opens.to(until - 0.3 + n * 0.1, 0.8, 0);
      parts[n].shakes.to(until + 0.4, 0.2, 0);
      parts[n].open.to(until + 0.6, 0.1);
      ready[n] = until + 0.5;
    }
    show(until + 0.3, 'close', (['one', 'two', 'three'] as const)[Math.max(0, mine)]);
    return until + 0.7;
  };

  // ---- one after another
  const LIFT = begins();
  c.press = LIFT + 0.8;
  // Down past the chest with it before anybody bends.
  lift(LIFT).forEach((t, n) => (ready[n] = t + 1.5));
  const down = each(spray(Math.max(...ready)), '');
  // ---- and a rest, which goes round
  const t = (c.from = Math.max(...down) + 0.05);
  c.until = t + 30;
  show(t + 0.5, 'rest');
  for (const n of [0, 1, 2]) {
    parts[n].smile.to(t, 0.6);
    parts[n].smile.to(c.until - 1, 0.6);
  }
  // Calm: one of them at a time, the next as the last has done.
  let tapped = false;
  for (let q = t - 0.8, n = one([0, 1, 2]); q < c.until - 4; q += some(2.3, 3)) {
    n = (n + one([1, 2])) % 3;
    // The player's first turn at it is always the helmet: it is the one way he has of looking at them.
    const taps: boolean = n === mine && !tapped;
    tapped ||= taps;
    busy(n, one([0, 1]), q, q + some(2.9, 3.8), taps ? ['tap'] : suits(n, ['wave', 'point', 'heart', 'hip', 'wave', 'fist']), 0.3);
  }
  // Somebody has always an eye for somebody else.
  for (let q = LIFT + 1.2; q < c.until - 1.5;) {
    const long = Math.min(some(1.5, 3), c.until - 0.6 - q);
    const pair = rival >= 0 && mine >= 0 && roll() < 0.4 ? [mine, rival] : one([[0, 1], [0, 2], [1, 2], [0, 1], [0, 2]]);
    const [a, b] = roll() < 0.5 ? pair : [pair[1], pair[0]];
    if (!c.talks.some(k => k.from < q + long && k.to > q)) c.talks.push({ a, b, from: q, to: q + long });
    q += long + some(0.05, 0.5);
  }
  c.cues.sort((a, b) => a.at - b.at);
  varied(c.shots.wide, c.until, null);
  varied(c.shots.tall, c.until, (['one', 'two', 'three'] as const)[Math.max(0, mine)]);
  return c;
}

/** No picture stands for longer than this: something else comes between, and then it, or another like it, is back. */
const LONGEST = 5.8;
const BETWEEN: Partial<Record<View, readonly View[]>> = {
  close: ['crew', 'stand', 'over'], whole: ['one', 'crew', 'close'], one: ['whole', 'crew'], two: ['whole'], three: ['whole'], bottles: ['hit'], hit: ['bottles'], over: ['close'], crew: ['whole'], stand: ['whole', 'rest'], given: ['one'],
  rest: ['close', 'crew', 'stand', 'whole']
};
/** An upright screen has no room for the three of them close to: there it is `own`, whoever it is about. */
function varied(list: Shot[], until: number, own: View | null): void {
  let n = 0;
  for (let k = 0; k < list.length; k++) {
    const { at, what } = list[k];
    const end = list[k + 1]?.at ?? until;
    const fit = BETWEEN[what]?.map(v => (own && v === 'close' ? own : v)).filter(v => v !== what);
    if (end - at <= LONGEST || !fit) continue;
    const others: readonly View[] = fit.length ? fit : ['stand'];
    // Halves, where it is short of two whole ones.
    const next = end - at < LONGEST * 1.6 ? at + (end - at) * 0.56 : at + LONGEST * 0.85;
    // Nor the one that comes after it, if there is any other.
    const free = others.filter(v => v !== list[k + 1]?.what);
    list.splice(k + 1, 0, { at: next, what: (free.length ? free : others)[n++ % (free.length || others.length)] });
  }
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
export const podiumShot = (c: Ceremony, time: number, tall: boolean): View => shotAt(c, time, tall).what;
export function shotAt(c: Ceremony, time: number, tall: boolean): { what: View; from: number; to: number } {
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
/** Where whoever hands a cup up has it. */
export function handedUp(c: Ceremony, n: number, u: number): P3 {
  const k = smooth(c.parts[n].gives - 1.05, c.parts[n].gives - 0.15, u);
  return [STEPS[n].x, 1.02 + (STEPS[n].h + HIGH - 1.02) * k, 1.08 + (GIVEN - 1.08) * k];
}
/** Where a head is, or as good as: who looks at somebody looks there. */
function faceOf(c: Ceremony, n: number, u: number): P3 {
  const p = c.parts[n];
  return [STEPS[n].x + p.x.at(u), STEPS[n].h + airborne(p.leaps, u) + 1.62 * c.story.tall[n], p.z.at(u) + 0.1];
}
/** How steeply a bottle has to be held for what comes out of it to arrive so far off and so much higher. */
export function aimAt(far: number, higher: number): number {
  let up = higher;
  for (let k = 0; k < 3; k++) {
    const long = Math.hypot(far, up);
    const age = -Math.log(Math.max(0.1, 1 - (FLIGHT.drag * long) / FLIGHT.speed)) / FLIGHT.drag;
    up = higher + FLIGHT.falls * age * age;
  }
  return Math.atan2(up, far);
}
const turned = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** What the winner, the second and the third do, `time` seconds in, and nothing else goes into it. */
export function celebrates(c0: Ceremony, n: number, time: number): Winner {
  const u = roundOf(c0, time);
  const s = STEPS[n];
  const c = CUPS[n];
  const p = c0.parts[n];
  /** The side of the step that is not the winner's. */
  const out = n === 1 ? -1 : 1;
  const [up, bent, stood, takes, given, aimed] = [p.up, p.bent, p.stood, p.takes, p.given, p.aimed].map(r => r.at(u));
  const stoop = p.bent.at(u - BACK_LAGS);
  const high = airborne(p.leaps, u);
  // ---- where he stands, and which way he faces. Nobody's weight is ever quite at rest.
  const shifts = 0.028 * Math.sin(time * 0.71 + n * 2.3) + 0.014 * Math.sin(time * 1.63 + n);
  const x = s.x + p.x.at(u) + shifts * (1 - bent);
  const z = p.z.at(u);
  const faces = Math.PI / 2 - up * (n ? 0.12 * Math.sin(time * 0.6 + n) : 0.18 * Math.sin((time - p.gives) * 0.8)) + p.turn.at(u);
  // Whoever sprays somebody faces him, and goes round from one to the next.
  let a = faces;
  let goal: P3 | null = null;
  if (aimed > 0) {
    let [bears, way0] = [faces, faces];
    for (const q of p.aims) if (u > q.at) {
      goal = faceOf(c0, q.who, u);
      const there = Math.atan2(goal[2] - 0.1 - z, goal[0] - x);
      bears = turned(way0, there, smooth(q.at, q.at + 0.74, u));
      way0 = there;
    }
    a = turned(faces, bears, aimed);
  }
  // ---- down to set one thing on the step and pick up the other
  /** What is in his hands: the bottle, or his cup if anything. */
  const has = p.has.some(([from, to]) => u >= from && u < to);
  const hip = 0.932 - SQUAT.slack * smooth(0, 0.08, bent) - SQUAT.deep * bent + p.hip.at(u) + Math.sin(time * 1.5 + n * 2.1) * 0.006;
  const lean = 0.02 - (n ? 0 : 0.07 * up) + 0.54 * stoop + p.lean.at(u);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  // On the stairs until he is up, and then on his step.
  const feet = (u < p.arrives ? underfoot(x, z) : s.h) + high;
  const tall = c0.story.tall[n];
  const put = (left: number, y: number, ahead: number): P3 => [x + cos * ahead + sin * left, feet + y * tall, z + sin * ahead - cos * left];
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
    // Pressed up in front, a little to his left and well ahead of the visor, and held a hand's breadth off centre: nobody holds a cup dead centre, and two arms that do are one arm and its reflection.
    const past = Math.max(0, Math.sin(Math.PI * up));
    at = [0.32 * smooth(0, 0.5, past) + swing + 0.2 * single + 0.07 * up * (1 - single), 0.9 + up * (1.03 + Math.sin(time * 3.4) * 0.03 + Math.sin(time * 1.3) * 0.02) - Math.abs(swing) * 0.2 + 0.02 * single, 0.42 + 0.08 * past - up * 0.22];
    tilt = -swing * 1.1;
  }
  // What the knees give, the cup gives with them.
  if (!n) at[1] += p.hip.at(u) * up;
  const DOWN: P3 = [0.32, 0.03 / tall, 0.46];
  // On his haunches with it, it is lower and further out: it comes up with him, and his head does not go into it.
  at[1] -= 0.18 * bent;
  at[2] += 0.34 * stoop;
  at = mix(at, DOWN, stood);
  // Down past his chest, and not through it.
  at[2] += 0.16 * Math.sin(Math.PI * stood) * Number(!n);
  at[0] += 0.3 * Math.sin(Math.PI * stood) * Number(!n);
  /** It stands there, and he may be anywhere. */
  const alone = has || stood === 1;
  /** Not his yet. */
  const theirs = given < 1;
  tilt *= 1 - stood;
  const cup = { at: put(...at), tilt, turn: Math.PI / 2 - a };
  if (alone) cup.at = [s.x + DOWN[0], s.h + 0.03, DOWN[2]];
  if (alone) cup.turn = 0;
  if (theirs) {
    cup.at = mix(handedUp(c0, n, u), cup.at, given);
    cup.turn = 0;
  }
  const ears = ([1, -1] as const).map((q): P3 => {
    if (theirs) return [cup.at[0] + q * c.ear, cup.at[1] + c.up, cup.at[2]];
    const [tc, ts] = [Math.cos(tilt), Math.sin(tilt)];
    return put(at[0] + q * c.ear * tc - c.up * ts, at[1] + q * c.ear * ts + c.up * tc, at[2]);
  });
  // ---- the bottle, on the step at his right foot until he has it by the neck
  const opens = p.opens.at(u);
  let pitch = p.pitch.at(u) + 0.04 * Math.sin(time * 2.3 + n);
  if (goal) {
    // At his chest, his chin and what is between, and never quite steadily.
    const over = (n ? -0.17 : 0.14) + 0.13 * Math.sin(time * 3.1 + n * 2) + 0.06 * Math.sin(time * 7.3 + n);
    const from = put(-0.06, 1.2, 0.74);
    const at = (who: number): number => {
      const f = faceOf(c0, who, u);
      return clamp(aimAt(Math.max(0.2, Math.hypot(f[0] - from[0], f[2] - 0.1 - from[2]) - 0.15), f[1] + over - from[1] - 0.12), -0.5, 0.95);
    };
    let [aim, seen] = [at(p.aims[0].who), true];
    for (const q of p.aims) if (!seen && u > q.at) aim += (at(q.who) - aim) * smooth(q.at, q.at + 0.74, u);
    else seen = false;
    pitch += (aim - pitch) * aimed;
  }
  const way: P3 = [cos * Math.cos(pitch) * takes, Math.sin(pitch) * takes + 1 - takes, sin * Math.cos(pitch) * takes];
  const long = Math.hypot(...way);
  for (let q = 0; q < 3; q++) way[q] /= long;
  const NECK: P3 = [-0.3, (0.03 + BOTTLE.neck) / tall, 0.46];
  const neck = put(...mix(NECK, [-0.06, 1.2 + 0.05 * Math.sin(time * 34) * p.shakes.at(u), 0.4], takes));
  const held = has ? neck : ([s.x + NECK[0], s.h + NECK[1] * tall, NECK[2]] as P3);
  const bottle = { at: held.map((v, q) => v - way[q] * BOTTLE.neck) as P3, way: has ? way : ([0, 1, 0] as P3), open: opens };
  // ---- the hands
  let left: P3 | null;
  let right: P3 | null;
  let grip: [number, number];
  const own = p.hands.map((f, k) => ({ much: f.much.at(u), to: [(k ? -1 : 1) * f.out.at(u), f.up.at(u), f.ahead.at(u)] as P3, grip: clamp(f.grip.at(u), 0, 1) }));
  /** A free hand on its way from wherever it was to whatever it does, round its own shoulder and not through it. */
  const freed = (k: 0 | 1, from: P3): P3 => put(...roundShoulder(mix(from, own[k].to, own[k].much), k ? -1 : 1, lean));
  /** And from where it hangs. */
  const hung = (k: 0 | 1): P3 => freed(k, [(k ? -1 : 1) * FREE.out, FREE.up, FREE.ahead]);
  if (theirs) {
    // One reach for it, from where they hang to its ears, open all the way and closed on arrival. Sent there at the last moment, they are two arms stuck out.
    const reach = smooth(p.gives - REACHES, p.gives - 0.15, u);
    const for_ = (k: 0 | 1): P3 | null => (reach > 0 ? mix(hung(k), ears[k], reach) : own[k].much > 0.02 ? hung(k) : null);
    left = for_(0);
    right = for_(1);
    const closes = smooth(0.8, 1, reach);
    grip = reach > 0 ? [0.25 + 0.45 * closes, 0.25 + 0.45 * closes] : [own[0].grip, own[1].grip];
  } else if (has) {
    // One round the neck with the thumb over it, and the other under its foot once it is up.
    right = neck;
    left = takes > 0.6 ? (bottle.at.map((v, q) => v + way[q] * 0.05) as P3) : bent > 0.4 ? put(0.3, 0.55, 0.32) : null;
    grip = [0.55, 0.9];
  } else if (n && stood < 1) {
    // Held by both its ears in front of the chest; up it goes in the outer hand, and the other one has the time for something else.
    const [mine, his] = out > 0 ? ears : [ears[1], ears[0]];
    const k = out > 0 ? 1 : 0;
    const other = own[k];
    const off = smooth(0, 0.35, up);
    // From its ear of the cup to where it hangs, and from there to whatever it has in mind.
    const does = freed(k, mix([(k ? -1 : 1) * c.ear, at[1] + c.up, at[2]], [(k ? -1 : 1) * FREE.out, FREE.up, FREE.ahead], off));
    if (off < 1) does.splice(0, 3, ...mix(his, does, Math.max(off, other.much)));
    const loose = up < 0.2 ? 0.8 : 0.75 + (other.grip - 0.75) * other.much;
    // Back to its ear as he bows to stand it down, and not all at once.
    const back = mix(does, his, smooth(0, 0.6, stood));
    [left, right] = out > 0 ? [mine, back] : [back, mine];
    grip = out > 0 ? [0.85, loose] : [loose, 0.85];
  } else if (stood < 1) {
    [left, right] = [put(...mix([at[0] + 0.185, at[1] + 0.03, at[2]], [at[0] + 0.05, at[1] + 0.13, at[2] + 0.01], single)), put(at[0] - 0.185, at[1] + 0.03, at[2])];
    if (own[1].much > 0) right = freed(1, [at[0] - 0.185, at[1] + 0.03, at[2]]);
    const both = smooth(0, 0.6, stood);
    [left, right] = [mix(left, ears[0], both), mix(right, ears[1], both)];
    grip = [0.62 + 0.3 * single, 0.62 + (own[1].grip - 0.62) * own[1].much];
  } else if (alone) {
    // Nothing in his hands, or on his way down for it with both of them.
    // On his way down or up, a hand hangs the further towards what it is for the deeper he is, and whatever it has in mind of its own sets off from there. Switched from the one to the other, it is there all at once.
    const stoops = (k: 0 | 1, low: P3, from: number, to: number): P3 | null => (own[k].much > 0.02 || bent > from ? freed(k, mix([(k ? -1 : 1) * FREE.out, FREE.up, FREE.ahead], low, smooth(from, to, bent))) : null);
    left = stoops(0, [0.3, 0.6, 0.34], 0.3, 0.5);
    right = stoops(1, mix([-0.2, 0.85, 0.2], NECK, bent), 0.05, 0.3);
    grip = [own[0].much > 0.5 ? own[0].grip : 0.6, own[1].much > 0.5 ? own[1].grip : 0.75];
  } else {
    [left, right] = ears;
    grip = [0.85, 0.75];
  }
  // ---- what he sees, and what he makes of it
  const beat = (time * 0.31 + n * 0.37) % 1;
  let look: P3 = bent > 0.35 ? put(0, 0, 0.5)
    : goal && aimed > 0.5 ? goal
      : theirs ? (u > p.gives - 1.4 ? cup.at : u < p.arrives ? [s.x * 0.4, s.h + 1.7, n ? 1.5 : 5] : [s.x + Math.sin(time * 0.47 + n) * 3, 1.9, 6])
        : n === 0 ? (up > 0.5 ? [Math.sin((time - p.gives) * 0.8) * 3.2, s.h + 2.4, 6] : alone ? [Math.sin(time * 0.47) * 3, 1.6, 6] : [0, s.h + 1.2, 0.7])
          : up < 0.4 && !alone ? [s.x, s.h + 1, 0.6] : beat > 0.72 ? [0, 2.9, 0.4] : [s.x - out * (beat > 0.4 ? 3 : -2.5), s.h + 1.5, 7];
  let speaks = 0;
  if (bent < 0.35 && !goal && !theirs) for (const k of c0.talks) {
    if (u < k.from || u > k.to) continue;
    const half = (k.from + k.to) / 2;
    if (k.a === n || k.b === n && u > k.from + 0.25) {
      look = faceOf(c0, k.a === n ? k.b : k.a, u);
      // First the one and then the other.
      speaks = during(k.from + 0.2, half, 0.15, u) * Number(k.a === n) + during(half + 0.2, k.to - 0.2, 0.15, u) * Number(k.b === n);
    } else if (u > k.from + 0.4 && u < half + 0.2) look = faceOf(c0, k.a, u); // And the third of them listens for a moment.
  }
  const minded = p.minds.at(u);
  if (minded > 0 && bent < 0.35) look = mix(look, [p.sees[0].at(u), p.sees[1].at(u), p.sees[2].at(u)], minded);
  const ways = TEMPERS[p.temper];
  const merry = p.laughs.at(u);
  // A laugh comes in bursts and shakes the shoulders; somebody who speaks has his mouth open every other moment.
  const ha = merry * Math.max(0, Math.sin(time * 2.1 + n * 1.7) + 0.55) * (0.5 + 0.5 * Math.sin(time * 26 + n));
  const mood = {
    smile: clamp(Math.max(ways.least, p.smile.at(u) * (merry > 0.3 ? 1 : ways.smile)), 0, 1),
    open: clamp(p.open.at(u) * ways.open * (0.85 + 0.15 * Math.sin(time * 4.1 + n)) + 0.6 * ha + 0.3 * merry + speaks * (0.18 + 0.2 * Math.sin(time * 11 + n) * Math.sin(time * 6.3)), 0, 1),
    strain: clamp(p.strain.at(u), 0, 1)
  };
  return {
    up, cup, bottle,
    pose: {
      x, y: feet + 0.02, z, a, hip: hip + 0.008 * ha, lean: lean + 0.05 * ha, step: 0, run: 0.16 * p.run.at(u), left, right, grip, look, mood, cock: p.cock.at(u)
    }
  };
}
