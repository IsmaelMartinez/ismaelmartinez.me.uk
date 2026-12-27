/**
 * A session on a circuit: the player's car on real physics, the rivals on the
 * racing line, and the rules that turn them into a race, a qualifying lap or a
 * time trial. Pure and seeded: the same inputs replay the same race. DOM-free.
 */
import { clamp, seededRng } from '../engine/math';
import {
  BASE, BOOST, GEARS, IDLE, NOSE, REDLINE, TAIL, TREAD, WET_GRIP, newBody, newFooting, scaleSpec, speedProfile, stepBody,
  brakeForce, driveForce, profileTime, type Body, type CarSpec, type DriveInput, type Footing, type Four
} from './car';
import { CAR_HALF, DS, gapTo, groundY, locate, sampleAt, surfaceAt, wrap, type Place, type Surface, type Track, waterAt } from './track';
import { effectsOf, hurtSpec, jobs, mend, newCondition, strike, wantsPit, type Condition, type Effects, type Job, type Part, type Toll } from './damage';
import { BOX, boxAt, fromLine, LANE_HALF, laneOf, laneOffset, lanePace, lanePath, onLane, openAt, outerAt, PIT_LIMIT, pitSide, pitWall } from './pits';
import { TEAMS, type Driver, type TeamId } from './teams';

export type Mode = 'race' | 'quali' | 'trial';
export type Difficulty = 'rookie' | 'pro' | 'ace';

/** What a driver's skill is worth: the gap from front to back is what makes a climb through the field possible. */
const skillPace = (d: Driver): number => 0.66 + 0.355 * d.skill;
/** Everybody has circuits they like and circuits they do not. */
const liking = (d: Driver, t: Track): number => 1 + 0.035 * Math.sin(d.number * 12.9 + t.length);

/** Grip the rivals drive on, as a share of the player's car: where each setting starts, before `form.ts` finds the player's own level. */
export const RIVAL_PACE: Record<Difficulty, number> = { rookie: 0.6, pro: 0.76, ace: 0.87 };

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
  /** What is left of the car, and what that does to it. Only wears when the session says so. */
  health: Condition;
  hurt: Effects;
  /** In the hands of the pit lane, or null out on the road. */
  pit: PitStop | null;
  /** Coming in at the end of this lap. */
  boxing: boolean;
  /** A rival's speed across the road, m/s, positive to the right. */
  drift: number;
  /** The angle that turns its nose to. */
  slant: number;
  /** What each wheel stands on, and how much soil is stuck to it. Only the player ever leaves the road. */
  under: [Surface, Surface, Surface, Surface];
  soil: Four;
  /** Rivals: how worn the tyres are when they stop. */
  patience: number;
  /** Seconds left of being knocked about by a shunt: the front does not answer as it should. */
  daze: number;
  /** Rivals: the last corner thought about, and what came of it. Seconds left of running wide, of a spin, and of covering the inside. */
  corner: number;
  wide: number;
  twirl: number;
  guard: number;
  /** Which side of the road is the outside of that corner. Settled with the mistake, or a spin would change its mind in a chicane. */
  out: number;
  /** The player: seconds left of paying for a start with too few revs or too many, and which. */
  botched: number;
  start: 'perfect' | 'slow' | 'wild';
}

export interface PitStop {
  phase: 'in' | 'stop' | 'out';
  /** Seconds the crew has left, of how many, and at what. */
  left: number;
  total: number;
  jobs: Job[];
}

export type RaceEvent =
  | { type: 'light'; count: number }
  | { type: 'go' }
  | { type: 'jump' }
  /** How the player got away: with the revs in the band, under it or over it. */
  | { type: 'launch'; grade: 'perfect' | 'slow' | 'wild' }
  /** `clean` is false for a time attack lap that left the road or was reset: it counts for nothing. */
  | { type: 'lap'; car: number; time: number; best: boolean; clean: boolean }
  | { type: 'sector'; index: number; time: number; delta: number | null }
  | { type: 'finish'; car: number; position: number }
  | { type: 'hit'; force: number; wall: boolean; other?: number }
  | { type: 'pass'; car: number; gained: boolean }
  | { type: 'apex'; grade: 'perfect' | 'good' }
  | { type: 'spark'; car: number; force: number }
  | { type: 'broke'; car: number; part: Part }
  | { type: 'pit'; car: number; phase: 'in' | 'stop' | 'go' }
  | { type: 'missedPit' }
  | { type: 'splash'; force: number }
  | { type: 'spun' }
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
  /** Tyres wear, so a race wants a stop. */
  wear: boolean;
  /** Parts break as well. */
  damage: boolean;
  /** Stability help is on. */
  steady: boolean;
  /** The pits are open, as they are in every race. */
  pits: boolean;
  /** Nobody at the wheel: the player's car drives itself, for the title screen. */
  demo: boolean;
  sector: number;
  /** The player's best split times this session, for the green and purple deltas. */
  bestSectors: (number | null)[];
  corner: number;
  cleanLap: boolean;
  stuck: number;
  dip: number;
  /** The player's car is going more sideways than forwards. */
  round: boolean;
  /** The player's car is clear of standing water. */
  dry: boolean;
  /** The path of the lap in progress and of the best one: x, y, z, heading at 10 Hz. */
  trace: number[];
  bestTrace: number[] | null;
  rng: () => number;
}

export const TRACE_STEP = 0.1;
export const SECTORS = 3;
export const POINTS = [10, 6, 4, 3, 2, 1];

/** Everybody gives something away in the rain, and beginners most of all. */
const IN_RAIN: Record<Difficulty, number> = { rookie: 0.88, pro: 0.93, ace: 0.97 };
const rivalPace = (d: Difficulty, wet: boolean, pace = RIVAL_PACE[d]): number => pace * (wet ? IN_RAIN[d] : 1);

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
  /** The rivals' share of the player's grip, when it is not the setting's own. */
  pace?: number;
  seed: number;
  manual?: boolean;
  autoBrake?: boolean;
  /** 'tyres' wears them; 'damage' breaks the car too. */
  toll?: Toll;
  steady?: boolean;
  demo?: boolean;
}

export function createSession(track: Track, o: SessionOptions): Session {
  const rng = seededRng(o.seed);
  const wet = Boolean(track.def.wet);
  const cars = o.entries.map((entry, k): Racer => {
    const spec = specFor(entry.team, wet);
    const skill = rivalPace(o.difficulty, wet, o.pace) * skillPace(entry.driver) * liking(entry.driver, track) * (0.96 + 0.08 * rng());
    const place: Place = { i: 0, s: 0, d: 0 };
    const car: Racer = {
      ...newBody(), entry, spec, place, y: 0, lap: -1, dist: 0, lapStart: 0, lastLap: 0, bestLap: 0, finished: 0,
      position: k + 1, surface: 'road', tow: 0, boost: entry.player ? 0.35 : 0.3 * rng(), boosting: false,
      profile: speedProfile(track, spec, entry.player && !o.demo ? 1 : skill), offset: 0, mood: rng() * 9, throttle: 0, brake: 0,
      health: newCondition(), hurt: effectsOf(newCondition()), pit: null, boxing: false, patience: 0, drift: 0, slant: 0, under: ['road', 'road', 'road', 'road'], soil: [0, 0, 0, 0], daze: 0, corner: -1, wide: 0, twirl: 0, guard: 0, out: 1, botched: 0, start: 'perfect'
    };
    car.patience = 0.3 + 0.2 * Math.abs(Math.sin(car.mood * 37));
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
    manual: Boolean(o.manual), autoBrake: Boolean(o.autoBrake), wear: o.mode === 'race' && (o.toll ?? 'none') !== 'none', damage: o.mode === 'race' && o.toll === 'damage', steady: Boolean(o.steady), pits: o.mode === 'race', demo: Boolean(o.demo), sector: 0, bestSectors: Array(SECTORS).fill(null),
    corner: -1, cleanLap: true, stuck: 0, dip: 0, round: false, dry: true, trace: [], bestTrace: null, rng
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

const footing: Footing = newFooting();

export const LIGHT_STEP = 0.9;
/** The revs a start wants, as a share of the way from idle to the red line. */
export const LAUNCH = [0.45, 0.9] as const;
/** Seconds a start that missed it is spoiled for: worth a place or two, and no more. */
const BOTCHED = 0.6;
export const revsOf = (c: Racer): number => (c.rpm - IDLE) / (REDLINE - IDLE);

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
    // Slow enough to be caught with a key, which knows only all and nothing: held down it runs on into the red, and let go it
    // hangs long enough for the next tap to come in time.
    me.throttle = input.throttle;
    const asked = IDLE + (REDLINE - IDLE) * input.throttle;
    me.rpm += (asked - me.rpm) * Math.min(1, dt * (asked > me.rpm ? 3.4 : 1.8));
    if (s.wait >= 1.2 + LIGHT_STEP * 5 + s.hold) {
      s.phase = 'live';
      // A start is won with the revs in the band, not by flooring it.
      const revs = revsOf(me);
      const grade = revs <= LAUNCH[0] ? 'slow' : revs < LAUNCH[1] ? 'perfect' : 'wild';
      if (grade === 'perfect') me.boost = clamp(me.boost + 0.25, 0, 1);
      else me.botched = BOTCHED;
      me.start = grade;
      events.push({ type: 'go' }, { type: 'launch', grade });
    }
    return events;
  }
  s.time += dt;
  if (s.pits) for (let k = 0; k < s.cars.length; k++) {
    if (s.wear) wear(s, k, dt);
    if (k !== s.player || s.demo) turnIn(s, k, events);
  }
  if (!s.demo) pitRoad(s, events);
  if (me.pit && (me.finished || s.demo || inHand(s))) drivePit(s, s.player, dt, events, me.finished || s.demo ? 1 : input.throttle);
  else drivePlayer(s, input, dt, events);
  for (let k = 0; k < s.cars.length; k++) {
    if (k === s.player) continue;
    if (s.cars[k].pit) drivePit(s, k, dt, events);
    else driveRival(s, k, dt);
  }
  contacts(s, dt, events);
  const before = me.position;
  // In the order the line was crossed: whoever follows the winner over it in this same step has seen the flag too.
  const since = s.cars.map(c => (((c.dist % s.track.length) + s.track.length) % s.track.length) / Math.max(1, c.vx));
  for (const k of s.cars.map((_, q) => q).sort((a, b) => since[b] - since[a])) score(s, k, events);
  rank(s);
  // Where they are placed, which with lapped cars about is not the order they came past the flag in.
  for (const e of events) if (e.type === 'finish') e.position = s.cars[e.car].position;
  if (s.mode === 'race' && s.time > 4 && me.position !== before && !me.finished) {
    const at = me.position < before ? me.position + 1 : me.position - 1;
    const other = s.cars.findIndex(c => c.position === at);
    if (other >= 0) events.push({ type: 'pass', car: other, gained: me.position < before });
  }
  if (me.finished && s.phase === 'live') s.phase = 'done';
  return events;
}

/** How much of a race a set of tyres is good for. */
const SET = 0.6;

/** Rubber goes with distance and with sliding, and more slowly on a wet road; and a rival decides whether to come in. */
function wear(s: Session, k: number, dt: number): void {
  const c = s.cars[k];
  const t = s.track;
  if (c.finished || c.pit) return;
  // A set lasts about three fifths of the race, whatever its length, so going without a stop is slower than making one.
  const life = s.laps * t.length * SET;
  c.health.tyres = Math.max(0, c.health.tyres - ((Math.hypot(c.vx, c.vy) * dt) / life) * (1 + c.slide * 1.6 + (c.scrub + c.spin + c.lock) * 0.9) * (t.def.wet ? 0.75 : 1));
  c.hurt = effectsOf(c.health);
  const u = fromLine(t, c.place.s);
  if (k !== s.player && !c.boxing && u < laneOf(t).off - 160 && u > laneOf(t).off - 700 && c.lap >= 0) {
    const togo = s.laps - c.lap - 1;
    c.boxing = togo > 0 && (wantsPit(c.health) || (c.health.tyres < c.patience && c.health.tyres - togo / (s.laps * SET) < 0.12));
  }
}

/** Metres it takes to come down to the slip road's pace. */
const slowing = (t: Track, v: number, hard: number): number => Math.max(6, (v * v - lanePace(t, laneOf(t).off + 1) ** 2) / (2 * hard));

/** A rival that has been called in leaves the road for the pits when it gets there. */
function turnIn(s: Session, k: number, events: RaceEvent[]): void {
  const c = s.cars[k];
  if (!c.boxing || c.pit || c.finished) return;
  const L = laneOf(s.track);
  const room = L.off - fromLine(s.track, c.place.s);
  if (room > 480 || room < -90) return;
  if (room < 0) {
    // Too late to make the turn-in: round again.
    c.boxing = false;
    return;
  }
  if (room <= slowing(s.track, c.vx, 19) + 12) {
    c.boxing = false;
    c.pit = { phase: 'in', left: 0, total: 0, jobs: [] };
    events.push({ type: 'pit', car: k, phase: 'in' });
  }
}

/** Notices the player steering off the circuit into the pits, and back on to it. Nobody turns the wheel for them. */
function pitRoad(s: Session, events: RaceEvent[]): void {
  const t = s.track;
  const c = s.cars[s.player];
  const L = laneOf(t);
  const u = fromLine(t, c.place.s);
  const d = c.place.d * pitSide(t);
  if (!c.pit) {
    if (c.finished) return;
    if (u > L.off + 8 && u < L.out && d > t.half + 0.7 && onLane(t, u, d)) {
      c.pit = { phase: 'in', left: 0, total: 0, jobs: [] };
      // Coming in is asking for the crew; calling again sends them back.
      c.boxing = s.pits;
      events.push({ type: 'pit', car: s.player, phase: 'in' });
    } else if (c.boxing && u > L.lane - 30 && u < 0) {
      c.boxing = false;
      events.push({ type: 'missedPit' });
    }
  } else if (c.pit.phase !== 'stop' && (d < t.half - 0.4 || u > L.on || u < L.off)) {
    c.pit = null;
    c.boxing = false;
  }
}

/** The last metres to the crew and the first ones away, where the car must be on its marks and not on anyone's feet. */
function inHand(s: Session): boolean {
  const c = s.cars[s.player];
  const p = c.pit!;
  if (p.phase === 'stop') return true;
  const togo = boxAt(TEAMS[c.entry.team].rank) - fromLine(s.track, c.place.s);
  return p.phase === 'in' ? c.boxing && togo > 0 && togo < 34 : togo > -8;
}

/** Calls the player in, or changes their mind. */
export function callPit(s: Session): boolean {
  const c = s.cars[s.player];
  if (s.pits && !(c.pit && c.pit.phase !== 'in') && !c.finished) c.boxing = !c.boxing;
  return c.boxing;
}

/** How fast a car in the lane may go for the one in front of it. */
function queue(s: Session, c: Racer): number {
  let target = Infinity;
  for (const o of s.cars) {
    if (o === c || !o.pit || (c.pit!.phase === 'in' && o.pit.phase === 'stop' && o.entry.team !== c.entry.team)) continue;
    const gap = gapTo(c.place.s, o.place.s, s.track.length);
    if (gap > 0 && gap < 16 && Math.abs(o.place.d - c.place.d) < 1.9) target = Math.min(target, Math.max(0, (gap - 5.6) * 2.4));
  }
  return target;
}

/** Down the lane, to the crew and out again, on rails: a rival all the way, the player only beside the crew. `gas` lets it go. */
function drivePit(s: Session, k: number, dt: number, events: RaceEvent[], gas = 1): void {
  const t = s.track;
  const c = s.cars[k];
  const p = c.pit!;
  const was = c.place.s;
  const u = fromLine(t, was);
  const box = boxAt(TEAMS[c.entry.team].rank);
  c.boosting = false;
  c.tow = c.slide = c.scrub = c.lock = c.spin = c.gas = c.stop = c.wheel = 0;
  if (p.phase === 'stop') {
    p.left -= dt;
    c.vx = 0;
    c.throttle = 0;
    c.brake = 1;
    c.rpm += (IDLE + 900 - c.rpm) * Math.min(1, dt * 6);
    if (p.left <= 0) {
      mend(c.health);
      c.soil.fill(0);
      // A full bar of boost goes in with the fuel, so that a stop is never only a loss.
      if (k === s.player) {
        c.boost = 1;
        c.boxing = false;
      }
      c.hurt = effectsOf(c.health);
      p.phase = 'out';
      events.push({ type: 'pit', car: k, phase: 'go' });
    }
    return;
  }
  // As fast as the lane allows, slowing for whichever comes first: its bends, the crew, or a car ahead.
  const L = laneOf(t);
  const own = k === s.player && !c.finished && !s.demo;
  let target = own ? PIT_LIMIT : lanePace(t, u);
  if (u < L.off) target = Math.sqrt(lanePace(t, L.off + 1) ** 2 + 2 * 19 * (L.off - u));
  if (p.phase === 'in') target = Math.min(target, Math.sqrt(2 * 13 * Math.max(0, box - u)) + 0.4);
  else if (own && gas < 0.2) target = 0;
  target = Math.min(target, queue(s, c));
  const pace = driveForce(c.spec, c.vx) * 0.8;
  const step = clamp((target - c.vx) / dt, -32, pace);
  c.vx = Math.max(0, c.vx + step * dt);
  c.ax += (step - c.ax) * Math.min(1, dt * 10);
  c.ay *= 1 - Math.min(1, dt * 8);
  c.throttle = step > 0.5 ? 0.8 : 0.1;
  c.brake = step < -2 ? 0.7 : 0;
  const ds = (c.vx * dt) / Math.max(0.4, 1 - c.place.d * sampleAt(t, t.k, was));
  const at = (was + ds + t.length) % t.length;
  const v = fromLine(t, at);
  const lane = laneOffset(t, v, box);
  // Before the mouth the car crosses the road to it; after that it is on rails.
  const d = v < L.off ? c.place.d + clamp(lane - c.place.d, -9 * dt, 9 * dt) : c.place.d + clamp((lane - c.place.d) * Math.min(1, dt * (own ? 5 : 14)), -30 * dt, 30 * dt);
  const drift = (d - c.place.d) / Math.max(1e-6, dt);
  const i = wrap(Math.floor(at / DS), t.n);
  c.place.s = at;
  c.place.i = i;
  c.place.d = d;
  const tx = sampleAt(t, t.tx, at);
  const tz = sampleAt(t, t.tz, at);
  c.x = sampleAt(t, t.x, at) - tz * d;
  c.z = sampleAt(t, t.z, at) + tx * d;
  const lean = clamp(drift / Math.max(6, c.vx), -0.4, 0.4);
  const face = Math.atan2(tz, tx) + lean;
  // Taken over from the heading it had without a jerk.
  c.a += Math.atan2(Math.sin(face - c.a), Math.cos(face - c.a)) * Math.min(1, dt * (own ? 12 : 20));
  c.steer += (clamp(lean * 2, -1, 1) - c.steer) * Math.min(1, dt * 10);
  c.vy = c.r = 0;
  c.y = groundY(t, at, d);
  c.surface = 'road';
  while (c.gear < GEARS.length && c.vx > GEARS[c.gear - 1] * 0.975) c.gear++;
  while (c.gear > 1 && c.vx < GEARS[c.gear - 2] * 0.8) c.gear--;
  c.rpm = IDLE + (REDLINE - IDLE) * clamp(c.vx / GEARS[c.gear - 1], 0, 1);
  progress(t, c, was);
  // On the mark, because that is where the crew are waiting to work.
  if (p.phase === 'in' && box - v < 0.03) {
    p.phase = 'stop';
    p.jobs = jobs(c.health);
    p.total = p.left = p.jobs.reduce((sum, j) => sum + j.seconds, 0);
    events.push({ type: 'pit', car: k, phase: 'stop' });
  } else if (p.phase === 'out' && v > L.on) {
    c.pit = null;
    if (k !== s.player) c.offset = d - sampleAt(t, t.line, at);
    c.drift = 0;
    c.slant = lean;
  }
}

/** A blow to a car, and the news of anything that came off. */
function wound(s: Session, k: number, ahead: number, right: number, force: number, events: RaceEvent[]): void {
  if (!s.damage) return;
  const c = s.cars[k];
  for (const part of strike(c.health, ahead, right, force)) events.push({ type: 'broke', car: k, part });
  c.hurt = effectsOf(c.health);
}

function progress(t: Track, car: Racer, was: number): void {
  car.dist += gapTo(was, car.place.s, t.length);
}

/** Grip and drag of what a wheel can stand on, dry and wet. Wet grass is the worst of them: nothing to hold and nothing to slow the car. */
const GROUND: Record<Surface, { grip: [number, number]; mud: [number, number] }> = {
  road: { grip: [1, 1], mud: [0, 0] }, kerb: { grip: [0.96, 0.8], mud: [0, 0] },
  grass: { grip: [0.47, 0.3], mud: [3.4, 1.2] }, gravel: { grip: [0.46, 0.44], mud: [11.5, 11] },
  // Off the edge of a street circuit: dusty pavement and painted lines.
  paving: { grip: [0.92, 0.76], mud: [0, 0] }
};
/** Metres of clean road for a tyre to lose most of what it picked up, dry and wet. */
export const SCRUB: [number, number] = [170, 95];

/** What is under each wheel, and what each brings with it: soil sticks to a tyre and costs grip until the road has it off again. */
function stand(s: Session, c: Racer, laid: boolean, dt: number): void {
  const t = s.track;
  const wet = t.def.wet ? 1 : 0;
  const along = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
  const [sin, cos] = [Math.sin(along), Math.cos(along)];
  const rolled = Math.hypot(c.vx, c.vy) * dt;
  footing.rough = 0;
  for (let w = 0; w < 4; w++) {
    const ahead = w < 2 ? NOSE : -TAIL;
    const right = w % 2 ? TREAD : -TREAD;
    const i = wrap(c.place.i + Math.round((cos * ahead - sin * right) / DS), t.n);
    const d = c.place.d + sin * ahead + cos * right;
    const on = laid ? 'road' : surfaceAt(t, i, d);
    const q = GROUND[on];
    const loose = on === 'grass' || on === 'gravel';
    c.soil[w] = loose ? c.soil[w] + (1 - c.soil[w]) * (1 - Math.exp(-rolled / 5)) : c.soil[w] * Math.exp(-rolled / SCRUB[wet]);
    c.under[w] = on;
    footing.grip[w] = q.grip[wet] * (loose ? 1 : 1 - 0.24 * c.soil[w]);
    footing.mud[w] = q.mud[wet];
    footing.float[w] = waterAt(t, i, d);
    if (loose) footing.rough += 0.25;
  }
  footing.wet = wet;
  footing.help = s.steady;
}

/** The car seen from above: front wing, front wheels, rear wheels, rear wing. Ahead of its middle, and half as wide. */
const PLAN = [[2.4, 0.8], [1.74, 1], [-1.84, 1], [-2.41, 0.51]] as const;
const room = { wall: 0, soft: false, slope: 0 };
/**
 * How far from the centreline the car's middle may be on the side it is on. Each corner of it is held against the barrier that
 * stands beside that corner, because a wall that closes in is reached by the nose long before the middle. `slope` is how fast
 * it closes there.
 */
function roomFor(t: Track, c: Racer): typeof room {
  const side = c.place.d < 0 ? -1 : 1;
  const [walls, belts] = side < 0 ? [t.wallL, t.beltL] : [t.wallR, t.beltR];
  const turned = (c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i])) * side;
  const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
  // A metre out on the far side of a bend is less than a metre of road.
  const stretch = 1 / Math.max(0.4, 1 - t.k[c.place.i] * c.place.d);
  const face = (s: number): number => sampleAt(t, walls, s) - sampleAt(t, belts, s);
  let at = 0;
  room.wall = Infinity;
  for (const [ahead, half] of PLAN) {
    for (const w of [half, -half]) {
      const s = wrap(c.place.s + (ahead * cos - w * sin) * stretch, t.length);
      const far = face(s) - ahead * sin - w * cos;
      if (far < room.wall) [room.wall, at] = [far, s];
    }
  }
  room.wall -= 0.05;
  room.soft = sampleAt(t, belts, at) > 0.5;
  room.slope = clamp(((face(wrap(at + 1, t.length)) - face(wrap(at - 1, t.length))) / 2) * stretch, -3, 3);
  return room;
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
  const pits = pitSide(t);
  const u = fromLine(t, was);
  const slip = onLane(t, u, c.place.d * pits);
  c.surface = slip ? 'road' : surfaceAt(t, c.place.i, c.place.d);
  stand(s, c, slip, dt);
  const float = Math.max(...footing.float);
  if (float > 0.35 && s.dry && c.vx > 38) events.push({ type: 'splash', force: clamp(c.vx / 80, 0, 1) * float });
  s.dry = float < (s.dry ? 0.35 : 0.1);
  footing.grade = sampleAt(t, t.grade, c.place.s) * Math.cos(c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]));
  footing.dip = sampleAt(t, t.dip, c.place.s);
  c.tow = towFor(s, s.player);
  footing.tow = c.tow;
  if (c.tow > 0.25) c.boost = Math.min(1, c.boost + dt * 0.11 * c.tow);
  c.boosting = input.boost && c.boost > 0.01 && input.throttle > 0.4;
  if (c.boosting) c.boost = Math.max(0, c.boost - dt * BOOST.burn);
  footing.boost = c.boosting ? 1 : 0;
  c.daze = Math.max(0, c.daze - dt);
  footing.front = c.hurt.front * (1 - 0.35 * Math.min(1, c.daze));
  footing.tail = c.hurt.tail;

  const spec = s.wear ? hurtSpec(c.spec, c.hurt) : c.spec;
  let drive = input;
  if (c.botched > 0) {
    // Too few revs and the engine has nothing to pull with; too many and the tyres go round without the car.
    c.botched -= dt;
    if (c.start === 'slow') drive = { ...input, throttle: input.throttle * 0.62 };
    else footing.grip[2] = footing.grip[3] = Math.min(footing.grip[2], footing.grip[3]) * 0.66;
  }
  if (s.damage) {
    // A bent corner drags the car its own way, and a missing one sets the pace.
    drive = { ...drive, steer: clamp(input.steer + c.hurt.pull * clamp(c.vx / 20, 0, 1), -1, 1) };
    if (c.vx > c.hurt.top) drive = { ...drive, throttle: 0, brake: Math.max(drive.brake, 0.12) };
  }
  if (s.autoBrake && !c.pit) {
    // Looks as far ahead as the brakes need and presses them for the player.
    let brake = 0;
    for (let q = 0; q < 70; q += 2) {
      const target = Math.min(c.profile[wrap(c.place.i + q, t.n)] * 0.97 * Math.sqrt(c.hurt.grip), c.boxing && u < 0 ? lanePace(t, u + q * DS) : 90);
      const need = (c.vx * c.vx - target * target) / (2 * Math.max(3, q * DS));
      if (c.vx > target) brake = Math.max(brake, need / brakeForce(spec, c.vx));
    }
    if (brake > 0.72) drive = { ...drive, throttle: 0, brake: Math.max(input.brake, clamp(brake, 0, 1)) };
  }
  if (c.pit) {
    // The limiter holds the car from line to line, and nobody drives through the one in front.
    const L = laneOf(t);
    let top = u < L.out ? Math.sqrt(PIT_LIMIT ** 2 + 2 * 24 * Math.max(0, L.in - u)) : 90;
    if (s.autoBrake) top = Math.min(top, lanePace(t, u + 4));
    top = Math.min(top, queue(s, c));
    if (c.vx > top - 0.3) drive = { ...drive, throttle: 0.2, boost: false };
    if (c.vx > top + 0.3) drive = { ...drive, throttle: 0, brake: Math.max(drive.brake, clamp((c.vx - top) / 7, 0.12, 0.88)) };
  }
  c.throttle = drive.throttle;
  c.brake = drive.brake;
  stepBody(c, spec, drive, footing, s.manual, dt);
  locate(t, c.x, c.z, c.place.i, c.place);

  // Walls: slide along them, losing what was driven into them.
  const left = c.place.d < 0;
  const own = roomFor(t, c);
  let wall = own.wall;
  /** The pit wall seen from the lane: on the other side of the car. */
  let back = false;
  const v = fromLine(t, c.place.s);
  if (left === pits < 0 && outerAt(t, v) > pitWall(t, v) + 0.6) {
    const bar = pitWall(t, v);
    const at = Math.abs(c.place.d);
    if (openAt(t, v)) wall = outerAt(t, v) - CAR_HALF - 0.1;
    else if (at > bar) {
      wall = outerAt(t, v) - CAR_HALF - 0.1;
      if (at < bar + CAR_HALF + 0.4) {
        wall = bar + CAR_HALF + 0.4;
        back = true;
      }
      // The working lane is the crews' own: a car is eased off it rather than crashed.
      const keep = lanePath(t, v) + LANE_HALF - 0.6;
      if (!back && v > -124 && v < 104 && at > keep && Math.abs(c.place.d) < bar + BOX + 2 && (!c.boxing || Math.abs(v - boxAt(TEAMS[c.entry.team].rank)) > 36)) {
        const push = Math.min(at - keep, 7 * dt) * pits;
        c.x += t.tz[c.place.i] * push;
        c.z -= t.tx[c.place.i] * push;
      }
    }
  }
  if (back ? Math.abs(c.place.d) < wall : Math.abs(c.place.d) > wall) {
    const i = c.place.i;
    const side = (left ? -1 : 1) * (back ? -1 : 1);
    const over = back ? Math.min(0.12, wall - Math.abs(c.place.d)) : Math.abs(c.place.d) - wall;
    // The pit wall and the lane's outer one run with the road; the circuit's own turns in and out, and is met square to its face.
    const bare = !back && wall === own.wall;
    const slope = bare ? own.slope : 0;
    const flat = 1 / Math.hypot(1, slope);
    const nx = (-t.tz[i] * side - t.tx[i] * slope) * flat;
    const nz = (t.tx[i] * side - t.tz[i] * slope) * flat;
    c.x -= nx * over * flat;
    c.z -= nz * over * flat;
    const cos = Math.cos(c.a);
    const sin = Math.sin(c.a);
    let wx = cos * c.vx - sin * c.vy;
    let wz = sin * c.vx + cos * c.vy;
    const into = wx * nx + wz * nz;
    /** How squarely the car faces the wall: which end takes the blow. */
    const nose = cos * nx + sin * nz;
    if (into > 0) {
      // Tyres give: they take more of the speed than steel does, and hurt the car less for it.
      const soft = bare && own.soft;
      const keep = clamp(1 - into * (soft ? 0.036 : 0.028), 0.35, 1);
      const spring = soft ? 1.12 : 1.22;
      wx = (wx - nx * into * spring) * keep;
      wz = (wz - nz * into * spring) * keep;
      // Turn the nose along the wall, or the car would push itself back in.
      const along = Math.atan2(t.tz[i], t.tx[i]) + Math.atan(slope) * side;
      const turn = Math.atan2(Math.sin(along - c.a), Math.cos(along - c.a));
      if (Math.abs(turn) < 1.6) c.a += turn * clamp(0.1 + into * 0.05, 0, 0.7);
      const c2 = Math.cos(c.a);
      const s2 = Math.sin(c.a);
      c.vx = c2 * wx + s2 * wz;
      c.vy = -s2 * wx + c2 * wz;
      // Rubber holds on to the car and takes the turn out of it.
      c.r *= soft ? 0.1 : 0.3;
      if (into > 1.2) {
        const force = clamp((into / 18) * (soft ? 0.7 : 1), 0.05, 1);
        events.push({ type: 'hit', force, wall: true });
        wound(s, s.player, nose > 0.1 ? 0.9 : nose < -0.1 ? -0.9 : 0, side, force, events);
      }
    }
    locate(t, c.x, c.z, c.place.i, c.place);
  }
  c.y = groundY(t, c.place.s, c.place.d);
  progress(t, c, was);

  // The floor strikes the road where a dip is taken flat out.
  const press = footing.dip * c.vx * c.vx;
  if (press > 5 && s.dip <= 5 && c.vx > 50) events.push({ type: 'spark', car: s.player, force: clamp((press - 4) / 9, 0.2, 1) });
  s.dip = press;
  if (c.surface !== 'road' && c.surface !== 'kerb') {
    if (Math.abs(c.place.d) > t.half + 1.64) s.cleanLap = false;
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

  const round = Math.hypot(c.vx, c.vy) > 5 && Math.abs(Math.atan2(c.vy, c.vx)) > 1.2;
  if (round && !s.round) events.push({ type: 'spun' });
  s.round = round;

  // Beached or turned round for a while: put back on the road.
  // Driving off the wrong way counts as much as standing still, or nobody would say so. Waiting behind another crew's car does
  // not, but a car turned round in the lane still has to be got out of it.
  const rel = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
  const facing = Math.cos(rel);
  const onward = c.vx * Math.cos(rel) - c.vy * Math.sin(rel);
  s.stuck = onward < 4 && (facing < 0 || (!c.pit && input.throttle > 0.3)) ? s.stuck + dt : 0;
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
  if (c.pit?.phase === 'stop') return;
  const d = clamp(sampleAt(s.track, s.track.line, c.place.s), -s.track.half + 2, s.track.half - 2);
  putOnTrack(s.track, c, c.place.s, d);
  c.vx = 14;
  c.vy = c.slide = c.scrub = c.spin = c.lock = 0;
  c.r = c.daze = 0;
  c.gear = 1;
  s.stuck = 0;
  s.cleanLap = false;
  c.pit = null;
  c.boxing = false;
}

/** Slipstream: strongest tucked right behind, gone by 45 m or out of line. */
function towFor(s: Session, k: number): number {
  const c = s.cars[k];
  if (c.vx < 42) return 0;
  let best = 0;
  for (let j = 0; j < s.cars.length; j++) {
    if (j === k) continue;
    const o = s.cars[j];
    if (o.pit) continue;
    const gap = gapTo(c.place.s, o.place.s, s.track.length) - CAR_LENGTH;
    if (gap < 0 || gap > 45 || o.vx < 40) continue;
    const side = Math.abs(o.place.d - c.place.d);
    best = Math.max(best, clamp(1.35 - gap / 40, 0, 1) * clamp(1.7 - side / 1.6, 0, 1));
  }
  return best;
}

/** Seconds ahead a rival looks for its line. */
const AHEAD = 0.2;

function driveRival(s: Session, k: number, dt: number): void {
  const t = s.track;
  const c = s.cars[k];
  const was = c.place.s;
  const me = s.cars[s.player];
  c.mood += dt * 0.21;
  let limit = sampleAt(t, c.profile, c.place.s) * (1 + 0.012 * Math.sin(c.mood) + 0.008 * Math.sin(c.mood * 2.7));
  if (s.wear) limit = Math.min(limit * Math.sqrt(c.hurt.grip) * (0.93 + 0.07 * c.hurt.downforce), c.hurt.top);
  if (c.finished) limit *= 0.72;
  else if (k !== s.player && s.mode === 'race' && !me.finished) {
    // Keeps the field in touch without ever deciding the race.
    const gap = c.dist - me.dist;
    limit *= 1 - clamp((gap - 60) / 340, 0, 1) * 0.05 + clamp((-gap - 60) / 340, 0, 1) * 0.03;
  }

  const line = sampleAt(t, t.line, c.place.s + c.vx * AHEAD);
  const room = t.half - CAR_HALF - 0.15;
  let want = 0;
  let follow = Infinity;
  let squeeze = 0;
  /** Metres to whoever is close behind, and whether they are coming. */
  let chased = Infinity;
  let keen = false;
  /** Going round somebody in trouble comes before passing anyone. */
  let round: number | null = null;
  for (let j = 0; j < s.cars.length; j++) {
    if (j === k) continue;
    const o = s.cars[j];
    if (o.pit) continue;
    const gap = gapTo(c.place.s, o.place.s, t.length);
    if (gap < 0 && gap > -20 && -gap < chased) {
      chased = -gap;
      keen = o.vx > c.vx + 0.3;
    }
    // Somebody spun or crawling is seen from further off, or there is no stopping for them.
    const stricken = s.time > 8 && o.vx < 0.5 * c.profile[o.place.i] && o.vx < c.vx - 10;
    if (gap < -9 || gap > (stricken ? 190 : 46)) continue;
    const side = o.place.d - c.place.d;
    if (Math.abs(gap) < CAR_LENGTH + 1.4 && Math.abs(side) < 3) {
      // Wheel to wheel: hold a lane, do not turn in on anyone.
      if (Math.abs(side) > 0.9 || gap < 0) squeeze += (side > 0 ? -1 : 1) * clamp((j === s.player ? 3.4 : 3) - Math.abs(side), 0, 1.6);
    }
    if (gap <= 0) continue;
    const clear = gap - CAR_LENGTH;
    if (Math.abs(side) < 2.35) follow = Math.min(follow, o.vx + Math.max(-4, (clear - 2.4) * 0.8), stricken ? Math.sqrt(o.vx * o.vx + 26 * Math.max(0, clear - 5)) : Infinity);
    if (c.vx + 3 > o.vx && clear < (stricken ? 180 : 34) && (stricken || (Math.abs(side) < 3.2 && round === null))) {
      // Pass on the side of the next corner if there is a car's width there.
      const ahead = t.lineK[wrap(c.place.i + 45, t.n)];
      const berth = stricken ? 3.6 : 2.75;
      const lanes = [o.place.d - berth, o.place.d + berth].filter(d => Math.abs(d) < room + 0.3);
      if (lanes.length) {
        const pick = lanes.length === 1 ? lanes[0] : !stricken && Math.abs(ahead) > 0.002 ? (ahead > 0 ? lanes[1] : lanes[0]) : Math.abs(lanes[0] - c.place.d) < Math.abs(lanes[1] - c.place.d) ? lanes[0] : lanes[1];
        // Round somebody in trouble the line will do, as long as it does not lead back into them.
        if (stricken) round = pick < o.place.d ? Math.min(pick, line) : Math.max(pick, line);
        else want = pick - line;
      }
    }
  }
  limit = nerve(s, c, limit, chased, keen, dt);
  // Someone who has missed the bend goes to the outside of it, and someone who is covering it to the inside.
  if (c.wide) want = c.out * room - line;
  else if (c.guard && !want) want = -c.out * room * 0.55 - line;
  // A short shove past the car ahead, where there is a straight to use it on.
  let bends = 0;
  for (let q = 0; q <= 60; q += 10) bends = Math.max(bends, Math.abs(t.lineK[wrap(c.place.i + q, t.n)]));
  c.boost = clamp(c.boost + dt * (c.boosting ? -BOOST.burn : 0.025 + 0.06 * c.tow), 0, 1);
  c.boosting = c.boost > 0 && bends < 0.0025 && c.vx > 40 && !c.finished && (c.boosting || (c.boost > 0.6 && follow < Infinity) || (c.boost > 0.6 && keen));
  if (c.boosting) limit *= 1.05;
  if (squeeze) want = c.place.d + squeeze - line;
  if (s.time < 3 && s.mode === 'race') want = c.offset * 0.999;
  const pull = clamp(want - c.offset, -1, 1) * (want === 0 ? 1.5 : 3.4) * clamp(c.vx / 25, 0.05, 1);
  c.offset += pull * dt;
  // It has weight sideways too: it steers for where it wants to be in a moment, and changes its mind no faster than a car can.
  if (round !== null && !squeeze && !c.wide) c.offset = clamp(round, -room, room) - line;
  let to = clamp(line + c.offset, -room, room);
  // Off the line there is less grip, as there is for the player.
  limit *= 1 - clamp(Math.abs(c.place.d - line) / 5, 0, 1) * Math.min(1, Math.abs(t.lineK[c.place.i]) * 110) * 0.13;
  // Moving over for the pits in good time, but only once the last bend before them is done with.
  if (c.boxing) {
    const L = laneOf(t);
    const u = fromLine(t, c.place.s);
    if (u > L.off - 90 && u < L.off) to = pitSide(t) * (t.half - 1.8);
  }
  const go = clamp((to - c.place.d) / AHEAD, -5.5, 5.5);
  c.drift += clamp((go - c.drift) * Math.min(1, dt * 9), -28 * dt, 28 * dt);
  const d = clamp(c.place.d + c.drift * dt, -room - 0.1, room + 0.1);
  const target = Math.min(limit, follow);
  c.tow = towFor(s, k);
  const air = c.spec.drag * c.vx * c.vx * (1 - 0.3 * c.tow) * (c.boosting ? 1 - BOOST.air : 1);
  let ax: number;
  if (target < c.vx - 0.2) {
    const pressed = clamp((c.vx - target) * 5, 2, brakeForce(c.spec, c.vx));
    ax = -pressed - air;
    c.brake = clamp(pressed / brakeForce(c.spec, c.vx), 0, 1);
    c.throttle = 0;
  } else {
    // Launches are not all alike.
    const launch = s.time < 4 ? 0.86 + 0.1 * Math.sin(c.mood * 5) : 1;
    ax = Math.min(driveForce(c.spec, c.vx) * launch * c.hurt.power + (c.boosting ? BOOST.shove * 0.6 : 0) - air - 9.81 * t.grade[c.place.i], (target - c.vx) * 6 + 1);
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
  // The nose follows the way it is going, but not every nudge from the car alongside.
  c.slant += (clamp(c.drift / Math.max(8, c.vx), -0.3, 0.3) - c.slant) * Math.min(1, dt * 7);
  const spun = c.twirl > 0 ? 1 - c.twirl / TWIRL : 0;
  const heading = Math.atan2(tz, tx) + c.slant + spun * spun * (3 - 2 * spun) * Math.PI * 2 * c.out;
  c.a = heading;
  c.steer = clamp(t.lineK[i] * 14, -1, 1);
  c.ay += (t.lineK[i] * c.vx * c.vx - c.ay) * Math.min(1, dt * 10);
  c.slide = c.twirl ? 1 : 0;
  c.scrub = c.spin = 0;
  c.y = groundY(t, at, d);
  progress(t, c, was);
}

/** Seconds a rival's spin takes. */
const TWIRL = 1.9;

/** The mistakes a rival makes and the ground it defends, thought about once a corner. Returns what is left of its speed. */
function nerve(s: Session, c: Racer, limit: number, chased: number, keen: boolean, dt: number): number {
  const t = s.track;
  c.wide = Math.max(0, c.wide - dt);
  c.twirl = Math.max(0, c.twirl - dt);
  c.guard = Math.max(0, c.guard - dt);
  c.lock = Math.max(0, c.lock - dt * 2);
  if (s.mode === 'race' && s.time > 12 && !c.finished && !c.boxing) {
    const near = t.corners.findIndex(q => {
      const gap = gapTo(c.place.i, q.apex, t.n);
      return gap > 0 && gap * DS < 25 + c.vx * 1.1;
    });
    if (near >= 0 && near !== c.corner) {
      c.corner = near;
      if (!c.twirl) c.out = -Math.sign(t.lineK[t.corners[near].apex] || 1);
      // The less gifted, the wet and somebody in the mirrors all make it likelier.
      const slip = 0.005 * (1.75 - c.entry.driver.skill) * (chased < 13 ? 2.2 : 1) * (t.def.wet ? 1.8 : 1);
      const luck = s.rng();
      if (luck < slip) {
        c.lock = 1;
        c.wide = 1.5;
        if (luck < slip * (t.def.wet ? 0.3 : 0.12)) c.twirl = TWIRL;
      } else if (keen && chased < 16 && t.corners[near].radius < 200) c.guard = 1.7;
    }
  }
  if (c.twirl) return Math.min(limit, 9);
  return c.wide ? limit * 0.84 : limit;
}

/** Car against car, as boxes along the road; the one behind pays for a shunt. */
function contacts(s: Session, dt: number, events: RaceEvent[]): void {
  const t = s.track;
  for (let a = 0; a < s.cars.length; a++) {
    for (let b = a + 1; b < s.cars.length; b++) {
      const p = s.cars[a];
      const q = s.cars[b];
      if (p.pit || q.pit) continue;
      const ds = gapTo(p.place.s, q.place.s, t.length);
      if (Math.abs(ds) > CAR_LENGTH) continue;
      const dd = q.place.d - p.place.d;
      if (Math.abs(dd) > CAR_WIDTH) continue;
      const deepS = CAR_LENGTH - Math.abs(ds);
      const deepD = CAR_WIDTH - Math.abs(dd);
      const mine = a === s.player || b === s.player;
      if (deepD < deepS * 0.6) {
        // Eased apart, not teleported, and both let go of whatever was carrying them together.
        const away = dd >= 0 ? 1 : -1;
        const push = Math.min(deepD / 2 + 0.01, (mine ? 9 : 2.5) * dt) * away;
        shove(t, p, 0, -push);
        shove(t, q, 0, push);
        /** How fast each was going across the road, and so how hard they met. */
        const [pv, qv] = [across(s, a), across(s, b)];
        const met = Math.max(0, (pv - qv) * away);
        // More than their own steering can bring back, so it does not end in a tug of war.
        p.drift += clamp(-1.2 * away - p.drift, -45 * dt, 45 * dt);
        q.drift += clamp(1.2 * away - q.drift, -45 * dt, 45 * dt);
        if (mine) {
          const me = s.cars[s.player];
          const sign = (a === s.player ? -1 : 1) * away;
          if (!me.finished && !s.demo) {
            // Bounced off what was hit, by as much as it was hit, and otherwise only leant on.
            const kick = sign * (met * 0.75 + (met > 0.2 ? 0.5 : 0));
            const rel = me.a - Math.atan2(t.tz[me.place.i], t.tx[me.place.i]);
            me.vx += kick * Math.sin(rel);
            me.vy += kick * Math.cos(rel);
            me.vx *= 0.996 ** (dt * 120);
          }
          if (met > 0.2) {
            const force = clamp(met / 12 + 0.04, 0, 1);
            events.push({ type: 'hit', force, wall: false, other: a === s.player ? b : a });
            wound(s, a, clamp(ds / 3, -1, 1), away, force * 0.6, events);
            wound(s, b, clamp(-ds / 3, -1, 1), -away, force * 0.6, events);
          }
        }
      } else {
        const [back, front] = ds >= 0 ? [p, q] : [q, p];
        const part = Math.min(deepS / 2, (mine ? 30 : 6) * dt);
        shove(t, back, -part, 0);
        shove(t, front, part, 0);
        const closing = back.vx - front.vx;
        if (closing > 0) {
          back.vx -= closing * 0.85 + 0.8;
          front.vx += closing * 0.42;
          if (mine) {
            const force = clamp(closing / 14, 0.08, 1);
            events.push({ type: 'hit', force, wall: false, other: a === s.player ? b : a });
            const lean = clamp((ds >= 0 ? dd : -dd) / 1.6, -1, 1);
            // Running into people costs, whether or not anything breaks: the nose is knocked aside and takes a while to answer.
            if (back.entry.player && closing > 3) {
              const blow = clamp((closing - 3) / 11, 0.15, 1);
              back.r += (Math.abs(lean) < 0.15 ? (s.rng() < 0.5 ? -1 : 1) * 0.5 : lean) * blow * 0.9;
              back.daze = Math.max(back.daze, 0.6 + 2 * blow);
              back.boost *= 1 - 0.6 * blow;
            }
            wound(s, ds >= 0 ? a : b, 0.9, lean, force, events);
            wound(s, ds >= 0 ? b : a, -0.9, -lean, force * 0.7, events);
          }
        }
      }
    }
  }
}

/** How fast a car is going across the road, positive to the right. */
function across(s: Session, k: number): number {
  const c = s.cars[k];
  if (k !== s.player || s.demo || c.finished) return c.drift;
  const rel = c.a - Math.atan2(s.track.tz[c.place.i], s.track.tx[c.place.i]);
  return c.vx * Math.sin(rel) + c.vy * Math.cos(rel);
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
      // Only where records and medals are at stake: a void qualifying lap would leave no time at all.
      const clean = !player || s.mode !== 'trial' || s.cleanLap;
      const best = clean && (!c.bestLap || time < c.bestLap);
      if (best) c.bestLap = time;
      if (player) {
        sectorDone(s, SECTORS - 1, now, events);
        if (best && s.mode !== 'race') s.bestTrace = s.trace.slice();
      }
      events.push({ type: 'lap', car: k, time, best, clean });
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
      if (player && !s.demo) {
        // The car drives itself from here on, and takes over from whatever the player had it doing.
        const turned = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
        c.drift = across(s, k);
        c.slant = Math.atan2(Math.sin(turned), Math.cos(turned));
        c.offset = c.place.d - sampleAt(t, t.line, c.place.s);
      }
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
  if ((s.mode !== 'trial' || s.cleanLap) && (best === null || time < best)) s.bestSectors[index] = time;
  s.sector = index + 1;
}

/**
 * By distance raced. A finisher's stops counting at the flag, so a car that was
 * lapped does not beat one still running with more of the race behind it.
 */
function rank(s: Session): void {
  const raced = (c: Racer): number => (c.finished ? c.lap * s.track.length : c.dist);
  const order = s.cars.map((_, k) => k).sort((a, b) => {
    const p = s.cars[a];
    const q = s.cars[b];
    if (p.finished && q.finished) return q.lap - p.lap || p.finished - q.finished;
    return raced(q) - raced(p);
  });
  order.forEach((k, at) => (s.cars[k].position = at + 1));
}

/** The classification, by distance raced and then by who was first to it. */
export function classification(s: Session): number[] {
  return s.cars.map((_, k) => k).sort((a, b) => s.cars[a].position - s.cars[b].position);
}

/**
 * How far behind the winner a car is classified: in whole laps if it was lapped,
 * otherwise in seconds, estimated for one that is still on its way to the flag.
 */
export function behindWinner(s: Session, k: number): { laps: number; seconds: number } {
  const lead = s.cars[classification(s)[0]];
  const c = s.cars[k];
  // Everyone stops at their next crossing once the flag is out.
  const full = (o: Racer): number => (o.finished ? o.lap : o.lap + 1);
  const laps = Math.max(0, full(lead) - full(c));
  if (lead === c || laps) return { laps, seconds: 0 };
  if (c.finished) return { laps, seconds: c.finished - lead.finished };
  // The winner has gone on round the slowing-down lap, which is no part of the gap.
  const to = lead.finished ? lead.lap * s.track.length : lead.dist;
  return { laps, seconds: (to - c.dist) / Math.max(40, c.vx) + (lead.finished ? s.time - lead.finished : 0) };
}

/** By how many seconds the player won, or minus how many they were behind the winner: what `form.ts` learns from. */
export function wonBy(s: Session): number {
  const [first, second] = classification(s);
  if (first === s.player) return second === undefined ? 0 : behindWinner(s, second).seconds + behindWinner(s, second).laps * s.cars[first].bestLap;
  const back = behindWinner(s, s.player);
  return -back.seconds - back.laps * s.cars[first].bestLap;
}

/** Seconds from one car to another, by when the follower will be where the leader is. */
export function timeGap(s: Session, ahead: number, behind: number): number {
  return (s.cars[ahead].dist - s.cars[behind].dist) / Math.max(20, s.cars[behind].vx);
}

/** What part of the lap has gone by at the end of each sector, for a car that drives this profile. */
export function sectorShares(t: Track, v: Float32Array): number[] {
  const ends = Array.from({ length: SECTORS }, () => 0);
  for (let i = 0; i < t.n; i++) ends[Math.min(SECTORS - 1, Math.floor((i / t.n) * SECTORS))] += 1 / v[i];
  for (let k = 1; k < SECTORS; k++) ends[k] += ends[k - 1];
  return ends.map(e => e / ends[SECTORS - 1]);
}

/**
 * Qualifying times for the rivals, from the same profiles they race on, so a
 * grid is earned against the pace the race will be run at.
 */
export function rivalLap(track: Track, entry: Entry, difficulty: Difficulty, rng: () => number, pace?: number): number {
  const wet = Boolean(track.def.wet);
  const v = speedProfile(track, specFor(entry.team, wet), rivalPace(difficulty, wet, pace) * skillPace(entry.driver) * liking(entry.driver, track));
  return profileTime(track, v) * (0.998 + 0.008 * rng());
}
