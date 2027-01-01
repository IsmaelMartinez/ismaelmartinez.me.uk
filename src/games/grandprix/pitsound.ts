/**
 * What a pit stop sounds like: the guns, the jacks, the wheels, the wings and the
 * people. `cues` is the whole of a stop as a list of sounds with their moments on the
 * crew's own clock (`workClock`), so nothing here runs on by itself: a pause, a late
 * crew or a board that stays down holds the sounds as it holds the work.
 *
 * Every sound is made once, sample by sample, and played back as a recording would
 * be, all but the "Go!", which is a man's and comes from a file (`WORDS`, made by
 * `scripts/grandprix/go.py`): a made throat says nothing, and nobody acts on it. The first half of this file has no audio in it and is held by
 * `tests/games/grandprix-pitsound.test.ts`.
 */
import { clamp, seededRng } from '../engine/math';
import { BEAT, BOX, countOf, DONE, LAG, luckOf, MANNERS, LID, moodOf, shoved, snagOf, wingTimes, workClock, type Mood, type Plan } from './change';
import { planOf, stopTime, WHEELS, type Condition, type Job, type Part } from './damage';
import { PIT_LIMIT, pitSide } from './pits';
import type { PitStop, Session } from './race';
import { mendsAt } from './story';
import { RANK, myTurn } from './turns';
import goGood from './assets/crew/go-good.mp3?url';
import goHeld from './assets/crew/go-held.mp3?url';
import goPerfect from './assets/crew/go-perfect.mp3?url';
import goPoor from './assets/crew/go-poor.mp3?url';

/** The word itself, one recording to a take of each noise that says it. Until it is here, or if it never comes, the made one stands in. */
export const WORDS = { shout: [goPerfect], gogo: [goGood], call: [goPoor, goHeld] } as const;
/** What the licence asks to be said. */
export const GO_CREDIT = { text: 'theuncertainman', source: 'https://freesound.org/people/theuncertainman/sounds/402644/', licence: 'https://creativecommons.org/licenses/by/4.0/' } as const;
/** How loud the recording is against the bus: over the engine in its own band, and short of the top with the engine under it (measured). */
const SAID = { shout: 1.8, gogo: 1.8, call: 1.7 } as const;
const isWord = (n: Noise): n is keyof typeof WORDS => n in WORDS;

export type Noise =
  | 'loosen' | 'tighten' | 'jack' | 'drop' | 'thud' | 'hub' | 'click' | 'free' | 'seat' | 'slap' | 'set' | 'ratchet' | 'latch' | 'step' | 'board' | 'clap' | 'shout' | 'horn'
  | 'scrape' | 'heave' | 'hose' | 'scuff' | 'creak' | 'call' | 'gust' | 'splat'
  | 'here' | 'clear' | 'knock' | 'gogo' | 'radio' | 'thump'
  | 'bite' | 'again' | 'oi' | 'slam';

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
  /** Which recording of it, where there is more than one. */
  take?: number;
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
  /** What the crew make of it: the same word their arms go by. */
  mood: Mood;
  /** Which of `MANNERS` the corners have this time. */
  luck?: number;
  /** The corner, by the crew's own count, whose new nut takes the gun twice (`snagOf`). */
  snag?: number;
  /** When the lid in an engine's cover is opened, where the cover stays on (`mendsAt`). */
  mends?: number;
  /** Seconds after it stood still that it began to be pushed to its marks, and that it was there; left out where it was not. */
  push?: readonly [number, number];
  /** There is water under all of it. */
  wet?: boolean;
}

export const goneOf = ({ parts }: Condition): Part[] => (Object.keys(parts) as Part[]).filter(p => !parts[p]);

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
  /** The old wheel over the end of its hub, the line falling away with the gun, the weight of the wheel, and it being turned about on the ground. */
  scrape: 1.12, hose: 1.27, heave: 1.2, scuff: 1.62,
  /** The old wheel on the ground, stood in the lane or laid by the garage, and the new one home on its hub. */
  thud: [1.75, 2.42], hub: 2.05,
  /** From when until when something behind a wheel is mended, if it is. */
  mend: 1.4, roll: 1.62,
  /** A front wing that has to come off first keeps the jack out for longer, and its end is down again before the new one comes: later by however long its wheels are mended. */
  front: { bent: [2, 4.08], gone: [0.96, 3.08] },
  /** Whoever has an old wing walks off with it, and it is put down: a front one, a rear one; and the stub of either. When it is undone and off the pins the crew say (`wingTimes`). */
  away: [1.6, 2.9], set: [3.42, 3.4], stub: [1.74, 1.68],
  /** The new one is fetched, counted from when it is home. */
  fetch: [[-2.86, -1.08], [-2.7, -1.05]],
  /** Called for, taken hold of, and lined up on what it sits on: a front wing is brought without a word. */
  here: [-2.6, -1.78], meet: [[-0.98, -0.32], [-0.88, -0.32]],
  /** The engine's cover off it and, counted back from when the car may go, on it again; and slapped. */
  off: 1.1, on: 2.3, pat: [0.19, 0.34]
} as const;
/** How long tyres alone take. */
const TYRES = 4.4;
/** One gun is heard before the others, and which one is another matter each time: how loud each of the four is, by how far it is from that one. */
const LEAD = [1, 0.64, 0.46, 0.36];
/** As many recordings of these as there are, so that no two stops are the same one. */
const TAKES: Partial<Record<Noise, number>> = { loosen: 3, tighten: 3, clap: 3, drop: 2, clear: 4, call: 2 };
/** What has a slap of water under it in the rain, and how much. */
const SPLASHES: Partial<Record<Noise, number>> = { thud: 1, drop: 1.25, step: 0.45, slap: 0.5, loosen: 0.55, tighten: 0.6, again: 0.6, scuff: 0.6 };
/** What the throat of each call of the count is against the first: a chord, going up, that the board is waited for on. */
export const STEPS = [1, 1.125, 1.26, 1.5] as const;
/** The board is heard a moment before the engine is let go, or it is not heard at all: it is flat steel, high and dry. */
export const LETS = 0.045;
/** Claps wait until the car is out of its own noise. */
const CLAPS = 0.9;
/** Seconds after a perfect stop has gone that they are heard over the radio, and for how long the engine makes room for it. */
const RADIO = [1.5, 0.45] as const;
/**
 * A nut that takes the gun twice (`snagOf`): the first bite stops short, the gun runs away free and somebody shouts; and then the second,
 * which is another sound altogether. Seconds after the first, and what is left of the other guns meanwhile: theirs is the one to be heard.
 */
export const TWICE = { oi: 0.13, again: 0.29, others: 0.5 } as const;

function listOf({ jobs, gone, late, side, mood, luck = 0, snag = -1, mends = 3, push, wet }: Stop): Cue[] {
  const list: Cue[] = [];
  const add = (noise: Noise, at: number, pan = 0, rate = 1, level = 1): void => {
    const cue: Cue = { noise, at, pan, rate, level };
    // The next of them each time, and in another order at another stop.
    const takes = TAKES[noise];
    if (takes) cue.take = (list.length + luck) % takes;
    list.push(cue);
    const splash = wet && SPLASHES[noise];
    if (splash) list.push({ noise: 'splat', at: at + 0.004, pan, rate: rate * (0.9 + 0.07 * (list.length % 4)), level: level * splash });
  };
  const walk = (from: number, until: number, pan: number): void => {
    for (let k = 0; from + k * 0.19 < until; k++) add('step', from + k * 0.19, pan, k % 2 ? 1.04 : 0.95, 0.9);
  };
  const T = stopTime(jobs as Job[]);
  const find = (part: Job['part']): Job | undefined => jobs.find(j => j.part === part);
  const state = (part: Part): 'fine' | 'bent' | 'gone' => (!find(part) ? 'fine' : gone.includes(part) ? 'gone' : 'bent');
  const plan: Plan = { front: state('frontWing'), rear: state('rearWing'), engine: Boolean(find('engine')), wheels: WHEELS.map((_, w) => state(WHEELS[side > 0 ? w : w ^ 1])) };
  const wings = wingTimes(plan);

  // Feet: those who have to come to the car first, those who step in, and those who get out of its way.
  const feet = seededRng(31 + luck);
  for (let at = 0.02; at < (push ? Math.min(late, push[0] + 0.25) : late); at += 0.07 + 0.12 * feet()) add('step', at - late, side * (feet() * 1.1 - 0.3), 0.9 + 0.22 * feet(), 0.7 + 0.4 * feet());
  if (push) {
    // They put their backs into it together, the tyres creak as they turn, and feet slip; and then it is held.
    const [from, till] = [push[0] - late, push[1] - late];
    const long = till - from;
    add('heave', from + 0.02, -0.25, 1, 1);
    if (long > 0.9) add('heave', from + 0.55 * long, 0.25, 0.92, 0.8);
    for (let at = from + 0.08; at < till - 0.1; at += 0.42) add('creak', at, 0.3 * (feet() - 0.5), 0.9 + 0.2 * feet(), 1);
    for (const [u, pan] of [[0.12, -0.6], [0.41, 0.55], [0.74, -0.4]]) add('scuff', from + (u + 0.08 * feet()) * long, pan, 0.88 + 0.24 * feet(), 1);
    add('scuff', till - 0.03, 0.2, 0.8, 0.7);
  }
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
    const gun = snag < 0 ? LEAD[(w + luck * 3) % 4] : snag === w ? 1 : LEAD[1] * TWICE.others;
    const from = lag + (rear ? 0 : wait);
    const on = from + mending[k] + longer;
    const lost = gone.includes(part);
    if (!lost) {
      add('loosen', lag + BEATS.loosen, pan, pitch, LEAD[(w + luck * 3) % 4]);
      // The rim over the end of the hub as it comes, and the line of the gun as that goes to one side; and one of them says what it weighs.
      add('scrape', from + BEATS.scrape, pan, pitch, near);
      add('hose', from + BEATS.hose, pan, 0.9 + 0.2 * (pitch - 0.9), near);
      if ((w + luck) % 4 < 2) add('heave', from + BEATS.heave, pan, 0.86 + 0.5 * (pitch - 0.9), 0.55);
      add('scuff', from + BEATS.scuff, pan, 0.8 + 0.6 * (pitch - 0.9), 0.8 * near);
      add('thud', from + BEATS.thud[w % 2], pan, 0.94 + 0.12 * (pitch - 0.9), near);
    }
    // Whatever is behind the wheel is hammered straight before the new one can go on.
    if (mending[k]) for (let at = lost ? lag + 0.5 : from + BEATS.mend + 0.12; at < on + BEATS.mend - 0.2; at += 0.4) add('ratchet', at, pan, pitch, near);
    // And then it is rolled in.
    if (mending[k]) add('scuff', on + BEATS.roll, pan, 0.84 + 0.6 * (pitch - 0.9), near);
    add('hub', on + BEATS.hub, pan, pitch, near);
    if (snag === w) {
      add('bite', on + BEATS.tighten, pan, pitch, 1);
      add('oi', on + BEATS.tighten + TWICE.oi, pan * 0.6, 1, 1);
      add('again', on + BEATS.tighten + TWICE.again, pan, 0.94, 1);
    } else add('tighten', on + BEATS.tighten, pan, pitch, gun);
  });

  (['frontWing', 'rearWing'] as const).forEach((part, k) => {
    const job = find(part);
    if (!job) return;
    const [rate, level] = k ? [0.88, 0.85] : [1, 1];
    const { off, home, bites } = wings[k ? 'rear' : 'front']!;
    const lost = gone.includes(part);
    // One of them at each end of it, a hair apart.
    const pair = (noise: Noise, at: number, wide: number, up = 1): void => {
      add(noise, at, -wide, rate * up, level);
      add(noise, at + LAG, wide, rate * up * 1.07, level);
    };
    // An air ratchet at either pin, as it comes off and as it goes on.
    bites.forEach(([at]) => {
      // Once the old one is off, whoever is on the garage side has his hands full of that, or of the new one.
      if (at > off && at < home) add('ratchet', at, -0.3, rate * 1.1, level);
      else pair('ratchet', at, 0.3, 1.1);
    });
    add('free', off + 0.01, 0, rate, level);
    if (lost) add('set', BEATS.stub[k], 0.55 * side, rate, level * 0.7);
    else {
      // With two of them to do, the rear one waits for the front one to be off.
      const late = k ? off - 1.04 : 0;
      add('set', late + BEATS.set[k], 0.55 * side, rate, level);
      walk(late + BEATS.away[0], late + BEATS.away[1], 0.45 * side);
    }
    if (k) add('here', home + BEATS.here[lost ? 1 : 0], 0.4 * side, 0.96);
    if (k && !lost) add('here', home + BEATS.here[1], -0.4 * side, 1.12, 0.8);
    BEATS.meet[k].forEach((at, q) => pair('knock', home + at, 0.35 - 0.15 * q));
    walk(Math.max(0.5, home + BEATS.fetch[k][0]), home + BEATS.fetch[k][1], 0.35 * side);
    add('seat', home, 0, rate, level);
    pair('slap', home + DONE.slap, 0.45);
  });

  const engine = find('engine');
  if (engine) {
    const bare = !nose && !find('rearWing');
    const [off, on] = bare ? [BEATS.off, T - BEATS.on] : [0.6, engine.seconds - 1.5];
    if (bare) {
      add('latch', off, 0, 1);
      // The lead off it, the old box out, the new one in and home, the lever over it twice; and the cover, taken hold of from both sides.
      add('click', 1.55, -0.1, 1.2);
      add('knock', BOX.out + 0.03, 0, 1.3);
      add('latch', BOX.in, 0, 1.35, 0.8);
      for (const at of BOX.turns) add('ratchet', at, 0, 1.2);
      for (const s of [1, -1]) add('knock', on - 0.42 + 0.02 * s, 0.2 * s, 1.15, 0.7);
      add('latch', on, 0, 0.86);
    } else {
      // The lid in it: opened, three turns with the hand in there, and slammed; and its catches before and after that.
      add('latch', mends, 0.1, 1.12, 1);
      for (const at of LID.turns) add('ratchet', mends + at, 0.12, 1.2, 1.1);
      add('slam', mends + LID.shut, 0.1);
      for (const at of [mends - 0.75, mends - 0.3, mends + 1.75, mends + 2.35]) if (at > off + 0.3 && at < on) add('ratchet', at, 0.15, 1.35, 0.5);
    }
    if (bare) for (const at of BEATS.pat) for (const s of [1, -1]) add('slap', on + at + 0.02 * s, 0.2 * s, 1.12, 0.8);
  }

  // The count: each corner calls as its arm goes up, a step higher every time, and the board is the last of it.
  WHEELS.forEach((_, k) => {
    const n = countOf(luck)[side > 0 ? k : k ^ 1];
    add('clear', T - BEAT * n, (k % 2 ? 1 : -1) * (k > 1 ? 0.75 : 0.5), 1, 0.88 + 0.04 * (4 - n));
    // A higher throat each time, and never a quicker one: a voice speeded up is a cartoon of one.
    list[list.length - 1].take = 4 - n;
  });
  add('board', T - LETS, -0.2 * side);
  // "Go!", the moment the car may, whatever they make of the stop: how many say it, and how often, is what they make of it.
  add(mood === 'perfect' ? 'shout' : mood === 'good' ? 'gogo' : 'call', T, 0.15 * side);
  if (mood === 'poor' || mood === 'held') list[list.length - 1].take = mood === 'held' ? 1 : 0;
  // What they think of it, once the car is out of its own noise.
  if (mood === 'perfect') {
    add('radio', T + RADIO[0]);
    [0, 0.17, 0.33, 0.52, 0.68, 0.9].forEach((at, k) => add('clap', T + CLAPS + at, side * (0.6 - 0.24 * k), 0.9 + 0.05 * ((k * 3) % 5), 1.1 - 0.09 * k));
  } else if (mood === 'good') {
    // A few of them are content with it.
    [0, 0.21, 0.5].forEach((at, k) => add('clap', T + CLAPS + at, side * (0.5 - 0.35 * k), 0.94 + 0.05 * k, 0.8 - 0.1 * k));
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
/** From when until when a car is pushed to its marks, counted from its standing still, if it is (`shoved`). */
export function spell(off: number, late: number, kept = 0): [number, number] | undefined {
  const all = Math.abs(shoved(off, late, kept, 99));
  if (all < 0.2) return undefined;
  const at = (q: number): number => {
    let t = 0;
    while (t < late + 1 && Math.abs(shoved(off, late, kept, t)) < all * q) t += 0.01;
    return t;
  };
  return [at(0.01), at(0.98)];
}

/** The sounds due after one moment of the crew's clock and up to another, the second included. */
export function due(stop: Stop, from: number, to: number): readonly Cue[] {
  let out: Cue[] | null = null;
  for (const c of cues(stop)) {
    if (c.at > to) break;
    if (c.at > from) (out ??= []).push(c);
  }
  return out ?? NONE;
}

/** The stop of a car that stands there, as its sounds need to know it. */
const stopAs = (p: PitStop, health: Condition, side: 1 | -1, wet: boolean): Stop =>
  ({ jobs: p.jobs, gone: goneOf(health), late: p.late, side, mood: moodOf(p), luck: luckOf(p.off), snag: snagOf(p.off, planOf(health, side < 0)), mends: mendsAt(p, planOf(health, side < 0)), push: spell(p.off, p.late, p.fine ?? 0), wet });

const shaken = new WeakMap<PitStop, readonly Cue[]>();
/** Whatever is done to a car that whoever sits in it feels, by the crew's clock: the jacks, the wheels, and coming down off them. */
export function knocks(p: PitStop, health: Condition, side: 1 | -1): readonly Cue[] {
  let list = shaken.get(p);
  if (!list) shaken.set(p, list = cues(stopAs(p, health, side, false)).filter(c => THUMPS[c.noise]));
  return list;
}

/** How long the engine makes room for a call of the count or for the car coming down, and how much of it is left meanwhile. */
const ROOM = { clear: [0.16, 0.68], drop: [0.12, 0.6] } as const;
const rooms = new WeakMap<PitStop, readonly Cue[]>();
/** What there is left of the player's engine at the crew's clock, from 0 to 1: the revs are up by then, and would cover the last things that have to be heard. */
export function roomAt(p: PitStop, health: Condition, side: 1 | -1): number {
  // The clock of a car that is held stands still, and may stand in the middle of a call.
  if (p.held) return 1;
  let list = rooms.get(p);
  if (!list) rooms.set(p, list = cues(stopAs(p, health, side, false)).filter(c => c.noise === 'clear' || c.noise === 'drop'));
  const e = workClock(p);
  const c = list.find(q => e >= q.at && e < q.at + ROOM[q.noise as 'clear' | 'drop'][0]);
  return c ? ROOM[c.noise as 'clear' | 'drop'][1] : 1;
}

/** A stop as far as it has been heard. */
interface Heard { stop: Stop; at: number; held: number }
/** Longer than this between two looks and what was missed is not made up for. */
const GAP = 0.5;

/** Seconds into being held that the horn goes, and then again, shorter. */
const HORNS = [0, 0.7];
/** Held for as long as this, and it is all they talk about. */
const KEPT = 0.3;
/** Seconds after it may go that what is said to a car is still to send it, and not for having gone; and metres that it has gone by. */
const STANDS = 0.6;
const OFF = 0.12;

/**
 * Keeps up with the stops it is shown, a frame at a time, and says what each has given rise to since the last: every sound once,
 * and the horn whenever a board stays down. Once the car is off, the clock is the frames' own; `radio` is whether they are being
 * heard over it just then by that same clock, which waits for a driver who does.
 */
export function createFollower(): (p: PitStop, health: Condition, side: 1 | -1, dt: number, wet?: boolean, off?: boolean) => { cues: readonly Cue[]; from: number; radio: boolean } {
  const seen = new WeakMap<PitStop, Heard>();
  return (p, health, side, dt, wet = false, off = true) => {
    let h = seen.get(p);
    if (p.phase === 'in' || (!h && p.phase === 'out')) return { cues: NONE, from: 0, radio: false };
    const e = workClock(p);
    if (!h) {
      // Come upon half way, it is heard from there.
      const begun = -p.late - 1e-3;
      seen.set(p, h = { stop: stopAs(p, health, side, wet), at: e - begun < GAP ? begun : e, held: 0 });
    }
    // Nobody claps a car that has been let go and still stands there: the rest is for when it is off.
    const to = p.phase === 'out' ? Math.min(Math.max(h.at, stopTime(p.jobs)) + dt, off ? Infinity : stopTime(p.jobs) + STANDS) : e;
    const from = Math.max(h.at, to - GAP);
    h.at = Math.max(h.at, to);
    const list = due(h.stop, from, to);
    const said = h.stop.mood === 'perfect' ? h.at - stopTime(p.jobs) - RADIO[0] : -1;
    if (!p.held || p.phase !== 'stop') return { cues: list, from, radio: said >= 0 && said < RADIO[1] };
    // The same work, and another word for it, which is only said once the car has gone.
    if (h.held <= KEPT && h.held + dt > KEPT) h.stop = { ...h.stop, mood: 'held' };
    const was = h.held || -1;
    h.held += Math.max(dt, 1e-6);
    const horns = HORNS.flatMap((at, k): Cue[] => (at > was && at <= h!.held ? [{ noise: 'horn', at: to, pan: -0.5 * side, rate: k ? 1.12 : 1, level: k ? 0.8 : 1 }] : []));
    return { cues: horns.length ? [...list, ...horns] : list, from, radio: false };
  };
}

// ---- making them ---------------------------------------------------------------

/** Seconds of each, how loud its loudest moment is played, and the seed of whatever is random in it. */
const MAKE: Record<Noise, { last: number; level: number; make: (d: Desk, take: number) => void }> = {
  // It bites first, and spins up as the nut lets go.
  loosen: { last: 0.42, level: 0.72, make: d => {
    for (let t = 0; t < 0.27; t += 0.044 - 0.03 * t) d.hammer(t, 1);
    turbine(d, 0, 0.34, t => 420 + 1500 * Math.min(1, t / 0.3) ** 1.6, 0.32);
    d.puff(0.29, 5200, 0.7, 0.035, 0.32, 0.01);
  } },
  // It spins the nut home, hammers it tight, and lets its air go.
  tighten: { last: 0.52, level: 0.66, make: d => {
    turbine(d, 0, 0.38, t => (t < 0.09 ? 900 + 10000 * t : 1800 - 3300 * Math.min(0.34, t - 0.09)), 0.28);
    for (let t = 0.07; t < 0.35; t += 0.036 + 0.02 * t) d.hammer(t, 1.05);
    d.puff(0.37, 6000, 0.6, 0.035, 0.4, 0.008);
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
  // Half a ton on four tyres: a thump that is felt, and one an octave up for whoever has only a phone's speaker to feel it with.
  drop: { last: 0.6, level: 0.98, make: d => {
    d.ring(0, d.some(64, 71), 0.17, 1.9, 0.72);
    d.ring(0.004, d.some(132, 142), 0.07, 0.9, 0.8);
    d.puff(0, 330, 0.6, 0.06, 2.4, 0.002);
    d.puff(0.004, 950, 0.8, 0.02, 0.9, 0.001);
    // Down on its springs and up again, with all that is loose on it.
    d.ring(0.12, 88, 0.07, 0.8, 0.8);
    for (const [t, hz] of [[0.003, 1480], [0.004, 2350], [0.075, 1320], [0.11, 1910], [0.16, 1130]]) d.ring(t * d.some(0.85, 1.2), hz * d.some(0.9, 1.1), t < 0.01 ? 0.01 : 0.018, t < 0.01 ? 1.5 : 0.4);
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
  // Hollow, and twice: on to the pegs, and up against the disc.
  hub: { last: 0.23, level: 0.72, make: d => {
    for (const [t, l] of [[0, 0.75], [0.052, 1]]) {
      d.puff(t, 1900, 0.9, 0.006, 0.9 * l, 0.0005);
      d.ring(t, 165, 0.026, 0.7 * l);
      for (const [hz, m, q] of [[430, 0.6, 0.026], [980, 1, 0.012], [1560, 0.9, 0.01], [2350, 0.35, 0.007]]) d.ring(t, hz * (t ? 0.94 : 1), q, m * l);
    }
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
  // One hard clack, and the wing rings after it.
  seat: { last: 0.32, level: 0.9, make: d => {
    d.puff(0, 2600, 1, 0.005, 1.4, 0.0005);
    for (const [hz, l] of [[1420, 1.1], [2280, 0.8]]) d.ring(0, hz, 0.01, l);
    d.puff(0, 1200, 0.8, 0.01, 1, 0.0008);
    for (const [hz, l, q] of [[205, 0.8, 0.045], [470, 0.6, 0.04], [905, 0.35, 0.025]]) d.ring(0, hz, q, l);
    d.puff(0.055, 2300, 1, 0.006, 0.6, 0.0008);
    d.ring(0.055, 540, 0.025, 0.4);
  } },
  // A flat hand: broad and dry.
  slap: { last: 0.18, level: 0.8, make: d => {
    d.puff(0, 1050, 0.7, 0.012, 1.4, 0.0008);
    d.puff(0, 2100, 0.6, 0.009, 1.5, 0.0006);
    d.ring(0, 255, 0.035, 0.7);
    d.ring(0, 530, 0.02, 0.3);
  } },
  set: { last: 0.34, level: 0.55, make: d => {
    for (const [t, l] of [[0, 1], [0.09, 0.6]]) {
      d.ring(t, 1650, 0.012, 0.8 * l);
      d.ring(t, 1120, 0.016, 0.7 * l);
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
  // The lollipop going up in front of the driver: a clack, and no higher than it has to be, since it was all that was heard of the go.
  board: { last: 0.3, level: 0.9, make: d => {
    for (const [t, l] of [[0, 1], [0.026, 0.7]]) {
      d.puff(t, 2200, 1, 0.004, 1.3 * l, 0.0004);
      for (const [hz, m] of [[1480, 1], [2060, 0.8], [2750, 0.4]]) d.ring(t, hz, 0.009, m * l);
    }
    d.puff(0.09, 1500, 0.9, 0.04, 0.4, 0.04);
  } },
  clap: { last: 0.12, level: 2, make: d => {
    for (const [t, l] of [[0, 0.5], [0.007, 0.7], [0.013, 1]]) d.puff(t, 1350, 1.1, t < 0.01 ? 0.003 : 0.02, l, 0.0005);
    d.puff(0.013, 2700, 0.8, 0.01, 0.5, 0.0005);
  } },
  // "Go! Go! Go!" from three of them, until the recording is here: grown men, and the word's own mouth.
  shout: { last: 0.95, level: 1.5, make: d => {
    for (const [hz, from] of [[200, 0], [170, 0.018], [225, 0.031]]) [0, 0.31, 0.62].forEach((at, k) => go(d, from + at, 0.27, hz * (1 + 0.04 * k)));
  } },
  // "This way", in as many words.
  here: { last: 0.36, level: 0.42, make: d => {
    d.throat(0, 0.1, 205, 0.6);
    d.throat(0.13, 0.2, 262, 0.7);
  } },
  // "Go, go!" from two.
  gogo: { last: 0.66, level: 1.2, make: d => {
    for (const [hz, from] of [[210, 0], [176, 0.026]]) [0, 0.32].forEach((at, k) => go(d, from + at, 0.28, hz * (1 + 0.05 * k)));
  } },
  // The same men in the driver's ear: narrow, dry, and cut off at both ends by the button.
  radio: { last: 0.62, level: 0.8, make: d => {
    d.puff(0, 2600, 0.9, 0.012, 1.2, 0.001);
    for (const [hz, from, last] of [[185, 0.05, 0.42], [226, 0.09, 0.4]]) d.throat(from, last, hz, 1.6);
    d.rush(0.03, 0.5, 2100, 1.2, 0.22);
    d.puff(0.53, 2300, 0.9, 0.012, 1, 0.001);
  } },
  // Plate against plate, and a pin that has not found its hole yet.
  knock: { last: 0.2, level: 0.6, make: d => {
    d.ring(0, 1290, 0.009, 0.8);
    d.ring(0.07, 1880, 0.008, 0.6);
    d.puff(0, 1500, 0.9, 0.006, 1, 0.0006);
    for (const [hz, l] of [[395, 0.6], [830, 0.5], [1720, 0.3]]) d.ring(0, hz, 0.026, l);
    d.puff(0.07, 2500, 1, 0.004, 0.45, 0.0006);
    d.ring(0.07, 1130, 0.014, 0.3);
  } },
  // What comes up through the seat.
  thump: { last: 0.33, level: 0.6, make: d => {
    d.ring(0, 58, 0.055, 1.2, 1.5);
    d.ring(0, 96, 0.035, 0.7, 1.2);
    d.puff(0, 140, 0.8, 0.02, 0.8, 0.003);
  } },
  // Steel over steel, and it rings a little when it is free of it.
  scrape: { last: 0.34, level: 0.3, make: d => {
    d.rush(0, 0.2, 2100, 1.6, 0.5);
    d.rush(0.03, 0.15, 3900, 2.5, 0.3);
    for (const [t, hz] of [[0.02, 780], [0.09, 1010], [0.17, 640]]) d.ring(t, hz, 0.03, 0.35);
    d.ring(0.18, 188, 0.03, 0.8);
  } },
  // Breath and a grunt, from low down.
  heave: { last: 0.36, level: 0.34, make: d => {
    d.throat(0, 0.3, 118);
    d.throat(0.02, 0.24, 149);
    d.puff(0.02, 1500, 0.7, 0.05, 0.35, 0.05);
  } },
  // Rubber line on the ground, twice, and the hiss as the gun is turned over to forwards.
  hose: { last: 0.5, level: 0.3, make: d => {
    d.puff(0, 620, 0.9, 0.022, 1.4, 0.002);
    d.puff(0.09, 780, 0.9, 0.016, 0.8, 0.002);
    d.rush(0.2, 0.2, 5200, 0.7, 0.42);
    d.puff(0.4, 2600, 1.4, 0.004, 0.7, 0.0005);
  } },
  // A sole that slips, or a tyre that is turned about on its tread.
  scuff: { last: 0.26, level: 0.3, make: d => {
    d.rush(0, 0.17, 900, 1.2, 0.8);
    d.whine(0.02, 0.11, t => 640 + 900 * t, 0.1);
    d.puff(0.13, 420, 0.8, 0.02, 1.2, 0.003);
  } },
  // Rubber rolling under half a ton.
  creak: { last: 0.5, level: 0.26, make: d => {
    d.rush(0, 0.44, 260, 0.8, 1);
    for (let k = 0; k < 9; k++) d.puff(0.02 + k * 0.045, 1250 + 90 * (k % 3), 3, 0.007, 0.5, 0.001);
  } },
  // One of them: once when it has gone badly, and twice over when the car has been kept.
  call: { last: 0.6, level: 1, make: (d, take) => {
    if (take) for (const at of [0, 0.25]) go(d, at, 0.24, 230);
    else go(d, 0, 0.42, 180);
  } },
  // The air a car pushes along as it goes by.
  gust: { last: 0.9, level: 0.5, make: d => {
    d.puff(0, 620, 0.5, 0.12, 1, 0.22);
    d.puff(0.05, 1700, 0.5, 0.07, 0.5, 0.2);
  } },
  splat: { last: 0.4, level: 0.42, make: d => {
    d.puff(0, 1800, 0.6, 0.022, 1.4, 0.003);
    d.puff(0.015, 4200, 0.6, 0.04, 0.6, 0.012);
  } },
  // Twice, and high, since the player has the revs up just then and an engine leaves little room below.
  horn: { last: 0.56, level: 0.65, make: d => {
    for (const [from, last] of [[0, 0.15], [0.24, 0.27]]) for (const [hz, l] of [[1245, 1], [1661, 0.8]]) d.reed(from, last, hz, l);
  } },
  // "Clear!", as a voice without the word: short, open, and up at the end.
  clear: { last: 0.24, level: 1.2, make: (d, take) => {
    d.puff(0, 2400, 0.9, 0.008, 0.5, 0.002);
    d.throat(0.004, 0.2, 140 * STEPS[take] * d.some(0.99, 1.01), 0.85);
    d.throat(0.012, 0.17, 172 * STEPS[take] * d.some(0.99, 1.01), 0.5);
  } },
  // A nut that is not on its thread: a few blows, a clack as it jumps, and the gun runs away with nothing to turn.
  bite: { last: 0.36, level: 0.8, make: d => {
    for (let t = 0; t < 0.1; t += 0.032) d.hammer(t, 1);
    d.puff(0.115, 3000, 1, 0.005, 1.6, 0.0005);
    for (const [hz, l] of [[1240, 1.1], [2050, 0.8]]) d.ring(0.115, hz, 0.014, l);
    d.whine(0.12, 0.22, t => 1500 + 9000 * t, 0.3);
    d.rush(0.12, 0.22, 4200, 0.8, 0.25);
  } },
  // And back on to it, low and hard, for as long as it takes.
  again: { last: 0.46, level: 1.5, make: d => {
    for (let t = 0; t < 0.31; t += 0.041) {
      d.hammer(t, 1.1);
      d.ring(t, 720, 0.012, 0.5);
    }
    turbine(d, 0, 0.33, t => 1150 - 900 * t, 0.2);
    d.puff(0.34, 4600, 0.6, 0.03, 0.5, 0.008);
  } },
  // Whoever stands beside him: one short word.
  oi: { last: 0.26, level: 0.75, make: d => {
    d.throat(0, 0.2, 330, 1.2);
    d.throat(0.012, 0.16, 402, 1);
  } },
  // A lid of sheet metal, shut with the flat of a hand: thinner than a wing going home, and it buzzes.
  slam: { last: 0.24, level: 0.85, make: d => {
    d.puff(0, 1700, 0.7, 0.008, 1.5, 0.0005);
    for (const [hz, l, q] of [[640, 0.7, 0.03], [1180, 0.9, 0.022], [1930, 0.7, 0.016], [3100, 0.35, 0.01]]) d.ring(0, hz, q, l);
    d.ring(0.021, 1180, 0.012, 0.4);
  } }
};

export const NOISES = Object.keys(MAKE) as Noise[];
export const levelOf = (n: Noise): number => MAKE[n].level;

/** The few things sounds are made of, each adding itself to what is there. Times and decays in seconds. */
export interface Desk {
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
  /** `loud` from 0, talking, to 1, at the top of it: then it is all in the upper half. `mouth` is the first two formants, where it is not an open one. */
  throat(at: number, last: number, hz: number, loud?: number, mouth?: readonly [number, number]): void;
  /** Something between the two, another in each recording. */
  some(from: number, to: number): number;
  reed(at: number, last: number, hz: number, level: number): void;
}

/** "Go": the back of the tongue lets go, and the mouth is round. */
function go(d: Desk, at: number, last: number, hz: number): void {
  d.puff(at, 1700, 1.5, 0.006, 0.7, 0.001);
  d.throat(at + 0.012, last, hz * d.some(0.98, 1.02), 1, [540, 980]);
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
    // Plain numbers: this runs for every sample there is, and a list for each would be 90 MB of them a load.
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return x => {
      const y = g * (x - x2) - b * y1 - c * y2;
      x2 = x1; x1 = x;
      y2 = y1; y1 = y;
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
        d.puff(0, 1700, 0.8, 0.0035, 1.1, 0.0005);
        for (const [hz, l] of [[210, 0.45], [310, 0.5], [930, 0.42], [1760, 0.34], [2680, 0.2]]) d.ring(0, hz, 0.0065, l);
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
    some: (from, to) => from + (to - from) * rng(),
    throat(at, last, hz, loud = 0, mouth) {
      const open = [band(mouth?.[0] ?? 720 + 130 * loud, 5), band(mouth?.[1] ?? 1180 + 420 * loud, 7), band(2600 + 200 * loud, 6), band(3500, 6)];
      const [low, high] = [1 - 0.45 * Math.min(1, loud), 1.5 * loud];
      let turn = rng();
      each(at, last, t => {
        turn += (hz * (0.92 + 0.3 * Math.sin((Math.PI * t) / last) + 0.012 * Math.sin(t * 39))) / rate;
        const x = (1 - 2 * (turn % 1)) + (rng() - 0.5) * 0.5;
        return (low * open[0](x) + (0.7 + 0.5 * high) * open[1](x) + (0.3 + high) * open[2](x) + 0.7 * high * open[3](x)) * held(t, last, 0.05 - 0.02 * Math.min(1, loud), Math.min(0.16, last / 2));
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
export const RATE = 24000;
/** One of them, as loud as it can be, or another recording of the same. Pure. */
export function bake(noise: Noise, rate = RATE, take = 0): Float32Array<ArrayBuffer> {
  const { last, make } = MAKE[noise];
  return struck(last, d => make(d, take), 100 + NOISES.indexOf(noise) + 9973 * take, rate);
}
/** Whatever `make` does at such a desk, for so many seconds and with that luck: the podium has noises of its own. Pure. */
export function struck(last: number, make: (d: Desk) => void, seed: number, rate = RATE): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(last * rate));
  make(deskOf(out, rate, seed));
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
/** What is done to the car itself, which the driver has through the seat as well as through the helmet; and how hard some of it comes up through it. */
const TOUCHES: ReadonlySet<Noise> = new Set<Noise>(['loosen', 'tighten', 'jack', 'drop', 'thud', 'hub', 'click', 'free', 'seat', 'slap', 'ratchet', 'latch', 'scrape', 'knock', 'bite', 'again', 'slam']);
export const THUMPS: Partial<Record<Noise, number>> = { jack: 0.9, drop: 1, hub: 0.75, seat: 0.7, slap: 0.42, thud: 0.3, ratchet: 0.16, free: 0.35 };
/** How loud either is with the helmet on. */
const IN = { felt: 0.9, heard: 0.55 };
/** What is only for the driver it belongs to. */
const OURS: ReadonlySet<Noise> = new Set<Noise>(['horn', 'clap', 'shout', 'call', 'clear', 'gogo', 'radio', 'oi']);
/** No two stops of a race are the same recordings played back: each a little higher or lower, louder or softer, and never sooner. */
export function played(q: Cue, seed: number): { rate: number; level: number; late: number } {
  const luck = seededRng((seed + 1) * 7919 + Math.round(q.at * 1000) * 31 + Math.round((q.pan + 1) * 50) * 977);
  luck();
  const guns = q.noise === 'loosen' || q.noise === 'tighten' || q.noise === 'bite' || q.noise === 'again';
  // The count and the word keep their pitch and their time, and so does the board, which has only a moment to itself.
  if (q.noise === 'clear' || q.noise === 'board' || isWord(q.noise)) return { rate: q.rate, level: q.level, late: 0 };
  return { rate: q.rate * (0.94 + 0.12 * luck()), level: q.level * 10 ** ((guns ? 0.05 : 0.1) * (2 * luck() - 1)), late: 0.02 * luck() };
}
/** How far off another team's stop is still heard, m. */
const FAR = 60;

/** Whether the limiter is what holds this car: in the lane, at its speed, and not on the way down from a higher one. It takes the throttle away itself, so that says nothing. */
export const limited = (c: { pit: PitStop | null; vx: number; brake: number }): boolean => Boolean(c.pit) && c.pit!.phase !== 'stop' && c.brake < 0.3 && Math.abs(c.vx - PIT_LIMIT) < 0.8;

/** Every recording there is, by its name. */
const SHELF: readonly { id: string; noise: Noise; take: number }[] = NOISES.flatMap(noise => Array.from({ length: TAKES[noise] ?? 1 }, (_, take) => ({ id: noise + take, noise, take })));
export const RECORDINGS = SHELF.length;
const baked = new Map<string, Float32Array<ArrayBuffer>>();
/** Makes them all beforehand, one at a time with room for everything else between. Needs no audio yet, so it can go on behind a loading screen. */
export async function bakeAll(): Promise<void> {
  for (const { id, noise, take } of SHELF) {
    await myTurn(RANK.circuit);
    if (!baked.has(id)) baked.set(id, bake(noise, RATE, take));
    await new Promise(r => setTimeout(r));
  }
}

export interface PitSound {
  /** Every frame the game runs, after its rules. */
  update(s: Session, dt: number, inside: boolean, level: number): void;
  /** Whether the player has them in the ear just now, which is when the engine makes room for it. */
  radio(): boolean;
  /** Whether the player's crew are saying "Go!", which everything else makes room for. */
  saying(): boolean;
  /** Silence, at once. */
  cut(): void;
}

/** `air` is where the word goes, which neither the helmet nor the desk the rest is squeezed on may have; `load` fetches its recordings. */
export function createPitSound(ctx: BaseAudioContext, out: AudioNode, air: AudioNode = out, load?: (url: string) => Promise<ArrayBuffer>): PitSound {
  const follow = createFollower();
  const words = new Map<string, { buffer: AudioBuffer; from: number }>();
  if (load) void myTurn(RANK.sound).then(() => Promise.all((Object.keys(WORDS) as (keyof typeof WORDS)[]).flatMap(noise => WORDS[noise].map(async (url, take) => {
    try {
      const buffer = await ctx.decodeAudioData(await load(url));
      // Whatever the coding has put before the word would make it late.
      const data = buffer.getChannelData(0);
      let from = 0;
      while (from < data.length - 1 && Math.abs(data[from]) < 0.06) from++;
      words.set(noise + take, { buffer, from: from / buffer.sampleRate });
    } catch { /* The made one stands in. */ }
  }))));
  let until = 0;
  const buffers = new Map<string, AudioBuffer>();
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
  let stood: { pit: PitStop; x: number; z: number; off: boolean } | null = null;
  let passed = -1;
  let ear = false;
  const mine = desk(16000);
  const felt = desk(16000);
  const theirs = desk(3200);
  const get = (noise: Noise, take = 0): AudioBuffer => {
    const id = noise + take;
    let b = buffers.get(id);
    if (!b) {
      const data = baked.get(id) ?? bake(noise, RATE, take);
      b = ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      buffers.set(id, b);
      baked.delete(id);
    }
    return b;
  };
  const play = (c: Cue, after: number, level: number, pan: number, to: AudioNode): void => {
    const word = isWord(c.noise) ? words.get(c.noise + (c.take ?? 0)) : undefined;
    const buffer = word?.buffer ?? get(c.noise, c.take);
    const at = ctx.currentTime + after;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = c.rate;
    const gain = ctx.createGain();
    gain.gain.value = level * c.level * (word ? SAID[c.noise as keyof typeof WORDS] : levelOf(c.noise));
    const place = ctx.createStereoPanner();
    place.pan.value = clamp(pan, -1, 1);
    source.connect(gain).connect(place).connect(to);
    source.start(at, word?.from ?? 0);
    const length = (word ? buffer.duration - word.from : buffer.length / RATE) / c.rate;
    if (isWord(c.noise)) until = at + length;
    live.push({ source, gain, until: at + length });
  };
  const count = (): number => {
    for (let k = live.length - 1; k >= 0; k--) if (live[k].until <= ctx.currentTime) live.splice(k, 1);
    return live.length;
  };
  return {
    radio: () => ear,
    saying: () => ctx.currentTime < until,
    update(s, dt, inside, level) {
      ear = false;
      if (!s.pits) return;
      // One a frame from the first, for whatever was not made beforehand, so that none is made in the middle of a stop.
      if (buffers.size < SHELF.length) {
        const { noise, take } = SHELF.find(q => !buffers.has(q.id))!;
        get(noise, take);
      }
      const me = s.cars[s.player];
      // Whoever the player is held for, as they go by: heard once, and from the side they are on.
      const by = me.pit?.phase === 'stop' && me.pit.held ? me.pit.wait?.by ?? -1 : -1;
      if (by >= 0 && by !== passed) {
        const c = s.cars[by];
        const ahead = (c.x - me.x) * Math.cos(me.a) + (c.z - me.z) * Math.sin(me.a);
        // It swells before it is there.
        if (ahead > -0.24 * c.vx && Math.abs(ahead) < 25) {
          passed = by;
          play({ noise: 'gust', at: 0, pan: -0.7 * pitSide(s.track), rate: 0.9 + c.vx / 160, level: 1 }, 0, level * (inside ? 0.7 : 1), -0.7 * pitSide(s.track), mine);
        }
      } else if (by < 0) passed = -1;
      mine.frequency.setTargetAtTime(inside ? 2600 : 16000, ctx.currentTime, 0.05);
      felt.frequency.setTargetAtTime(inside ? 3600 : 16000, ctx.currentTime, 0.05);
      s.cars.forEach((c, k) => {
        if (!c.pit || c.pit.phase === 'in') return;
        const own = k === s.player;
        if (own && (c.pit.phase === 'stop' || stood?.pit !== c.pit)) stood = { pit: c.pit, x: c.x, z: c.z, off: false };
        if (own) stood!.off ||= Math.hypot(c.x - stood!.x, c.z - stood!.z) > OFF;
        const at = own ? stood! : c;
        const d = Math.hypot(at.x - me.x, at.z - me.z);
        if (d > FAR) return;
        const { cues: list, from, radio } = follow(c.pit, c.health, pitSide(s.track), dt, s.track.def.wet, !own || stood!.off);
        if (own) ear = radio;
        if (!list.length) return;
        const near = clamp(1 - d / 5, 0, 1);
        const side = clamp(Math.sin(Math.atan2(at.z - me.z, at.x - me.x) - me.a) * (1 - near), -0.9, 0.9);
        const loud = (level * (own ? 1 : 0.8)) / (1 + (d / 11) ** 1.25);
        for (const q of list) {
          // Nobody claps or sounds a horn for the player's sake at another box.
          if (!own && OURS.has(q.noise)) continue;
          // Nor are bare hands heard through a helmet and over an engine.
          if (inside && q.noise === 'clap') continue;
          // The word is never the one that is left out.
          if (count() >= (own ? VOICES : OTHERS) && !isWord(q.noise)) continue;
          // In a slow frame they are still as far apart as they should be.
          const { rate, level: much, late } = played(q, (c.lap ?? 0) * 29 + k);
          const after = clamp(q.at - from + late, 0, 0.1);
          const as = { ...q, rate, level: much };
          const pan = own ? q.pan * near + side : side;
          const touches = TOUCHES.has(q.noise);
          // The horn is for the driver, helmet or none, and so is the radio.
          if (isWord(q.noise)) play(q, after, level, q.pan, air);
          else if (q.noise === 'horn' || q.noise === 'radio') play(q, after, level, q.pan, out);
          else play(as, after, loud * (inside ? (touches ? IN.felt : IN.heard) : 1), pan, own ? (touches ? felt : mine) : theirs);
          const thump = own && inside ? THUMPS[q.noise] : 0;
          if (thump && count() < VOICES) play({ noise: 'thump', at: q.at, pan, rate, level: thump * q.level }, after, level, pan, out);
        }
      });
    },
    cut() {
      ear = false;
      until = 0;
      if (!live.length) return;
      for (const { source, gain } of live) {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
        source.stop(ctx.currentTime + 0.06);
      }
      live.length = 0;
    }
  };
}
