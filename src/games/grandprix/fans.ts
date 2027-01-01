/**
 * Those at the foot of the podium: whose people they are, how each of them is made, and what they do while the three are up there, as a function of
 * the ceremony and the time. DOM-free, and in the podium's own metres like `ceremony.ts`.
 */
import type { P3, Pose } from './gl/figure';
import { airborne, airtime, createRamp, during, handedUp, roundOf, smooth, STEPS, type Ceremony, type Free, type Leap, type Ramp } from './ceremony';
import { claps, CUPPED, lot } from './claps';
import { createLine, dice, shuffled, type Line } from './keys';
import { clamp } from '../engine/math';

/** Whoever hands up a cup, one to a step: these come after the others. */
export const HOSTS = 3;
/** Which of them has the flag: one of those who stay at the side, where it is before nobody's face. */
const FLAG = 9;
type Does = 'claps' | 'high' | 'fist' | 'arms' | 'jump' | 'film' | 'folds' | 'shout' | 'hug';
interface Turn { from: number; to: number; what: Does; with?: number }
export interface Fan {
  turns: Turn[];
  leaps: Leap[];
  hip: Line; lean: Line; turn: Line; near: Line;
  hands: [Free, Free];
  open: Line; smile: Line;
  /** Whose he is, 0 to 2, and where he goes once the cups are up: a place at the foot of that step, or nowhere. */
  own: 0 | 1 | 2; slot: P3 | null; comes: Ramp;
  seed: number;
}
/** What suits whom: some never stop, some stand with folded arms until it cannot be borne, and one is there to film it. */
const KINDS: readonly (readonly Does[])[] = [
  ['jump', 'arms', 'fist', 'claps', 'jump'], ['claps', 'high', 'jump', 'shout'], ['fist', 'claps', 'shout', 'fist'],
  ['folds', 'claps', 'fist', 'arms'], ['film', 'claps', 'film', 'film'], ['high', 'jump', 'claps', 'arms'], ['shout', 'fist', 'jump', 'claps']
];
/**
 * Whose people there are, and where each of them ends up: half of them belong to `host`, the player if he is up there, and four of those stand
 * nearest his step; a pair stands at each of the other two. What is left stays at the side.
 */
export function placesOf(host: number, count: number, title: boolean): { own: 0 | 1 | 2; slot: P3 | null }[] {
  const list: { own: 0 | 1 | 2; slot: P3 | null }[] = [];
  const at = (own: number, x: number, z = 1.18): void => void list.push({ own: (title ? 0 : own) as 0 | 1 | 2, slot: [STEPS[own].x + x, 0, z] });
  for (const x of [-0.5, 0.5, -1, 1]) at(host, x, 1.16 + 0.06 * Math.abs(x));
  for (const n of [0, 1, 2]) if (n !== host) {
    if (n) for (const x of [0.46, 0.98]) at(n, n === 1 ? -x : x);
    else for (const x of [-0.42, 0.42]) at(0, x);
  }
  for (let k = list.length; k < count; k++) list.push({ own: (title ? 0 : k % 3 === 2 ? (host + 1) % 3 : host) as 0 | 1 | 2, slot: null });
  // From the left to the right, so that nobody has to go through anybody to get there: the left half waits on the left.
  return list;
}
/** Where they wait until then: at either side, the ones who go furthest nearest to the steps, clear of the stairs, the car and the lane before it. */
export function homesOf(places: readonly { slot: P3 | null }[]): { x: number; z: number }[] {
  const half = places.length / 2;
  const order = places.map((p, n) => ({ n, x: p.slot ? p.slot[0] : n % 2 ? 9 : -9 })).sort((a, b) => a.x - b.x);
  const out: { x: number; z: number }[] = [];
  order.forEach(({ n }, k) => {
    const side = k < half ? -1 : 1;
    const q = side < 0 ? half - 1 - k : k - half;
    out[n] = { x: side * (3.25 + (q % 4) * 0.68 + 0.34 * Math.floor(q / 4) + 0.12 * lot(n, 3)), z: 1.24 + Math.floor(q / 4) * 0.62 + 0.1 * (q % 2) + 0.12 * lot(n, 4) };
  });
  return out;
}
/** A programme for each of so many, two and two of whom know one another. */
export function createFans(c: Ceremony, count: number, seed: number): Fan[] {
  const { story } = c;
  const host = story.mine < 0 ? 0 : story.mine;
  const places = placesOf(host, count, story.title);
  const roll = dice(seed + 77);
  const some = (a: number, b: number): number => a + (b - a) * roll();
  const long = c.until + 6;
  const tempers = shuffled([...Array(count).keys()], roll);
  const fans = Array.from({ length: count }, (_, n): Fan => ({
    turns: [], leaps: [], hip: createLine(0, 15, 0.7), lean: createLine(0.03, 7, 0.9), turn: createLine(0, 6, 1), near: createLine(0, 4.2, 1),
    hands: [0, 1].map((): Free => ({ much: createRamp(), ahead: createLine(0.3, 11, 0.75), up: createLine(1.1, 12, 0.66), out: createLine(0.2, 11, 0.72), grip: createLine(0.6, 14, 1) })) as [Free, Free],
    open: createLine(0, 8, 0.85), smile: createLine(0.4, 6, 1), seed: seed + n * 13.7,
    ...places[n], comes: createRamp()
  }));
  // Once whoever handed up the cups is out of the way, those who go furthest first: a file from either side, and nobody through anybody.
  const homes = homesOf(places);
  for (const side of [-1, 1]) fans.map((f, n) => ({ f, x: homes[n].x })).filter(q => q.f.slot && q.x * side > 0).sort((a, b) => side * (a.f.slot![0] - b.f.slot![0])).forEach(({ f }, k) => f.comes.to(c.press + 1.3 + 0.36 * k + some(0, 0.1), 2.1, 1));
  // Who falls round whose neck, and when: after a cup has gone up.
  const hugs: { a: number; b: number; at: number; to: number }[] = [];
  c.lifts.forEach((at, k) => {
    for (const side of [0, 1]) {
      // Of those who stay where they are.
      const a = 8 + side + 2 * (k % 2);
      if (a + 2 < count && roll() < 0.85) {
        const from = at + some(1.4, 2.6);
        hugs.push({ a, b: a + 2, at: from, to: from + some(1.8, 2.8) });
      }
    }
  });
  fans.forEach((f, n) => {
    const temper = KINDS[tempers[n] % KINDS.length];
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
    // The hand he is given, the cap he catches, and what he does for the winner on his shoulders come before anything else (`cheers`).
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
/** Where somebody down there has his place, and which way he faces; `floor` says how high the road is. */
export interface Stood { x: number; y: number; z: number; a: number }
/** `flies` is how far the flag he carries leans over, and `cap` is where the cap is that somebody threw him, once he has it. */
export interface Cheer extends Pose { films: boolean; cap?: P3; flies?: number }
/** What the `n`th of them does; `films` while he has a camera at his eye. */
export function cheers(c: Ceremony, fans: readonly Fan[], places: readonly Stood[], n: number, time: number, floor: (x: number, z: number) => number = () => 0): Cheer {
  if (n >= fans.length) return hosts(c, n - fans.length, time, floor);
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
  // Up to the step of his own man, when the cups are up.
  const comes = f.comes.at(u);
  let run = 0.1 * 4 * near * (1 - near);
  if (f.slot && comes > 0) {
    const [dx, dz] = [f.slot[0] - own.x, f.slot[2] - own.z];
    x += dx * comes;
    z += dz * comes;
    const going = smooth(0, 0.12, comes) * (1 - smooth(0.82, 1, comes));
    run = 0.32 * going;
    const up = Math.atan2(-1, (STEPS[f.own].x - f.slot[0]) * 0.8);
    a = way(way(own.a, Math.atan2(dz, dx), going), up, smooth(0.8, 1, comes));
  }
  // With somebody's thighs on their shoulders two of the winner's own look the other way, and take a step or two with him.
  const bears = c.borne[1] && f.own === 0 && f.slot && Math.abs(f.slot[0]) < 0.55 ? during(c.borne[0] - 1, c.borne[1] + 0.2, 0.8, u) : 0;
  const side = f.slot && f.slot[0] < 0 ? -1 : 1;
  if (bears) {
    x += (side * 0.29 - x) * bears;
    z += (1.12 - z) * bears;
    a = way(a, Math.PI / 2, bears);
    run = Math.max(run, 0.5 * bears * (1 - bears));
  }
  const y = floor(x, z) + airborne(f.leaps, u) * (1 - bears);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const put = (ahead: number, up: number, left: number): P3 => [x + cos * ahead + sin * left, y + up, z + sin * ahead - cos * left];
  const pose: Cheer = {
    x, y, z, a, hip: 0.93 + f.hip.at(u) + 0.005 * Math.sin(time * 1.5 + idle), lean: f.lean.at(u) + 0.03 * bears, step: 0, run, left: null, right: null, grip: 0.5,
    look: turn.what === 'hug' && near > 0.5 ? put(1, 1.5, 0.3) : [STEPS[f.own].x + Math.sin(time * 0.23 + idle) * (f.slot && comes > 0.5 ? 0.25 : 1), STEPS[f.own].h + 1.5, 0.2], mood: { smile: clamp(f.smile.at(u), 0, 1), open: clamp(f.open.at(u), 0, 1) }, films: turn.what === 'film' && u - turn.from > 0.5 && turn.to - u > 0.3
  };
  const gift = f.slot && c.gifts.find(g => g.n === f.own && u > g.from - 0.7 && u < g.to + 0.15 && Math.abs(g.at[0] - f.slot![0]) < 0.2);
  const cap = f.slot && c.parts.map(p => p.thrown).find(q => q && u > q.from - 0.3 && Math.abs(q.at[0] - f.slot![0]) < 0.2);
  const wet = c.showers.some(([from, to]) => u > from + 0.25 + 0.5 * lot(f.seed, 9) && u < to) && lot(f.seed, 8) < 0.45;
  const [l, r] = f.hands.map((h, q) => (h.much.at(u) > 0.5 ? put(h.ahead.at(u), h.up.at(u), (q ? -1 : 1) * h.out.at(u)) : null));
  if (bears > 0.4) {
    // A hand on his knee and one on his shin.
    pose.left = [side * 0.3, y + 1.5, z + 0.24];
    pose.right = [side * 0.3 - 0.04, y + 1.2, z + 0.27];
    if (side < 0) [pose.left, pose.right] = [pose.right, pose.left];
    pose.grip = 0.6;
    pose.look = [side * 1.5, 1.8, 6];
    pose.mood = { smile: 1, open: 0.5 };
    pose.films = false;
  } else if (gift) {
    // Up to it as far as he can reach; then the two have hold of one another.
    const reach = smooth(gift.from - 0.7, gift.from, u);
    const shake = 0.04 * Math.sin((u - gift.from) * 13) * during(gift.from, gift.to - 0.3, 0.2, u);
    pose.right = [gift.at[0], gift.at[1] + shake - 0.35 * (1 - reach), gift.at[2] + 0.12 * (1 - reach)];
    pose.look = [STEPS[f.own].x, STEPS[f.own].h + 1.2, 0.5];
    pose.mood = { smile: 1, open: 0.6 };
    pose.grip = 0.7;
    pose.films = false;
  } else if (cap && u < cap.to + 6) {
    // Up for it with both hands, and then it is in the air for as long as he has breath.
    const has = u - cap.to;
    const wave = has > 0.35 ? 0.16 * Math.sin((has - 0.35) * 7) : 0;
    const at: P3 = [cap.at[0] + wave, cap.at[1] + 0.04 * Math.abs(Math.sin(has * 7)) * Number(has > 0), cap.at[2]];
    pose.right = at;
    if (has < 0.6) pose.left = [at[0] - 0.12, at[1] - 0.03, at[2]];
    pose.look = [at[0], at[1] + 0.2, at[2] - 0.3];
    pose.mood = { smile: 1, open: has > 0 ? 0.8 : 0.3 };
    pose.grip = has > 0 ? 0.9 : 0.15;
    pose.films = false;
    if (has >= 0) pose.cap = at;
  } else if (wet && turn.what !== 'hug') {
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
  } else if (n === FLAG) pose.left = put(0.1, 0.86, 0.26);
  else if (turn.what === 'folds') pose.fold = true;
  else if (turn.what === 'claps' || turn.what === 'high') {
    // Palms a finger apart when together, each at his own pace, over the head or before the chest.
    const gap = claps(time, f.seed, 0.15);
    const up = turn.what === 'high' ? 1.72 + 0.1 * lot(f.seed, 5) : 1.18 + 0.1 * lot(f.seed, 6);
    pose.left = put(0.33, up + CUPPED, gap);
    pose.right = put(0.33, up, -gap);
    pose.grip = 0.12;
  }
  if (n === FLAG) {
    // To and fro over his head, in his own time; nobody waves a flag like a clock.
    const goes = Math.sin(time * 1.9 + 0.7 * Math.sin(time * 0.6 + idle));
    pose.right = put(0.18, 1.52 + 0.07 * Math.abs(goes), -0.3 - 0.14 * goes);
    pose.grip = [Array.isArray(pose.grip) ? (pose.grip as [number, number])[0] : 0.6, 0.95];
    pose.films = false;
    pose.flies = 0.05 - 0.34 * goes;
  }
  return pose;
}

/** From one way of facing to another, the short way round. */
const way = (from: number, to: number, k: number): number => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

/** Whoever hands up the cup for step `n`: in a blazer, with the cup before him until it is taken; then he claps, and makes room. */
function hosts(c: Ceremony, n: number, time: number, floor: (x: number, z: number) => number): Cheer {
  const u = roundOf(c, time);
  const { gives } = c.parts[n];
  const s = STEPS[n];
  // Off to the side of his own step, the one in the middle after the third's, who is ahead of him and goes further, along the lane that nobody stands in.
  const side = n === 1 ? -1 : 1;
  const goes = smooth(0, 1, (u - gives - 0.75) / (2.2 + 0.5 * Number(!n)));
  // Before the stairs, close to them, and behind those who wait.
  const there = side * (n === 2 ? 3.95 : 3.2);
  const x = s.x + (there - s.x) * goes;
  const z = 1.42 - 0.45 * smooth(0, 0.25, goes) - 0.17 * smooth(0.6, 1, goes);
  const off = during(0.02, 0.9, 0.1, goes);
  const a = way(-Math.PI / 2, side > 0 ? 0 : Math.PI, off) + side * 0.5 * smooth(0.8, 1, goes) * Number(goes > 0.8);
  const y = floor(x, z);
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const put = (ahead: number, up: number, left: number): P3 => [x + cos * ahead + sin * left, y + up, z + sin * ahead - cos * left];
  const pose: Cheer = {
    x, y, z, a, hip: 0.93 + 0.004 * Math.sin(time * 1.5 + n), lean: 0.02 + 0.1 * during(gives - 0.7, gives, 0.4, u), step: 0, run: 0.3 * off, left: null, right: null, grip: 0.5, films: false,
    look: u < gives + 0.7 ? [s.x, s.h + 1.5, 0.3] : [s.x * 0.5, 2.6, 0], mood: { smile: 0.55, open: 0 }
  };
  if (u < gives + 0.1) {
    // By the foot and by the bowl, so that its ears are free for whoever takes it.
    const [cx, cy, cz] = handedUp(c, n, u);
    pose.left = [cx - 0.05, cy + 0.03, cz + 0.06];
    pose.right = [cx + 0.07, cy + 0.15, cz + 0.08];
  } else if (u < gives + 0.75 || goes > 0.95 && (u * 0.13 + n * 0.3) % 1 < 0.75) {
    const gap = claps(time, n * 7.3 + 3, 0.12);
    pose.left = put(0.32, 1.2 + CUPPED, gap);
    pose.right = put(0.32, 1.2, -gap);
    pose.grip = 0.12;
  }
  return pose;
}
