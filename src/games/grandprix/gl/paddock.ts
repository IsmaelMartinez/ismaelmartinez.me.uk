/**
 * Where the teams live over a weekend: the garages from inside, the stand on the pit wall in front of each, and those who
 * work there. Engineers read the screens and talk on the radio, one leans on the wall and looks down the road, a mechanic
 * polishes the spare nose; no two teams are at it in the same places. The people who service the car are `crew.ts`'s.
 * Everything is in a box's own metres: `x` ahead of its middle, `o` beyond the pit wall, `up` from the ground, for pits
 * on either side of the road.
 */
import * as THREE from 'three';
import type { CarPart } from './assets';
import { type Soup, type V3 } from './build';
import type { P3, Pose } from './figure';
import { shutter, bayAt, BAY, buildAwning, buildGarage, buildTenant, coloursOf, DARK, FLOOR, kitAt, RUBBER, screen as screenAt, set as setAt, STEEL, stillOf, TENANTS, type Built } from './garage';
import { lookOf, lot, type Look, type Role } from './looks';
import { boxAt, PAVED, pitSide } from '../pits';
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
  act?(time: number, dt: number, centre: THREE.Vector3): void;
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
  /** The car's parts, for the spare one in each garage. */
  car?: Map<string, CarPart[]>;
  /** Built for a phone. */
  lite?: boolean;
}

const LEAD = 24;
const VEST: V3 = [0.46, 0.46, 0.44];
/** How near a car is to somebody when it is his own team's and in its box, in metres. */
const OURS = 13;
/** One thing somebody does for a while: how likely it is beside the others, how many seconds it takes, and what it is, `since` it was begun. */
type Does = [odds: number, long: number, what: (m: Pose, since: number, dt: number) => void];
/** The stand on the wall: its middle and half its length, how high one stands on it, and where that begins and ends beyond the wall. */
const PERCH = { x: 1.5, half: 1.65, up: 0.5, from: 0.42, to: 1.16, roof: 2.72 } as const;

export function buildPaddock({ t, P, heading, garages, signs, boards, car: parts, lite }: PaddockSite): Mate[] {
  const side = pitSide(t);
  const still = parts ? stillOf(parts, lite) : null;
  const mates: Mate[] = [];
  const car = new THREE.Vector3();
  TEAM_IDS.forEach((id, k) => {
    const s = boxAt(k + 1);
    const at = Math.floor(s / DS);
    const own = P(at);
    const h = heading(at);
    const kit = kitAt(t, own, side, s, h, lite);
    const { spot, block, post } = kit;
    const { paint, trim } = coloursOf(id);
    // What the engineers wear: the car's colour, or the other of the two where that is black.
    const shirt = paint[0] + paint[1] + paint[2] < 0.12 ? [trim, paint] : [paint, trim];
    const screen = (x: number, o: number, up: number, w: number, tall: number, glow: V3, lines = 6): void => screenAt(kit, x, o, up, w, tall, glow, lines);
    const set = (x: number, o: number, up: number, w: number, glow: V3): void => setAt(kit, x, o, up, w, glow);

    // ---- the garage ------------------------------------------------------------------
    const bays = [0, BAY].filter(c => bayAt(garages, s + c));
    buildGarage(kit, id, bays.map(c => ({ c, end: !bayAt(garages, s + c + BAY) })), signs(at), boards(at), still);
    const inside = bays.includes(0);
    if (!inside) buildAwning(kit, id, signs(at), boards(at));
    if (inside) kit.lit(() => {
      // A flight case on wheels with the car's own computer on it, its lid towards the lane.
      const [x, o] = [-1.55, PAVED + 1.35];
      block(x, o, 0.1, 1.15, 0.8, 0.5, DARK, 0.45);
      for (const up of [0.1, 0.48, 0.86]) block(x, o, up, 1.18, 0.035, 0.53, STEEL, 0.3, 0.85);
      for (const e of [-0.5, 0.5]) for (const q of [-0.18, 0.18]) post(x + e, o + q, 0, 0.05, 0.1, DARK);
      block(x - 0.2, o + 0.06, 0.9, 0.36, 0.035, 0.27, [0.1, 0.1, 0.105]);
      block(x - 0.2, o - 0.09, 0.93, 0.36, 0.27, 0.025, [0.1, 0.1, 0.105]);
      block(x - 0.2, o - 0.104, 1.03, 0.12, 0.05, 0.004, trim, 0.4, 0, false);
      screen(x - 0.2, o - 0.074, 0.95, 0.31, 0.22, [0.14, 0.5, 0.62]);
      set(x + 0.34, o + 0.06, 0.9, 0.38, [0.12, 0.55, 0.2]);
      // The spare nose on its trestles.
      for (const e of [1.75, 2.75]) {
        for (const q of [-0.24, 0.24]) post(e, PAVED + 1.55 + q, 0, 0.018, 0.72);
        block(e, PAVED + 1.55, 0.7, 0.07, 0.05, 0.6, STEEL, 0.4, 0.8);
      }
      // Ahead, half as wide, its middle's height and half as high.
      const rings = [[1.42, 0.2, 0.9, 0.15], [1.75, 0.185, 0.895, 0.135], [2.15, 0.16, 0.885, 0.112], [2.55, 0.13, 0.87, 0.086], [2.85, 0.1, 0.855, 0.063], [3.05, 0.066, 0.843, 0.04], [3.16, 0.03, 0.838, 0.018]];
      const around = 12;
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
        own.quad(round(a, i), round(b, i), round(b, j), round(a, j), e === 4 || e === 3 ? trim : paint, 0.22, 0, undefined, [away(a, i), away(b, i), away(b, j), away(a, j)]);
      }
      // Shut behind by a bulkhead, with the four studs it hangs on the car by.
      for (let q = 0; q < around; q++) {
        const [a, b] = [round(rings[0], q), round(rings[0], q + 1)];
        const c = spot(rings[0][0], PAVED + 1.55, rings[0][2]);
        own.quad(c, c, ...((side > 0 ? [a, b] : [b, a]) as [V3, V3]), [0.05, 0.05, 0.055], 0.5, 0.2);
      }
      for (const q of [-0.13, 0.13]) for (const up of [-0.09, 0.09]) block(rings[0][0] - 0.03, PAVED + 1.55 + q, rings[0][2] + up, 0.08, 0.028, 0.028, STEEL, 0.25, 0.9, false);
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
    block(X, to, floor - 0.16, half * 2, 0.07, 0.012, trim, 0.5, 0, false);
    block(X - half - 0.16, mid + 0.06, 0.2, 0.32, 0.04, 0.5, [0.2, 0.2, 0.21], 0.8);
    const desk = floor + 0.96;
    block(X, 0.46, desk, half * 2 - 0.1, 0.045, 0.5, [0.22, 0.2, 0.17], 0.6);
    for (const [e, glow] of [[-1.15, [0.1, 0.5, 0.75]], [-0.45, [0.12, 0.55, 0.22]], [0.3, [0.1, 0.5, 0.75]], [1.05, [0.62, 0.4, 0.06]]] as [number, V3][]) {
      set(X + e, 0.48, desk + 0.045, 0.5, glow);
    }
    block(X, mid + 0.02, roof, half * 2 + 0.3, 0.07, 1.16, paint, 0.5);
    for (const o of [mid - 0.56, mid + 0.6]) block(X, o, roof - 0.16, half * 2 + 0.3, 0.2, 0.025, o > mid ? trim : paint, 0.5);
    for (const e of [-half, half]) post(X + e, from + 0.04, 0, 0.032, roof);
    for (const e of [-1.25, 0.15]) {
      post(X + e, 0.98, floor, 0.028, 0.58);
      own.pole(...spot(X + e, 0.98, floor), 0.19, 0.03, DARK, 0.4, 0.5, 12, 0.15);
      own.lid(...spot(X + e, 0.98, floor + 0.03), 0.15, RUBBER, 0.9, 12);
      // A plate for the feet.
      own.pole(...spot(X + e, 0.98, floor + 0.27), 0.13, 0.018, STEEL, 0.4, 0.8, 12);
      own.lid(...spot(X + e, 0.98, floor + 0.288), 0.13, RUBBER, 0.9, 12);
      own.pole(...spot(X + e, 0.98, floor + 0.57), 0.17, 0.06, DARK, 0.7, 0, 12);
      own.lid(...spot(X + e, 0.98, floor + 0.63), 0.17, RUBBER, 0.9, 12);
    }
    // The pit board, leant face to the wall, with its handle.
    const lean = (x: number, o0: number, o1: number, u0: number, u1: number, w: number, c: V3): void => {
      const p: [V3, V3, V3, V3] = [spot(x - w, o0, u0), spot(x + w, o0, u0), spot(x + w, o1, u1), spot(x - w, o1, u1)];
      if (side < 0) p.reverse();
      own.quad(...p, c, 0.6, 0.2);
    };
    lean(-1.55, 0.66, 0.46, 0.04, 1.02, 0.31, DARK);
    for (const w of [-0.29, 0.29]) lean(-1.55 + w, 0.68, 0.475, 0.03, 1.04, 0.02, STEEL);
    lean(-1.55, 0.672, 0.462, 0.5, 0.54, 0.29, STEEL);

    // ---- and the people ------------------------------------------------------------------
    const facing = (deg: number): number => h + side * (deg * Math.PI) / 180;
    let n = 0;
    /**
     * `deg` is 0 along the road and 90 towards the garage. What he does is drawn from `does` a few seconds at a time, each to
     * his own clock. When the car is near he looks at it as often as not, and turns on his feet for it as far as `most`.
     */
    const mate = (role: Role, x: number, o: number, up: number, deg: number, does: Does[], { most = 1, more = {}, wears }: { most?: number; more?: Partial<Pose>; wears?: Partial<Look> } = {}): void => {
      const i = n++;
      const p = spot(x, o, up);
      // Out on the wall in the rain it is jackets.
      const look = { ...lookOf(id, i + 3, role), ...wears, ...(t.def.wet && o < 1.5 ? { shirt: false, coat: true, pass: false } : {}) };
      // It is warm under the lamps: some have let their overalls down and tied them.
      const vest = role === 'crew' && !t.def.wet && inside && o > PAVED && !look.helmet && lot(k * 17 + i, 31) < 0.4;
      if (vest) Object.assign(look, { shirt: true, tied: true, pass: false, slacks: paint, open: 0 });
      const pose: Pose = { x: p[0], y: p[1], z: p[2], a: facing(deg), hip: 0.94, lean: 0.03, step: 0, run: 0, left: null, right: null, look: null, over: 0.5, ...more };
      const plain = { lean: pose.lean, left: null, right: null, look: null, ear: undefined, fold: false, flat: false, up: undefined, grip: undefined };
      const seed = k * 17 + i;
      const home = facing(deg);
      let [turns, since, left, watching] = [0, 0, 0, false];
      let now = does[0][2];
      /** Their own car is in its box, which nearly everybody looks at. */
      let ours = false;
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
        act(_, dt, centre) {
          car.set(centre.x - Math.cos(h) * LEAD, centre.y + 0.55, centre.z - Math.sin(h) * LEAD);
          since += dt;
          left -= dt;
          const far = Math.hypot(car.x - pose.x, car.z - pose.z);
          // It comes in: each of them notices in his own time, but soon.
          if (far < OURS && !ours) left = Math.min(left, 0.15 + 1.2 * lot(seed, 7));
          ours = far < OURS;
          if (left <= 0) next(far);
          Object.assign(pose, plain);
          now(pose, since, dt);
          let want = 0;
          if (watching) {
            pose.look = car.toArray() as P3;
            const rel = Math.atan2(Math.sin(Math.atan2(car.z - pose.z, car.x - pose.x) - home), Math.cos(Math.atan2(car.z - pose.z, car.x - pose.x) - home));
            if (Math.abs(rel) > 0.7) want = clamp(rel, -most, most);
          }
          const turned = Math.atan2(Math.sin(pose.a - home), Math.cos(pose.a - home));
          pose.a = home + turned + clamp((want - turned) * 3, -2, 2) * dt;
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

    const road = spot(X - 14, -5, 0.6);
    const ahead = spot(8, -5, 0.5);
    /** Four ways to share out the stand and the garage. */
    const way = (k * 3 + 1) % 4;
    const read = (e: number): V3 => spot(X + e, 0.5, desk + 0.25);
    /** On a stool in front of the screens at `e`, writing on a pad beside them. */
    const seated = (e: number, by: number): void => {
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
      ], { most: 0.35, more: { hip: 0.72, sit: true, lean: 0.16 }, wears: { ears: 1, helmet: false } });
    };
    /** On his feet behind the desk. */
    const stands = (e: number, by: number): void => {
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
      ], { most: 2.3, wears: { ears: 1, helmet: false } });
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
    if (way === 0) {
      seated(-1.25, 0.75);
      stands(0.75, -1.25);
      leans(-0.75);
    } else if (way === 1) {
      seated(-1.25, 0.15);
      seated(0.15, -1.25);
      leans(X + half + 0.7);
    } else if (way === 2) {
      stands(-0.55, 0.95);
      stands(0.95, -0.55);
    } else {
      seated(0.15, -0.9);
      stands(-0.9, 0.15);
      leans(X + half + 0.75);
    }

    if (inside) {
      const [x, o] = [-1.55, PAVED + 1.35];
      const shown = spot(x - 0.2, o - 0.06, 1.05);
      // The engineer whose computer it is.
      const types = (by: V3): void => {
        const [la, ra] = [spot(x - 0.3, o + 0.13, 0.955), spot(x - 0.1, o + 0.13, 0.955)];
        const key = (p: V3, v: number): V3 => [p[0], p[1] + 0.014 * Math.max(0, Math.sin(v)), p[2]];
        mate('staff', x - 0.2, o + 0.55, FLOOR, -90, [
          [5, 3.5, (m, since) => { both(m, key(la, since * 11), key(ra, since * 13 + 2)); m.look = shown; }],
          [2, 2.5, m => { both(m, la, ra); m.look = shown; m.lean = 0.24; }],
          [1.6, 2.6, thinks(shown)],
          [1, 2, (m, since) => { both(m, la, ra); m.look = nod(by, since - 0.4); }]
        ], { most: 0.4, more: { lean: 0.14 } });
      };
      /** With a board on his arm: he reads it, writes on it, and looks up. */
      const notes = (at: [number, number], deg: number, up: V3, by: V3): void => {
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
        ], { most: 0.8, more: { lean: 0.05 }, wears: { board: true } });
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
        block(at, bench - 0.12, 0.88, 0.3, 0.1, 0.18, STEEL, 0.35, 0.8);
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
      if (way === 0) {
        types(spot(x + 0.62, o + 0.62, 1.6));
        notes([x + 0.62, o + 0.62], -118, shown, spot(x - 0.2, o + 0.55, 1.55));
        polishes();
      } else if (way === 1) {
        notes([x - 0.95, o + 0.35], -30, shown, spot(2.1, PAVED + 2.2, 1.55));
        polishes();
        mends(-2.7);
      } else if (way === 2) {
        types(spot(-6, PAVED + 1, 1.5));
        notes([1.3, PAVED + 2.35], -62, spot(2.3, PAVED + 1.55, 0.9), spot(2.1, PAVED + 2.2, 1.55));
        mends(-1);
      } else {
        types(spot(1, PAVED + 2, 1.5));
        polishes();
      }
    }
    // One or two in the doorway, clear of the way in: arms folded, on the radio, or talking to one another.
    const down = spot(-12, 4, 1);
    const across = spot(0, 2, 1.4);
    const idles = (role: Role, at: [number, number], deg: number, by: V3 | null): void => mate(role, at[0], at[1], 0.02, deg, [
      [3, 5, folds(down)],
      [2, 4, folds(across)],
      [1.4, 2.6, thinks(across)],
      [2, 2.6, m => { m.look = down; }],
      ...(by ? [[4, 2.6, (m: Pose, since: number): void => { m.look = nod(by, since - 0.6); m.right = since % 2.4 < 1.5 ? near(m, 0.3, -0.16 + 0.05 * Math.sin(since * 4), 1.16 + 0.04 * Math.sin(since * 5)) : null; m.grip = 0.2; }] as Does] : [])
    ], { most: 1 });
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
      idles('crew', [6.5, PAVED - 0.55], -60, spot(7.35, PAVED - 0.75, 1.55));
      idles('staff', [7.4, PAVED - 0.75], -128, spot(6.5, PAVED - 0.55, 1.58));
    } else if (way === 2) {
      talks([6.9, PAVED - 0.6], -110);
      idles('crew', [-7.2, PAVED - 0.5], -64, null);
    } else {
      idles('staff', [-7.6, PAVED - 0.6], -52, spot(-6.75, PAVED - 0.7, 1.55));
      idles('crew', [-6.7, PAVED - 0.7], -120, spot(-7.6, PAVED - 0.6, 1.55));
    }
  });
  // Beyond the last of them the bays are let to others, which is the first anybody sees of the garages on the way in.
  let k = TEAM_IDS.length * 2;
  const closed = (from: number, to: number): void => {
    if (to - from < 1 || to - from > BAY * 2) return;
    const at = Math.floor((from + to) / 2 / DS);
    const kit = kitAt(t, P(at), side, (from + to) / 2, heading(at));
    shutter(kit, 0, 0, to - from - 0.3);
    kit.block((from - to) / 2, PAVED - 0.03, 0, 0.62, 3.3, 0.34, [0.4, 0.4, 0.39], 0.6, 0, false);
  };
  if (bayAt(garages, boxAt(1))) closed(boxAt(1) + BAY * (bayAt(garages, boxAt(1) + BAY) ? 1.5 : 0.5), garages.to * DS);
  let u = boxAt(TEAM_IDS.length) - BAY;
  for (; bayAt(garages, u); u -= BAY, k++) {
    const at = Math.floor(u / DS);
    buildTenant(kitAt(t, P(at), side, u, heading(at), lite), TENANTS[(k - TEAM_IDS.length * 2) % TENANTS.length], k + 1, false, boards(at));
  }
  if (bayAt(garages, u + BAY)) closed(garages.from * DS, u + BAY / 2);
  return mates;
}
