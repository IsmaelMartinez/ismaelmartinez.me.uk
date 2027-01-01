/**
 * The way home: what a car does once it has the flag, how long whoever drives it is watched, in which pictures and from where,
 * and what they do it for. `glad.ts` has the hands, `arrival.ts` what comes at the end of it, `gl/camera.ts` only stands where this
 * says. DOM-free, and a plain function of the race and of what has been seen before.
 */
import { clamp } from '../engine/math';
import { dice } from './keys';
import { createGlad, type Glad, type Joy } from './glad';
import type { Racer } from './race';
import { pitSide } from './pits';
import { DS, gapTo, sampleAt, wrap, type Track } from './track';

/** How a race went, as far as somebody may be glad of it. */
export interface Went {
  place: number;
  /** The season is won with it. */
  champion?: boolean;
  /** Places made up since the start. */
  gained?: number;
  /** The first points of a season. */
  first?: boolean;
  /** At home. */
  home?: boolean;
}
/** How glad: 3 for a title, 2 for a win, 1 for a second or a third, 0 for points and -1 for nothing; and a step more for whoever had less to hope for than that. */
export function joyOf({ place, champion, gained = 0, first, home }: Went): Joy {
  if (champion) return 3;
  if (place === 1) return 2;
  if (place <= 3) return 1;
  const more = gained >= 5 || first || home ? 1 : 0;
  return Math.min(1, (place <= 6 ? 0 : -1) + more) as Joy;
}

/** Seconds from the flag to whatever comes next. */
export const LASTS: Record<Joy, number> = { 3: 10, 2: 7, 1: 6, 0: 6.5, [-1]: 5 };
/** From when on they are watched from outside: the line itself is crossed in the driver's own view. */
export const FROM = 0.25;
/** Where the team hangs over the wall, metres past the line: between the stands of the teams, for whichever of them. */
export const WALL_AT = 46;

// ---- how the car is driven -----------------------------------------------------------

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
/** The slowest of it, in front of the people, and the pace of the rest of the way, m/s. */
const [WALK, STROLL] = [17, 28];
/** How fast a car goes that many seconds after its flag, at the most: it lets go of the race in five of them, and dawdles where there is somebody to be waved at. */
export const paceHome = (since: number): number =>
  STROLL + (92 - STROLL) * (1 - smooth(0, 4.4, since)) - (STROLL - WALK) * smooth(3.4, 4.8, since) * (1 - smooth(6.6, 8, since));
/** How far across the road the player keeps on the way home, as a share of the room there is: away from whoever comes alongside, and so out of the way of all who still race. */
export const sideHome = (since: number): number => 0.5 * smooth(0.8, 3.6, since);
/** From side to side for a title, metres: three times, where the road is straight. */
export const weaves = (since: number): number => 1.5 * Math.sin((since - 4.3) * 2.75) * smooth(4.3, 4.9, since) * (1 - smooth(10.4, 11.2, since));

/** How far the driver may leave the wheel to itself, 0 to 1: by what the bend asks of the tyres, and how far the wheel is turned for it. */
export function trustOf(t: Track, i: number, v: number, slip = 0): number {
  let most = 0;
  // As far as the car comes in a second and a bit.
  const on = Math.ceil((Math.max(6, v) * 1.2) / DS);
  for (let n = 0; n < on; n += 3) most = Math.max(most, Math.abs(t.k[wrap(i + n, t.n)]));
  return clamp((3 - v * v * most) / 0.9, 0, 1) * clamp((0.14 - (most * 2.9 + Math.abs(slip) * 0.02)) / 0.04, 0, 1);
}

/** How far a car comes in the next `seconds`, metres. */
export function comesOn(since: number, v: number, seconds: number): number {
  let on = 0;
  for (let q = 0; q < seconds; q += 0.1) {
    v = Math.min(v, paceHome(since + q));
    on += v * 0.1;
  }
  return on;
}
/** Where a car will be, and how fast, every tenth of a second from its flag on. */
export interface Way { at: { i: number; s: number; v: number; free: boolean }[] }
const TENTH = 0.1;
/** What is left of the pace a bend could be taken at, that many seconds after the flag. */
export const easing = (since: number, by = 0.28): number => 1 - by * Math.min(1, since / 2.5);
/** `profile` is how fast the car could go at each place of the road; on the way home it takes less and less of that, and never more than `paceHome`. */
export function wayHome(t: Track, s: number, v: number, profile?: Float32Array, seconds = 16): Way {
  const at: Way['at'] = [];
  for (let k = 0; k * TENTH < seconds; k++) {
    const i = Math.floor(s / DS) % t.n;
    v = Math.max(v - 19 * TENTH, Math.min(v + 5 * TENTH, paceHome(k * TENTH), profile ? sampleAt(t, profile, s) * easing(k * TENTH) : Infinity));
    at.push({ i, s, v, free: trustOf(t, i, v) > 0.95 });
    s = (s + v * TENTH) % t.length;
  }
  return { at };
}
/** The stretches in which it needs no hand on the wheel, from when to when. */
export function freeOf(way: Way): [number, number][] {
  const out: [number, number][] = [];
  way.at.forEach((q, k) => {
    if (!q.free) return;
    const last = out[out.length - 1];
    if (last && k * TENTH - last[1] < TENTH * 1.5) last[1] = k * TENTH;
    else out.push([k * TENTH, k * TENTH]);
  });
  return out;
}

// ---- who is there to be waved at -------------------------------------------------------

/** Somebody beside the road, for as long as they can be waved at: on which side, and how high up. */
export interface Whom { from: number; to: number; side: 1 | -1; kind: 'wall' | 'stand' | 'rival'; high: number }
/** How many people sit beside the road at a place, to the left of it and to the right: each piece of a stand by its middle and how far it reaches, three numbers to one (`seatsOf` in `gl/mood.ts`). */
export function fansAt(t: Track, seats: Float32Array, i: number): [number, number] {
  const out: [number, number] = [0, 0];
  for (let k = 0; k < seats.length; k += 3) {
    const [x, z] = [seats[k] - t.x[i], seats[k + 1] - t.z[i]];
    const ahead = Math.abs(x * t.tx[i] + z * t.tz[i]);
    const d = z * t.tx[i] - x * t.tz[i];
    const reach = seats[k + 2] * 0.8 + 6;
    if (ahead < reach && Math.abs(d) < 75) out[d > 0 ? 1 : 0] += (1 - ahead / reach) * (Math.abs(d) < 40 ? 1 : 0.6);
  }
  return out;
}
/** Everybody the driver comes by, from when to when. `wall` is where the team hangs over it, metres past the line. */
export function whomOf(t: Track, way: Way, seats: Float32Array): Whom[] {
  const out: Whom[] = [{ from: 0, to: 1.4, side: pitSide(t), kind: 'wall', high: 2 }];
  let open: Whom | null = null;
  way.at.forEach(({ i, v }, k) => {
    const at = k * TENTH;
    if (at < 1.4 || k % 3) return;
    // They are looked at from a little before they are level.
    const [l, r] = fansAt(t, seats, wrap(i + Math.round((v * 0.6) / DS), t.n));
    const side = Math.max(l, r) < 0.25 ? 0 : r > l ? 1 : -1;
    if (open && (side !== open.side || !side)) open = null;
    if (open) open.to = at + 3 * TENTH;
    else if (side) out.push((open = { from: at, to: at + 3 * TENTH, side: side as 1 | -1, kind: 'stand', high: 9 }));
  });
  return out.filter(q => q.to - q.from > 0.8);
}

/** Whether a camera at `s`, `d` sees along the road as far as that car (or any place with one), or has a wall in front of it where the road bends. Pure. */
export function seesAlong(t: Track, s: number, d: number, c: { x: number; z: number; place: { s: number; i: number } }): boolean {
  const i = Math.floor(s / DS) % t.n;
  const x = t.x[i] - t.tz[i] * d - c.x;
  const z = t.z[i] + t.tx[i] * d - c.z;
  const on = Math.floor(gapTo(c.place.s, s, t.length) / DS);
  for (let n = 2; n < on - 2; n += 3) {
    const j = (c.place.i + n) % t.n;
    // Where the line from one to the other crosses the road there, from its middle to the right.
    const cross = x * t.tx[j] + z * t.tz[j];
    if (cross <= 0) return false;
    const off = ((c.x - t.x[j]) * z - (c.z - t.z[j]) * x) / -cross;
    if (off < -t.wallL[j] || off > t.wallR[j]) return false;
  }
  return true;
}

// ---- the pictures -------------------------------------------------------------------

/** From the pit wall with the team on it; and of the car from near: as it comes, close by the driver, level, over the nose, low behind the wheel; and from further off: down a long lens, from the air, with the stand behind it, past a marshals' post, and past somebody who has drawn alongside. */
export type Picture = 'wall' | 'comes' | 'driver' | 'level' | 'nose' | 'behind' | 'afar' | 'air' | 'stand' | 'post' | 'rival';
export interface Beat { at: number; as: Picture }
const NEAR: readonly Picture[] = ['driver', 'comes', 'level', 'nose', 'behind'];
const FAR: readonly Picture[] = ['stand', 'afar', 'post', 'air', 'rival'];
/** Those in which the face of the helmet is to be seen, one of which there has to be. */
const FACES: readonly Picture[] = ['driver', 'comes', 'level', 'nose'];
/** Which of the two sorts follow the wall, by how glad they are, and when each begins. */
const PLANS: Record<Joy, readonly (readonly [at: number, sort: 'near' | 'far' | 'face' | 'behind'])[]> = {
  3: [[1.75, 'near'], [3.8, 'far'], [5.9, 'face'], [8, 'far']],
  2: [[1.75, 'face'], [3.55, 'far'], [5.3, 'near']],
  1: [[1.75, 'face'], [3.8, 'far']],
  0: [[1.7, 'face'], [4.1, 'behind']],
  [-1]: [[1.5, 'face'], [3.3, 'behind']]
};
/** What there is on the road for them: a straight to look down, people, a post, open sky. */
export type Can = (as: Picture, at: number, to: number) => boolean;
/** `seen` are those of the rides before it, the last one last: what has not been seen for longest comes first, by a little luck. */
export function planRide(seed: number, joy: Joy, seen: readonly string[], can: Can = () => true): Beat[] {
  const roll = dice(seed + 11);
  const out: Beat[] = [];
  const age = (as: Picture): number => {
    const k = seen.lastIndexOf(as);
    return k < 0 ? 1e3 : seen.length - k;
  };
  // The team at the wall is what most of them begin with, but not every one.
  out.push({ at: FROM, as: dice(seed + 29)() < 0.7 ? 'wall' : [...FACES].sort((a, b) => age(b) - age(a))[Math.abs(seed) % 2] });
  PLANS[joy].forEach(([at, sort], n) => {
    const to = PLANS[joy][n + 1]?.[0] ?? LASTS[joy];
    const from = sort === 'behind' ? (['behind', 'air', 'stand', 'post'] as Picture[]) : sort === 'far' ? FAR : sort === 'face' ? FACES : NEAR;
    const fits = from.filter(as => !out.some(q => q.as === as) && can(as, at, to));
    const left = fits.length ? fits : NEAR.filter(as => !out.some(q => q.as === as));
    const oldest = [...left].map(as => ({ as, age: age(as) + roll() * 2.4 })).sort((a, b) => b.age - a.age)[0].as;
    out.push({ at, as: oldest });
  });
  return out;
}
/** Which of them is on. */
export function takeAt(plan: readonly Beat[], since: number): number {
  let on = 0;
  while (on + 1 < plan.length && since >= plan[on + 1].at) on++;
  return on;
}
/** How far beyond the end of their way the camera stands that has them and the people behind them, and how far across the road: by the wall, opposite the `side` on which those people are. */
export const PAST = 5;
export const facingAt = (t: Track, side: number, s: number): number => -side * (sampleAt(t, side > 0 ? t.wallL : t.wallR, s) - 0.8);
/** What the road has to offer, for `planRide`. */
export function canOf(t: Track, way: Way, seats: Float32Array, posts: readonly { i: number }[], beside = false): Can {
  const tunnel = t.def.tunnel;
  return (as, at, to) => {
    const [a, b] = [at, to].map(q => way.at[Math.min(way.at.length - 1, Math.round(q / TENTH))]);
    const covered = Boolean(tunnel) && [a, b].some(q => q.s > tunnel![0] - 40 && q.s < tunnel![1] + 40);
    if (as === 'afar') {
      for (let n = 0; n < (b.s - a.s + t.length) % t.length + 30; n += DS * 2) if (Math.abs(t.k[wrap(a.i + Math.round(n / DS), t.n)]) > 0.006) return false;
      return !covered;
    }
    if (as === 'air') return !covered;
    // In a bend a rear tyre is before his head.
    if (as === 'behind') {
      for (let n = 0; n < gapTo(a.s, b.s, t.length) + 10; n += DS * 2) if (Math.abs(t.k[wrap(a.i + Math.round(n / DS), t.n)]) > 0.012) return false;
      return true;
    }
    // Not before they are there, nor once they are gone.
    if (as === 'rival') return beside && at > ALONGSIDE.level - 0.3 && at < ALONGSIDE.level + 1;
    if (as === 'stand') {
      const on = Math.max(0, gapTo(a.s, b.s, t.length));
      const [l, r] = fansAt(t, seats, wrap(a.i + Math.round(on / 2 / DS), t.n));
      if (Math.max(l, r) < 0.5) return false;
      // From over there the wall is between them wherever the road bends round it, or the lane comes out behind one.
      const s = (a.s + on + PAST) % t.length;
      const d = facingAt(t, r > l ? 1 : -1, s);
      for (let u = at; u < to; u += 0.3) {
        const q = way.at[Math.min(way.at.length - 1, Math.round(u / TENTH))];
        if (!seesAlong(t, s, d, { x: t.x[q.i], z: t.z[q.i], place: q })) return false;
      }
      return true;
    }
    if (as === 'post') return posts.some(p => within(t, a.s, b.s, p.i * DS));
    return true;
  };
}
/** Whether somebody comes by a place in the latter part of a stretch, so that there is a while to see them come. */
const within = (t: Track, from: number, to: number, s: number): boolean => gapTo(from, s, t.length) > 14 && gapTo(s, to, t.length) > -4;
/** The post that a picture of one is of. */
export const postOn = (t: Track, way: Way, take: Beat, to: number, posts: readonly { i: number }[]): number => {
  const [a, b] = [take.at, to].map(q => way.at[Math.min(way.at.length - 1, Math.round(q / TENTH))]);
  return posts.findIndex(p => within(t, a.s, b.s, p.i * DS));
};

// ---- somebody who draws alongside -----------------------------------------------------------

/** From when to when they are beside the player, seconds after the player's flag, how far behind and how far to the side, metres. */
export const ALONGSIDE = { from: 1.6, level: 3.6, to: 6.2, back: 1.6, out: 3.5 } as const;
/** Who it is: whoever was nearest at the flag, and can be there without racing for it, -1 for nobody; and on which side, that of the pits unless they are on the other already. */
export function mateOf(t: Track, cars: readonly Racer[], player: number, foe: number): { mate: number; side: 1 | -1; weave: boolean } {
  const me = cars[player];
  let best = -1;
  let least = Infinity;
  let close = 0;
  cars.forEach((c, k) => {
    if (k === player || c.pit || c.vx < 25) return;
    const gap = gapTo(me.place.s, c.place.s, t.length);
    if (Math.abs(gap) < 14) close++;
    // On the same lap as they finish, just ahead or not far behind.
    if (Math.abs(c.dist - me.dist - gap) > 1 || gap > 30 || gap < -75) return;
    const far = Math.abs(gap) - (k === foe ? 40 : 0);
    if (far < least) [best, least] = [k, far];
  });
  // In the middle of a pack there is no room for it.
  if (close > 1) best = -1;
  const off = best < 0 ? 0 : cars[best].place.d - me.place.d;
  return { mate: best, side: Math.abs(off) > 1 ? (off > 0 ? 1 : -1) : pitSide(t), weave: false };
}
/** Whether they are certain to be there by the time there is a picture of it: from much further back, or in the rain, some are and some are not. */
export function willBe(t: Track, cars: readonly Racer[], player: number, mate: number): boolean {
  if (mate < 0 || t.def.wet) return false;
  const gap = gapTo(cars[player].place.s, cars[mate].place.s, t.length);
  return gap > -28 && gap < 25;
}
/** How fast they go to be there: closing in, level for a moment, and gone. `gap` is how far ahead of the player they are and `out` how far to their side; as long as that is not a car's width they stay a length behind, or in front. */
export function mateRuns(since: number, gap: number, out: number, v: number): number {
  if (since > ALONGSIDE.to) return v - 3;
  const clear = out > 2.6;
  return v + clamp(((clear ? -ALONGSIDE.back : gap > 3 ? 8 : -8) - gap) * 1.1, -9, 16);
}

// ---- all of it together --------------------------------------------------------------------

/** What is heard of it besides the engine: when, what, and from which side, -1 to 1. */
export interface Cue { at: number; what: 'shout' | 'claps' | 'horn'; pan: number }
export interface Ride {
  joy: Joy;
  /** Seconds from the flag to its end. */
  lasts: number;
  plan: readonly Beat[];
  glad: Glad;
  cues: readonly Cue[];
  /** What there is beside the road for each of the pictures. */
  sights: readonly { post: Post | null; stand: -1 | 0 | 1; /** How far the car comes while it is on, metres. */ on: number }[];
}
type Post = { i: number; side: 1 | -1 };
/** From when on the driver does something, after a picture of the wall: the car is by it by then, and near enough to the next one. */
const BEGINS: Record<Joy, number> = { 3: 1.1, 2: 1.1, 1: 1.2, 0: 1.4, [-1]: 1.2 };
/** Everything of a ride home, at the flag: `me` is whoever has taken it, `nth` which race of this device it is. */
export function rideHome(t: Track, me: Racer, joy: Joy, luck: number, nth: number, seats: Float32Array, posts: readonly Post[], seen: readonly string[] = [], beside = false): Ride {
  const way = wayHome(t, me.place.s, me.vx, me.profile);
  const whom = whomOf(t, way, seats);
  const plan = planRide(luck, joy, seen, canOf(t, way, seats, posts, beside));
  const begins = plan[0].as === 'wall' ? BEGINS[joy] : 0.7;
  const late = <T extends readonly number[]>(q: T): [number, number] => [q[0] - begins, q[1] - begins];
  const { acts, pose, at } = createGlad(luck, joy, nth, pitSide(t) > 0 ? -1 : 1, undefined, {
    free: freeOf(way).map(late), whom: whom.filter(q => q.kind !== 'wall').map(q => ({ from: q.from - begins, to: q.to - begins, side: q.side }))
  });
  const glad: Glad = { acts, pose, at: (since, free) => at(since - begins, free) };
  const side = pitSide(t);
  const cues: Cue[] = [];
  if (joy > 0) cues.push({ at: 0.34, what: 'shout', pan: side * 0.6 }, { at: 0.75, what: 'claps', pan: side * 0.6 });
  else if (joy === 0) cues.push({ at: 0.4, what: 'claps', pan: side * 0.6 });
  // Whoever is waved at answers.
  for (const a of acts) {
    const to = whom.find(q => q.kind === 'stand' && a.at + begins > q.from - 0.3 && a.at + begins < q.to);
    if (to && FANS.includes(a.what) && a.at + begins < LASTS[joy] - 0.8) cues.push({ at: a.at + begins + 0.45, what: cues.some(q => q.what === 'horn') || joy < 1 ? 'claps' : 'horn', pan: to.side * 0.6 });
  }
  const sights = plan.map((q, n) => {
    const to = plan[n + 1]?.at ?? LASTS[joy];
    const mid = way.at[Math.round((q.at + to) * 5)];
    const [l, r] = fansAt(t, seats, mid.i);
    return { post: q.as === 'post' ? posts[postOn(t, way, q, to, posts)] ?? null : null, on: gapTo(way.at[Math.round(q.at * 10)].s, way.at[Math.round(to * 10)].s, t.length), stand: (Math.max(l, r) < 0.25 ? 0 : r > l ? 1 : -1) as -1 | 0 | 1 };
  });
  return { joy, lasts: LASTS[joy], plan, glad, cues: cues.sort((a, b) => a.at - b.at), sights };
}
const FANS: readonly string[] = ['wave', 'point', 'claps', 'arms', 'one'];
/** Whoever sits in the stands at home: guessed from the language the game is played in, as nobody is asked for more. */
export const homeOf = (lang: string): string => ({ es: 'ESP', ca: 'ESP', en: 'GBR' }[lang.slice(0, 2).toLowerCase()] ?? '');

// ---- what is remembered of it -------------------------------------------------------------

const SEEN = 'arcade-gp-rides';
export function ridesSeen(): string[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(SEEN) ?? '[]');
    return Array.isArray(all) ? all.filter(q => typeof q === 'string') : [];
  } catch {
    return [];
  }
}
export function rideSeen(plan: readonly Beat[]): void {
  try {
    localStorage.setItem(SEEN, JSON.stringify([...ridesSeen(), ...plan.slice(1).map(q => q.as)].slice(-24)));
  } catch {
    // Private mode, or full: the next one begins with any of them.
  }
}

// ---- the team at the wall --------------------------------------------------------------------

type P3 = [number, number, number];
/** How many of them there are; the third has the board. */
export const HANGERS = 8;
/** The top of the wall and of the net that stands on the middle of it, metres above the lane, and how far beyond its face that is. */
const [LEDGE, NET, MID] = [1.05, 2.37, 0.2];
/** Along the wall, and how far behind it: six stand on it, and two in the lane at its foot. */
const PLACES: readonly (readonly [x: number, z: number])[] = [[-3.6, 0.36], [-2.55, 0.36], [-1.2, 0.36], [0.05, 0.36], [1.1, 0.36], [2.3, 0.36], [3.3, 0.36], [3.62, 0.86]];
/** The team's board, held out over it: the middle of it, and half its size. */
export const PLATE = { x: -1.2, y: 2.86, z: -0.2, half: 0.36 } as const;
export interface Hanger { x: number; y: number; z: number; a: number; hip: number; lean: number; left: P3 | null; right: P3 | null; look: P3; grip: number; mood: { smile: number; open: number } }
/**
 * What each of them does: `since` is seconds from the flag, less than nought while they wait for it, `place` what it was worth. In metres from the
 * middle of the group on the wall's face: x the way the cars go, y from the lane, z towards the garages.
 */
export function hangerAt(n: number, since: number, place: number, now: number): Hanger {
  const [x, z] = PLACES[n];
  const down = n === 7;
  const own = now * (8.5 + 0.9 * ((n * 5) % 4)) + n * 1.7;
  const won = place <= 3;
  // Not all in the same moment.
  const up = smooth(0.02 + 0.045 * ((n * 3) % 5), 0.24 + 0.05 * ((n * 3) % 5), since);
  const y = down ? 0 : LEDGE;
  // Out and down on the net: held up by the shoulders, an arm is folded in two and its elbow goes where it pleases.
  const hold = (side: 1 | -1): P3 => (down ? [x + side * 0.25, 1.05, z - 0.3] : [x + side * 0.36, NET - 0.27, MID]);
  const it: Hanger = { x, y, z, a: -Math.PI / 2, hip: 0.92, lean: 0.1, left: hold(-1), right: hold(1), look: [x - 9, 1.2, -5], grip: 0.8, mood: { smile: 0.2, open: 0 } };
  if (since <= 0) return it;
  // They follow it past and look after it.
  const by = smooth(0.3, 1, since);
  it.look = [x - 9 + 20 * by, 1.2, -5];
  const reach = (side: 1 | -1, high: number, out: number, wide = 0.24): P3 => [x + side * wide, y + high, z - out];
  const to = (from: P3, p: P3, f = up): P3 => [from[0] + (p[0] - from[0]) * f, from[1] + (p[1] - from[1]) * f, from[2] + (p[2] - from[2]) * f];
  if (won) {
    it.mood = { smile: 1, open: 0.4 + 0.6 * up };
    it.grip = 0.8 + 0.2 * up;
    const beat = 0.11 * Math.sin(own) * up;
    if (n === 2) {
      // The board, shaken over the net at whoever goes by.
      const y0 = PLATE.y - 0.36 + 0.07 * Math.sin(now * 14) * up;
      it.left = to(hold(-1), [PLATE.x + 0.03, y0, PLATE.z + 0.16]);
      it.right = to(hold(1), [PLATE.x + 0.03, y0, PLATE.z - 0.24]);
      it.lean = 0.16;
    } else if (n === 6 || n === 7) {
      // Two who have each other round the neck, one on the wall and one below him.
      const o = PLACES[13 - n];
      it.a = -Math.PI / 2 + (n === 6 ? 0.9 : -0.5) * up;
      it.left = to(hold(-1), n === 6 ? reach(-1, 1.78 + beat, 0.1) : [o[0] - 0.12, 1.75, o[1] + 0.12]);
      it.right = to(hold(1), n === 6 ? [o[0] - 0.05, 1.62, o[1] - 0.1] : reach(1, 1.86 + beat, 0.12));
      it.hip = 0.92 - 0.05 * up * (1 + Math.sin(own * 0.9)) * 0.5;
    } else if (n === 4) {
      // One who cannot believe it.
      const h = 1.66;
      it.left = to(hold(-1), [x - 0.15, y + h, z - 0.03]);
      it.right = to(hold(1), [x + 0.15, y + h, z - 0.03]);
      it.grip = 0.15;
      it.lean = 0.1 - 0.1 * up;
    } else if (n === 1) {
      it.left = to(hold(-1), reach(-1, 1.68 + beat, 0.3, 0.34));
      it.right = to(hold(1), reach(1, 1.86 - beat, 0.16));
      it.hip = 0.92 - 0.07 * up * (0.5 + 0.5 * Math.sin(own * 0.8));
    } else {
      // An arm as far over it as it goes, and the other holds on.
      const right = n !== 5;
      const far = reach(right ? 1 : -1, n === 3 ? 1.62 + beat : 1.8 + beat, 0.42, 0.16);
      if (right) it.right = to(hold(1), far);
      else it.left = to(hold(-1), far);
      it.lean = 0.1 + 0.12 * up;
      if (n === 3) it.grip = 0.1;
    }
    return it;
  }
  if (place <= 6 && (n % 2 === 0) && !down) {
    // Hands over the net, and applause.
    const gap = 0.05 + 0.09 * Math.abs(Math.sin(own * 0.8));
    it.left = to(hold(-1), [x - gap, y + 1.52, z - 0.42]);
    it.right = to(hold(1), [x + gap, y + 1.52, z - 0.42]);
    it.grip = 0.1;
    it.mood = { smile: 0.8, open: 0.2 };
  } else if (n === 3) {
    // One flat hand: never mind.
    const lifted = smooth(0.15, 0.45, since) * (1 - smooth(1.3, 1.7, since));
    it.right = to(hold(1), reach(1, 1.75, 0.3), lifted);
    it.grip = 0.8 - 0.7 * lifted;
  }
  if (place > 6 && n % 3 === 1) {
    // And some have seen enough.
    it.look = [x, 1.3, -5 + 9 * smooth(0.5, 1.2, since)];
    it.lean = 0.1 + 0.05 * smooth(0.5, 1.2, since);
  }
  return it;
}
