/**
 * Where the teams live over a weekend: the garages from inside, the stand on the pit wall in front of each, and those who
 * work there. Engineers read the screens and talk on the radio, one leans on the wall and looks down the road, a mechanic
 * polishes the spare nose; no two teams are at it in the same places. The people who service the car are `crew.ts`'s.
 * Everything is in a box's own metres: `x` ahead of its middle, `o` beyond the pit wall, `up` from the ground, for pits
 * on either side of the road.
 */
import * as THREE from 'three';
import { type Soup, type V3 } from './build';
import type { Figure, P3, Pose } from './figure';
import { bayAt, BAY, DEEP, buildAwning, buildGarage, buildTenant, coloursOf, DARK, FLOOR, kitAt, RUBBER, screen, set, shutter, STEEL, TENANTS, type Built, type Kit, type Tenant } from './garage';
import { lookOf, type Look, type Role } from './looks';
import { moodOf } from '../change';
import { claps, CUPPED, lot } from '../claps';
import { boxAt, PAVED, pitSide } from '../pits';
import type { PitStop } from '../race';
import { TEAM_IDS, type TeamId } from '../teams';
import { DS, type Track } from '../track';
import { clamp } from '../../engine/math';

/** Somebody who is not in the crowd and does not change wheels. */
export interface Mate {
  pose: Pose;
  suit: V3;
  trim: V3;
  hat: V3;
  team: TeamId | null;
  look: Look;
  /** Under the lamps of a garage. */
  lit?: boolean;
  /** What there is to do, for as long as anybody can see it. `centre` is what the shadows are drawn round, `LEAD` in front of the player's car. */
  act?(time: number, dt: number, centre: THREE.Vector3, went?: Went | null): void;
}

/** How the player's stop went and when the car left: 1 for a perfect one, 0 for one like any other, -1 for one that cost time. */
export type Went = NonNullable<Figure['went']>;
const told = new WeakMap<PitStop, Went>();
export function wentOf(p: PitStop | null, time: number): Went | null {
  if (p?.phase !== 'out' || !p.total) return null;
  const had = told.get(p);
  if (had) return had;
  // The same word as the crew's.
  const went = { how: { perfect: 1, good: 0, poor: -1, held: -1 }[moodOf(p, p.wait?.time)], at: time };
  told.set(p, went);
  return went;
}
/** Seconds after the car has gone that somebody is still full of it. */
const FULL = 3.2;
/** Somebody who has watched it go: both arms up or a fist for a perfect stop, a hand to the head for a poor one, a clap for the rest. */
export function reacts(m: Pose, how: number, since: number, seed: number): void {
  const near = (ahead: number, left: number, up: number): P3 => [m.x + Math.cos(m.a) * ahead + Math.sin(m.a) * left, m.y + up, m.z + Math.sin(m.a) * ahead - Math.cos(m.a) * left];
  const kind = Math.floor(lot(seed, 53) * (how < 0 ? 3 : 5));
  Object.assign(m, { left: null, right: null, fold: false, flat: false, up: undefined, ear: undefined, grip: undefined, lean: 0.03, over: 0.28 });
  if (how < 0) {
    // Nobody shouts. A hand on the head, both of them, or on the hips, and a look at the ground.
    m.mood = { strain: 0.8, open: 0.1 };
    if (kind < 2) m.right = near(0.05, -0.1, 1.76);
    if (kind === 1) m.left = near(0.05, 0.1, 1.76);
    if (kind === 2) [m.left, m.right] = [near(0.05, 0.2, 0.99), near(0.05, -0.2, 0.99)];
    m.grip = kind === 2 ? 0.5 : 0.3;
    if (since > 0.9) [m.look, m.lean] = [near(1.2, 0.5 * Math.sin(since * 4.5), 0.35), 0.1];
    return;
  }
  const beat = since * (7 + 4 * lot(seed, 54));
  // They have been leaning in to see: it brings them up straight, and some on to their toes.
  if (how > 0) m.hip = Math.min(m.hip + 0.02 + 0.02 * Math.max(0, Math.sin(beat)), 0.97);
  if (how > 0 && kind < 3) {
    m.mood = { smile: 0.9, open: 0.55 };
    m.grip = 1;
    // One fist, both, or both and then a clap over the head.
    const up = 1.82 + 0.09 * Math.sin(beat) - 0.12 * THREE.MathUtils.smoothstep(since, 1.6, FULL);
    m.right = near(0.14, -0.26, up);
    if (kind) m.left = near(0.14, 0.26, up + 0.03 + 0.05 * Math.sin(beat + 0.7));
    if (kind === 2 && since > 0.75) {
      const apart = claps(since, seed, 0.13);
      [m.left, m.right, m.grip] = [near(0.2, apart, 1.86 + CUPPED), near(0.2, -apart, 1.86), 0.12];
    }
  } else {
    m.mood = { smile: how > 0 ? 0.9 : 0.5, open: how > 0 ? 0.3 : 0 };
    const apart = claps(since, seed);
    [m.left, m.right, m.grip] = [near(0.31, apart, 1.26 + CUPPED), near(0.31, -apart, 1.26), 0.12];
  }
}

export interface PaddockSite {
  t: Track;
  P(i: number): Soup;
  heading(i: number): number;
  /** Which of the garages stand. */
  garages: Built;
  /** Where lettering goes. */
  signs(i: number): Soup;
  boards(i: number): Soup;
  /** Built for a phone. */
  lite?: boolean;
  /** Where what is under the roof goes, `u` metres from the line, and how bright its lamps are. */
  inside?(u: number): Soup;
  glow?: number;
  /** Whose garage the player comes in to. */
  mine?: TeamId;
}

const LEAD = 24;
const VEST: V3 = [0.46, 0.46, 0.44];
/** How near a car is to somebody when it is his own team's and in its box, in metres. */
const OURS = 13;
/** One thing somebody does for a while: how likely it is beside the others, how many seconds it takes, and what it is, `since` it was begun. */
type Does = [odds: number, long: number, what: (m: Pose, since: number, dt: number) => void];
/** The stand on the wall: its middle and half its length, how high one stands on it, and where that begins and ends beyond the wall. */
const PERCH = { x: 1.5, half: 1.65, up: 0.5, from: 0.42, to: 1.16, roof: 2.72 } as const;

/** How fast somebody walks who is in no hurry, how near the car is by then, and how far it has gone before he turns back. */
const [STROLL, NEAR, GONE] = [1.25, 75, 45];
/**
 * One of the player's own people leaves what he is at when the car comes down the lane, stands on the threshold for as long as
 * it is worked on, sends it off with a fist and a clap, and walks back: from where he works, round by a corner, to the last place.
 */
export function stepsOut(mate: Mate, kit: Kit, [from, by, to_]: [number, number][], up: number): void {
  const { pose, act: works } = mate;
  const board = mate.look.board;
  // A curve, not a corner: feet that are down cannot turn on the spot.
  const marks = Array.from({ length: 17 }, (_, k) => k / 16).map(f => {
    const [x, o] = [0, 1].map(q => (1 - f) ** 2 * from[q] + 2 * f * (1 - f) * by[q] + f * f * to_[q]);
    return kit.spot(x, o, up);
  });
  const [fx, fz] = [Math.cos(kit.h), Math.sin(kit.h)];
  const middle = kit.spot(0, 0);
  const legs = marks.slice(1).map((p, k) => Math.hypot(p[0] - marks[k][0], p[2] - marks[k][2]));
  const long = legs.reduce((a, b) => a + b, 0);
  const lane = kit.h - (kit.side * Math.PI) / 2;
  const near = (ahead: number, left: number, tall: number): P3 => [pose.x + Math.cos(pose.a) * ahead + Math.sin(pose.a) * left, pose.y + tall, pose.z + Math.sin(pose.a) * ahead - Math.cos(pose.a) * left];
  let [gone, speed, stood, since] = [0, 0, 0, 0];
  let was: P3 | null = null;
  const seed = kit.h * 7 + from[0];
  mate.act = (time, dt, centre, went) => {
    const car: P3 = [centre.x - fx * LEAD, centre.y + 0.55, centre.z - fz * LEAD];
    const [dx, dz] = [car[0] - middle[0], car[2] - middle[2]];
    const [along, over] = [dx * fx + dz * fz, (dz * fx - dx * fz) * kit.side];
    const pace = was && dt ? Math.hypot(car[0] - was[0], car[2] - was[2]) / dt : 99;
    was = car;
    // Out on the track it is nobody's business in here.
    const comes = over > 0.8 && over < PAVED && along > -NEAR && along < GONE;
    if (Math.abs(along) < 2 && comes && pace < 0.4) [stood, since] = [stood + dt, 0];
    else if (stood) since += dt;
    if (!comes) stood = 0;
    if (!comes && gone <= 0) return works!(time, dt, centre, went);
    const want = comes ? long - gone : -gone;
    // Up to a walk and down from it again, with what is left of the way.
    speed += clamp(Math.sign(want) * Math.min(STROLL, 0.12 + Math.sqrt(2.4 * Math.abs(want))) - speed, -3 * dt, 3 * dt);
    const next = Math.abs(want) < 0.012 ? gone + want : clamp(gone + speed * dt, 0, long);
    const walks = Math.abs(want) > 0.012;
    gone = next;
    let [k, rest] = [0, gone];
    while (k < legs.length - 1 && rest > legs[k]) rest -= legs[k++];
    const [a, b] = [marks[k], marks[k + 1]];
    const f = legs[k] ? rest / legs[k] : 0;
    [pose.x, pose.y, pose.z] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    const to = walks ? Math.atan2(b[2] - a[2], b[0] - a[0]) + (want < 0 ? Math.PI : 0) : lane + clamp(Math.atan2(Math.sin(Math.atan2(car[2] - pose.z, car[0] - pose.x) - lane), Math.cos(Math.atan2(car[2] - pose.z, car[0] - pose.x) - lane)), -0.8, 0.8);
    pose.a += clamp(Math.atan2(Math.sin(to - pose.a), Math.cos(to - pose.a)) * 6, -4, 4) * dt;
    Object.assign(pose, { hip: 0.94, lean: 0.03, run: walks ? clamp(0.12 + 0.16 * Math.abs(speed), 0.06, 0.34) : 0, left: null, right: null, look: comes ? car : null, ear: undefined, fold: false, flat: false, up: undefined, grip: undefined, mood: undefined });
    const holds = (): void => {
      pose.left = near(0.27, 0.1, 1.09);
      pose.up = 'left';
    };
    if (board) holds();
    if (walks) return;
    const quick = 0.05 + 0.2 * lot(seed, 8);
    if (stood && since > quick && went && went.how && since < FULL) {
      reacts(pose, went.how, since - quick, seed);
      if (board) {
        // The board stays where it is, and the other hand says it.
        if (went.how > 0) pose.right = near(0.14, -0.26, 1.82 + 0.09 * Math.sin(since * 9));
        holds();
      }
    } else if (stood && since > 0.35) {
      pose.grip = 1;
      if (since < 1.7) pose.right = near(0.2 + 0.05 * Math.sin(since * 9), -0.24, 1.62 + 0.09 * Math.sin(since * 9));
      else if (!board && since < 5) {
        const apart = claps(since - 1.7, seed);
        [pose.left, pose.right, pose.grip] = [near(0.32, apart, 1.2 + CUPPED), near(0.32, -apart, 1.2), 0.12];
      }
    } else {
      // Hands on his hips, and in closer the longer it lasts.
      pose.lean = 0.03 + 0.09 * clamp(stood / 4, 0, 1);
      pose.grip = 0.5;
      pose.right = near(0.05, -0.2, 0.99);
      if (!board) pose.left = near(0.05, 0.2, 0.99);
    }
  };
}

/** Two who know each other: where each of them stands, and whether he has eyes for the other just now. */
export interface Pair {
  of: [Pose | null, Pose | null];
  free: [boolean, boolean];
  seed: number;
}
const pair = (seed: number): Pair => ({ of: [null, null], free: [false, false], seed });
/** Whose word it is, 0 or 1, and for how long he has had it; -1 while there is nothing to say. They talk for some seven seconds in thirteen, and take turns. */
export function wordOf(p: Pair, time: number): readonly [who: number, since: number] {
  const every = 12 + 3 * lot(p.seed, 71);
  const v = time + 40 * lot(p.seed, 72);
  const at = v % every;
  const long = 1.5 + lot(p.seed, 73);
  const turn = Math.floor(at / long);
  return turn > 3 ? [-1, 0] : [(turn + Math.floor(v / every)) % 2, at % long];
}

/** Whoever takes people on: the box they are placed round, whose they are, and where they are put down. */
interface Hire {
  t: Track;
  kit: Kit;
  /** Which box, for everybody's own clock. */
  k: number;
  id: TeamId | null;
  paint: V3;
  trim: V3;
  shirt: V3[];
  /** Whether the garage there stands. */
  inside: boolean;
  /** They are the player's own. */
  cares?: boolean;
  mates: Mate[];
}
type Friend = { with: Pair; as: 0 | 1 };
/** What somebody does who watches his own car being worked on: from one corner of it to the next, and never the same way of standing for two breaths. */
function follows(m: Pose, stood: number, seed: number, h: number, screens: P3 | null): void {
  const beat = stood / 1.5 + lot(seed, 11);
  const turn = Math.floor(beat);
  const kind = (Math.floor(lot(seed, 12) * 5) + turn) % 5;
  const corner = 1.7 * ((turn + Math.floor(seed)) % 2 ? 1 : -1);
  const near = (ahead: number, left: number, up: number): P3 => [m.x + Math.cos(m.a) * ahead + Math.sin(m.a) * left, m.y + up, m.z + Math.sin(m.a) * ahead - Math.cos(m.a) * left];
  if (m.look) m.look = [m.look[0] + Math.cos(h) * corner, m.look[1], m.look[2] + Math.sin(h) * corner];
  if (m.flat || m.sit || m.up) {
    // Hands full: a look at what the screens or the page have to say.
    if (kind === 1 && screens) m.look = screens;
    return;
  }
  Object.assign(m, { left: null, right: null, fold: false, ear: undefined, grip: 0.5 });
  if (kind === 0) m.fold = true;
  else if (kind === 1) [m.left, m.right] = [near(0.05, 0.2, 0.99), near(0.05, -0.2, 0.99)];
  else if (kind === 2) [m.right, m.left] = [near(0.155, -0.02, 1.47), near(0.2, -0.1, 1.12)];
  else if (kind === 3) {
    // How long is that now? One look at the wrist.
    m.left = near(0.25, 0.02, 1.24);
    if (beat - turn > 0.15 && beat - turn < 0.7) m.look = near(0.24, 0.05, 1.24);
  } else m.ear = 'right';
}
/** What places people round a box, and the things anybody may do. */
function staffOf({ t, kit, k, id, paint, trim, shirt, inside, cares, mates }: Hire) {
  const { spot, side, h } = kit;
  const car = new THREE.Vector3();
  const box = spot(0, 0);
  const facing = (deg: number): number => h + side * (deg * Math.PI) / 180;
  let n = 0;
  /**
   * `deg` is 0 along the road and 90 towards the garage. What he does is drawn from `does` a few seconds at a time, each to
   * his own clock. When the car is near he looks at it as often as not, and turns on his feet for it as far as `most`.
   */
  const mate = (role: Role, x: number, o: number, up: number, deg: number, does: Does[], { most = 1, more = {}, wears, with: pal, as = 0 }: { most?: number; more?: Partial<Pose>; wears?: Partial<Look>; with?: Pair; as?: 0 | 1 } = {}): void => {
    const i = n++;
    const p = spot(x, o, up);
    // Out on the wall in the rain it is jackets.
    const own = lookOf(id, i + 3, role);
    const look = { ...own, ...(role === 'crew' ? { tied: false, shirt: false } : {}), ...wears, ...(t.def.wet && o < 1.5 ? { shirt: false, coat: true, pass: false } : {}) };
    // Nor are there dark glasses under a roof.
    if (inside && o > PAVED) look.glasses = false;
    // It is warm under the lamps: some have let their overalls down and tied them.
    const vest = role === 'crew' && !t.def.wet && inside && o > PAVED && !look.helmet && lot(k * 17 + i, 31) < 0.22;
    if (vest) Object.assign(look, { shirt: true, tied: true, pass: false, slacks: paint, open: 0 });
    look.slacks ??= paint;
    const pose: Pose = { x: p[0], y: p[1], z: p[2], a: facing(deg), hip: 0.94, lean: 0.03, step: 0, run: 0, left: null, right: null, look: null, over: 0.5, ...more };
    if (pal) pal.of[as] = pose;
    /** Where he looks at the one he talks to. */
    const face: P3 = [0, 0, 0];
    const plain = { lean: pose.lean, left: null, right: null, look: null, ear: undefined, fold: false, flat: false, up: undefined, grip: undefined, mood: undefined, over: pose.over };
    const seed = k * 17 + i;
    const home = facing(deg);
    let [turns, since, left, watching] = [0, 0, 0, false];
    let now = does[0][2];
    /** Their own car is in its box, which nearly everybody looks at. */
    let ours = false;
    /** For how long it has stood there. */
    let stood = 0;
    const at = new THREE.Vector3();
    const next = (far: number): void => {
      turns++;
      since = 0;
      watching = far < 60 && lot(seed, turns) < (far < OURS ? 0.9 : 0.62 * clamp((60 - far) / 30, 0, 1));
      // Never the same again.
      const may = does.filter(d => turns === 1 || d[2] !== now);
      let at = lot(seed + 0.5, turns) * may.reduce((sum, d) => sum + d[0], 0);
      const what = may.find(d => (at -= d[0]) <= 0) ?? may[0];
      now = what[2];
      left = (watching ? 2.6 : what[1]) * (0.7 + 0.7 * lot(seed + 0.7, turns));
    };
    next(99);
    left *= lot(seed, 0);
    mates.push({
      pose, lit: inside && o > PAVED, suit: vest ? VEST : look.shirt ? shirt[0] : paint, trim: vest ? VEST : look.shirt ? shirt[1] : trim, hat: trim, team: id, look,
      act(time, dt, centre, went) {
        car.set(centre.x - Math.cos(h) * LEAD, centre.y + 0.55, centre.z - Math.sin(h) * LEAD);
        since += dt;
        left -= dt;
        const far = Math.hypot(car.x - pose.x, car.z - pose.z);
        // It comes in: each of them notices in his own time, but soon.
        if (far < OURS && !ours) left = Math.min(left, 0.15 + 1.2 * lot(seed, 7));
        ours = far < OURS;
        stood = cares && ours && car.distanceTo(at) < 0.4 * dt ? stood + dt : Math.max(0, stood - 2 * dt);
        at.copy(car);
        if (left <= 0) next(far);
        Object.assign(pose, plain);
        now(pose, since, dt);
        let want = 0;
        const other = pal?.of[1 - as];
        if (pal) pal.free[as] = !watching && !(cares && went && time - went.at < FULL);
        if (pal && other && pal.free[0] && pal.free[1]) {
          const [who, long] = wordOf(pal, time);
          if (who >= 0) {
            const mine_ = who === as;
            const heard = Math.max(0, Math.sin(long * 6 + seed));
            face[0] = other.x;
            face[1] = other.y + other.hip + 0.66 - (mine_ ? 0 : 0.16 * heard * Number(long > 0.5 && long < 1.6));
            face[2] = other.z;
            pose.look = face;
            pose.ear = undefined;
            pose.mood = mine_ ? { open: 0.12 + 0.34 * Math.abs(Math.sin(long * 8.3) * Math.sin(long * 3.1 + seed)), smile: 0.25 * lot(seed, 74) } : { smile: 0.4 * lot(seed, 75) };
            // A hand says it too, where it has nothing to hold.
            if (mine_ && !pose.flat && !pose.up && !pose.sit) {
              pose.fold = false;
              pose.left = null;
              pose.right = near(pose, 0.3, -0.17 + 0.06 * Math.sin(long * 4), 1.15 + 0.06 * Math.sin(long * 5));
              pose.grip = 0.2;
            }
            const to = Math.atan2(other.z - pose.z, other.x - pose.x) - home;
            want = clamp(Math.atan2(Math.sin(to), Math.cos(to)), -most, most) * 0.7;
          }
        }
        if (watching) {
          const screens = pose.look ?? null;
          pose.look = car.toArray() as P3;
          if (stood > 0.4) follows(pose, stood, seed, h, screens);
          const rel = Math.atan2(Math.sin(Math.atan2(car.z - pose.z, car.x - pose.x) - home), Math.cos(Math.atan2(car.z - pose.z, car.x - pose.x) - home));
          if (Math.abs(rel) > 0.7) want = clamp(rel, -most, most);
        }
        const turned = Math.atan2(Math.sin(pose.a - home), Math.cos(pose.a - home));
        pose.a = home + turned + clamp((want - turned) * 3, -2, 2) * dt;
        // Then it is gone, and it shows how that went, on each of them in his own time.
        // Whoever stands nearest sees it first.
        const off = Math.hypot(pose.x - box[0], pose.z - box[2]);
        const after = cares && went ? time - went.at - 0.04 - 0.022 * off - 0.22 * lot(seed, 8) : -1;
        // The longer it stands the closer they look.
        if (watching && stood > 1 && !pose.flat && !pose.up) pose.lean += 0.1 * THREE.MathUtils.smoothstep(stood, 1, 3);
        if (after > 0 && after < FULL && (went!.how || lot(seed, 9) < 0.5) && off < 18) {
          pose.look = car.toArray() as P3;
          reacts(pose, went!.how, after, seed);
        }
        // Turned well away from what he leant on, he has let go of it.
        if (pose.flat && Math.abs(turned) > 0.6) Object.assign(pose, { left: null, right: null, flat: false, lean: Math.min(pose.lean, 0.1) });
      }
    });
  };
  /** Hands in the box's metres, laid on something: his left is on the other side where the pits are. */
  const both = (m: Pose, a: V3, b: V3): void => {
    [m.left, m.right] = side > 0 ? [a, b] : [b, a];
    m.flat = true;
  };
  /** In his own: ahead, to his left, and up from what he stands on. */
  const near = (m: Pose, ahead: number, left: number, up: number): P3 => [m.x + Math.cos(m.a) * ahead + Math.sin(m.a) * left, m.y + up, m.z + Math.sin(m.a) * ahead - Math.cos(m.a) * left];
  /** The place given, with a nod to it. */
  const nod = (p: V3, since: number): V3 => [p[0], p[1] - 0.3 * Math.max(0, Math.sin(since * 7)) * Number(since < 1.8), p[2]];
  const eyes = (x: number, o: number, up: number): ((m: Pose) => void) => {
    const p = spot(x, o, up);
    return m => void (m.look = p);
  };
  // What anybody may do who has nothing in his hands.
  const folds = (p: V3) => (m: Pose): void => {
    m.fold = true;
    m.look = p;
  };
  const thinks = (p: V3) => (m: Pose): void => {
    m.right = near(m, 0.155, -0.02, 1.47);
    m.left = near(m, 0.2, -0.1, 1.12);
    m.grip = 0.6;
    m.look = p;
  };
  const calls = (p: V3, ear: 'left' | 'right') => (m: Pose, since: number): void => {
    m.ear = ear;
    m.look = nod(p, since - 1);
  };
  return { mate, both, near, nod, eyes, folds, thinks, calls };
}

export function buildPaddock({ t, P, heading, garages, signs, boards, lite = false, inside: under, glow, mine }: PaddockSite): Mate[] {
  const side = pitSide(t);
  const mates: Mate[] = [];
  TEAM_IDS.forEach((id, k) => {
    const s = boxAt(k + 1);
    const at = Math.floor(s / DS);
    const out = P(at);
    const h = heading(at);
    const kit = kitAt(t, out, side, s, h, lite, under?.(s), glow);
    const { spot, block, post } = kit;
    /** Four ways to share out the garage and the stand, no two alike side by side. */
    const way = (k * 3 + 1) % 4;
    const { paint, trim } = coloursOf(id);
    // What the engineers wear: the car's colour, or the other of the two where that is black.
    const shirt = paint[0] + paint[1] + paint[2] < 0.12 ? [trim, paint] : [paint, trim];
    const sheet = boards(at);

    // ---- the garage ------------------------------------------------------------------
    const bays = [0, BAY].filter(c => bayAt(garages, s + c));
    buildGarage(kit, id, bays.map(c => ({ c, end: !bayAt(garages, s + c + BAY) })), signs(at), sheet, way, id === mine);
    const inside = bays.includes(0);
    if (!inside) buildAwning(kit, id, signs(at), sheet);
    if (inside) kit.lit(() => {
      // A flight case on wheels with the car's own computer on it, its lid towards the lane.
      const [x, o] = [-1.55, PAVED + 1.35];
      block(x, o, 0.1, 1.15, 0.8, 0.5, DARK, 0.45, 0, 'fbte');
      for (const up of [0.1, 0.48, 0.86]) block(x, o, up, 1.18, 0.035, 0.53, STEEL, 0.3, 0.85, 'fbe');
      for (const e of [-0.5, 0.5]) block(x + e, o, 0, 0.06, 0.1, 0.44, DARK, 0.6, 0, 'fbe');
      block(x - 0.2, o + 0.06, 0.9, 0.36, 0.035, 0.27, [0.1, 0.1, 0.105]);
      block(x - 0.2, o - 0.09, 0.93, 0.36, 0.27, 0.025, [0.1, 0.1, 0.105]);
      block(x - 0.2, o - 0.104, 1.03, 0.12, 0.05, 0.004, trim, 0.4, 0, 'f');
      screen(kit, sheet, x - 0.2, o - 0.074, 0.95, 0.31, 0.22, 'traces');
      set(kit, sheet, x + 0.34, o + 0.06, 0.9, 0.38, 'times');
      // The spare nose on its trestles.
      for (const e of [1.75, 2.75]) {
        for (const q of [-0.24, 0.24]) post(e, PAVED + 1.55 + q, 0, 0.018, 0.72, STEEL, 4);
        block(e, PAVED + 1.55, 0.7, 0.07, 0.05, 0.6, STEEL, 0.4, 0.8);
      }
      // Ahead, half as wide, its middle's height and half as high.
      const rings = [[1.42, 0.2, 0.9, 0.15], [1.75, 0.185, 0.895, 0.135], [2.15, 0.16, 0.885, 0.112], [2.55, 0.13, 0.87, 0.086], [2.85, 0.1, 0.855, 0.063], [3.05, 0.066, 0.843, 0.04], [3.16, 0.03, 0.838, 0.018]];
      const around = lite ? 8 : 12;
      const round = (r: number[], q: number): V3 => {
        const a = (q / around) * Math.PI * 2;
        const [c, n] = [Math.cos(a), Math.sin(a)];
        return spot(r[0], PAVED + 1.55 + Math.sign(c) * Math.abs(c) ** 0.7 * r[1], r[2] + Math.sign(n) * Math.abs(n) ** 0.7 * r[3]);
      };
      const away = (r: number[], q: number): V3 => {
        const a = (q / around) * Math.PI * 2;
        const [c, n] = [Math.cos(a) * side, Math.sin(a)];
        return [-Math.sin(h) * c, n, Math.cos(h) * c];
      };
      for (let e = 1; e < rings.length; e++) for (let q = 0; q < around; q++) {
        const [a, b] = [rings[e - 1], rings[e]];
        const [i, j] = side > 0 ? [q + 1, q] : [q, q + 1];
        kit.soup.quad(round(a, i), round(b, i), round(b, j), round(a, j), e === 4 || e === 3 ? trim : paint, 0.22, 0, undefined, [away(a, i), away(b, i), away(b, j), away(a, j)]);
      }
      // Shut behind by a bulkhead, with the four studs it hangs on the car by.
      for (let q = 0; q < around; q++) {
        const [a, b] = [round(rings[0], q), round(rings[0], q + 1)];
        const c = spot(rings[0][0], PAVED + 1.55, rings[0][2]);
        kit.soup.quad(c, c, ...((side > 0 ? [a, b] : [b, a]) as [V3, V3]), [0.05, 0.05, 0.055], 0.5, 0.2);
      }
      for (const q of [-0.13, 0.13]) for (const up of [-0.09, 0.09]) block(rings[0][0] - 0.03, PAVED + 1.55 + q, rings[0][2] + up, 0.08, 0.028, 0.028, STEEL, 0.25, 0.9);
      // Its wing: the plane, a flap behind it on either side, and the plates at the ends.
      block(2.98, PAVED + 1.55, 0.735, 0.26, 0.02, 1.36, trim, 0.25);
      for (const e of [-1, 1]) {
        block(2.78, PAVED + 1.55 + e * 0.42, 0.79, 0.13, 0.014, 0.48, paint, 0.25);
        block(2.9, PAVED + 1.55 + e * 0.685, 0.7, 0.5, 0.17, 0.014, paint, 0.25);
        block(2.98, PAVED + 1.55 + e * 0.07, 0.74, 0.12, 0.09, 0.012, DARK, 0.4);
      }
    });

    // ---- the stand on the wall ---------------------------------------------------------
    const { x: X, half, up: floor, from, to, roof } = PERCH;
    const mid = (from + to) / 2;
    block(X, mid, floor - 0.05, half * 2, 0.05, to - from, [0.2, 0.2, 0.21], 0.8);
    block(X, to - 0.02, 0.06, half * 2, floor - 0.06, 0.04, paint, 0.5);
    block(X, to, floor - 0.16, half * 2, 0.07, 0.012, trim, 0.5, 0, 'b');
    block(X - half - 0.16, mid + 0.06, 0.2, 0.32, 0.04, 0.5, [0.2, 0.2, 0.21], 0.8);
    const desk = floor + 0.96;
    block(X, 0.46, desk, half * 2 - 0.1, 0.045, 0.5, [0.22, 0.2, 0.17], 0.6);
    for (const [e, shows] of [[-1.15, 'times'], [-0.45, 'traces'], [0.3, 'times'], [1.05, 'lap']] as const) set(kit, sheet, X + e, 0.48, desk + 0.045, 0.5, shows, id === mine);
    block(X, mid + 0.02, roof, half * 2 + 0.3, 0.07, 1.16, paint, 0.5);
    for (const o of [mid - 0.56, mid + 0.6]) block(X, o, roof - 0.16, half * 2 + 0.3, 0.2, 0.025, o > mid ? trim : paint, 0.5);
    for (const e of [-half, half]) post(X + e, from + 0.04, 0, lite ? 0.05 : 0.032, roof);
    for (const e of [-1.25, 0.15]) {
      post(X + e, 0.98, floor, 0.028, 0.58, STEEL, 5);
      const n = id !== mine || lite ? 6 : 12;
      const disc = (up: number, r: number, tall: number, c: V3, sides = n): void => {
        out.pole(...spot(X + e, 0.98, floor + up), r, tall, c, 0.5, 0.2, sides);
        out.lid(...spot(X + e, 0.98, floor + up + tall), r, RUBBER, 0.9, sides);
      };
      disc(0, 0.17, 0.03, DARK);
      // A plate for the feet, and the seat.
      disc(0.27, 0.13, 0.018, STEEL);
      disc(0.57, 0.17, 0.06, DARK, lite ? 8 : 12);
    }
    // The pit board, leant face to the wall, with its handle: dull greys near to one another, and nothing in it thin, or it glitters from the lane.
    const FRAME: V3 = [0.35, 0.35, 0.35];
    const lean = (x: number, o0: number, o1: number, u0: number, u1: number, w: number, c: V3): void => {
      const p: [V3, V3, V3, V3] = [spot(x - w, o0, u0), spot(x + w, o0, u0), spot(x + w, o1, u1), spot(x - w, o1, u1)];
      if (side < 0) p.reverse();
      out.quad(...p, c, 0.85);
    };
    lean(-1.55, 0.66, 0.46, 0.04, 1.02, 0.31, [0.15, 0.15, 0.16]);
    for (const w of [-0.29, 0.29]) lean(-1.55 + w, 0.68, 0.475, 0.03, 1.04, 0.025, FRAME);
    lean(-1.55, 0.672, 0.462, 0.5, 0.55, 0.29, FRAME);
    // On the player's own what it has to say: to come in. In strokes as wide as a tape, dull enough not to glitter.
    if (id === mine) {
      const on = (left: number, foot: number, wide: number, tall: number, strokes: number[][]): void => {
        for (const [a, b, e, f] of strokes) {
          const at = (across_: number, up: number): V3 => spot(-1.55 + side * (left + across_ * wide), 0.672 - ((foot + up * tall - 0.04) / 0.98) * 0.2, foot + up * tall);
          out.quad(at(a, e), at(b, e), at(b, f), at(a, f), [0.44, 0.35, 0.05], 0.85);
        }
      };
      const bar = [0, 0.26, 0, 1];
      on(-0.27, 0.62, 0.18, 0.32, [bar, [0.26, 0.72, 0.84, 1], [0.72, 1, 0.42, 1], [0.26, 0.72, 0.42, 0.58]]);
      on(-0.03, 0.62, 0.18, 0.32, [bar]);
      on(0.07, 0.62, 0.2, 0.32, [[0, 1, 0.84, 1], [0.38, 0.62, 0, 0.84]]);
      on(-0.19, 0.12, 0.27, 0.32, [[0, 0.22, 0, 1]]);
      on(-0.06, 0.12, 0.27, 0.32, [[0, 0.22, 0, 1], [0.78, 1, 0, 1], [0.22, 0.42, 0.55, 0.85], [0.42, 0.6, 0.35, 0.65], [0.6, 0.78, 0.15, 0.45]]);
    }

    // ---- and the people ------------------------------------------------------------------
    const { mate, both, near, nod, eyes, folds, thinks, calls } = staffOf({ t, kit, k, id, paint, trim, shirt, inside, cares: id === mine, mates });
    const road = spot(X - 14, -5, 0.6);
    const ahead = spot(8, -5, 0.5);
    const read = (e: number): V3 => spot(X + e, 0.5, desk + 0.25);
    /** On a stool in front of the screens at `e`, writing on a pad beside them. */
    const seated = (e: number, by: number, more: Partial<Friend> = {}): void => {
      const x = X + e;
      const [pen, flat] = [spot(x + 0.1, 0.66, desk + 0.068), spot(x - 0.16, 0.65, desk + 0.05)];
      block(x + 0.08, 0.63, desk + 0.045, 0.21, 0.008, 0.28, [0.5, 0.5, 0.48], 0.9);
      const [mine, other, him] = [read(e + 0.1), read(e + (e < 0 ? 0.8 : -0.6)), spot(X + by, 0.95, floor + 1.55)];
      const rests = (m: Pose): void => both(m, flat, pen);
      mate('staff', x, 0.98, floor, -90, [
        [3, 3, m => { rests(m); m.look = mine; }],
        [3, 3.4, (m, since) => {
          both(m, flat, [pen[0] + 0.02 * Math.sin(since * 9) * Math.cos(h) + 0.03 * Math.sin(since * 0.9), pen[1], pen[2] + 0.02 * Math.sin(since * 9) * Math.sin(h)]);
          m.look = pen;
          m.lean = 0.24;
        }],
        [2, 2, m => { rests(m); m.look = other; }],
        [2, 2.8, calls(road, 'left')],
        [1.5, 1.8, m => { rests(m); m.look = road; }],
        [1.5, 4, m => { m.fold = true; m.lean = -0.02; m.look = mine; }],
        [1, 2, (m, since) => { rests(m); m.look = nod(him, since - 0.4); }]
      ], { ...more, most: 0.35, more: { hip: 0.72, sit: true, lean: 0.16 }, wears: { ears: 1, helmet: false } });
    };
    /** On his feet behind the desk. */
    const stands = (e: number, by: number, more: Partial<Friend> = {}): void => {
      const x = X + e;
      const [a, b] = [spot(x - 0.2, 0.62, desk + 0.05), spot(x + 0.18, 0.62, desk + 0.05)];
      const [mine, him] = [read(e * 0.6), spot(X + by, 0.98, floor + (way === 2 ? 1.6 : 1.25))];
      mate('staff', x, 0.95, floor, -90, [
        [3, 3.2, calls(mine, 'right')],
        [1.6, 2.4, calls(road, 'right')],
        [2.4, 4, folds(mine)],
        [2, 3, m => { both(m, a, b); m.lean = 0.3; m.look = mine; }],
        [1, 1.8, m => { m.right = [mine[0] + (m.x - mine[0]) * 0.35, mine[1] + 0.02, mine[2] + (m.z - mine[2]) * 0.35]; m.grip = 0.75; m.look = mine; }],
        [1.4, 2.6, thinks(mine)],
        [1.4, 2.2, (m, since) => { m.look = nod(him, since - 0.3); }]
      ], { ...more, most: 2.3, wears: { ears: 1, helmet: false } });
    };
    /** At the wall itself, down on the ground, looking for whoever is coming. */
    const leans = (x: number): void => {
      const [a, b] = [spot(x - 0.18, 0.2, 1.08), spot(x + 0.15, 0.24, 1.08)];
      const down = (p: V3) => (m: Pose): void => { both(m, a, b); m.look = p; };
      mate(k % 3 ? 'crew' : 'staff', x, 0.8, 0.02, -90, [
        [4, 4, down(spot(x - 25, -6, 0.5))],
        [1.4, 2, down(ahead)],
        [1, 3.4, m => { m.lean = 0.05; m.fold = true; m.look = spot(x - 18, -6, 0.5); }],
        [1, 2, m => { both(m, a, b); m.lean = 0.75; m.look = spot(x + 2.5, 0.9, floor + 1.4); }]
      ], { most: 0.5, more: { lean: 0.95, hip: 0.9 }, wears: { helmet: false } });
    };
    const wall = pair(k + 0.1);
    const [left_, right_] = [{ with: wall, as: 0 }, { with: wall, as: 1 }] as const;
    if (way === 0) {
      seated(-1.25, 0.75, left_);
      stands(0.75, -1.25, right_);
      leans(-0.75);
    } else if (way === 1) {
      seated(-1.25, 0.15, left_);
      seated(0.15, -1.25, right_);
      leans(X + half + 0.7);
    } else if (way === 2) {
      stands(-0.55, 0.95, left_);
      stands(0.95, -0.55, right_);
    } else {
      seated(0.15, -0.9, left_);
      stands(-0.9, 0.15, right_);
      leans(X + half + 0.75);
    }

    if (inside) {
      const [x, o] = [-1.55, PAVED + 1.35];
      const shown = spot(x - 0.2, o - 0.06, 1.05);
      // The engineer whose computer it is.
      const types = (by: V3, more: Partial<Friend> = {}): void => {
        const [la, ra] = [spot(x - 0.3, o + 0.13, 0.955), spot(x - 0.1, o + 0.13, 0.955)];
        const key = (p: V3, v: number): V3 => [p[0], p[1] + 0.014 * Math.max(0, Math.sin(v)), p[2]];
        mate('staff', x - 0.2, o + 0.55, FLOOR, -90, [
          [5, 3.5, (m, since) => { both(m, key(la, since * 11), key(ra, since * 13 + 2)); m.look = shown; }],
          [2, 2.5, m => { both(m, la, ra); m.look = shown; m.lean = 0.24; }],
          [1.6, 2.6, thinks(shown)],
          [1, 2, (m, since) => { both(m, la, ra); m.look = nod(by, since - 0.4); }]
        ], { ...more, most: 0.4, more: { lean: 0.14 } });
      };
      /** With a board on his arm: he reads it, writes on it, and looks up. */
      const notes = (at: [number, number], deg: number, up: V3, by: V3, more: Partial<Friend> = {}): void => {
        const holds = (m: Pose): void => {
          m.left = near(m, 0.27, 0.1, 1.09);
          m.up = 'left';
          m.grip = 0;
        };
        const page = (m: Pose): P3 => near(m, 0.36, 0.02, 1.1);
        mate('staff', at[0], at[1], FLOOR, deg, [
          [3, 3, m => { holds(m); m.look = page(m); }],
          [3, 3.2, (m, since) => {
            holds(m);
            m.right = near(m, 0.35 + 0.012 * Math.sin(since * 8), -0.01 + 0.03 * Math.sin(since * 1.1), 1.155);
            m.look = page(m);
          }],
          [3, 2.6, m => { holds(m); m.look = up; }],
          [1.4, 2.2, (m, since) => { holds(m); m.look = nod(by, since - 0.4); }]
        ], { ...more, most: 0.8, more: { lean: 0.05 }, wears: { board: true } });
      };
      const polishes = (): void => mate('crew', 2.1, PAVED + 2.2, FLOOR, -90, [
        [5, 4.5, (m, since) => {
          both(m, spot(1.72, PAVED + 1.64, 1.035), spot(2.2 + 0.2 * Math.sin(since * 4.1), PAVED + 1.6 + 0.07 * Math.cos(since * 4.1), 1.005));
          m.look = spot(2.2, PAVED + 1.6, 1.05);
        }],
        [1.6, 2.4, m => {
          both(m, spot(1.72, PAVED + 1.64, 1.035), spot(2.5, PAVED + 1.66, 0.965));
          m.lean = 0.5;
          m.look = spot(2.9, PAVED + 1.5, 0.8);
        }],
        [1.4, 2.6, m => { m.lean = 0.05; m.look = spot(-3, 1, 1); }]
      ], { most: 0.4, more: { lean: 0.3 }, wears: { helmet: false } });
      /** At the bench along the back wall, with a tool in his hand. */
      const mends = (at: number): void => {
        const [bench, top] = [PAVED + 5.2, 0.9];
        const piece = spot(at, bench - 0.12, top + 0.06);
        kit.lit(() => block(at, bench - 0.12, 0.88, 0.3, 0.1, 0.18, STEEL, 0.35, 0.8));
        mate('crew', at, bench - 0.66, FLOOR, 90, [
          [5, 4, (m, since) => {
            const [a, b] = [spot(at + 0.13, bench - 0.16, top + 0.1), spot(at - 0.1, bench - 0.2 + 0.03 * Math.sin(since * 6), top + 0.12)];
            [m.left, m.right] = side > 0 ? [b, a] : [a, b];
            m.look = piece;
          }],
          [2, 2.4, (m, since) => { m.right = near(m, 0.42, -0.24, 1.3 + 0.04 * Math.sin(since * 3)); m.look = spot(at - side * 0.2, bench + 0.5, 1.8); }],
          [1, 2.4, m => { m.look = spot(at + 3, bench - 3, 1.4); }]
        ], { most: 0.6, more: { lean: 0.18 }, wears: { helmet: false } });
      };
      /** Both hands down in the engine of the spare car, from the lane's side of it or from behind it. */
      const inside_ = (at: number, over: boolean): void => {
        const o = PAVED + (over ? 4.42 : 2.62);
        const [reach, high] = [PAVED + (over ? 3.72 : 3.28), 0.88];
        const [a, b] = [spot(at + 0.14, reach, high), spot(at - 0.13, reach + 0.04, high - 0.03)];
        mate('crew', at, o, FLOOR, over ? -90 : 90, [
          [5, 5, (m, since) => {
            const turn = 0.035 * Math.sin(since * 5) * Number(since % 3 < 2);
            const [p, q]: V3[] = [[a[0] + turn, a[1], a[2] + turn], [b[0], b[1] + turn, b[2]]];
            [m.left, m.right] = (side > 0) === over ? [q, p] : [p, q];
            m.grip = 0.8;
            m.look = a;
          }],
          [1.6, 2, m => { m.right = near(m, 0.26, -0.12, 1.2); m.left = near(m, 0.24, 0.1, 1.16); m.grip = 0.9; m.lean = 0.12; m.look = m.right; }],
          [1, 2, m => { m.lean = 0.1; m.look = spot(-3, 1, 1.2); }]
        ], { most: 0.4, more: { lean: 0.52, hip: 0.9 }, wears: { helmet: false } });
      };
      // And in the bay beside it, which is where everything is that a car is made of.
      const next = bays.includes(BAY);
      const lane = spot(BAY - 6, 1, 1);
      /** At an engine on its stand, from behind it, with a face to the lane. */
      const wrenches = (at: number, by: number): void => mate('crew', at + 0.1, by + 0.72, FLOOR, -90, [
        [5, 4.5, (m, since) => {
          const turn = 0.05 * Math.sin(since * 4.4) * Number(since % 3 < 2.2);
          const [a, b] = [spot(at + 0.26 + turn, by + 0.2, 1.1), spot(at - 0.14, by + 0.2, 1.1 + turn * 0.5)];
          [m.left, m.right] = side > 0 ? [a, b] : [b, a];
          m.grip = 0.8;
          m.look = a;
        }],
        [1.6, 2.2, m => { m.right = near(m, 0.3, -0.12, 1.22); m.left = near(m, 0.28, 0.1, 1.18); m.grip = 0.9; m.lean = 0.08; m.look = m.right; }],
        [1.4, 2.4, m => { m.lean = 0.04; m.look = lane; }]
      ], { most: 0.5, more: { lean: 0.3 }, wears: { helmet: false } });
      /** What each set is for goes on it in chalk. */
      const chalks = (at: number, by: number): void => mate('crew', at + 0.12, by - 0.82, FLOOR, 90, [
        [5, 3.6, (m, since) => {
          m.right = near(m, 0.43 + 0.01 * Math.sin(since * 11), -0.1 + 0.07 * Math.sin(since * 2.4), 1.22 + 0.05 * Math.sin(since * 5.2));
          m.grip = 0.75;
          m.look = m.right;
        }],
        [2, 2.6, m => { m.left = near(m, 0.3, 0.2, 1.05); m.look = spot(at + 0.8, by, 0.8); }],
        [1.4, 2.6, m => { m.look = lane; }]
      ], { most: 1.6, more: { lean: 0.12 }, wears: { helmet: false } });
      /** Down beside the sets that are ready, to feel what is in them. */
      const gauges = (at: number, by: number): void => mate('crew', at, by + 0.72, FLOOR, -90, [
        [5, 4, (m, since) => { both(m, spot(at + 0.17, by + 0.1, 0.7), spot(at - 0.2, by + 0.1, 0.7 + 0.012 * Math.sin(since * 5))); m.look = spot(at, by, 0.4); }],
        [1.6, 2.4, m => { m.lean = 0.2; m.look = lane; }]
      ], { most: 0.4, more: { hip: 0.62, lean: 0.42 }, wears: { helmet: false } });
      if (id === mine) {
        inside_(-0.62, true);
        if (!lite) inside_(-1.02, false);
      }
      if (way === 0) {
        const desk_ = pair(k + 0.3);
        types(spot(x + 0.62, o + 0.62, 1.6), { with: desk_, as: 0 });
        notes([x + 0.62, o + 0.62], -118, shown, spot(x - 0.2, o + 0.55, 1.55), { with: desk_, as: 1 });
        if (id === mine || !next) polishes();
        else chalks(BAY + 4.2, PAVED + DEEP - 0.6);
      } else if (way === 1) {
        notes([x - 0.95, o + 0.35], -30, shown, spot(2.1, PAVED + 2.2, 1.55));
        polishes();
        if (next) wrenches(BAY + 2.8, PAVED + 2.2);
        else mends(-2.7);
      } else if (way === 2) {
        types(spot(-6, PAVED + 1, 1.5));
        notes([1.3, PAVED + 2.35], -62, spot(2.3, PAVED + 1.55, 0.9), spot(2.1, PAVED + 2.2, 1.55));
        if (next) wrenches(BAY + 0.4, PAVED + 2.4);
        else mends(-1);
      } else {
        types(spot(1, PAVED + 2, 1.5));
        if (id === mine || !next) polishes();
        else gauges(BAY + 0.7, PAVED + 2.2);
      }
      // The one by the spare nose, or whoever has the board where nobody polishes it.
      if (id === mine) {
        const at: [number, number] = way === 2 ? [1.3, PAVED + 2.35] : [2.1, PAVED + 2.2];
        const p = spot(at[0], at[1]);
        const he = mates.find(m => m.team === id && Math.hypot(m.pose.x - p[0], m.pose.z - p[2]) < 0.05);
        if (he) stepsOut(he, kit, [at, [0.45, PAVED + 2.5], [0.5, PAVED - 0.3]], FLOOR);
      }
    }
    // One or two in the doorway, clear of the way in: arms folded, on the radio, or talking to one another.
    const door = pair(k + 0.6);
    const down = spot(-12, 4, 1);
    const across = spot(0, 2, 1.4);
    const idles = (role: Role, at: [number, number], deg: number, by: V3 | null, more: Partial<Friend> = {}): void => mate(role, at[0], at[1], 0.02, deg, [
      [3, 5, folds(down)],
      [2, 4, folds(across)],
      [1.4, 2.6, thinks(across)],
      [2, 2.6, m => { m.look = down; }],
      ...(by ? [[4, 2.6, (m: Pose, since: number): void => { m.look = nod(by, since - 0.6); m.right = since % 2.4 < 1.5 ? near(m, 0.3, -0.16 + 0.05 * Math.sin(since * 4), 1.16 + 0.04 * Math.sin(since * 5)) : null; m.grip = 0.2; }] as Does] : [])
    ], { ...more, most: 1.3 });
    const talks = (at: [number, number], deg: number): void => mate('staff', at[0], at[1], 0.02, deg, [
      [3, 3.4, calls(down, 'left')],
      [2, 2.6, calls(across, 'left')],
      [2, 4, folds(across)],
      [1.4, 2.4, eyes(-22, 4, 1)]
    ], { most: 1.1, wears: { ears: 1, helmet: false } });
    if (way === 0) {
      idles('crew', [6.75, PAVED - 0.62], -102, null);
      talks([-7, PAVED - 0.6], -70);
    } else if (way === 1) {
      idles('crew', [6.5, PAVED - 0.55], -60, spot(7.35, PAVED - 0.75, 1.55), { with: door, as: 0 });
      idles('staff', [7.4, PAVED - 0.75], -128, spot(6.5, PAVED - 0.55, 1.58), { with: door, as: 1 });
    } else if (way === 2) {
      talks([6.9, PAVED - 0.6], -110);
      idles('crew', [-7.2, PAVED - 0.5], -64, null);
    } else {
      idles('staff', [-7.6, PAVED - 0.6], -52, spot(-6.75, PAVED - 0.7, 1.55), { with: door, as: 0 });
      idles('crew', [-6.7, PAVED - 0.7], -120, spot(-7.6, PAVED - 0.6, 1.55), { with: door, as: 1 });
    }
  });
  // Beyond the last of them the bays are let to others, which is the first anybody sees of the garages on the way in.
  let k = TEAM_IDS.length * 2;
  const closed = (from: number, to: number): void => {
    if (to - from < 1 || to - from > BAY * 2) return;
    const at = Math.floor((from + to) / 2 / DS);
    const kit = kitAt(t, P(at), side, (from + to) / 2, heading(at), lite, under?.((from + to) / 2), glow);
    shutter(kit, 0, 0, to - from - 0.3);
    kit.block((from - to) / 2, PAVED - 0.03, 0, 0.62, 3.3, 0.34, [0.4, 0.4, 0.39], 0.6, 0, 'fe');
  };
  if (bayAt(garages, boxAt(1))) closed(boxAt(1) + BAY * (bayAt(garages, boxAt(1) + BAY) ? 1.5 : 0.5), garages.to * DS);
  let u = boxAt(TEAM_IDS.length) - BAY;
  for (; bayAt(garages, u); u -= BAY, k++) {
    const at = Math.floor(u / DS);
    const what = TENANTS[(k - TEAM_IDS.length * 2) % TENANTS.length];
    const kit = kitAt(t, P(at), side, u, heading(at), lite, under?.(u), glow);
    buildTenant(kit, what, k + 1, false, boards(at));
    lodgers({ t, kit, k, id: null, paint: WHITES, trim: WHITES, shirt: [WHITES, WHITES], inside: true, mates }, what);
  }
  if (bayAt(garages, u + BAY)) closed(garages.from * DS, u + BAY / 2);
  return mates;
}

const WHITES: V3 = [0.5, 0.5, 0.48];
const RED: V3 = [0.42, 0.03, 0.025];
const NAVY: V3 = [0.02, 0.028, 0.06];
/** Who is at work in the bays that are let: the first people a car meets on its way in. */
function lodgers(at: Hire, what: Tenant): void {
  const { spot } = at.kit;
  const lane = spot(-20, 4, 0.8);
  const all = staffOf(at);
  if (what === 'tyres') {
    // One down at the changer's foot with a wheel, and one who feeds the machine beside it.
    const { mate, both, folds } = staffOf({ ...at, paint: RED, trim: [0.6, 0.45, 0.03] });
    const o = PAVED + 2.9;
    mate('crew', 0.9, o - 0.72, FLOOR, 90, [
      [4, 4, (m, since) => {
        const a = 0.5 * Math.sin(since * 2.3);
        both(m, spot(0.9 + 0.27 * Math.cos(a), o - 0.27 * Math.sin(a) - 0.06, 1.17), spot(0.9 - 0.27 * Math.cos(a), o + 0.27 * Math.sin(a) - 0.06, 1.17));
        m.lean = 0.42;
        m.look = spot(0.9, o, 1);
      }],
      [1, 2.4, folds(lane)]
    ], { most: 1.4, more: { lean: 0.3 }, wears: { helmet: false, tied: false } });
    if (!at.kit.lite) mate('crew', -1.7, PAVED + 1.1, FLOOR, 180, [
      [4, 3.4, (m, since) => {
        both(m, spot(-2.0, PAVED + 1.24, 0.72 + 0.02 * Math.sin(since * 5)), spot(-2.0, PAVED + 0.96, 0.72 + 0.02 * Math.cos(since * 5)));
        m.look = spot(-2.2, PAVED + 1.1, 0.4);
      }],
      [1.4, 2, m => { m.lean = 0.1; m.look = lane; }]
    ], { most: 0.5, more: { hip: 0.55, lean: 0.34 }, wears: { helmet: false, tied: false } });
  } else if (what === 'checks') {
    const { mate, near, nod, both } = all;
    const gauge = spot(4.2, PAVED + 1.6, 0.95);
    mate('staff', 3.4, PAVED + 0.9, FLOOR, 60, [
      [3, 3.4, m => { both(m, spot(3.98, PAVED + 1.33, 0.79), spot(3.84, PAVED + 1.42, 0.79)); m.look = gauge; m.lean = 0.5; }],
      [1.5, 2.4, (m, since) => { m.look = nod(spot(-0.4, PAVED + 1, 1.6), since); }]
    ], { most: 1.6, more: { lean: 0.12 }, wears: { helmet: false, ears: 0, pass: true } });
    if (!at.kit.lite) mate('staff', -0.4, PAVED + 0.85, FLOOR, -50, [
      [3, 3, (m, since) => {
        m.left = near(m, 0.27, 0.1, 1.09);
        m.up = 'left';
        m.right = near(m, 0.35 + 0.012 * Math.sin(since * 8), -0.01 + 0.03 * Math.sin(since * 1.1), 1.155);
        m.look = near(m, 0.36, 0.02, 1.1);
      }],
      [2, 3, m => { m.left = near(m, 0.27, 0.1, 1.09); m.up = 'left'; m.look = lane; }]
    ], { most: 1.2, wears: { board: true, helmet: false, ears: 0, pass: true } });
  } else if (what === 'doctor') {
    // He has nothing to do, and hopes it stays that way: he watches every car the whole way past.
    const { mate, folds, calls } = all;
    mate('staff', -1.6, PAVED + 0.55, FLOOR, -100, [
      [4, 6, folds(lane)],
      [1, 2.4, calls(lane, 'left')]
    ], { most: 2, wears: { helmet: false, cap: false, ears: 0, slacks: WHITES, pass: true } });
    if (!at.kit.lite) staffOf({ ...at, k: at.k + 20, paint: [0.55, 0.13, 0.015], trim: [0.6, 0.6, 0.56] }).mate('crew', 0.2, PAVED + 1.1, FLOOR, -70, [
      [3, 5, folds(lane)],
      [1, 3, m => { m.look = spot(-1.6, PAVED + 0.55, 1.6); }]
    ], { most: 1.4, wears: { helmet: false, tied: false } });
  } else if (what === 'ajar') {
    // Whoever is behind the half-shut door is there from the belt down.
    const { mate } = staffOf({ ...at, paint: NAVY, trim: NAVY });
    for (const [x, deg] of at.kit.lite ? [[1.2, -80]] : [[1.2, -30], [2.1, 200]]) mate('crew', x, PAVED + 0.75, FLOOR, deg, [
      [2, 5, m => { m.fold = true; }],
      [1, 4, m => { m.look = spot(x, PAVED + 3, 1.5); }]
    ], { most: 0.3, wears: { helmet: false, tied: false } });
  }
}
