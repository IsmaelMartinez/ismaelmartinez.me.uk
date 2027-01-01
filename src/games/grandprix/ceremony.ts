/**
 * What the three on the podium do: a programme drawn from the race's own seed and from what happened in that race, and then a plain function of
 * it and of the time. DOM-free. In the podium's own metres: x to the right of whoever is looking, z towards them. Those at the foot of it are in `fans.ts`.
 *
 * It has a beginning (up the stairs, helmets off, flags, the cups handed up), a middle (cups, hands, their own people), an end (bottles, the three arm in
 * arm, and one of five ways to close it) and then a rest that goes round unseen for as long as anybody stays.
 */
import type { P3, Pose } from './gl/figure';
import { CUPPED } from './claps';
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
  /** Two up there who drive for the same team. */
  mates: readonly [number, number] | null;
  /** How tall each of them is, one being the figure as modelled. */
  tall: readonly [number, number, number];
  /** Not the first ceremony of the evening: the cups come sooner. */
  brief: boolean;
}
export const PLAIN: Story = { mine: -1, rival: -1, gap: 9, duel: 0, first: false, gained: 0, wet: false, title: false, mates: null, tall: [1, 1, 1], brief: false };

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
  /** The helmet: up off his head, down before his chest, and on to the step; and a cap, from beside it into his hand and from there on to his head. `helmet` is for whoever comes up with it on. */
  helmet: boolean; liftsAt: number; lifts: Ramp; lowers: Ramp; sets: Ramp; picks: Ramp; capped: Ramp;
  /** Thrown to one of those below, and by when he has it. */
  thrown: { from: number; to: number; at: P3 } | null;
  /** From whoever hands it up into his own hands. */
  given: Ramp; gives: number;
  /** How far his cup is over his head, how far it stands on the step, and how far he has it by one ear at his side; how far he is bent down. */
  up: Ramp; stood: Ramp; carried: Ramp; bent: Ramp;
  /** The winner's alone: held up by its stem in one hand, brought to his lips, and swung to his left. */
  single: Ramp; kiss: Ramp; swing: Line;
  /** From when to when he has the bottle in his hands. */
  has: [number, number][]; takes: Ramp; shakes: Ramp; opens: Ramp; pitch: Line; sip: Ramp;
  /** Whom he sprays, one after another, and how much of his aim is at them. */
  aims: { at: number; who: number }[]; aimed: Ramp;
  /** An arm before his eyes. */
  guards: Ramp;
  x: Ramp; z: Ramp; turn: Ramp; leaps: Leap[]; hip: Line; lean: Line; run: Ramp;
  /** Down on the edge of the step with his legs over it, and up in the arms of others. */
  sits: Ramp; raised: Ramp;
  hands: [Free, Free];
  /** What he looks at, and how far that goes before anything else he would. */
  sees: [Line, Line, Line]; minds: Ramp;
  smile: Line; open: Line; laughs: Ramp; strain: Line;
}
/** One of the two hands the winner gives: whose it is, and from when to when they hold. */
interface Shake { n: 1 | 2; from: number; to: number }
/** A hand given to one of those below: which side of the step they stand on, -1 or 1. */
export interface Gift { n: number; side: -1 | 1; at: P3; from: number; to: number }
/**
 * Which picture it is from `at` on. `wide` is the way in; `climb` the winner on the stairs, `bare` the player's face as the helmet comes off, `flags` the flags,
 * `given` the cups on their way up. `close` is all three, `one`, `two` and `three` each by himself on an upright screen, `over` from behind the winner with the
 * people and the stand before him, `stand` from up in it, `whole` the three and what is round them, `hand2` and `hand3` the hands that are shaken, `gift` those
 * below who are given one, `crew` their faces, `bottles` the bottles, `hit` whoever gets most of it, `photo` the three on one step, `round` half way round them, and
 * `closer` and `rest` how it ends.
 */
export type View = 'wide' | 'climb' | 'bare' | 'flags' | 'given' | 'close' | 'one' | 'two' | 'three' | 'over' | 'stand' | 'whole' | 'hand2' | 'hand3' | 'gift' | 'crew' | 'bottles' | 'hit' | 'photo' | 'round' | 'closer' | 'rest';
interface Shot { at: number; what: View }
export type Closer = 'cap' | 'jump' | 'shoulders' | 'lifted' | 'sits';
/** Something to be heard, and how far to one side. */
export interface Cue { at: number; what: 'cork' | 'fizz' | 'pour' | 'clink' | 'set' | 'step' | 'land' | 'clap' | 'shout' | 'pop' | 'photo'; x: number }
export interface Ceremony {
  story: Story;
  parts: [Part, Part, Part];
  shakes: Shake[];
  gifts: Gift[];
  /** Who has an eye for whom, from when to when. */
  talks: { a: number; b: number; from: number; to: number }[];
  /** The flags: from when they go up until they are there; nought and nought where there is no time for them. */
  flags: [number, number];
  /** From when on those below come up to the steps. */
  press: number;
  /** When all three stand on the winner's step with their arms round one another. */
  photos: [number, number][];
  /** When cups go up, what those below are beside themselves for, and when the foam goes to them. */
  lifts: number[]; roars: number[]; showers: [number, number][];
  /** When the two spray the winner, when paper is thrown up, and what is heard. */
  /** From when to when the winner is on two of his people's shoulders. */
  borne: [number, number];
  wars: [number, number][]; bursts: [number, number]; cues: Cue[];
  /** What gets the stands on their feet: from when to when, and how much of it there is. `stirOf` reads them. */
  stirs: { from: number; to: number; much: number }[];
  shots: { wide: Shot[]; tall: Shot[] };
  closer: { what: Closer; n: number; from: number; to: number };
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
    // From one tread to the next in the last part of the step.
    const k = Math.min(risers, Math.floor(q) + smooth(0.45, 1, q - Math.floor(q)));
    return (k / risers) * STEPS[n].h;
  };
  if (z < -DEEP / 2) return stair(0, -DEEP / 2 - z);
  if (x < -STEPS[0].w / 2) return x > -2.95 ? STEPS[1].h : stair(1, -2.95 - x);
  if (x > STEPS[0].w / 2) return x < 2.95 ? STEPS[2].h : stair(2, x - 2.95);
  return STEPS[0].h;
}

/** Where a hand is when it has nothing to do. */
const FREE = { ahead: 0.05, up: 0.82, out: 0.24 };
type Move = 'fist' | 'wave' | 'finger' | 'point' | 'heart' | 'hip' | 'shake';
const SHOULDER = 1.4;
/** Where whoever hands the cups up stands, and how far in front of the step they are taken. */
const GIVEN = 0.98;
/** How high up somebody is lifted to sit on the shoulders of two who stand on the same step. */
const SEAT = 1.36;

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
  const { title, brief } = story;
  const tempers = tempersOf(story, roll);
  const free = (): Free => ({ much: createRamp(), ahead: createLine(0.05, 11, 0.72), up: createLine(0.82, 12, 0.64), out: createLine(0.24, 11, 0.7), grip: createLine(0.75, 14, 1) });
  const parts = [0, 1, 2].map((n): Part => {
    const helmet = n === story.mine;
    return {
      temper: tempers[n], arrives: 0,
      helmet, liftsAt: 0, lifts: createRamp(Number(!helmet)), lowers: createRamp(Number(!helmet)), sets: createRamp(), picks: createRamp(Number(!helmet)), capped: createRamp(Number(!helmet)), thrown: null,
      given: createRamp(), gives: 0,
      up: createRamp(), stood: createRamp(), carried: createRamp(), bent: createRamp(), single: createRamp(), kiss: createRamp(), swing: createLine(0, 5, 0.75),
      has: [], takes: createRamp(), shakes: createRamp(), opens: createRamp(), pitch: createLine(0.52, 7, 0.9), sip: createRamp(), aims: [], aimed: createRamp(), guards: createRamp(),
      // Up from behind, and up from either side, each of them facing the way he goes.
      x: createRamp([0, -3.2, 2.9][n]), z: createRamp(n ? 0 : -3), turn: createRamp([0, -Math.PI / 2, Math.PI / 2][n]),
      leaps: [], hip: createLine(0, 15, 0.7), lean: createLine(0, 8, 0.8), run: createRamp(), sits: createRamp(), raised: createRamp(),
      hands: [free(), free()], sees: [createLine(0, 9, 1), createLine(2, 9, 1), createLine(6, 9, 1)], minds: createRamp(),
      smile: createLine(helmet ? 0.15 : 0.45, 6, 1), open: createLine(0, 9, 0.8), laughs: createRamp(), strain: createLine(0, 12, 1)
    };
  }) as [Part, Part, Part];
  const c: Ceremony = {
    story, parts, shakes: [], gifts: [], talks: [], flags: [0, 0], press: 0, photos: [], lifts: [], roars: [], showers: [], borne: [0, 0], wars: [], bursts: [0, 0], cues: [], stirs: [],
    shots: { wide: [{ at: 0, what: 'wide' }], tall: [{ at: 0, what: 'wide' }] }, closer: { what: 'cap', n: 0, from: 0, to: 0 }, from: 0, until: 0, told: [...tempers]
  };
  /** What is in their hands: a cup, a bottle or nothing; the winner may have set his down before the other two. */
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
    p.bent.to(t, 0.7, 1);
    p.bent.to(t + 0.95, 0.7, 0);
    const set = t + 0.8;
    if (have[n] === 'cup') {
      hears(t + 0.78, 'set', STEPS[n].x);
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
    hears(at + long, 'land', STEPS[n].x);
    p.hip.to(at + long, -0.07 - high * 0.12, 24, 0.9);
    p.hip.to(at + long + 0.13, 0, 11, 0.62);
    p.lean.to(at + long, 0);
    return at + long;
  };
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
    parts[n].hands[h].much.to(until - 0.3, 0.45, 0);
  };
  const outer = (n: number): 0 | 1 => (n === 1 ? 1 : 0);
  const laughs = (n: number, from: number, to: number): void => {
    parts[n].laughs.to(from, 0.25, 1);
    parts[n].laughs.to(to, 0.4, 0);
    parts[n].smile.to(from, 1);
  };

  // ---- the beginning ------------------------------------------------------------
  /** Off with the helmet, and out from under it comes a face. Says when he has put it down and has his cap in his hand. */
  const bares = (n: number, at: number): number => {
    const p = parts[n];
    const off = at + 0.42;
    p.liftsAt = off;
    p.lifts.to(off, 0.6, 1);
    p.lean.to(at, 0.12, 7, 1);
    p.lean.to(off + 0.2, -0.05, 6, 0.8);
    p.smile.to(off + 0.45, 1, 5);
    p.open.to(off + 0.5, 0.45, 6);
    p.open.to(off + 1.5, 0.1);
    p.lowers.to(off + 0.65, 0.55, 1);
    // Shakes his head, for the hair and for the wonder of it.
    [-1.6, 1.7, -1, 0.7].forEach((x, k) => minds(n, off + 0.7 + k * 0.19, off + 1.75, STEPS[n].x + x * 1.4, STEPS[n].h + 1.7, 3));
    minds(n, off + 1.5, off + 2, STEPS[n].x + 1, 2.4, 6);
    const down = off + 2.05;
    p.bent.to(down - 0.45, 0.65, 1);
    p.sets.to(down - 0.35, 0.7, 1);
    p.picks.to(down + 0.42, 0.35, 1);
    p.bent.to(down + 0.55, 0.65, 0);
    hears(down + 0.33, 'step', STEPS[n].x);
    return down + 1.2;
  };
  const puts = (n: number, at: number): number => {
    parts[n].capped.to(at, 0.6, 1);
    return at + 0.75;
  };
  const begins = (): number => {
    const { mine } = story;
    const late = !brief && mine > 0;
    const goes = brief ? [-0.2, -0.9, -1.2] : [late ? 3.2 : 1.4, -0.1, -1.2];
    const done = [0, 0, 0];
    for (const n of [2, 1, 0] as const) {
      const p = parts[n];
      const long = [2.5, 2.4, 2.3][n];
      if (n) p.x.to(goes[n], long, 0);
      else p.z.to(goes[n], long, 0);
      p.run.to(goes[n], 0.2, 1);
      p.arrives = goes[n] + long;
      p.run.to(p.arrives - 0.3, 0.3, 0);
      if (n) p.turn.to(p.arrives - 0.45, 0.6, 0);
      for (let k = Math.max(goes[n], 0) + 0.2; k < p.arrives; k += 0.4) hears(k, 'step', STEPS[n].x);
      stirs(Math.max(0, p.arrives - 0.7), p.arrives + 1.2, n ? 0.45 : 0.85);
      if (n === mine) {
        // Both arms up to them all from the top of the stairs, with the helmet still on; and then that comes off.
        const up = p.arrives - 0.35;
        for (const h of [0, 1] as const) {
          p.hands[h].much.to(up, 0.3, 1);
          hand(n, h, up, { ahead: 0.12, up: 1.86, out: 0.36, grip: 1 }, 9, 0.7);
          p.hands[h].much.to(up + 1.15, 0.3, 0);
          hand(n, h, up + 1.3, { ...FREE, grip: 0.75 });
        }
        const bare = bares(n, up + 1.15);
        done[n] = bare;
        show(up + 1.2, 'bare');
      } else {
        // His own is by his side, and gets put down. A wave on the way, as he feels about it.
        if (p.temper !== 'sulk') busy(n, 1, Math.max(0.1, p.arrives - 1.1), p.arrives + 1.3, ['wave', 'fist'], 0.2);
        const down = p.arrives + (p.temper === 'sulk' ? 0.4 : 1.35);
        p.bent.to(down, 0.65, 1);
        p.sets.to(down + 0.05, 0.7, 1);
        p.bent.to(down + 0.85, 0.65, 0);
        hears(down + 0.72, 'step', STEPS[n].x);
        done[n] = down + 1.5;
      }
    }
    c.roars.push(Math.max(0.3, parts[0].arrives - 0.2));
    if (!brief) show(parts[0].arrives - 1.75, 'climb');
    if (mine === 0) show(parts[0].arrives + 0.8, 'bare');
    let t = Math.max(...done);
    if (!brief) {
      // Caps off, and nobody moves while the flags go up.
      const from = t;
      for (const n of [0, 1, 2]) if (n !== mine) parts[n].capped.to(from - 0.7 + 0.15 * n, 0.6, 0);
      c.flags = [from + 0.3, from + 3.8];
      show(from, 'flags');
      for (const n of [0, 1, 2]) {
        const p = parts[n];
        p.smile.to(from, n === mine ? 0.35 : 0.1, 3, 1);
        // One has his eyes on them, one looks at his feet for a while, and one is moved.
        if (roll() < 0.5) minds(n, from + some(0.8, 1.6), from + some(2.6, 3.6), STEPS[n].x, STEPS[n].h + 0.4, 1.2);
        p.lean.to(from + 0.4, 0.03, 3, 1);
        p.smile.to(from + 3.5, 0.7);
      }
      t = from + 3.85;
    }
    for (const n of [0, 1, 2]) puts(n, (brief && n === mine ? done[n] : t) + 0.1 * n);
    if (brief) t = Math.max(...done.map((d, n) => (n === mine ? d + 0.1 : d - 1)));
    // The cups are handed up, the third's first and the winner's last.
    for (const [k, n] of [2, 1, 0].entries()) {
      const p = parts[n];
      const at = t + 0.95 + k * 0.55;
      p.gives = at;
      p.given.to(at, 0.75, 1);
      p.bent.to(at - 0.62, 0.6, 1);
      p.bent.to(at + 0.02, 0.6, 0);
      p.z.to(at - 0.7, 0.55, 0.3);
      p.z.to(at + 0.05, 0.6, 0);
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
    ends[0] = t + some(4.3, 5.4) + Number(title);
    const how = one(['both', 'swings', 'one', 'kiss']);
    c.told.push(`lift ${how}`);
    let from = t;
    if (how === 'kiss' || title) {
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
    c.bursts[0] = from + 0.55;
    hears(from + 0.55, 'pop', 0);
    show(from - 0.15, 'over');
    show(from + 2.3, 'close', 'one');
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
      const sad = tempers[n] === 'sulk';
      const at = t + 0.9 + n * 0.5 + (sad ? 0.8 : 0);
      // Whoever would rather have the other one has his up for no longer than he must.
      ends[n] = sad ? at + 1.7 : ends[0] + (n === 1 ? 0.4 : 1.6) + some(0, 0.8);
      parts[n].up.to(at, 0.75, 1);
      parts[n].up.to(ends[n], 0.75, 0);
      parts[n].smile.to(at, n === 1 ? 0.55 : 0.95);
      parts[n].open.to(at + 0.2, n === 1 ? 0.15 : 0.6);
      parts[n].open.to(at + 1.4, 0.1);
      const inner = outer(n) ? 0 : 1;
      busy(n, inner, at + (n === 1 ? 0.35 : 0.9), ends[n] - 0.1, suits(n, n === 1 ? ['wave', 'hip', 'point', 'heart', 'fist'] : ['fist', 'wave', 'shake', 'point', 'heart']));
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
      // With the one he has beaten, or been beaten by: over at once, or a long one with a word, if there was nothing between them.
      const theirs = Math.min(story.mine, story.rival) === 0 && Math.max(story.mine, story.rival) === n;
      last = from + (theirs ? (story.gap < 1 ? some(1.9, 2.4) : 0.85) : some(0.95, 1.35));
      if (theirs && story.gap < 1) {
        minds(n, last + 0.2, last + 1.3, STEPS[n].x + 0.5, STEPS[n].h + 0.8, 1);
        c.told.push('close');
      }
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

  /** All three on the winner's step for the photograph. */
  const photo = (t0: number, stays = false): number => {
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
    if (!stays) c.photos.push([from, until]);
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
    show(from - 0.7, 'photo');
    show(from + 2.5, 'round');
    /** Back to their own steps, from `until` on. */
    const parted = (until: number): number => {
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
    return Math.max(...ready);
    };
    if (!stays) return parted(until);
    // Up with him, once they have hold of him, and down again when their arms are tired.
    const [up, falls] = [until + 0.3, until + some(5, 6)];
    c.photos.push([from, falls + 0.9]);
    const p = parts[0];
    for (const n of [1, 2]) {
      const way = n === 1 ? -1 : 1;
      // Close, down on their haunches, and up with him on a shoulder each.
      parts[n].x.to(until - 0.5, 0.7, way * 0.31 - STEPS[n].x);
      parts[n].turn.to(until - 0.5, 0.5, 0);
      parts[n].hip.to(until - 0.3, -0.34, 9, 1);
      parts[n].hip.to(up + 0.45, 0, 6, 0.85);
      parts[n].strain.to(up, 0.5);
      parts[n].strain.to(up + 1.5, 0);
      parts[n].hip.to(falls - 0.1, -0.34, 6, 1);
      parts[n].hip.to(falls + 0.6, 0, 7, 0.9);
      parts[n].x.to(falls + 0.45, 0.4, way * 0.5 - STEPS[n].x);
    }
    p.raised.to(up - 0.15, 1.15, SEAT);
    p.sits.to(up - 0.1, 0.6, 1);
    p.raised.to(falls, 0.95, 0);
    p.sits.to(falls + 0.45, 0.5, 0);
    for (const h of [0, 1] as const) {
      p.hands[h].much.to(up - 0.2, 0.3, 1);
      hand(0, h, up, { ahead: 0.14, up: 1.88, out: 0.34, grip: h ? 1 : 0.2 }, 8, 0.7);
      busy(0, h, up + 1.2 + h * 0.4, falls + 2, ['fist', 'wave', 'shake'], 0.2);
    }
    laughs(0, up + 0.4, up + 2.6);
    ends(up, falls + 0.6, 'lifted', 0);
    return parted(falls + 0.6);
  };
  /** The bottles: at one another, at those below, and what is left down the throat. */
  const spray = (t0: number): number => {
    const t = Math.max(...each(t0, 'bottle')) + 0.75;
    show(t - 0.9, 'bottles');
    stirs(t, t + 2.2, 1);
    const [war, rain] = [some(3.2, 4.4), some(2.4, 3.6)];
    const turned = roll() < 0.5;
    const stages: ['war' | 'rain', number][] = turned ? [['rain', rain], ['war', war]] : [['war', war], ['rain', rain]];
    let q = t;
    for (const n of [0, 1, 2]) {
      const p = parts[n];
      p.shakes.to(t - 0.75, 0.12, 1);
      p.opens.to(t + n * 0.09, 0.15, 1);
      hears(t + n * 0.09, 'cork', STEPS[n].x);
      hears(t + n * 0.09 + 0.05, 'fizz', STEPS[n].x);
      p.shakes.to(t + n * 0.09, 0.2, 0.35);
      p.smile.to(t, 1);
      p.open.to(t, 0.6);
      p.hands[0].much.to(t - 1, 0.1, 0);
      p.hands[1].much.to(t - 1, 0.1, 0);
    }
    for (const [what, long] of stages) {
      if (what === 'war') {
        c.wars.push([q, q + long]);
        for (const n of [1, 2] as const) {
          const way = n === 1 ? 1 : -1;
          parts[n].x.to(q - 0.7, 0.6, way * 0.42);
          parts[n].aims.push({ at: q - 0.8, who: 0 });
          parts[n].aimed.to(q - 0.7, 0.55, 1);
          parts[n].x.to(q + long, 0.6, 0);
          parts[n].aimed.to(q + long, 0.6, 0);
          parts[n].lean.to(q, -0.05);
          laughs(n, q + some(0.4, 1), q + long);
        }
        // The winner gets most of it, turns from it with an arm before his face, and gives it back to one and then the other.
        let side = one([1, 2]);
        parts[0].aimed.to(q - 0.2, 0.5, 1);
        for (let k = q; k < q + long - 0.5; k += some(1.15, 1.5)) {
          parts[0].aims.push({ at: k, who: side });
          parts[0].hip.to(k + 0.2, -some(0.05, 0.14), 9, 0.7);
          parts[0].lean.to(k + 0.2, some(0.08, 0.22));
          side = 3 - side;
        }
        parts[0].aimed.to(q + long, 0.6, 0);
        const g = q + some(0.5, 0.9);
        parts[0].guards.to(g, 0.25, 1);
        parts[0].guards.to(g + some(0.8, 1.1), 0.3, 0);
        parts[0].strain.to(q + 0.2, 0.9);
        parts[0].strain.to(q + long - 0.4, 0);
        laughs(0, q + 0.3, q + long + 0.4);
        show(q + 0.5, 'hit');
      } else {
        c.showers.push([q, q + long]);
        show(q + 0.2, 'over');
        hears(q + 0.4, 'shout', STEPS[0].x);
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
    show(dry + 0.1, 'close', 'one');
    ready.fill(dry + 0.3);
    // One or two of them have a drink of what is left, and somebody shows that there is none.
    const thirsty = shuffled([0, 1, 2].filter(n => tempers[n] !== 'sulk'), roll).slice(0, 1 + Math.floor(roll() * 2));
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
      hears(at + 0.7, 'pour', STEPS[n].x);
    }
    return Math.max(...ready);
  };
  /** Nothing in their hands, and each does what comes into his head. */
  const loose = (t0: number): number => {
    const down = each(t0, '');
    const t = Math.max(...down);
    const until = t + some(4, 5.4) + Number(title);
    show(t - 0.6, 'close', 'whole');
    c.told.push('loose');
    for (const n of [0, 1, 2]) {
      const p = parts[n];
      let q = down[n] - 0.35 + some(0, 0.3);
      let was = '';
      while (q < until - 0.9) {
        const what = one((tempers[n] === 'sulk' ? (['clap', 'one'] as const) : (['jump', 'one', 'both', 'clap', 'two'] as const)).filter(k => k !== was));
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
          const m = one(suits(n, ['fist', 'wave', 'finger', 'point', 'heart', 'shake']));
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

  // ---- what there is to tell of this race -------------------------------------------
  /** Whoever has nothing to do with it claps, and has his eyes on it. */
  const attends = (n: number, who: number, from: number, to: number): void => {
    const p = parts[n];
    minds(n, from, to, STEPS[who].x, STEPS[who].h + 1.55, 0.2);
    p.turn.to(from, 0.5, clamp((STEPS[n].x - STEPS[who].x) * 0.25, -0.4, 0.4));
    p.turn.to(to, 0.5, 0);
    for (const h of [0, 1] as const) {
      p.hands[h].much.to(from, 0.35, 1);
      hand(n, h, from, { ahead: 0.36, up: 1.28 + (h ? 0 : CUPPED), out: 0.13, grip: 0.12 }, 11, 0.95);
      p.hands[h].much.to(to, 0.4, 0);
      hand(n, h, to, { ...FREE, grip: 0.7 }, 8, 0.95);
    }
    for (let at = from + 0.4 + some(0, 0.2); at < to - 0.3; at += some(0.25, 0.32)) for (const h of [0, 1] as const) {
      hand(n, h, at, { out: 0.03 }, 26, 1);
      hand(n, h, at + 0.12, { out: some(0.09, 0.14) }, 18, 0.9);
    }
    hears(from + 0.5, 'clap', STEPS[n].x);
    ready[n] = Math.max(ready[n], to + 0.3);
  };
  /** It is too much for him: his face in his hands, down into his knees, and up again with his arms out to all of them. */
  const overcome = (n: number, t0: number): number => {
    const t = Math.max(...each(t0, ''));
    const p = parts[n];
    const long = some(1.9, 2.5);
    c.told.push(`overcome ${n}`);
    show(t - 0.1, 'close', (['one', 'two', 'three'] as const)[n]);
    p.smile.to(t, 0.5);
    p.strain.to(t, 0.6);
    p.hip.to(t + 0.35, -0.3, 4.5, 1);
    p.lean.to(t + 0.2, 0.42, 4.5, 1);
    for (const h of [0, 1] as const) {
      p.hands[h].much.to(t, 0.3, 1);
      // His head has come forward and down with the rest of him.
      hand(n, h, t, { ahead: 0.44, up: 1.2, out: 0.05, grip: 0.15 }, 8, 1);
      hand(n, h, t + 0.35, { ahead: 0.5, up: 1.13 }, 4.5, 1);
      hand(n, h, t + long, { ahead: 0.25, up: 1.45, out: 0.4, grip: 0.1 }, 8, 0.9);
      hand(n, h, t + long + 0.3, { ahead: 0.1, up: 1.9, out: 0.42 }, 8, 0.65);
      p.hands[h].much.to(t + long + 1.6, 0.4, 0);
      hand(n, h, t + long + 1.8, { ...FREE, grip: 0.7 });
    }
    minds(n, t, t + long, STEPS[n].x, STEPS[n].h + 0.5, 0.8);
    p.hip.to(t + long, 0, 6, 0.8);
    p.lean.to(t + long, -0.06, 6, 0.8);
    p.lean.to(t + long + 1.6, 0);
    p.strain.to(t + long, 0);
    p.smile.to(t + long, 1);
    p.open.to(t + long + 0.2, 0.7);
    p.open.to(t + long + 1.4, 0.1);
    stirs(t + long, t + long + 1.4, 0.95);
    c.roars.push(t + long);
    hears(t + long + 0.2, 'shout', STEPS[n].x);
    for (const k of [0, 1, 2]) if (k !== n) attends(k, n, t + 0.2 + 0.2 * k, t + long + 1.1);
    ready[n] = t + long + 1.9;
    return Math.max(...ready);
  };
  /** One of them has something to say to another: turns to him, a finger at his chest, and both have to laugh; or only the one. */
  const banter = (a: number, b: number, t0: number, counts = 0): number => {
    const t = Math.max(...each(t0, ''));
    const [p, q] = [parts[a], parts[b]];
    const way = Math.sign(STEPS[b].x - STEPS[a].x);
    c.told.push(counts ? `counts ${a}${b}` : `banter ${a}${b}`);
    show(t - 0.1, 'close', a + b === 1 ? 'hand2' : a + b === 2 ? 'hand3' : 'close');
    p.turn.to(t, 0.5, -way * 0.85);
    q.turn.to(t + 0.3, 0.5, way * 0.7);
    const h = 1;
    p.hands[h].much.to(t + 0.2, 0.3, 1);
    let at = t + 0.55;
    // As many fingers as places, or as near to it as a hand goes; or straight at him, twice.
    const times = counts ? Math.min(5, Math.max(3, Math.round(counts / 3))) : 2;
    for (let k = 0; k < times; k++) {
      hand(a, h, at, counts ? { ahead: 0.34, up: 1.42 + 0.06 * k, out: 0.1, grip: 0.9 - 0.18 * k } : { ahead: 0.58, up: 1.4, out: 0.12, grip: 0.9 }, 15, 0.65);
      hand(a, h, at + 0.2, counts ? { ahead: 0.42, up: 1.34 + 0.06 * k } : { ahead: 0.4, up: 1.3 }, 14, 0.8);
      at += some(0.38, 0.5);
    }
    // A clap on the arm of whoever is his neighbour, for the end of it.
    const over = at + 0.9;
    hand(a, h, at, { ...FREE, grip: 0.7 }, 8, 0.95);
    p.hands[h].much.to(at + 0.4, 0.4, 0);
    laughs(a, t + 0.9, over);
    if (tempers[b] !== 'sulk') laughs(b, t + 1.3, over + 0.3);
    // He waves it away, or lets it be.
    q.hands[1].much.to(t + 1.4, 0.3, 1);
    hand(b, 1, t + 1.4, { ahead: 0.4, up: 1.25, out: 0.2, grip: 0.1 }, 11, 0.8);
    for (let k = 0; k < 3; k++) hand(b, 1, t + 1.8 + k * 0.24, { out: k % 2 ? 0.16 : 0.42, up: 1.3 - 0.05 * k }, 13, 0.75);
    hand(b, 1, t + 2.6, { ...FREE, grip: 0.7 }, 8, 0.95);
    q.hands[1].much.to(t + 2.7, 0.4, 0);
    c.talks.push({ a, b, from: t, to: over + 0.4 });
    p.turn.to(over, 0.6, 0);
    q.turn.to(over + 0.2, 0.6, 0);
    const third = 3 - a - b;
    attends(third, a, t + 0.3, over);
    ready[a] = over + 0.4;
    ready[b] = Math.max(over + 0.5, t + 3);
    return Math.max(...ready);
  };
  /** Down at the edge of the step, with a hand for one of his own people and then for another. */
  const answers = (n: number, t0: number): number => {
    const t = Math.max(...each(t0, ''));
    const p = parts[n];
    const { x, h } = STEPS[n];
    c.told.push(`answers ${n}`);
    show(t, 'gift');
    p.z.to(t, 0.7, 0.36);
    let at = t + 0.75;
    const sides = shuffled([-1, 1] as const, roll);
    p.hip.to(at - 0.3, -0.4, 5.5, 1);
    p.lean.to(at - 0.3, 0.62, 5.5, 1);
    for (const side of sides) {
      // His right for whoever stands to his right, and his left for the other.
      p.x.to(at - 0.35, 0.6, side * 0.26);
      const [from, to] = [at + 0.45, at + 0.45 + some(0.9, 1.3)];
      c.gifts.push({ n, side, at: [x + side * 0.5, h + 0.24, 1.0], from, to });
      minds(n, at - 0.1, to, x + side * 0.5, 1.6, 1.25);
      hears(from, 'clap', x);
      at = to + 0.35;
    }
    p.smile.to(t + 0.6, 1);
    p.open.to(t + 1.4, 0.45);
    p.open.to(at, 0.1);
    p.hip.to(at - 0.1, 0, 6, 0.85);
    p.lean.to(at - 0.1, 0, 6, 0.9);
    p.z.to(at + 0.1, 0.7, 0);
    p.x.to(at + 0.1, 0.7, 0);
    stirs(t + 1, at, 0.6);
    c.roars.push(t + 0.9);
    for (const k of [0, 1, 2]) if (k !== n) {
      busy(k, one([0, 1]), t + some(0, 0.5), at + 0.6, suits(k, ['wave', 'point', 'fist', 'heart']), 0.5);
      ready[k] = at + 0.8;
    }
    ready[n] = at + 0.95;
    return Math.max(...ready);
  };

  // ---- how it ends -----------------------------------------------------------------
  const ends = (from: number, to: number, what: Closer, n: number): void => {
    c.closer = { what, n, from, to };
    c.told.push(`${what} ${n}`);
    c.bursts[1] = from + 0.2;
    c.roars.push(from);
    stirs(from, from + 3.2, 1);
    hears(from + 0.2, 'pop', STEPS[n].x);
    hears(from + 0.5, 'shout', STEPS[n].x);
    show(from - 0.6, 'closer');
  };
  const others = (n: number, from: number, to: number): void => [0, 1, 2].filter(k => k !== n).forEach((k, q) => {
    if (q) attends(k, n, from, to);
    else {
      busy(k, one([0, 1]), from, to, suits(k, ['fist', 'point', 'wave']), 0.4);
      ready[k] = to + 0.3;
    }
  });
  const closes = (what: Exclude<Closer, 'lifted'>, n: number, t0: number): number => {
    const t = Math.max(...each(t0, ''));
    const p = parts[n];
    const { x, h } = STEPS[n];
    if (what === 'cap') {
      // Off his head, down past his hip, and up and away to them.
      p.capped.to(t + 0.1, 0.45, 0);
      const go = t + 1.35;
      p.hands[1].much.to(t, 0.3, 1);
      hand(n, 1, t + 0.55, { ahead: 0.1, up: 0.95, out: 0.4, grip: 0.9 }, 9, 0.9);
      p.lean.to(t + 0.6, 0.14);
      hand(n, 1, go - 0.16, { ahead: 0.5, up: 1.75, out: 0.2, grip: 0.4 }, 20, 0.6);
      p.lean.to(go - 0.1, -0.04);
      p.thrown = { from: go, to: go + 0.85, at: [x + 0.5, 2.06, 1.14] };
      hand(n, 1, go + 0.9, { ...FREE, grip: 0.7 });
      p.hands[1].much.to(go + 0.9, 0.4, 0);
      minds(n, t + 0.6, go + 2.2, x + 0.5, 1.9, 1.2);
      p.smile.to(t, 1);
      ends(t, go + 2.6, what, n);
      c.roars.push(go + 0.7);
      busy(n, 0, go + 1.1, go + 3.4, ['point', 'fist'], 0.2);
      hop(n, go + 1.3, 0.1);
      others(n, t + 0.3, go + 2.6);
      ready[n] = go + 3.5;
    } else if (what === 'jump') {
      p.z.to(t, 0.7, 0.5);
      const go = t + 1.15;
      for (const k of [0, 1] as const) {
        p.hands[k].much.to(go - 0.5, 0.3, 1);
        hand(n, k, go - 0.5, { ahead: -0.1, up: 1.1, out: 0.4, grip: 0.4 }, 9, 0.9);
        hand(n, k, go - 0.05, { ahead: 0.2, up: 1.85, out: 0.45, grip: 0.2 }, 13, 0.7);
        // Round the necks of the two beside him.
        hand(n, k, go + 0.7, { ahead: 0.02, up: 1.42, out: 0.46 }, 8, 0.9);
      }
      const long = Math.sqrt((2 * 0.24) / 9.81) + Math.sqrt((2 * (h + 0.24)) / 9.81);
      p.z.to(go - 0.06, long + 0.12, 1.3);
      hop(n, go, 0.24, -h, long);
      p.open.to(go - 0.2, 0.9);
      p.open.to(go + 1.8, 0.2);
      p.smile.to(go, 1);
      ends(t, go + 5, what, n);
      for (let q = go + long + 0.6; q < go + 3.6; q += 0.46) hop(n, q, 0.06);
      minds(n, go + 1.2, go + 3.4, x + one([-1, 1]), 1.6, 2);
      laughs(n, go + 1, go + 3.8);
      others(n, t + 0.4, go + 3.6);
      for (const k of [0, 1] as const) p.hands[k].much.to(go + 4.2, 0.5, 0);
      ready[n] = go + 4.8;
    } else {
      // Down on the edge of the step, his legs over it.
      const all_ = what === 'sits' ? [0, 1, 2].filter(k => k === n || tempers[k] !== 'sulk') : [n];
      for (const k of all_) {
        const at = t + (k === n ? 0 : some(0.5, 1.3));
        const q = parts[k];
        q.x.to(at, 0.8, -0.06);
        q.z.to(at, 1.05, 0.68);
        q.sits.to(at + 0.35, 0.95, 1);
        q.lean.to(at + 0.2, 0.3, 5, 1);
        q.lean.to(at + 1.1, 0.06, 5, 1);
        ready[k] = at + 1.6;
      }
      if (what === 'sits') {
        ends(t + 0.2, t + 5.5, what, n);
        others(n, t + 1.9, t + 5.4);
        busy(n, 1, t + 1.8, t + 5.4, ['wave', 'heart', 'point'], 0.3);
        ready[n] = t + 5.5;
      } else {
        // On to the shoulders of two of his own, who have backed up to the step for it.
        const up = t + 1.7;
        p.raised.to(up, 0.7, 1.5 - h);
        p.raised.to(up + 0.9, 0.5, 1.62 - h);
        p.z.to(up + 0.1, 0.7, 1.06);
        // Not for ever: back on to the edge, and there he sits.
        p.raised.to(up + 8.6, 0.7, 0);
        p.z.to(up + 8.6, 0.7, 0.68);
        c.borne = [up, up + 8.6];
        p.x.to(up, 0.6, 0);
        ends(t + 0.3, up + 8, what, n);
        for (const k of [0, 1] as const) {
          p.hands[k].much.to(up + 0.3, 0.3, 1);
          hand(n, k, up + 0.3, { ahead: 0.12, up: 1.88, out: 0.36, grip: k ? 1 : 0.2 }, 8, 0.65);
          busy(n, k, up + 1.4 + 0.5 * k, up + 4.8, ['fist', 'wave', 'shake'], 0.2);
        }
        p.open.to(up + 0.3, 0.8);
        laughs(n, up + 1.2, up + 3.4);
        others(n, t + 0.8, up + 3.8);
        ready[n] = up + 8.8;
      }
    }
    return Math.max(...ready);
  };

  // ---- one after another
  const LIFT = begins();
  c.press = LIFT + 0.8;
  let t = ((at: number): number => {
    const down = lift(at);
    const done = all(greet(down));
    const [a, b] = c.shakes;
    const turn = (a.to + b.from) / 2 - 0.1;
    // Upright one after the other: the winner for longest.
    const from = c.shots.tall[c.shots.tall.length - 1].at;
    const to = a.from - 0.35;
    ([['two', 0.46], ['three', 0.73]] as const).forEach(([what, k]) => c.shots.tall.push({ at: from + (to - from) * k, what }));
    c.shots.tall.push({ at: to, what: a.n === 1 ? 'hand2' : 'hand3' }, { at: turn, what: b.n === 1 ? 'hand2' : 'hand3' });
    return done;
  })(LIFT);
  const { mine, rival } = story;
  const who = mine < 0 ? 0 : mine;
  /** What nobody else's race would have. */
  const tells: ((t: number) => number)[] = [];
  if (mine === 0 && (story.first || title) || tempers[0] === 'wild' && roll() < 0.25) tells.push(q => overcome(0, q));
  if (mine >= 0 && story.gained > 7) tells.push(q => banter(mine, mine ? 0 : one([1, 2]), q, story.gained));
  else if (mine >= 0 && rival >= 0) tells.push(q => (rival < mine || story.gap < 1 ? banter(rival, mine, q) : banter(mine, rival, q)));
  else if (story.mates) tells.push(q => banter(story.mates![0], story.mates![1], q));
  if (!tells.length) tells.push(one([(q: number) => banter(0, one([1, 2]), q), (q: number) => banter(one([1, 2]), 0, q), loose]));
  const acts = shuffled([...tells.slice(0, 2), (q: number) => answers(who, q)], roll);
  if (tells.length === 1 && roll() < 0.4) acts.push(loose);
  for (const act of acts) t = act(t);
  show(t, 'crew');
  t = spray(t);
  const sad = tempers.includes('sulk');
  const ways: Closer[] = title ? ['shoulders'] : sad ? ['cap', 'jump', 'shoulders'] : ['cap', 'jump', 'shoulders', 'lifted', 'sits'];
  const what = one(ways);
  if (what === 'lifted') t = photo(t, true);
  else {
    t = photo(t);
    t = closes(what, what === 'cap' ? who : 0, t);
  }

  // ---- and a rest, which goes round
  c.from = t = all(t + 1);
  c.until = t + 30;
  show(t + 0.5, 'rest');
  for (const n of [0, 1, 2]) {
    parts[n].smile.to(t, 0.6);
    parts[n].smile.to(c.until - 1, 0.6);
  }
  // Calm: one of them at a time, the next as the last has done.
  for (let q = t - 0.8, n = one([0, 1, 2]); q < c.until - 4; q += some(2.3, 3)) {
    n = (n + one([1, 2])) % 3;
    busy(n, one([0, 1]), q, q + some(2.9, 3.8), suits(n, ['wave', 'point', 'heart', 'hip', 'wave', 'fist']), 0.3);
  }
  // Somebody has always an eye for somebody else.
  for (let q = LIFT + 1.2; q < c.until - 1.5;) {
    const long = Math.min(some(1.5, 3), c.until - 0.6 - q);
    const pair = rival >= 0 && mine >= 0 && roll() < 0.4 ? [mine, rival] : one([[0, 1], [0, 2], [1, 2], [0, 1], [0, 2]]);
    const [a, b] = roll() < 0.5 ? pair : [pair[1], pair[0]];
    if (!c.talks.some(k => k.from < q + long && k.to > q)) c.talks.push({ a, b, from: q, to: q + long });
    q += long + some(0.05, 0.5);
  }
  // Paper crackles for as long as it is in the air: nothing is heard after that. In order, for whoever plays them.
  for (const q of c.photos) for (const [k, x] of [[0, -2.4], [0.31, 1.7], [0.74, 0.4]] as const) hears(q[0] + 0.3 + k, 'photo', x);
  c.cues.sort((a, b) => a.at - b.at);
  for (const tall of [false, true]) varied(tall ? c.shots.tall : c.shots.wide, c.until, tall, c.closer.what === 'cap' || c.closer.what === 'lifted' ? Infinity : c.closer.from, c.closer.what === 'sits' || c.closer.what === 'shoulders');
  return c;
}

/** No picture stands for longer than this: something else comes between, and then it, or another like it, is back. */
const LONGEST = 5.8;
const BETWEEN: Partial<Record<View, readonly View[]>> = {
  close: ['crew', 'stand', 'over'], whole: ['one', 'crew', 'close'], one: ['whole', 'crew'], two: ['whole'], three: ['whole'], bottles: ['hit'], hit: ['bottles'], flags: ['climb'], over: ['close'], gift: ['stand', 'whole'], crew: ['whole'],
  photo: ['round'], round: ['photo', 'stand'], closer: ['crew', 'closer', 'stand'], stand: ['whole', 'rest'], hand2: ['whole'], hand3: ['whole'], given: ['one'], rest: ['close', 'crew', 'closer', 'stand', 'whole']
};
/** From `down` on there is nobody on the top step to stand behind or to look up at; and if he `sits` on its edge, as he does once his men have let him down again, or is on their shoulders, his back is all there is to be seen of a picture of his crew. */
function varied(list: Shot[], until: number, tall: boolean, down: number, sits: boolean): void {
  let n = 0;
  for (let k = 0; k < list.length; k++) {
    const { at, what } = list[k];
    const end = list[k + 1]?.at ?? until;
    const fit = BETWEEN[what]?.filter(v => v !== what && !(tall && v === 'close') && !(end > down && (v === 'over' || v === 'one' || v === 'close' || (sits && v === 'crew'))));
    if (end - at <= LONGEST || !fit) continue;
    const others: readonly View[] = fit.length ? fit : ['stand'];
    // Halves, where it is short of two whole ones.
    const next = end - at < LONGEST * 1.6 ? at + (end - at) * 0.56 : at + LONGEST * 0.85;
    // Nor the one that comes after it, if there is any other.
    const free = others.filter(v => v !== list[k + 1]?.what);
    list.splice(k + 1, 0, { at: next, what: (free.length ? free : others)[n++ % (free.length || others.length)] });
  }
}

/** How much of the noise of the stands is let through at a moment: they hold their breath while the flags go up, and are heard the more when the cups do. */
export function hushOf(c: Ceremony, time: number): number {
  const [from, to] = c.flags;
  const u = roundOf(c, time);
  return to > from ? 1 - 0.72 * during(from - 0.6, to, 1.2, u) : 1;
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
  /** The middle of the lower edge of his helmet once it is off, how far it has come off (0 on his head), and which way it looks. */
  lid: { at: P3; off: number; turn: number; tip: number };
  /** His cap, by its lower edge: 1 is on his head, 0 wherever `at` says; and whether he has let go of it for good. */
  cap: { at: P3; on: number; turn: number; tip: number; gone: 0 | 1 | 2 };
}
/** Where whoever hands a cup up has it. */
export function handedUp(c: Ceremony, n: number, u: number): P3 {
  const k = smooth(c.parts[n].gives - 1.05, c.parts[n].gives - 0.15, u);
  return [STEPS[n].x, 1.02 + (STEPS[n].h + 0.3 - 1.02) * k, 1.08 + (GIVEN - 1.08) * k];
}
/** Where a head is, or as good as: who looks at somebody looks there. */
function faceOf(c: Ceremony, n: number, u: number): P3 {
  const p = c.parts[n];
  return [STEPS[n].x + p.x.at(u), STEPS[n].h + airborne(p.leaps, u) + p.raised.at(u) - 0.86 * p.sits.at(u) + 1.62 * c.story.tall[n], p.z.at(u) + 0.1];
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
  const [up, bent, carried, stood, takes, sip] = [p.up, p.bent, p.carried, p.stood, p.takes, p.sip].map(r => r.at(u));
  const [given, sits, raised, aimed] = [p.given, p.sits, p.raised, p.aimed].map(r => r.at(u));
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
  const still = c0.flags[1] ? during(c0.flags[0] - 0.4, c0.flags[1], 0.4, u) : 0;
  const x = (n ? s.x - out * 0.62 * meets : 0.56 * (two - one)) + p.x.at(u) + shifts * (1 - bent) * (1 - meets) * (1 - 0.8 * still) * (1 - sits) + 0.035 * round * Math.sin(time * 1.9);
  const z = 0.06 * meets + p.z.at(u);
  const faces = Math.PI / 2 - up * (n ? 0.12 * Math.sin(time * 0.6 + n) : 0.18 * Math.sin((time - p.gives) * 0.8)) + (n ? out * 0.95 * meets : 0.95 * (one - two)) + p.turn.at(u);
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
  const hip = 0.932 - 0.34 * bent - 0.43 * sits + p.hip.at(u) + Math.sin(time * 1.5 + n * 2.1) * 0.006;
  const lean = 0.02 - (n ? 0 : 0.07 * up) + 0.62 * bent + (n ? 0.05 : 0.2) * meets + p.lean.at(u) + 0.05 * round;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  // On the stairs until he is up, and then on his step, over its edge, or higher than that.
  const feet = (u < p.arrives ? underfoot(x, z) : s.h) + high + raised - 0.43 * sits;
  /** From here his chest and all that goes with it are as far up as on anybody who stands. */
  const h0 = feet - 0.43 * sits;
  const tall = c0.story.tall[n];
  const put = (left: number, y: number, ahead: number): P3 => [x + cos * ahead + sin * left, h0 + y * tall, z + sin * ahead - cos * left];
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
  const DOWN: P3 = [0.32, 0.03 / tall, 0.46];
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
    // Out of the way of his face, which comes up at the same time.
    cup.at[2] += 0.16 * Math.sin(Math.PI * given);
    cup.turn = 0;
  }
  const ears = ([1, -1] as const).map((q): P3 => {
    if (theirs) return [cup.at[0] + q * c.ear, cup.at[1] + c.up, cup.at[2]];
    const [tc, ts] = [Math.cos(tilt), Math.sin(tilt)];
    return put(at[0] + q * c.ear * tc - c.up * ts, at[1] + q * c.ear * ts + c.up * tc, at[2]);
  });
  // ---- the bottle, on the step at his right foot until he has it by the neck
  const opens = p.opens.at(u);
  // From out before him to upside down at his lips, by way of straight up.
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
  const steep = (1 - sip) * pitch + sip * (Math.PI + 0.36);
  const way: P3 = [cos * Math.cos(steep) * takes, Math.sin(steep) * takes + 1 - takes, sin * Math.cos(steep) * takes];
  const long = Math.hypot(...way);
  for (let q = 0; q < 3; q++) way[q] /= long;
  const NECK: P3 = [-0.3, (0.03 + BOTTLE.neck) / tall, 0.46];
  const lips: P3 = [-0.01, 1.625, 0.245];
  const neck = put(...mix(NECK, mix([-0.06, 1.2 + 0.05 * Math.sin(time * 34) * p.shakes.at(u), 0.4], lips, sip), takes));
  const held = has ? neck : ([s.x + NECK[0], s.h + NECK[1] * tall, NECK[2]] as P3);
  const bottle = { at: held.map((v, q) => v - way[q] * BOTTLE.neck) as P3, way: has ? way : ([0, 1, 0] as P3), open: opens };
  // ---- the hands
  let left: P3 | null;
  let right: P3 | null;
  let grip: [number, number];
  const own = p.hands.map((f, k) => ({ much: f.much.at(u), at: put((k ? -1 : 1) * f.out.at(u), f.up.at(u), f.ahead.at(u)), grip: clamp(f.grip.at(u), 0, 1) }));
  /** The helmet is in his hands: both of them, or it is by his side in one. */
  const holds = p.sets.at(u);
  const lifted = p.lifts.at(u);
  const lowered = p.lowers.at(u);
  const lid = mix(mix([0, 1.53, 0.03], [0, 1.88, 0.07], lifted), p.helmet ? [0, 1.0, 0.34] : [0.34, 0.74, 0.05], lowered);
  const spot: P3 = [s.x + (n === 2 ? 0.7 : -0.7), s.h + 0.02, 0.4];
  const lidAt = holds === 1 ? spot : mix(put(...lid), spot, holds);
  lidAt[2] += 0.12 * Math.sin(Math.PI * holds);
  const reaches = p.helmet ? smooth(p.liftsAt - 0.42, p.liftsAt - 0.05, u) : 1;
  const capped = p.capped.at(u);
  const picked = p.picks.at(u);
  /** With it before his chest in his right hand, or on its way between there and his head. */
  const rim = mix([-0.13, 1.2 + 0.06 * still, 0.27], [-0.07, 1.76 - 0.1 * lean, 0.15], smooth(0, 0.6, capped));
  if (holds < 1 && reaches > 0) {
    const at = (q: number): P3 => mix(own[q < 0 ? 1 : 0].much > 0.02 ? own[q < 0 ? 1 : 0].at : put(q * 0.24, 0.85, 0.08), [lidAt[0] + q * 0.142 * sin, lidAt[1] + 0.09, lidAt[2] - q * 0.142 * cos], reaches);
    left = at(1);
    right = p.helmet ? at(-1) : own[1].much > 0.02 ? own[1].at : null;
    grip = [0.35, p.helmet ? 0.35 : own[1].grip];
  } else if (picked > 0 && capped < 1 && !p.thrown) {
    left = bent > 0.5 ? put(0.26, 0.55, 0.3) : null;
    right = mix(put(...rim), own[1].at, own[1].much);
    grip = [0.6, 0.85];
  } else if (theirs) {
    // Down for it with both hands, or nothing in them yet.
    const wants = u > p.gives - 0.5;
    left = wants ? ears[0] : own[0].much > 0.02 ? own[0].at : null;
    right = wants ? ears[1] : own[1].much > 0.02 ? own[1].at : null;
    grip = wants ? [0.7, 0.7] : [own[0].grip, own[1].grip];
  } else if (has) {
    // One round the neck with the thumb over it, and the other under its foot once it is up.
    right = neck;
    left = takes > 0.6 ? (bottle.at.map((v, q) => v + way[q] * 0.05) as P3) : bent > 0.4 ? put(0.3, 0.55, 0.32) : null;
    grip = [0.55, 0.9];
    // An arm before his eyes, for as long as he can stand it.
    if (p.guards.at(u) > 0.5) left = put(0.02, 1.7, 0.27);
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
  if (raised > 0.1 && n === 0 && c0.closer.what === 'lifted') {
    left = own[0].at;
    right = own[1].at;
    grip = [own[0].grip, own[1].grip];
  } else if (n && c0.closer.what === 'lifted' && c0.parts[0].raised.at(u) > 0.02) {
    // One hand on his knee and one on his shin, each on his own side.
    const top = STEPS[0].h + c0.parts[0].raised.at(u) + 0.07;
    const knee: P3 = [out * 0.3, top - 0.15, 0.3];
    const shin: P3 = [out * 0.28, top - 0.45, 0.33];
    [left, right] = n === 1 ? [knee, shin] : [shin, knee];
    grip = [0.6, 0.6];
  } else if (round > 0.5) {
    // Behind the neck of whoever is beside him, and on his far shoulder.
    const top = STEPS[0].h + SHOULDER * tall + 0.05;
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
  // One of those below has his hand, and where it is is the same for both.
  for (const g of c0.gifts) if (g.n === n && u > g.from - 0.4 && u < g.to + 0.12) {
    const at: P3 = [g.at[0], g.at[1] + 0.04 * Math.sin((u - g.from) * 13) * during(g.from, g.to - 0.3, 0.2, u), g.at[2]];
    if (g.side < 0) [right, grip] = [at, [grip[0], 0.72]];
    else [left, grip] = [at, [0.72, grip[1]]];
  }
  // ---- what he sees, and what he makes of it
  const other = STEPS[n ? 0 : now?.n ?? 1];
  const beat = (time * 0.31 + n * 0.37) % 1;
  const greeted = meets > 0.3 || (n > 0 && one + two > 0.3);
  let look: P3 = bent > 0.35 ? put(0, 0, 0.5)
    : greeted ? [other.x * (n ? 1 : 0.68) + (n ? 0.5 * (two - one) : 0), other.h + 1.68, 0.1]
      : round > 0.4 ? [beat > 0.75 ? -out * 0.5 : Math.sin(time * 0.35 + n) * 1.5, 2.6, beat > 0.75 ? 1 : 7]
        : goal && aimed > 0.5 ? (p.guards.at(u) > 0.3 ? put(1.2, 1, 1) : goal)
          : theirs ? (u > p.gives - 1.4 ? cup.at : holds < 0.4 && lowered === 1 && p.helmet ? [s.x + 1.2, 2.2, 6] : still > 0.3 ? [s.x * 0.5 + 0.4 * n, 5, 9] : u < p.arrives ? [s.x * 0.4, s.h + 1.7, n ? 1.5 : 5] : [s.x + Math.sin(time * 0.47 + n) * 3, 1.9, 6])
          : n === 0 ? (up > 0.5 ? [Math.sin((time - p.gives) * 0.8) * 3.2, s.h + 2.4, 6] : alone ? [Math.sin(time * 0.47) * 3, 1.6, 6] : [0, s.h + 1.2, 0.7])
            : up < 0.4 && !alone && !carried ? [s.x, s.h + 1, 0.6] : beat > 0.72 ? [0, 2.9, 0.4] : [s.x - out * (beat > 0.4 ? 3 : -2.5), s.h + 1.5, 7];
  let speaks = 0;
  if (!greeted && bent < 0.35 && !goal && !theirs) for (const k of c0.talks) {
    if (u < k.from || u > k.to) continue;
    const half = (k.from + k.to) / 2;
    if (k.a === n || k.b === n && u > k.from + 0.25) {
      look = faceOf(c0, k.a === n ? k.b : k.a, u);
      // First the one and then the other.
      speaks = during(k.from + 0.2, half, 0.15, u) * Number(k.a === n) + during(half + 0.2, k.to - 0.2, 0.15, u) * Number(k.b === n);
    } else if (u > k.from + 0.4 && u < half + 0.2) look = faceOf(c0, k.a, u); // And the third of them listens for a moment.
  }
  const minded = p.minds.at(u);
  if (minded > 0 && bent < 0.35 && !greeted) look = mix(look, [p.sees[0].at(u), p.sees[1].at(u), p.sees[2].at(u)], minded);
  const ways = TEMPERS[p.temper];
  const merry = p.laughs.at(u);
  // A laugh comes in bursts and shakes the shoulders; somebody who speaks has his mouth open every other moment.
  const ha = merry * Math.max(0, Math.sin(time * 2.1 + n * 1.7) + 0.55) * (0.5 + 0.5 * Math.sin(time * 26 + n));
  const mood = {
    smile: clamp(Math.max(ways.least * (1 - still), p.smile.at(u) * (merry > 0.3 ? 1 : ways.smile)), 0, 1),
    open: clamp(p.open.at(u) * ways.open * (0.85 + 0.15 * Math.sin(time * 4.1 + n)) + 0.6 * ha + 0.3 * merry + speaks * (0.18 + 0.2 * Math.sin(time * 11 + n) * Math.sin(time * 6.3)), 0, 1),
    strain: clamp(p.strain.at(u), 0, 1)
  };
  const flown = p.thrown && u > p.thrown.from;
  let hat: Winner['cap'];
  if (flown) {
    // Turning flat, in an arc, from his hand into another one.
    const { from, to, at: there } = p.thrown!;
    const q = clamp((u - from) / (to - from), 0, 1);
    const at = mix([s.x - 0.2, s.h + 1.75, p.z.at(from) + 0.5], there, q);
    at[1] += 4 * q * (1 - q) * 0.75;
    hat = { at, on: 0, turn: 9 * q, tip: 0.5 * Math.sin(q * 9), gone: q < 1 ? 1 : 2 };
  } else {
    const lies: P3 = [s.x + (n === 2 ? 0.62 : -0.62), s.h + 0.02, 0.64];
    const inHand = p.thrown && right ? right : put(...rim);
    hat = { at: mix(lies, [inHand[0], inHand[1] - 0.05, inHand[2] + 0.02], picked), on: smooth(0.6, 1, capped), turn: Math.PI / 2 - a, tip: 1.25 * picked * (1 - smooth(0.1, 0.6, capped)), gone: 0 };
  }
  return {
    up, cup, bottle,
    lid: { at: lidAt, off: lifted, turn: (Math.PI / 2 - a) * (1 - holds) - 0.35 * (n - 1) * holds, tip: 0.35 * lifted * (1 - lowered) },
    cap: hat,
    pose: {
      x, y: feet + 0.02, z, a, hip: hip + 0.008 * ha, lean: lean + 0.05 * ha, step: 0, run: Math.max(0.09 * Math.min(1, goes * 1.5), 0.16 * p.run.at(u)), left, right, grip, look, mood,
      sit: sits > 0.45
    }
  };
}
