/**
 * The podium: the three stand on their steps with their cups in their hands, lift them once, and after a cut they stand there and talk. That is all of it, on
 * purpose: nobody climbs, bends, sprays or waves. What their bodies do was recorded (`motion.ts`); this says which recording, where the cups go, who looks at
 * whom, what is seen and when. DOM-free, and in the podium's own metres: x to the right of whoever is looking, z towards them. Those at the foot of it are in
 * `fans.ts`.
 */
import { clamp } from '../engine/math';
import type { Hold, P3, Take } from './gl/figure';
import { dice, shuffled } from './keys';
import { AT, ARM, eased, facesOf, moment, steadies, turnHead, WIDE, type Recorded, type Takes } from './motion';

/** Winner, second, third: where each step is, how high and how wide. */
export const STEPS = [{ x: 0, h: 1.42, w: 1.9 }, { x: -1.95, h: 1.16, w: 2 }, { x: 1.95, h: 1, w: 2 }] as const;
export const DEEP = 1.5;
/** The stairs: the winner's comes up from behind, the other two's from either side. How many risers and how deep each tread is. */
export const STAIRS = [{ risers: 6, tread: 0.27 }, { risers: 5, tread: 0.27 }, { risers: 4, tread: 0.27 }] as const;
/** How high each cup is, and how wide its foot is from the middle: the winner's and the two smaller ones. */
export const CUPS = [{ tall: 0.5, foot: 0.17 }, { tall: 0.36, foot: 0.12 }, { tall: 0.36, foot: 0.12 }] as const;

export interface Story {
  /** Which of the three is the player, or -1. */
  mine: number;
  /** A season that was won, and not only a race. */
  title: boolean;
  /** How tall each of them is, one being the figure as modelled. */
  tall: readonly [number, number, number];
}
export const PLAIN: Story = { mine: -1, title: false, tall: [1, 1, 1] };

/** `wide` is the way in, `close` all three, `one`, `two` and `three` each by himself on an upright screen, `stand` from up in it, `whole` the three and what is round them, and `rest` goes slowly to and fro. */
export type View = 'wide' | 'close' | 'one' | 'two' | 'three' | 'stand' | 'whole' | 'rest';
export const OWN = ['one', 'two', 'three'] as const;
interface Shot { at: number; what: View }
/** Something to be heard, and how far to one side. */
export interface Cue { at: number; what: 'pop'; x: number }
export interface Ceremony {
  story: Story;
  /** When each of them sets off with his cup. */
  lifts: [number, number, number];
  /** Which way round the two beside the winner wear their recording, and from how far into it each of the three stands. */
  begins: [number, number, number];
  /** Who has an eye for whom, from when to when; whoever is looked at looks back. */
  talks: { a: number; b: number; from: number; to: number }[];
  /** When paper is thrown up, and what is heard. */
  bursts: [number, number];
  cues: Cue[];
  shots: { wide: Shot[]; tall: Shot[] };
  /** From `from` on it goes round, until `until`. */
  from: number;
  until: number;
}

/** The winner's own time through the recording of somebody lifting a weight: it settles in his hands, goes up, and is held for longer than it was. After that it is cut. */
const LIFT = { at: 1.1, press: 0.3, peak: 2.1, lasts: 2, held: 2.5 } as const;
/** When the cups are up, and when the picture goes on to what comes after. */
const UP = LIFT.at + LIFT.lasts;
export const CUT = UP + 2.3;
const wound = (t: number): number => (t < LIFT.at ? (t / LIFT.at) * LIFT.press
  : t < UP ? LIFT.press + ((t - LIFT.at) / LIFT.lasts) * (LIFT.peak - LIFT.press)
    : LIFT.peak + Math.min(1, (t - UP) / (CUT - UP)) * (LIFT.held - LIFT.peak));
/** How high the hands are in that recording at a moment of it, over where they began: from 0 to 1. The cups go by that and by nothing else, so that they have the weight of it. */
const highs = new WeakMap<Recorded, Float32Array>();
export function pressed(r: Recorded, t: number): number {
  let list = highs.get(r);
  if (!list) {
    // Shoulder to wrist, by how steep the two halves of an arm are.
    const high = (k: number): number => [0, 1].reduce((sum, n) => sum + r.rows[k * WIDE + AT.arms + n * ARM + 1] * 0.29 + r.rows[k * WIDE + AT.arms + n * ARM + 4] * 0.25, 0);
    const [low, top] = [high(Math.round(LIFT.press * r.fps)), high(Math.round(LIFT.peak * r.fps))];
    // It never comes down again on its way, as it did for a moment in the recording, and the last of it is no jerk: that bar was lighter than it looked.
    let most = 0;
    const rises = Array.from({ length: r.count }, (_, k) => (most = Math.max(most, clamp((high(k) - low) / (top - low), 0, 1))));
    const SMOOTH = Math.round(0.22 * r.fps);
    list = Float32Array.from(rises, (_, k) => {
      let [sum, all] = [0, 0];
      for (let q = -SMOOTH; q <= SMOOTH; q++) {
        const much = SMOOTH + 1 - Math.abs(q);
        sum += rises[clamp(k + q, 0, r.count - 1)] * much;
        all += much;
      }
      return sum / all;
    });
    highs.set(r, list);
  }
  const k = clamp(t * r.fps, 0, r.count - 1.001);
  return list[Math.floor(k)] + (list[Math.floor(k) + 1] - list[Math.floor(k)]) * (k % 1);
}

/** No picture of it stands for longer than this. */
const LONGEST = 5.8;

export function createCeremony(seed: number, story: Story = PLAIN): Ceremony {
  const roll = dice(seed);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const own = OWN[Math.max(0, story.mine)];
  const [second, third] = shuffled([some(0.25, 0.4), some(0.5, 0.75)], roll);
  const until = CUT + 4 * LONGEST;
  const c: Ceremony = {
    story, lifts: [0, second, third], begins: [some(0, 3), some(0, 3), some(3.5, 7)], talks: [],
    bursts: [UP - 0.5, UP + 0.6], cues: [{ at: UP - 0.5, what: 'pop', x: -3 }, { at: UP + 0.6, what: 'pop', x: 3 }], from: CUT, until,
    shots: {
      wide: [{ at: 0, what: 'wide' }, { at: 1.5, what: 'close' }, { at: CUT, what: 'whole' }],
      tall: [{ at: 0, what: 'wide' }, { at: 1.5, what: own }, { at: CUT, what: 'whole' }]
    }
  };
  const [a, b] = shuffled(['rest', 'stand'] as const, roll);
  for (const [list, near] of [[c.shots.wide, 'close'], [c.shots.tall, own]] as const) [near, a, b].forEach((what, k) => list.push({ at: CUT + (k + 1) * LONGEST, what }));
  // Whoever stands beside the winner talks to him, and never past him to the other one. It is over before all this goes round.
  for (let q = CUT + some(0, 0.5); q < until - 5;) {
    const long = Math.min(some(3.2, 4.4), until - 1 - q);
    const other = story.mine > 0 && roll() < 0.6 ? story.mine : roll() < 0.5 ? 1 : 2;
    const [from, to] = roll() < 0.5 ? [0, other] : [other, 0];
    c.talks.push({ a: from, b: to, from: q, to: q + long });
    q += long + some(1.2, 2.4);
  }
  return c;
}

/** Where in all that a moment is. */
export const roundOf = (c: Ceremony, time: number): number => (time < c.until ? time : c.from + ((time - c.from) % (c.until - c.from)));
/** How much of a feast it is for the stands at that moment, 0 to 1: they are up as the cups go up, and sit down again by and by. It happens once, however long anybody stays. */
export const stirOf = (_: Ceremony, time: number): number => 0.55 + 0.45 * eased(LIFT.at, UP - 0.3, time) - 0.55 * eased(CUT + 1, CUT + 5, time);
/** Which picture it is, and from when to when. */
export function shotAt(c: Ceremony, time: number, tall: boolean): { what: View; from: number; to: number } {
  const u = roundOf(c, time);
  const list = tall ? c.shots.tall : c.shots.wide;
  let k = 0;
  while (k + 1 < list.length && list[k + 1].at <= u) k++;
  return { what: list[k].what, from: list[k].at, to: list[k + 1]?.at ?? c.until };
}

/** How far round to somebody's side a head goes before the shoulders would have to come along. */
const ROUND = 1.05;
/** From looking ahead to looking at somebody. */
const TURNS = 1.3;
/** How much of his talking somebody does just now: the one who began it first, and then the other. */
const speaks = (c: Ceremony, n: number, u: number): boolean => c.talks.some(k => u > k.from + 0.5 && u < k.to - 0.3 && (u < (k.from + k.to) / 2 ? k.a : k.b) === n);

/** How high the hips of somebody who just stands are, in lengths of his leg. */
const KNEES = 0.985;
const room = [0, 1, 2].map(() => new Float32Array(WIDE));
/** Somebody on his step: what he wears of a recording, and his cup, whose foot is at `at`. What comes back is good until the next time. */
export interface Winner { take: Take; cup: { at: P3; turn: number; tilt: number }; up: number; smile: number; open: number }

export function celebrates(c: Ceremony, takes: Takes, n: number, time: number): Winner {
  const u = roundOf(c, time);
  const s = STEPS[n];
  const tall = c.story.tall[n];
  const lifting = u < c.from;
  const way = Math.PI / 2;
  // Only the winner presses his up with his whole body; a small cup is a matter of one arm.
  const r = lifting && !n ? takes.lifts : takes.stands;
  const spot = { x: s.x, z: 0, a: way, flip: n === 2 };
  const row = moment(r, lifting && !n ? wound(u) : time + c.begins[n], spot, room[n]);
  if (r === takes.stands) steadies(row, 0.4);
  // And nobody goes as deep into his knees for a cup as for a bar with weights on it.
  else row[AT.hips + 1] += (KNEES * r.legs - row[AT.hips + 1]) * 0.6;
  for (const k of c.talks) if ((k.a === n || k.b === n) && u > k.from && u < k.to) {
    const q = k.a === n ? k.b : k.a;
    // As far as his neck goes round on the shoulders he has just now.
    const on = Math.atan2(row[AT.chest + 5], row[AT.chest + 3]);
    const to = Math.atan2(0.15, STEPS[q].x - s.x) - on;
    const round = on + clamp(Math.atan2(Math.sin(to), Math.cos(to)), -ROUND, ROUND) - facesOf(row);
    const late = k.b === n ? 0.35 : 0;
    turnHead(row, Math.atan2(Math.sin(round), Math.cos(round)) * (eased(k.from + late, k.from + late + TURNS, u) - eased(k.to - TURNS, k.to, u)));
  }
  const up = lifting ? pressed(takes.lifts, wound(u - c.lifts[n])) : 0;
  const out = Math.sin(Math.PI * up);
  /** From the middle of him, wherever that has got to: so far to his left, up from the step and ahead. */
  const put = (left: number, y: number, ahead: number): P3 => [row[AT.hips] + left, s.h + 0.02 + y * tall, row[AT.hips + 2] + ahead];
  const both = !n;
  /** The hand that has it, on the side away from the winner: 1 for the right. */
  const h = n === 2 ? 0 : 1;
  const side = h ? -1 : 1;
  const hold: [Hold | null, Hold | null] = [null, null];
  let at: P3;
  let tilt = 0;
  if (both) {
    // By its foot, from before the belly to over the helmet, and clear of that on the way past. A hand's breadth off the middle: nobody holds one dead centre.
    at = put(0.05 * up, 0.92 + 0.98 * up, 0.36 + 0.12 * Math.min(1, up * 12) - 0.37 * up ** 4);
    for (const k of [0, 1] as const) {
      const q = k ? -1 : 1;
      const wide = CUPS[0].foot + 0.035;
      hold[k] = { at: [at[0] + q * wide, at[1] + 0.02, at[2] - 0.085], much: 1, along: [-q * 0.25, 0.25 * up, 0.95], thumb: [-q * 0.2, 1, 0] };
    }
  } else {
    // By the stem, in the one hand, and up beside his head.
    tilt = -side * 0.1 * up;
    const stem = put(side * (0.2 + 0.14 * up + 0.08 * out), 1.06 + 0.86 * up, 0.34 - 0.24 * up + 0.08 * out);
    at = [stem[0], stem[1] - 0.27 * CUPS[n].tall, stem[2]];
    const along: P3 = [-side * 0.45, 0.1, 0.88];
    hold[h] = { at: [stem[0] + side * 0.07, stem[1], stem[2] - 0.085], much: 1, along, thumb: [0, 1, 0] };
  }
  const grip: [number, number] = both ? [0.55, 0.55] : [h ? 0.6 : 0.9, h ? 0.9 : 0.6];
  const talking = speaks(c, n, u);
  return {
    take: { row, legs: r.legs, hold, grip }, cup: { at, turn: 0, tilt }, up,
    smile: lifting ? 0.95 : 0.65, open: lifting ? 0.45 * up : talking ? 0.2 + 0.2 * Math.sin(time * 11 + n) * Math.sin(time * 6.3) : 0
  };
}
