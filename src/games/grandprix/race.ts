/**
 * A session on a circuit: the player's car on real physics, the rivals on the
 * racing line, and the rules that turn them into a race, a qualifying lap or a
 * time trial. Pure and seeded: the same inputs replay the same race. DOM-free.
 */
import { clamp, seededRng } from '../engine/math';
import {
  BASE, GEARS, IDLE, REDLINE, WET_GRIP, newBody, scaleSpec, speedProfile, stepBody,
  brakeForce, driveForce, profileTime, type Body, type CarSpec, type DriveInput, type Footing
} from './car';
import { CAR_HALF, DS, gapTo, groundY, locate, sampleAt, surfaceAt, wrap, type Place, type Surface, type Track } from './track';
import { TEAMS, type Driver, type TeamId } from './teams';

export type Mode = 'race' | 'quali' | 'trial';
export type Difficulty = 'rookie' | 'pro' | 'ace';

/** What a driver's skill is worth: the gap from front to back is what makes a climb through the field possible. */
const skillPace = (d: Driver): number => 0.8 + 0.215 * d.skill;

/** Grip the rivals drive on, as a share of the player's car: the whole difficulty setting. */
export const RIVAL_PACE: Record<Difficulty, number> = { rookie: 0.65, pro: 0.76, ace: 0.86 };

export const CAR_LENGTH = 4.4;
export const CAR_WIDTH = 2.05;

export interface Entry {
  driver: Driver;
  team: TeamId;
  player?: boolean;
}

export interface Racer extends Body {
  entry: Entry;
  spec: CarSpec;
  place: Place;
  y: number;
  /** Laps completed; -1 before the line is first crossed. */
  lap: number;
  /** Metres raced since the line was first crossed (negative on the grid). */
  dist: number;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  finished: number;
  position: number;
  surface: Surface;
  tow: number;
  boost: number;
  boosting: boolean;
  /** Rivals: speed at every sample, sideways plan and mood. */
  profile: Float32Array;
  offset: number;
  mood: number;
  throttle: number;
  brake: number;
}

export type RaceEvent =
  | { type: 'light'; count: number }
  | { type: 'go' }
  | { type: 'jump' }
  | { type: 'lap'; car: number; time: number; best: boolean }
  | { type: 'sector'; index: number; time: number; delta: number | null }
  | { type: 'finish'; car: number; position: number }
  | { type: 'hit'; force: number; wall: boolean; other?: number }
  | { type: 'pass'; car: number; gained: boolean }
  | { type: 'apex'; grade: 'perfect' | 'good' }
  | { type: 'spark'; car: number; force: number }
  | { type: 'reset' };

export interface Session {
  track: Track;
  mode: Mode;
  laps: number;
  cars: Racer[];
  player: number;
  phase: 'grid' | 'live' | 'done';
  /** Seconds since the lights went out (or the flying lap began). */
  time: number;
  /** Seconds the start sequence has run. */
  wait: number;
  lights: number;
  hold: number;
  manual: boolean;
  autoBrake: boolean;
  /** Nobody at the wheel: the player's car drives itself, for the title screen. */
  demo: boolean;
  sector: number;
  /** The player's best split times this session, for the green and purple deltas. */
  bestSectors: (number | null)[];
  corner: number;
  cleanLap: boolean;
  stuck: number;
  dip: number;
  /** The path of the lap in progress and of the best one: x, y, z, heading at 10 Hz. */
  trace: number[];
  bestTrace: number[] | null;
  rng: () => number;
}

export const TRACE_STEP = 0.1;
export const SECTORS = 3;
export const POINTS = [10, 6, 4, 3, 2, 1];

export function specFor(team: TeamId, wet: boolean): CarSpec {
  const t = TEAMS[team];
  return scaleSpec(BASE, t.power, t.grip * (wet ? WET_GRIP : 1));
}

export interface SessionOptions {
  mode: Mode;
  laps: number;
  /** In grid order. */
  entries: Entry[];
  difficulty: Difficulty;
  seed: number;
  manual?: boolean;
  autoBrake?: boolean;
  demo?: boolean;
}

export function createSession(track: Track, o: SessionOptions): Session {
  const rng = seededRng(o.seed);
  const wet = Boolean(track.def.wet);
  const cars = o.entries.map((entry, k): Racer => {
    const spec = specFor(entry.team, wet);
    const skill = RIVAL_PACE[o.difficulty] * skillPace(entry.driver) * (0.994 + 0.012 * rng());
    const place: Place = { i: 0, s: 0, d: 0 };
    const car: Racer = {
      ...newBody(), entry, spec, place, y: 0, lap: -1, dist: 0, lapStart: 0, lastLap: 0, bestLap: 0, finished: 0,
      position: k + 1, surface: 'road', tow: 0, boost: entry.player ? 0.35 : 0, boosting: false,
      profile: speedProfile(track, spec, entry.player && !o.demo ? 1 : skill), offset: 0, mood: rng() * 9, throttle: 0, brake: 0
    };
    // The grid staggers back from the line; a flying lap starts from the last straight.
    const back = o.mode === 'race' ? 9 + k * 8.5 : 230;
    const d = o.mode === 'race' ? (k % 2 ? 1 : -1) * track.half * 0.42 : sampleAt(track, track.line, track.length - back);
    putOnTrack(track, car, track.length - back, d);
    car.dist = -back;
    if (!entry.player) car.offset = d - sampleAt(track, track.line, car.place.s);
    if (o.mode !== 'race') {
      car.vx = car.profile[car.place.i] * 0.9;
      while (car.gear < GEARS.length && car.vx > GEARS[car.gear - 1] * 0.95) car.gear++;
    }
    return car;
  });
  return {
    track, mode: o.mode, laps: o.laps, cars, player: Math.max(0, o.entries.findIndex(e => e.player)),
    phase: o.mode === 'race' ? 'grid' : 'live', time: 0, wait: 0, lights: 0, hold: 0.5 + rng() * 1.3,
    manual: Boolean(o.manual), autoBrake: Boolean(o.autoBrake), demo: Boolean(o.demo), sector: 0, bestSectors: Array(SECTORS).fill(null),
    corner: -1, cleanLap: true, stuck: 0, dip: 0, trace: [], bestTrace: null, rng
  };
}

export function putOnTrack(t: Track, car: Racer, s: number, d: number): void {
  const at = (s + t.length) % t.length;
  const i = wrap(Math.round(at / DS), t.n);
  car.place.i = i;
  car.place.s = at;
  car.place.d = d;
  const x = sampleAt(t, t.x, at);
  const z = sampleAt(t, t.z, at);
  car.x = x - t.tz[i] * d;
  car.z = z + t.tx[i] * d;
  car.a = Math.atan2(t.tz[i], t.tx[i]);
  car.y = groundY(t, at, d);
}

const footing: Footing = { grip: 1, mud: 0, grade: 0, dip: 0, tow: 0, boost: 0 };

export const LIGHT_STEP = 0.9;

export function tickSession(s: Session, input: DriveInput, dt: number): RaceEvent[] {
  const events: RaceEvent[] = [];
  const me = s.cars[s.player];
  if (s.phase === 'grid') {
    s.wait += dt;
    const lit = Math.min(5, Math.max(0, Math.floor((s.wait - 1.2) / LIGHT_STEP)));
    if (lit > s.lights) {
      s.lights = lit;
      events.push({ type: 'light', count: lit });
    }
    me.rpm += (IDLE + (REDLINE - IDLE) * input.throttle * 0.8 - me.rpm) * Math.min(1, dt * 9);
    if (s.wait >= 1.2 + LIGHT_STEP * 5 + s.hold) {
      s.phase = 'live';
      // A start is won with the revs in the band, not by flooring it.
      const revs = (me.rpm - IDLE) / (REDLINE - IDLE);
      me.boost = clamp(me.boost + (revs > 0.45 && revs < 0.9 ? 0.25 : 0), 0, 1);
      events.push({ type: 'go' });
    }
    return events;
  }
  s.time += dt;
  drivePlayer(s, input, dt, events);
  for (let k = 0; k < s.cars.length; k++) if (k !== s.player) driveRival(s, k, dt);
  contacts(s, events);
  const before = me.position;
  for (let k = 0; k < s.cars.length; k++) score(s, k, events);
  rank(s);
  if (s.mode === 'race' && s.time > 4 && me.position !== before && !me.finished) {
    const at = me.position < before ? me.position + 1 : me.position - 1;
    const other = s.cars.findIndex(c => c.position === at);
    if (other >= 0) events.push({ type: 'pass', car: other, gained: me.position < before });
  }
  if (me.finished && s.phase === 'live') s.phase = 'done';
  return events;
}

function progress(t: Track, car: Racer, was: number): void {
  car.dist += gapTo(was, car.place.s, t.length);
}

function drivePlayer(s: Session, input: DriveInput, dt: number, events: RaceEvent[]): void {
  const t = s.track;
  const c = s.cars[s.player];
  if (c.finished || s.demo) {
    // The flag has fallen: the car drives itself round on the slowing-down lap.
    driveRival(s, s.player, dt);
    return;
  }
  const was = c.place.s;
  c.surface = surfaceAt(t, c.place.i, c.place.d);
  // Two wheels on the road still find most of its grip.
  const off = clamp((Math.abs(c.place.d) - t.half - 0.2) / 1.6, 0, 1);
  const soft = c.surface === 'gravel' ? 0.5 : c.surface === 'grass' ? 0.58 : c.surface === 'kerb' ? 0.96 : 1;
  footing.grip = c.surface === 'kerb' ? soft : 1 + (soft - 1) * off;
  footing.mud = (c.surface === 'gravel' ? 11 : c.surface === 'grass' ? 4.5 : 0) * off;
  footing.grade = sampleAt(t, t.grade, c.place.s) * Math.cos(c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]));
  footing.dip = sampleAt(t, t.dip, c.place.s);
  c.tow = towFor(s, s.player);
  footing.tow = c.tow;
  if (c.tow > 0.25) c.boost = Math.min(1, c.boost + dt * 0.11 * c.tow);
  c.boosting = input.boost && c.boost > 0.01 && input.throttle > 0.4;
  if (c.boosting) c.boost = Math.max(0, c.boost - dt * 0.2);
  footing.boost = c.boosting ? 1 : 0;

  let drive = input;
  if (s.autoBrake) {
    // Looks as far ahead as the brakes need and presses them for the player.
    let brake = 0;
    for (let q = 0; q < 70; q += 2) {
      const target = c.profile[wrap(c.place.i + q, t.n)] * 0.97;
      const need = (c.vx * c.vx - target * target) / (2 * Math.max(3, q * DS));
      if (c.vx > target) brake = Math.max(brake, need / brakeForce(c.spec, c.vx));
    }
    if (brake > 0.72) drive = { ...input, throttle: 0, brake: Math.max(input.brake, clamp(brake, 0, 1)) };
  }
  c.throttle = drive.throttle;
  c.brake = drive.brake;
  stepBody(c, c.spec, drive, footing, s.manual, dt);
  locate(t, c.x, c.z, c.place.i, c.place);

  // Walls: slide along them, losing what was driven into them.
  const left = c.place.d < 0;
  const wall = sampleAt(t, left ? t.wallL : t.wallR, c.place.s) - CAR_HALF - 0.1;
  if (Math.abs(c.place.d) > wall) {
    const i = c.place.i;
    const over = Math.abs(c.place.d) - wall;
    const side = left ? -1 : 1;
    const nx = -t.tz[i] * side;
    const nz = t.tx[i] * side;
    c.x -= nx * over;
    c.z -= nz * over;
    const cos = Math.cos(c.a);
    const sin = Math.sin(c.a);
    let wx = cos * c.vx - sin * c.vy;
    let wz = sin * c.vx + cos * c.vy;
    const into = wx * nx + wz * nz;
    if (into > 0) {
      const keep = clamp(1 - into * 0.028, 0.35, 1);
      wx = (wx - nx * into * 1.22) * keep;
      wz = (wz - nz * into * 1.22) * keep;
      // Turn the nose along the wall, or the car would push itself back in.
      const along = Math.atan2(t.tz[i], t.tx[i]);
      const turn = Math.atan2(Math.sin(along - c.a), Math.cos(along - c.a));
      if (Math.abs(turn) < 1.6) c.a += turn * clamp(0.1 + into * 0.05, 0, 0.7);
      const c2 = Math.cos(c.a);
      const s2 = Math.sin(c.a);
      c.vx = c2 * wx + s2 * wz;
      c.vy = -s2 * wx + c2 * wz;
      c.r *= 0.3;
      if (into > 1.2) events.push({ type: 'hit', force: clamp(into / 18, 0.05, 1), wall: true });
    }
    locate(t, c.x, c.z, c.place.i, c.place);
  }
  c.y = groundY(t, c.place.s, c.place.d);
  progress(t, c, was);

  // The floor strikes the road where a dip is taken flat out.
  const press = footing.dip * c.vx * c.vx;
  if (press > 5 && s.dip <= 5 && c.vx > 50) events.push({ type: 'spark', car: s.player, force: clamp((press - 4) / 9, 0.2, 1) });
  s.dip = press;
  if (c.surface === 'grass' || c.surface === 'gravel') {
    if (off > 0.9) s.cleanLap = false;
  }

  // A well-taken apex is worth a little boost: the reason to learn a circuit.
  const corner = t.corners.findIndex(q => Math.abs(gapTo(q.apex, c.place.i, t.n)) <= 3);
  if (corner >= 0 && corner !== s.corner) {
    s.corner = corner;
    const q = t.corners[corner];
    if (q.radius < 240) {
      const miss = Math.abs(c.place.d - t.line[q.apex]);
      const pace = c.vx / c.profile[q.apex];
      if (miss < 1.5 && pace > 0.92) {
        c.boost = Math.min(1, c.boost + 0.1);
        events.push({ type: 'apex', grade: 'perfect' });
      } else if (miss < 2.4 && pace > 0.84) {
        c.boost = Math.min(1, c.boost + 0.04);
        events.push({ type: 'apex', grade: 'good' });
      }
    }
  }

  // Beached or turned round for a while: put back on the road.
  const facing = Math.cos(c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]));
  s.stuck = c.vx < 4 && (input.throttle > 0.3 || facing < 0) ? s.stuck + dt : 0;
  if (s.stuck > 2.2) {
    resetPlayer(s);
    events.push({ type: 'reset' });
  }

  if (s.mode !== 'race' && c.lap >= 0) {
    const want = Math.floor((s.time - c.lapStart) / TRACE_STEP);
    if (s.trace.length / 4 <= want) s.trace.push(c.x, c.y, c.z, c.a);
  }
}

export function resetPlayer(s: Session): void {
  const c = s.cars[s.player];
  const d = clamp(sampleAt(s.track, s.track.line, c.place.s), -s.track.half + 2, s.track.half - 2);
  putOnTrack(s.track, c, c.place.s, d);
  c.vx = 14;
  c.vy = 0;
  c.r = 0;
  c.gear = 1;
  s.stuck = 0;
  s.cleanLap = false;
}

/** Slipstream: strongest tucked right behind, gone by 45 m or out of line. */
function towFor(s: Session, k: number): number {
  const c = s.cars[k];
  if (c.vx < 42) return 0;
  let best = 0;
  for (let j = 0; j < s.cars.length; j++) {
    if (j === k) continue;
    const o = s.cars[j];
    const gap = gapTo(c.place.s, o.place.s, s.track.length) - CAR_LENGTH;
    if (gap < 0 || gap > 45 || o.vx < 40) continue;
    const side = Math.abs(o.place.d - c.place.d);
    best = Math.max(best, clamp(1.35 - gap / 40, 0, 1) * clamp(1.7 - side / 1.6, 0, 1));
  }
  return best;
}

function driveRival(s: Session, k: number, dt: number): void {
  const t = s.track;
  const c = s.cars[k];
  const was = c.place.s;
  const me = s.cars[s.player];
  c.mood += dt * 0.21;
  let limit = sampleAt(t, c.profile, c.place.s) * (1 + 0.012 * Math.sin(c.mood) + 0.008 * Math.sin(c.mood * 2.7));
  if (c.finished) limit *= 0.72;
  else if (k !== s.player && s.mode === 'race' && !me.finished) {
    // Keeps the field in touch without ever deciding the race.
    const gap = c.dist - me.dist;
    limit *= 1 - clamp((gap - 140) / 900, 0, 1) * 0.045 + clamp((-gap - 160) / 900, 0, 1) * 0.02;
  }

  const line = sampleAt(t, t.line, c.place.s + c.vx * 0.12);
  const room = t.half - CAR_HALF - 0.15;
  let want = 0;
  let follow = Infinity;
  let squeeze = 0;
  for (let j = 0; j < s.cars.length; j++) {
    if (j === k) continue;
    const o = s.cars[j];
    const gap = gapTo(c.place.s, o.place.s, t.length);
    if (gap < -9 || gap > 46) continue;
    const side = o.place.d - c.place.d;
    if (Math.abs(gap) < CAR_LENGTH + 1.4 && Math.abs(side) < 3) {
      // Wheel to wheel: hold a lane, do not turn in on anyone.
      if (Math.abs(side) > 0.9 || gap < 0) squeeze += (side > 0 ? -1 : 1) * clamp((j === s.player ? 3.4 : 3) - Math.abs(side), 0, 1.6);
    }
    if (gap <= 0) continue;
    const clear = gap - CAR_LENGTH;
    if (Math.abs(side) < 2.35) follow = Math.min(follow, o.vx + Math.max(-4, (clear - 2.4) * 0.8));
    if (c.vx + 3 > o.vx && clear < 34 && Math.abs(side) < 3.2) {
      // Pass on the side of the next corner if there is a car's width there.
      const ahead = t.lineK[wrap(c.place.i + 45, t.n)];
      const lanes = [o.place.d - 2.75, o.place.d + 2.75].filter(d => Math.abs(d) < room + 0.3);
      if (lanes.length) {
        const pick = lanes.length === 1 ? lanes[0] : Math.abs(ahead) > 0.002 ? (ahead > 0 ? lanes[1] : lanes[0]) : Math.abs(lanes[0] - c.place.d) < Math.abs(lanes[1] - c.place.d) ? lanes[0] : lanes[1];
        want = pick - line;
      }
    }
  }
  if (squeeze) want = c.place.d + squeeze - line;
  if (s.time < 3 && s.mode === 'race') want = c.offset * 0.999;
  const pull = clamp(want - c.offset, -1, 1) * (want === 0 ? 1.5 : 3.4) * clamp(c.vx / 25, 0.05, 1);
  c.offset += pull * dt;
  let d = clamp(line + c.offset, -room, room);
  d = c.place.d + clamp(d - c.place.d, -5.5 * dt, 5.5 * dt);
  const drift = (d - c.place.d) / dt;

  // Off the line there is less grip, as there is for the player.
  limit *= 1 - clamp(Math.abs(d - line) / 5, 0, 1) * Math.min(1, Math.abs(t.lineK[c.place.i]) * 110) * 0.13;
  const target = Math.min(limit, follow);
  c.tow = towFor(s, k);
  const air = c.spec.drag * c.vx * c.vx * (1 - 0.3 * c.tow);
  let ax: number;
  if (target < c.vx - 0.2) {
    const pressed = clamp((c.vx - target) * 5, 2, brakeForce(c.spec, c.vx));
    ax = -pressed - air;
    c.brake = clamp(pressed / brakeForce(c.spec, c.vx), 0, 1);
    c.throttle = 0;
  } else {
    // Launches are not all alike.
    const launch = s.time < 4 ? 0.86 + 0.1 * Math.sin(c.mood * 5) : 1;
    ax = Math.min(driveForce(c.spec, c.vx) * launch - air - 9.81 * t.grade[c.place.i], (target - c.vx) * 6 + 1);
    c.brake = 0;
    c.throttle = clamp(ax / 8 + 0.35, 0, 1);
  }
  c.vx = Math.max(0, c.vx + ax * dt);
  c.ax += (ax - c.ax) * Math.min(1, dt * 10);
  while (c.gear < GEARS.length && c.vx > GEARS[c.gear - 1] * 0.975) c.gear++;
  while (c.gear > 1 && c.vx < GEARS[c.gear - 2] * 0.8) c.gear--;
  c.rpm = IDLE + (REDLINE - IDLE) * clamp(c.vx / GEARS[c.gear - 1], 0, 1);

  // Offsets run on circles of their own radius, so the inside is shorter.
  const kHere = sampleAt(t, t.k, c.place.s);
  const ds = (c.vx * dt) / Math.max(0.4, 1 - d * kHere);
  const at = (c.place.s + ds) % t.length;
  c.place.s = at;
  c.place.i = Math.floor(at / DS) % t.n;
  c.place.d = d;
  const i = c.place.i;
  const tx = sampleAt(t, t.tx, at);
  const tz = sampleAt(t, t.tz, at);
  c.x = sampleAt(t, t.x, at) - tz * d;
  c.z = sampleAt(t, t.z, at) + tx * d;
  const heading = Math.atan2(tz, tx) + clamp(drift / Math.max(8, c.vx), -0.3, 0.3);
  c.a = heading;
  c.steer = clamp(t.lineK[i] * 14, -1, 1);
  c.ay += (t.lineK[i] * c.vx * c.vx - c.ay) * Math.min(1, dt * 10);
  c.slide = 0;
  c.y = groundY(t, at, d);
  progress(t, c, was);
}

/** Car against car, as boxes along the road; the one behind pays for a shunt. */
function contacts(s: Session, events: RaceEvent[]): void {
  const t = s.track;
  for (let a = 0; a < s.cars.length; a++) {
    for (let b = a + 1; b < s.cars.length; b++) {
      const p = s.cars[a];
      const q = s.cars[b];
      const ds = gapTo(p.place.s, q.place.s, t.length);
      if (Math.abs(ds) > CAR_LENGTH) continue;
      const dd = q.place.d - p.place.d;
      if (Math.abs(dd) > CAR_WIDTH) continue;
      const deepS = CAR_LENGTH - Math.abs(ds);
      const deepD = CAR_WIDTH - Math.abs(dd);
      const mine = a === s.player || b === s.player;
      if (deepD < deepS * 0.6) {
        const push = (deepD / 2 + 0.01) * (dd >= 0 ? 1 : -1);
        shove(t, p, 0, -push);
        shove(t, q, 0, push);
        if (mine) {
          const me = s.cars[s.player];
          const sign = (a === s.player ? -1 : 1) * (dd >= 0 ? 1 : -1);
          const force = clamp(Math.abs(me.vy) / 8 + 0.12, 0, 1);
          me.vy = me.vy * 0.4 + sign * 1.1;
          me.vx *= 0.996;
          events.push({ type: 'hit', force: force * 0.6, wall: false, other: a === s.player ? b : a });
        }
      } else {
        const [back, front] = ds >= 0 ? [p, q] : [q, p];
        shove(t, back, -deepS / 2, 0);
        shove(t, front, deepS / 2, 0);
        const closing = back.vx - front.vx;
        if (closing > 0) {
          back.vx -= closing * 0.72 + 0.4;
          front.vx += closing * 0.42;
          if (mine) events.push({ type: 'hit', force: clamp(closing / 14, 0.08, 1), wall: false, other: a === s.player ? b : a });
        }
      }
    }
  }
}

function shove(t: Track, c: Racer, ds: number, dd: number): void {
  const i = c.place.i;
  c.x += t.tx[i] * ds - t.tz[i] * dd;
  c.z += t.tz[i] * ds + t.tx[i] * dd;
  const was = c.place.s;
  if (c.entry.player) locate(t, c.x, c.z, i, c.place);
  else {
    c.place.s = (c.place.s + ds + t.length) % t.length;
    c.place.i = Math.floor(c.place.s / DS) % t.n;
    c.place.d = clamp(c.place.d + dd, -t.half + CAR_HALF, t.half - CAR_HALF);
    c.offset += dd;
  }
  progress(t, c, was);
}

/** Lap and sector bookkeeping, read off the distance raced. */
function score(s: Session, k: number, events: RaceEvent[]): void {
  const c = s.cars[k];
  const t = s.track;
  const player = k === s.player;
  if (c.finished) return;
  const lap = Math.floor(c.dist / t.length);
  if (lap > c.lap) {
    // Where in the step the line was crossed, so times do not snap to the tick.
    const over = (c.dist - lap * t.length) / Math.max(1, c.vx);
    const now = s.time - over;
    if (c.lap >= 0) {
      const time = now - c.lapStart;
      c.lastLap = time;
      const best = !c.bestLap || time < c.bestLap;
      if (best) c.bestLap = time;
      if (player) {
        sectorDone(s, SECTORS - 1, now, events);
        if (best && s.mode !== 'race') s.bestTrace = s.trace.slice();
      }
      events.push({ type: 'lap', car: k, time, best });
    }
    c.lap = lap;
    c.lapStart = now;
    if (player) {
      s.sector = 0;
      s.cleanLap = true;
      s.trace.length = 0;
    }
    const over_ = s.mode === 'race' ? lap >= s.laps || (lap >= 1 && s.cars.some(o => o.finished)) : s.mode === 'quali' && lap >= 1;
    if (over_) {
      c.finished = now;
      events.push({ type: 'finish', car: k, position: s.cars.filter(o => o.finished).length });
    }
  } else if (player && c.lap >= 0) {
    const at = Math.floor(((c.dist - c.lap * t.length) / t.length) * SECTORS);
    if (at > s.sector) sectorDone(s, at - 1, s.time, events);
  }
}

function sectorDone(s: Session, index: number, now: number, events: RaceEvent[]): void {
  const time = now - s.cars[s.player].lapStart;
  const best = s.bestSectors[index];
  events.push({ type: 'sector', index, time, delta: best === null ? null : time - best });
  if (best === null || time < best) s.bestSectors[index] = time;
  s.sector = index + 1;
}

function rank(s: Session): void {
  const order = s.cars.map((_, k) => k).sort((a, b) => {
    const p = s.cars[a];
    const q = s.cars[b];
    if (p.finished && q.finished) return q.lap - p.lap || p.finished - q.finished;
    if (p.finished || q.finished) return p.finished ? -1 : 1;
    return q.dist - p.dist;
  });
  order.forEach((k, at) => (s.cars[k].position = at + 1));
}

/** The classification: finishers in order, the rest by distance at the flag. */
export function classification(s: Session): number[] {
  return s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
}

/** Seconds from one car to another, by when the follower will be where the leader is. */
export function timeGap(s: Session, ahead: number, behind: number): number {
  return (s.cars[ahead].dist - s.cars[behind].dist) / Math.max(20, s.cars[behind].vx);
}

/**
 * Qualifying times for the rivals, from the same profiles they race on, so a
 * grid is earned against the pace the race will be run at.
 */
export function rivalLap(track: Track, entry: Entry, difficulty: Difficulty, rng: () => number): number {
  const wet = Boolean(track.def.wet);
  const v = speedProfile(track, specFor(entry.team, wet), RIVAL_PACE[difficulty] * skillPace(entry.driver));
  return profileTime(track, v) * (0.998 + 0.008 * rng());
}
