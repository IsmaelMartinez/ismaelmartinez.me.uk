/**
 * A session on a circuit: the player's car on real physics, the rivals on the
 * racing line, and the rules that turn them into a race, a qualifying lap or a
 * time trial. Pure and seeded: the same inputs replay the same race. DOM-free.
 */
import { ALONGSIDE, easing, mateOf, mateRuns, paceHome, sideHome, weaves } from './home';
import { clamp, seededRng } from '../engine/math';
import { foeAtExit, rivalsAtExit } from './forecast';
import { clocked } from './pace';
import { HOLD, forget, held, judge, knocked, newLimits, watch, type Limits } from './limits';
import { lifeOf, pitPlans, softPays, stopPays, STOP_LOSS } from './stops';
import {
  BOOST, GEARS, IDLE, NOSE, REDLINE, REVS, SHIFT_TIME, TAIL, TREAD, newBody, newFooting, pulls, speedProfile, stepBody,
  brakeForce, driveForce, lateralGrip, profileTime, type Body, type CarSpec, type DriveInput, type Footing, type Four
} from './car';
import { CAR_HALF, DS, gapTo, groundY, locate, sampleAt, surfaceAt, wrap, type Place, type Surface, type Track, waterAt, driedAt } from './track';
import { rubberOn } from './trackside';
import { effectsOf, hurtSpec, jobs, stopTime, mend, newCondition, SOFT, strike, wantsPit, type Condition, type Effects, type Job, type Part, type Toll } from './damage';
import { shoved, smooth } from './change';
import { touches } from './ride';
import { boxAt, fromLine, goresOf, LANE_HALF, laneOf, laneOffset, lanePace, lanePath, ledge, onLane, openAt, outerAt, PAST, PIT_LIMIT, pitSide, pitWall, sideOf, STAND, SWING, tyresAt } from './pits';
import { TEAMS, type Driver, type TeamId } from './teams';
import { specFor, TEMPER } from './temper';

export { specFor };

export type Mode = 'race' | 'quali' | 'trial';
export type Difficulty = 'rookie' | 'pro' | 'ace';
/** The easiest first. */
export const LEVELS: readonly Difficulty[] = ['rookie', 'pro', 'ace'];

/** What a driver's skill is worth: the gap from front to back is what makes a climb through the field possible. */
const skillPace = (d: Driver): number => 0.66 + 0.355 * d.skill;
/** The same for whoever is racing the player for a seat: more than usual, and never more than the best of drivers has. */
const spurred = (d: Driver, edge: number): number => Math.max(skillPace(d), Math.min(skillPace(d) * (1 + edge), 0.66 + 0.355));
/** Everybody has circuits they like and circuits they do not. */
const liking = (d: Driver, t: Track): number => 1 + 0.035 * Math.sin(d.taste * 12.9 + t.length);

/** What an entry is worth whatever the circuit, for the order of a grid that nobody has driven for. */
export const worthOf = ({ driver, team, form = 1 }: Entry): number => skillPace(driver) * TEAMS[team].grip * Math.sqrt(TEAMS[team].power) * form;

/** Grip the rivals drive on, as a share of the player's car: where each setting starts, before `form.ts` finds the player's own level. */
export const RIVAL_PACE: Record<Difficulty, number> = { rookie: 0.65, pro: 0.81, ace: 0.92 };

export const CAR_LENGTH = 4.4;
export const CAR_WIDTH = 2.05;

export interface Entry {
  driver: Driver;
  team: TeamId;
  player?: boolean;
  /** What they have in them that day, as a share of what they usually get out of the car: see `inForm` in `season.ts`. */
  form?: number;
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
  /** Seconds saved by leaving the road and not yet given back: see `limits.ts`. */
  owed: number;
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
  /** The next set is to be the softer one: the player's call, or a rival's habit of attacking at the end when that pays. */
  softs: boolean;
  /** A rival's speed across the road, m/s, positive to the right. */
  drift: number;
  /** The angle that turns its nose to. */
  slant: number;
  /** What each wheel stands on, and how much soil is stuck to it. Only the player ever leaves the road. */
  under: [Surface, Surface, Surface, Surface];
  soil: Four;
  /** Rivals: how much faster through the bends they could still go than they do, as a share, and how much of that they are finding just now. */
  spare: number;
  zeal: number;
  /** Rivals: the lap they mean to stop at the end of, nought for not at all. */
  plan: number;
  /** The named rival: comes in because the player did. */
  answers: boolean;
  /** Rivals: seconds left of leaving room for somebody coming out of the pits, and for whom. */
  cede: number;
  cedes: number;
  /** Stops made, and the quickest of them for tyres and nothing else, s: nought for none. */
  stops: number;
  quickest: number;
  /** The player's own foot on the brake, whatever the car is doing about its speed by itself. */
  foot: number;
  /** Seconds left of being knocked about by a shunt: the front does not answer as it should. */
  daze: number;
  /** Rivals: the last corner thought about, and what came of it. Seconds left of running wide, of a spin, and of covering the inside. */
  corner: number;
  wide: number;
  twirl: number;
  guard: number;
  /** Rivals: the last corner the inside of which was covered, or thought not worth it. */
  covers: number;
  /** How many corners in a row the player has been right on its tail. */
  hounded: number;
  /** Which side of the road is the outside of that corner. Settled with the mistake, or a spin would change its mind in a chicane. */
  out: number;
  /** The player: seconds left of paying for a start with too few revs or too many, or of the good of a perfect one out of the pits, and which. */
  botched: number;
  start: Launch;
  /** The player: seconds of a flying exit still to be spent, as soon as the tyres have grip to spare for it. */
  shove: number;
  /** When it last came back on to the road from the pits. */
  joined: number;
}

/** How the player got away: with the revs in the band, under it or over it. */
export type Launch = 'perfect' | 'slow' | 'wild';

export interface PitStop {
  phase: 'in' | 'stop' | 'out';
  /** Seconds the crew has left, of how many, and at what. */
  left: number;
  total: number;
  jobs: Job[];
  /** How far past its marks the car stopped, m: less than nought is short of them. */
  off: number;
  /** Seconds of `total` that go at the start on getting everybody to a car that is off its marks. */
  late: number;
  /** The work is done and the board stays down, because somebody is coming by. `left` stands still meanwhile, at `BOARD`. */
  held: boolean;
  /** Who that is (or nobody, -1), for how long it has been, and who it has been before: nobody is waited for twice. */
  wait?: { by: number; time: number; past: number[] };
  /** The car is kept to the line of its box, so that it never runs over anybody's feet. The pedals are still the player's. */
  drawn?: boolean;
  /** Seconds the player has stood in the lane with nobody in the way: after `PATIENCE` the car is taken on, until they press the throttle. */
  idle?: number;
  /** Seconds since the car came to rest at its box, by a watch: what television puts on the screen. */
  clock?: number;
  /** Seconds that stopping dead on the marks has saved: the guns are where the nuts are, and the whole crew is that much quicker. */
  gain?: number;
  /** Nobody's foot but the car's own brought it to its marks, so there is nothing to cheer. */
  given?: boolean;
  /** Seconds since the brake was due, and how far past the marks the car is stopping, once the foot has gone down for it. */
  since?: number;
  tapped?: number;
  /** Seconds since the player had a foot on the brake. */
  eased?: number;
  /** How far the crew have pushed it back to its marks (less than nought) or on to them, m. `off` stays what the driver did. */
  pushed?: number;
  /** Seconds the crew have to wait before they may touch a car that came over the line of the limit too fast; they are in `late`. */
  fine?: number;
  /** The driver has braked down to the limit for the line of it, and the limiter keeps the car there from then on. */
  capped?: boolean;
  /** Seconds since the car came over the line where the limit ends. */
  free?: number;
  /** When the boost was first pressed for that line, s: less than nought before it. */
  push?: number;
  /** Seconds since the board went up, and, for a thumb whose throttle sees to itself, how late the tap was that went with it. */
  gone?: number;
  leave?: number;
  /** The press at the line has had its reward, and is no boost as well for as long as it is held. */
  kept?: boolean;
  /** Turned in too late for the box: the crew is to be there again next time round. */
  again?: boolean;
  /** The crew has the softer set ready. Settled for a rival as it turns in, so that it can be seen before it is on the car. */
  soft?: boolean;
}

/** How well one of the things a visit to the pits is made of went; nothing where there was nothing to do. */
export type Mark = 'good' | 'fair' | 'bad' | '';
/** A whole visit to the pits, from where the slip road begins to where it is back on the circuit. */
export interface Visit {
  /** When it began, and how long it took once it is over, less what the player stood waiting for somebody else, s. */
  from: number;
  time: number;
  wait: number;
  /** Only tyres were changed, so that it can be held against another. */
  plain: boolean;
  /** The car has been served, so that there is something to time. */
  served: boolean;
  marks: { line: Mark; box: Mark; away: Mark; exit: Mark };
  /** What the line and the box cost against the best there is of them, s, and, for whoever knows it, the way to that line. */
  cost: { line: number; box: number; way?: number };
  /** Seconds from the slip road to the line. */
  way: number;
  /** The car saw to some of the braking, which is slower and easier: such a visit is held against its own kind. */
  helped: boolean;
  /** Where the time went: on the way in, in the box and on the way out, s. */
  parts: [number, number, number];
}

/** By the crew's own watch, which stands still for as long as the board is held for somebody coming by, s. */
/** Whom the player stood waiting for, and for how long: the last of them, once they have gone by. */
export const waited = (p: PitStop): { by: number; time: number } | null => {
  const by = p.wait?.past.at(-1) ?? -1;
  return by < 0 || p.wait!.time <= 0.1 ? null : { by, time: p.wait!.time };
};
export const crewTime = (p: PitStop): number => (p.clock ?? 0) - (p.wait?.time ?? 0);

const calledIn = (): PitStop => ({ phase: 'in', left: 0, total: 0, jobs: [], off: 0, late: 0, held: false });

/** How far off its marks a car may stop, m: with nothing lost and a cheer, with nothing lost, and as far as counts at all, past them and short of them. */
export const MARKS = { perfect: 0.35, good: 0.8, long: 1.5, short: 2.6 } as const;
/** Seconds before the car goes that the player's own view is back from the crew's work, and the words with it. */
export const HOME = 1.4;
/** Seconds the crew need to get to a car as far off as that. */
const FETCH = 2.1;
/** Seconds saved by a stop within `MARKS.perfect`: the nearer the better, so that a best stop can always be beaten. */
export const gainFor = (off: number): number => (Math.abs(off) > MARKS.perfect ? 0 : 0.2 + 0.3 * (1 - Math.abs(off) / MARKS.perfect));
export const lateFor = (off: number): number => FETCH * clamp((Math.abs(off) - MARKS.good) / ((off > 0 ? MARKS.long : MARKS.short) - MARKS.good), 0, 1);
/** Seconds left when the one with the board looks down the lane, and the longest he waits for whoever is coming. */
export const BOARD = 0.25;
const WAIT = 3;
/** The same for the player, whom the lane gives way to: no more than it takes a car that is on top of the box already to be by. */
const WAITS = 0.8;
/** Seconds the player may stand in the lane with a clear way ahead before the car is taken on, so that nobody shuts the field in. */
export const PATIENCE = 4;
/** Whether a car in the lane is being driven for a player who had parked it there. */
export const takenOn = (p: PitStop | null): boolean => (p?.idle ?? 0) >= PATIENCE;

export type RaceEvent =
  | { type: 'light'; count: number }
  | { type: 'go' }
  | { type: 'jump' }
  | { type: 'launch'; grade: Launch }
  /** `clean` is false for a time attack lap that left the road or was reset: it counts for nothing. */
  | { type: 'lap'; car: number; time: number; best: boolean; clean: boolean }
  | { type: 'sector'; index: number; time: number; delta: number | null }
  | { type: 'finish'; car: number; position: number }
  | { type: 'hit'; force: number; wall: boolean; other?: number }
  | { type: 'pass'; car: number; gained: boolean }
  | { type: 'apex'; grade: 'perfect' | 'good' }
  | { type: 'spark'; car: number; force: number }
  | { type: 'broke'; car: number; part: Part }
  /** `grade` is how the player leaves the box, when their own foot had anything to do with it. */
  | { type: 'pit'; car: number; phase: 'in' | 'stop' | 'go'; grade?: Launch }
  /** The board stays down for somebody coming by. */
  | { type: 'held'; car: number; other: number }
  /** Somebody will be at the end of the way out when the player is. */
  | { type: 'merge'; car: number }
  /** Too late for the way in, or for the box: `again` when the crew will be there next time round. */
  | { type: 'missedPit'; again: boolean }
  /** Over the line where the limit begins, too fast: what it costs, s. */
  | { type: 'speeding'; cost: number }
  /** What came of the one press of the boost for the end of the limit: `off` seconds late, or less than nought for early, and too early for anything when not `well`. */
  | { type: 'away'; off: number; well: boolean }
  /** With an automatic throttle: the boost tapped with the board, by so many seconds. */
  | { type: 'getaway'; off: number }
  /** Back on the circuit from the pits. */
  | { type: 'visit'; visit: Visit }
  | { type: 'splash'; force: number }
  | { type: 'spun' }
  /** Pushed past the tyres at the end of the pit wall, still on the way to the box. */
  | { type: 'freed' }
  | { type: 'reset' }
  /** Seconds saved off the road, which are now to be given back. */
  | { type: 'cut'; cost: number };

export interface Session {
  track: Track;
  mode: Mode;
  level: Difficulty;
  laps: number;
  cars: Racer[];
  player: number;
  phase: 'grid' | 'live' | 'done';
  /** Seconds since the lights went out (or the flying lap began). */
  time: number;
  /** How far a wet racing line has been dried by the driving done on it, 0 to `DRIEST`. */
  dried: number;
  /** Seconds the start sequence has run. */
  wait: number;
  lights: number;
  hold: number;
  manual: boolean;
  autoBrake: boolean;
  /** What those brakes go by: the speed of the car as it is now, along the racing line and down the middle of the road, by which figures; whether they are on, and how far from the line the driver has lately been, 0 to 1, and for how long the wheel has been hard over, s. */
  aid: { line?: Float32Array<ArrayBuffer>; road?: Float32Array<ArrayBuffer>; at: number[]; on: boolean; off: number; lock: number };
  /** Tyres wear, so a race wants a stop. */
  wear: boolean;
  /** The player has never made a stop, so their tyres never go altogether. */
  nursed: boolean;
  /** Parts break as well. */
  damage: boolean;
  /** Stability help is on. */
  steady: boolean;
  /** The pits are open, as they are in every race. */
  pits: boolean;
  /** Nobody at the wheel: the player's car drives itself, for the title screen. */
  demo: boolean;
  /** The throttle is held down for a thumb, which cannot find the marks with it, nor the revs. */
  thumbs: boolean;
  /** Seconds into a lap at each sample of the road, as the field drives it: what makes time of the metres between two cars. */
  clock: Float32Array;
  /** The race for the road at the end of the way out: against whom, by how many seconds the player has it, and who is taken to be first. */
  duel: { car: number; by: number; first: boolean; /** It is the rival who is coming out, and the player who is on the road. */ theirs?: boolean; /** Both are on the road, with the first bend still to come. */ road?: boolean; /** The other one is going for it, or for keeping it; and on which side of the player, 1 for their right, which is chosen once. */ dares?: boolean; goes?: 1 | -1 } | null;
  /** The player's visit to the pits while it lasts, and when they last came by the place where one begins, or less than nought. */
  visit: Visit | null;
  offAt: number;
  /** Nothing but a pit stop, for the practice of it. */
  drill: boolean;
  /** Whoever the player has been warned of there. */
  warned: number;
  /** After the player's flag: whoever draws alongside on the way home, or -1, on which side of them, and whether they go from side to side for a title. */
  home?: { mate: number; side: 1 | -1; weave: boolean };
  /** The rival with a name, or -1, and whoever the player has come in from right beside. */
  foe: number;
  hunted: number[];
  /** The lap on which the player has been too late for the way in, and is waited for on the next. */
  late: number;
  /** Seconds for which it has been past making it over to the way in, though the call still stands. */
  past: number;
  /** The boost was down a moment ago. */
  pushing: boolean;
  sector: number;
  /** The player's best split times this session, for the green and purple deltas. */
  bestSectors: (number | null)[];
  corner: number;
  cleanLap: boolean;
  limits: Limits;
  stuck: number;
  /** How far the player had last got, and when: see `strand`. */
  mark: { dist: number; at: number };
  /** The player had stopped for good, and was placed where they stood. */
  retired?: boolean;
  /** Called in, with a foot down and getting nowhere at the end of the pit wall: from where, and for how long, s. */
  snag: { u: number; time: number };
  dip: number;
  /** The player's car is going more sideways than forwards. */
  round: boolean;
  /** The player's car is clear of standing water. */
  dry: boolean;
  /** The path of the lap in progress and of the best one: x, y, z, heading at 10 Hz. */
  trace: number[];
  bestTrace: number[] | null;
  rng: () => number;
  /** The rivals' eye for their marks, which is luck of its own so that a stop changes nothing else; and whether the named one answers a stop. */
  aim: () => number;
  wits: () => number;
}

export const TRACE_STEP = 0.1;
export const SECTORS = 3;
export const POINTS = [10, 6, 4, 3, 2, 1];

/** Everybody gives something away in the rain, and beginners most of all. */
const IN_RAIN: Record<Difficulty, number> = { rookie: 0.88, pro: 0.93, ace: 0.97 };
const rivalPace = (d: Difficulty, wet: boolean, pace = RIVAL_PACE[d]): number => pace * (wet ? IN_RAIN[d] : 1);


/** How many of the rivals take the softer set where it pays. */
const DARING = 0.6;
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
  /** The driver the player is racing for a seat, who does not let a stop go unanswered. */
  foe?: string | null;
  /** How much more of their car that one gets out of it than usual, as a share: see `nextEdge`. */
  edge?: number;
  /** They have never made a stop: see `Session.nursed`. */
  nursed?: boolean;
}

export function createSession(track: Track, o: SessionOptions): Session {
  const rng = seededRng(o.seed);
  const wet = Boolean(track.def.wet);
  const cars = o.entries.map((entry, k): Racer => {
    const spec = specFor(entry.team, wet);
    const skill = rivalPace(o.difficulty, wet, o.pace) * spurred(entry.driver, entry.driver.id === o.foe ? o.edge ?? 0 : 0) * liking(entry.driver, track) * (entry.form ?? 1) * (0.96 + 0.08 * rng());
    const place: Place = { i: 0, s: 0, d: 0 };
    const car: Racer = {
      ...newBody(), entry, spec, place, y: 0, lap: -1, dist: 0, lapStart: 0, lastLap: 0, bestLap: 0, finished: 0, owed: 0,
      position: k + 1, surface: 'road', tow: 0, boost: entry.player ? 0.35 : 0.3 * rng(), boosting: false,
      profile: speedProfile(track, spec, entry.player && !o.demo ? 1 : skill), offset: 0, mood: rng() * 9, throttle: 0, brake: 0,
      health: newCondition(), hurt: effectsOf(newCondition()), pit: null, boxing: false, softs: false, spare: entry.player ? 0 : Math.max(0, 1 / Math.sqrt(skill) - 1), zeal: 0, plan: 0, answers: false, cede: 0, cedes: -1, stops: 0, quickest: 0, foot: 0, drift: 0, slant: 0, under: ['road', 'road', 'road', 'road'], soil: [0, 0, 0, 0], daze: 0, corner: -1, wide: 0, twirl: 0, guard: 0, covers: -1, hounded: 0, out: 1, botched: 0, start: 'perfect', shove: 0, joined: -99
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
  // Drawn from a luck of their own, so that a race without stops is what it was.
  if (o.mode === 'race') pitPlans(cars.map(c => c.entry.team), o.laps, seededRng((o.seed ^ 0x51ab) >>> 0)).forEach((lap, k) => (cars[k].plan = lap));
  if (o.mode === 'race' && !wet) {
    const taste = seededRng((o.seed ^ 0x50f7) >>> 0);
    for (const c of cars) c.softs = taste() < DARING && !c.entry.player;
  }
  const pace = (cars.find(c => !c.entry.player) ?? cars[0]).profile;
  const clock = new Float32Array(track.n + 1);
  for (let i = 0; i < track.n; i++) clock[i + 1] = clock[i] + DS / pace[i];
  return {
    track, mode: o.mode, level: o.difficulty, laps: o.laps, cars, clock, player: Math.max(0, o.entries.findIndex(e => e.player)),
    phase: o.mode === 'race' ? 'grid' : 'live', time: 0, dried: 0, wait: 0, lights: 0, hold: 0.5 + rng() * 1.3,
    manual: Boolean(o.manual), autoBrake: Boolean(o.autoBrake), aid: { at: [], on: false, off: 0, lock: 0 }, wear: o.mode === 'race' && (o.toll ?? 'none') !== 'none', nursed: Boolean(o.nursed), damage: o.mode === 'race' && o.toll === 'damage', steady: Boolean(o.steady), pits: o.mode === 'race', demo: Boolean(o.demo), thumbs: false, duel: null, visit: null, offAt: -1, drill: false, warned: -1, foe: o.foe ? o.entries.findIndex(e => e.driver.id === o.foe) : -1, hunted: [], late: -9, past: 0, pushing: false, sector: 0, bestSectors: Array(SECTORS).fill(null),
    corner: -1, cleanLap: true, limits: newLimits(), stuck: 0, mark: { dist: -Infinity, at: 0 }, snag: { u: 0, time: 0 }, dip: 0, round: false, dry: true, trace: [], bestTrace: null, rng, aim: seededRng((o.seed ^ 0x9e3779b9) >>> 0), wits: seededRng((o.seed ^ 0x2f6b) >>> 0)
  };
}

/** How far before the slip road the practice of a stop may begin, m, and what counts as straight there: a radius, for so many metres. */
const RUN_UP = [100, 260] as const;
const STRAIGHTISH = 140;
const LOOK_UP = 30;
/** Metres before the slip road where the practice begins: past the last bend that leaves time to look up, and never in the middle of one. */
export function runUp(t: Track): number {
  const { off } = laneOf(t);
  for (let back = RUN_UP[0]; back <= RUN_UP[1]; back += DS) {
    const from = Math.round((off - back) / DS);
    if (Array.from({ length: LOOK_UP / DS + 1 }, (_, k) => Math.abs(t.lineK[wrap(from + k, t.n)])).every(k => k < 1 / STRAIGHTISH)) return back;
  }
  return RUN_UP[1];
}
/** A pit stop and nothing else: the car alone, called in on a worn set, on its way to the pits at speed. */
export function createDrill(track: Track, o: Omit<SessionOptions, 'mode' | 'laps' | 'toll'>): Session {
  const s = createSession(track, { ...o, mode: 'race', laps: 4, toll: 'tyres' });
  const c = s.cars[s.player];
  s.drill = true;
  s.phase = 'live';
  s.time = 60;
  const at = laneOf(track).off - runUp(track) + track.length;
  putOnTrack(track, c, at, sampleAt(track, track.line, at % track.length));
  Object.assign(c, { lap: 1, dist: track.length + at, lapStart: s.time, health: { ...c.health, tyres: 0.35 }, boxing: true });
  effectsOf(c.health, c.hurt);
  c.vx = c.profile[wrap(c.place.i + 3, track.n)] * 0.9;
  while (c.gear < GEARS.length && c.vx > GEARS[c.gear - 1] * 0.95) c.gear++;
  return s;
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
const launchOf = (c: Racer): Launch => (revsOf(c) <= LAUNCH[0] ? 'slow' : revsOf(c) < LAUNCH[1] ? 'perfect' : 'wild');
/** How well a rival gets away, as it stands this moment: launches are not all alike. */
const getaway = (c: Racer): number => 0.86 + 0.1 * Math.sin(c.mood * 5);
/**
 * The engine out of gear. Slow enough to be caught with a key, which knows only all and nothing: held down it runs on into the
 * red, and let go it hangs long enough for the next tap to come in time.
 */
function rev(c: Racer, throttle: number, dt: number): void {
  c.throttle = throttle;
  const asked = IDLE + (REDLINE - IDLE) * throttle;
  c.rpm += (asked - c.rpm) * Math.min(1, dt * (asked > c.rpm ? 3.4 : 1.8));
}

/** Kept from one step to the next, so that nothing of the size of the field is made anew a hundred and twenty times a second: who is where in an order, and seconds since the line. */
const ranks: number[] = [];
const since: number[] = [];

export function tickSession(s: Session, input: DriveInput, dt: number): RaceEvent[] {
  const events: RaceEvent[] = [];
  const me = s.cars[s.player];
  const came = me.place.s;
  if (s.phase === 'grid') {
    s.wait += dt;
    const lit = Math.min(5, Math.max(0, Math.floor((s.wait - 1.2) / LIGHT_STEP)));
    if (lit > s.lights) {
      s.lights = lit;
      events.push({ type: 'light', count: lit });
    }
    rev(me, input.throttle, dt);
    if (s.wait >= 1.2 + LIGHT_STEP * 5 + s.hold) {
      s.phase = 'live';
      // A start is won with the revs in the band, not by flooring it.
      const grade = launchOf(me);
      if (grade === 'perfect') me.boost = clamp(me.boost + 0.25, 0, 1);
      else me.botched = BOTCHED;
      me.start = grade;
      // Whoever is caught badly by it has made a mess of theirs, which is seen.
      for (const c of s.cars) if (c !== me) c.start = getaway(c) < 0.78 ? 'slow' : 'perfect';
      events.push({ type: 'go' }, { type: 'launch', grade });
    }
    return events;
  }
  s.time += dt;
  s.dried = dryingOf(s);
  if (s.pits) for (let k = 0; k < s.cars.length; k++) {
    if (s.wear) wear(s, k, dt);
    if (k !== s.player || s.demo) turnIn(s, k, events);
  }
  if (!s.demo) pitRoad(s, events, dt);
  for (let k = 0; k < s.cars.length; k++) if (k === s.player && s.retired) me.vx = me.vy = 0; // Left where it was put down: nobody takes it for a drive.
    else if (s.cars[k].pit?.phase === 'stop') serve(s, k, input, dt, events);
    else if (k === s.player && !me.finished && !s.demo) drivePlayer(s, input, dt, events);
    else if (s.cars[k].pit) drivePit(s, k, dt, events);
    else driveRival(s, k, dt);
  // Written last, so that a press is a foot that was not down a moment ago.
  me.foot = input.brake;
  s.pushing = input.boost;
  if (s.wear) for (const e of events) if (e.type === 'pit' && e.car === s.player) answer(s, e.phase);
  contest(s, events);
  contacts(s, dt, events);
  bump(s, dt, events);
  for (const e of events) if (e.type === 'hit' && !e.wall) knocked(s.limits, s.time);
  if (s.mode === 'race' && !s.demo) visiting(s, came, events);
  const before = me.position;
  // In the order the line was crossed: whoever follows the winner over it in this same step has seen the flag too.
  ranks.length = since.length = s.cars.length;
  for (let k = 0; k < ranks.length; k++) {
    const c = s.cars[k];
    since[k] = (((c.dist % s.track.length) + s.track.length) % s.track.length) / Math.max(1, c.vx);
    let at = k;
    for (; at > 0 && since[k] > since[ranks[at - 1]]; at--) ranks[at] = ranks[at - 1];
    ranks[at] = k;
  }
  for (let q = 0; q < ranks.length; q++) score(s, ranks[q], events);
  if (s.mode === 'race' && !s.demo && !me.finished) strand(s, me);
  rank(s);
  // Where they are placed, which with lapped cars about is not the order they came past the flag in.
  for (const e of events) {
    if (e.type === 'finish') e.position = s.cars[e.car].position;
    if (e.type === 'pit' && e.phase === 'go') s.cars[e.car].stops++;
  }
  if (s.mode === 'race' && s.time > 4 && me.position !== before && !me.finished) {
    const at = me.position < before ? me.position + 1 : me.position - 1;
    const other = s.cars.findIndex(c => c.position === at);
    if (other >= 0) events.push({ type: 'pass', car: other, gained: me.position < before });
  }
  if (me.finished && s.phase === 'live') s.phase = 'done';
  return events;
}

/** Seconds after the winner, or after the last real progress if that came later, that the player is waited for; and the metres that count as progress. Anybody who is driving at all makes them many times over. */
const [STALL, ROLLED] = [75, 50];
/** Whoever has put the car down and gone for a coffee would otherwise hold the results back for ever. They are placed on the laps they did. */
function strand(s: Session, me: Racer): void {
  if (me.dist > s.mark.dist + ROLLED) s.mark = { dist: me.dist, at: s.time };
  let won = Infinity;
  for (const c of s.cars) if (c.finished) won = Math.min(won, c.finished);
  if (s.time - Math.max(s.mark.at, won) <= STALL) return;
  me.finished = s.time;
  me.lap = Math.max(0, me.lap);
  s.retired = true;
}

/** Seconds between the two of them within which the named rival has the player's stop to think about, and within which anybody else has. */
const HUNT = 5;
const FOUGHT = 1.5;
/**
 * The player has come in from beside the named rival: more often than not, and the better the driver the more often, they come in next
 * time round. So does whoever else was the nearest, if they were in it together, so that a fight on the road goes on after the stops.
 */
function answer(s: Session, phase: 'in' | 'stop' | 'go'): void {
  if (phase === 'in') {
    const by = (k: number): number => Math.abs(timeGap(s, k, s.player));
    s.hunted = s.foe >= 0 && by(s.foe) < HUNT ? [s.foe] : [];
    const near = s.cars.map((_, k) => k).filter(k => k !== s.player && k !== s.foe && !s.cars[k].pit && !s.cars[k].finished && by(k) < FOUGHT).sort((a, b) => by(a) - by(b))[0];
    if (near !== undefined) s.hunted.push(near);
  }
  if (phase !== 'stop') return;
  for (const k of s.hunted) {
    const c = s.cars[k];
    const next = Math.floor(c.dist / s.track.length + 0.1) + 1;
    if (c.stops || c.pit || c.boxing || c.finished || next >= s.laps || s.wits() > 0.35 + 0.55 * c.entry.driver.skill) continue;
    c.plan = next;
    // Only of the one with a name is it told.
    c.answers = k === s.foe;
  }
  s.hunted = [];
}

/** Seconds of lead at the exit that are none to be sure of, and by which a new man has to be nearer than the one being raced. */
const CLOSE = 0.4;
/** Seconds for which the race to the exit goes on after it, when the first bend is further off than that; how near the other has to be to fight for it, s; and how many of them do. */
const FIGHT = 5;
const DARE = 0.6;
const DARES = 0.65;
const LATER = 1.09;
/** Metres past the end of the way out within which a bend comes too soon for anybody to dare who is not a whole car clear by then. */
const AT_ONCE = 70;
/** Metres between two cars at which neither of them has the other behind him. */
const ABREAST = 9;
/** Metres past the line to the first bend after the way out. */
const bends = new WeakMap<Track, number>();
function firstBend(t: Track): number {
  let at = bends.get(t);
  if (at === undefined) {
    const on = laneOf(t).on;
    at = Math.min(...t.corners.map(q => wrap(q.apex * DS - on, t.length))) + on;
    bends.set(t, at);
  }
  return at;
}
/** The two of them once they are both on the road: it is the first bend that settles it, and not the end of a painted line. */
function fought(s: Session, had: NonNullable<Session['duel']>): Session['duel'] {
  const me = s.cars[s.player];
  const o = s.cars[had.car];
  const gap = gapTo(me.place.s, o.place.s, s.track.length);
  if (me.pit || me.finished || o.pit || o.finished || Math.abs(gap) > 110) return null;
  // Two cars side by side at the bend have settled nothing yet: it is over when one of them has the road out of it.
  const more = Math.abs(gap) < ABREAST ? 1 : 0;
  if (s.time - me.joined > FIGHT + 2 * more || fromLine(s.track, me.place.s) > firstBend(s.track) + 90 * more) return null;
  const by = -gap / Math.max(20, gap > 0 ? me.vx : o.vx);
  const dares = had.dares ?? (Math.abs(by) < DARE ? s.wits() < DARES && (Math.abs(gap) > ABREAST || firstBend(s.track) - laneOf(s.track).on > AT_ONCE) : undefined);
  // Going for it takes something to go with.
  if (dares && !had.dares) o.boost = Math.max(o.boost, 0.9);
  return { car: had.car, by, first: gap < 0, road: true, dares, goes: had.goes };
}

/** Who the player is racing for the road at the end of the way out. One man at a time, until he is clear, and nobody is first by a hair. */
function contest(s: Session, events: RaceEvent[]): void {
  const me = s.cars[s.player];
  if (me.pit?.phase !== 'out' && !s.demo && s.duel && !s.duel.theirs) {
    s.duel = fought(s, s.duel);
    if (s.duel) return;
  }
  if (me.pit?.phase !== 'out' || s.demo) {
    // The other way round: the named rival comes out, and the player is on the road.
    const them = s.demo ? null : foeAtExit(s);
    s.duel = them && { car: s.foe, by: them.by, first: Math.abs(them.by) < 0.15 && s.duel?.theirs ? s.duel.first : them.by > 0, theirs: true };
    return;
  }
  const all = rivalsAtExit(s);
  const had = s.duel;
  let now = had && all.find(q => q.car === had.car && Math.abs(q.by) < 1);
  if (!now) for (const q of all) if (!now || Math.abs(q.by) < Math.abs(now.by)) now = q;
  if (!now) {
    s.duel = null;
    return;
  }
  const same = had?.car === now.car;
  s.duel = { ...now, first: same && Math.abs(now.by) < 0.15 ? had.first : now.by > 0 };
  // Said once of anybody, when the two of them are in sight of one another and it is not won.
  if (now.car !== s.warned && now.by < CLOSE && now.by > -1.2 && (me.pit.free !== undefined || fromLine(s.track, me.place.s) > laneOf(s.track).out - 30)) {
    s.warned = now.car;
    events.push({ type: 'merge', car: now.car });
  }
}

/** Metres into the lane by when a car that was braked for the line of it, and not long before, is still doing nearly the limit. */
const EARLY = 3;
const over = (was: number, u: number, at: number): boolean => was < at && u >= at && u - was < 60;
/** Times a visit to the pits and marks what it is made of. Nothing is said of one that comes to nothing: missed, reset, or cut off by the flag. */
function visiting(s: Session, came: number, events: RaceEvent[]): void {
  const c = s.cars[s.player];
  const p = c.pit;
  const L = laneOf(s.track);
  const was = fromLine(s.track, came);
  const u = fromLine(s.track, c.place.s);
  if (over(was, u, L.off)) s.offAt = s.time - (u - L.off) / Math.max(1, c.vx);
  const v = s.visit;
  if (!v) {
    if (p?.phase === 'in' && c.boxing && !c.finished && s.offAt >= 0) s.visit = { from: s.offAt, time: 0, wait: 0, plain: true, served: false, marks: { line: '', box: '', away: '', exit: '' }, cost: { line: 0, box: 0 }, way: 0, helped: false, parts: [0, 0, 0] };
    return;
  }
  if (c.finished || (!p && !v.served) || (p?.phase === 'out' && !p.total)) {
    s.visit = null;
    return;
  }
  v.helped ||= helped(s);
  const lined = over(was, u, L.in);
  if (lined && !v.served) v.way = s.time - v.from - v.wait;
  // Only where the line is the driver's own business.
  if (lined && minds(s)) v.cost.line = fineFor(c.vx - PIT_LIMIT);
  if (lined && minds(s)) v.marks.line = fineFor(c.vx - PIT_LIMIT) > WORTH ? 'bad' : c.vx > PIT_LIMIT - EARLY ? 'good' : 'fair';
  for (const e of events) {
    if (e.type === 'pit' && e.car === s.player && e.phase === 'stop') v.parts[0] = s.time - v.from - v.wait;
    else if (e.type === 'pit' && e.car === s.player && e.phase === 'go' && p) {
      Object.assign(v, { served: true, plain: p.jobs.length === 1, wait: v.wait + (p.wait?.time ?? 0) });
      v.parts[1] = s.time - v.from - v.parts[0] - v.wait;
      v.cost.box = gainFor(0) - (p.gain ?? 0) + p.late - (p.fine ?? 0);
      v.marks.box = p.gain ? 'good' : p.late > (p.fine ?? 0) + 0.05 ? 'bad' : 'fair';
      v.marks.away = e.grade ? (e.grade === 'perfect' ? 'good' : 'bad') : v.marks.away || 'fair';
      v.marks.exit = 'fair';
    } else if (e.type === 'getaway') v.marks.away = 'good';
    else if (e.type === 'away') v.marks.exit = e.well ? 'good' : 'bad';
  }
  if (!v.served || !over(was, u, L.on)) return;
  v.time = s.time - (u - L.on) / Math.max(1, c.vx) - v.from - v.wait;
  v.parts[2] = v.time - v.parts[0] - v.parts[1];
  s.visit = null;
  events.push({ type: 'visit', visit: v });
}

/** What is always left in the tyres of somebody who has never been to the pits, wherever they are driven to: slower to the flag, and never undrivable. */
const NURSED = 0.12;
/** A team has one crew. Whoever finds it busy goes round again, and makes way for the player even if there is no other chance. */
const busy = (s: Session, c: Racer, togo: number): boolean => s.cars.some((o, j) => o !== c && o.entry.team === c.entry.team && (o.boxing || (o.pit && o.pit.phase !== 'out')) && (togo > 1 || j === s.player));
/** Rubber goes with distance and with sliding; and a rival decides whether to come in. */
function wear(s: Session, k: number, dt: number): void {
  const c = s.cars[k];
  const t = s.track;
  if (c.finished || c.pit) return;
  // Sliding costs rubber, but not so much that a beginner's set gives up before the stint is over.
  const life = lifeOf(s.laps) * (c.health.soft ? SOFT.life : 1);
  c.health.tyres = Math.max(s.nursed && c.entry.player ? NURSED : 0, c.health.tyres - (((c.vy ? Math.hypot(c.vx, c.vy) : Math.abs(c.vx)) * dt) / (life * t.length)) * (1 + c.slide * 0.4 + (c.scrub + c.spin + c.lock) * 0.22));
  effectsOf(c.health, c.hurt);
  const u = fromLine(t, c.place.s);
  if (k !== s.player && !c.boxing && u < laneOf(t).off - 160 && u > laneOf(t).off - 700 && c.lap >= 0) {
    const togo = s.laps - c.lap - 1;
    c.boxing = togo > 0 && (wantsPit(c.health) || (c.plan > 0 && c.lap + 1 >= c.plan && !busy(s, c, togo) && stopPays(c.health.tyres, togo, s.laps)));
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
    c.pit = { ...calledIn(), soft: c.softs && softLasts(s, c) };
    events.push({ type: 'pit', car: k, phase: 'in' });
  }
}

/** Notices the player steering off the circuit into the pits, and back on to it. Nobody turns the wheel for them. */
function pitRoad(s: Session, events: RaceEvent[], dt: number): void {
  const t = s.track;
  const c = s.cars[s.player];
  const u = fromLine(t, c.place.s);
  const side = sideOf(t, u, c.place.d * pitSide(t));
  if (!c.pit) {
    if (c.finished) return;
    // Nobody who has not called is taken for coming in until the whole car is over where the two roads have parted: at Spa and
    // Magny-Cours the slip road is where you end up after running wide, and that is not worth a stop.
    const inner = lanePath(t, u) - LANE_HALF;
    if (side === 'pits' && (c.boxing || (inner > t.half + 1 && c.place.d * pitSide(t) > inner + CAR_HALF))) {
      c.pit = { ...calledIn(), soft: c.softs };
      // Coming in is asking for the crew; calling again sends them back.
      c.boxing = s.pits;
      events.push({ type: 'pit', car: s.player, phase: 'in' });
    } else if (c.boxing && s.late !== c.lap && side === 'road' && u < 0 && (u > goresOf(t).in.nose + (c.vx < 8 ? AT_NOSE : 0) || passes(s, c, u, dt))) {
      // Told as soon as it is so, and not only at the end of the wall: nothing is braked for any more, in the wet least of all.
      s.late = c.lap;
      c.boxing = more(s);
      events.push({ type: 'missedPit', again: c.boxing });
    }
  } else if (c.pit.phase !== 'stop' && side === 'road') {
    // Back over the paint on the way in is no change of mind: the crew waits, or it is told that the way in was missed.
    if (c.pit.phase === 'out' || u > 0) c.boxing = Boolean(c.pit.again);
    if (c.pit.phase === 'out') c.joined = s.time;
    c.pit = null;
    s.warned = -1;
  }
}

/** Seconds before the brake is due that the card lights up: as long as it takes to see it, and to have a foot there; and for the line, which comes with less warning and at speed. */
export const CUE = 0.3;
const CUE_LINE = 0.45;
/** Seconds after which it is no longer of any use to anybody who has the brakes seen to for them. */
const STALE = 0.45;
/** Whether the limiter is what holds the player's car now: down the lane, and before it for whoever has braked for the line. */
export const limited = (s: Session): boolean => {
  const c = s.cars[s.player];
  const u = fromLine(s.track, c.place.s);
  return Boolean(c.pit) && u < laneOf(s.track).out && (u > laneOf(s.track).in || Boolean(c.pit!.capped)) && c.pit!.phase !== 'stop';
};
/** What the player is to brake for next: the line of the limit, or the marks at the box. */
export const brakeFor = (s: Session): (Approach & { line: boolean }) | null => {
  const line = lineUp(s);
  const way = line ?? approach(s);
  return way && { ...way, line: Boolean(line) };
};
/** Whether now is the time to call for the brake: from a moment before it is due until there is a foot on it. The car's own braking is not a foot. */
export function calls(s: Session, way: Approach | null): boolean {
  const c = s.cars[s.player];
  return Boolean(way) && way!.by < 0 && way!.due <= (way!.cue ?? CUE) && c.foot < 0.1 && (c.pit!.eased ?? 9) > 0.5 && c.vx > 3 && c.pit!.tapped === undefined && !takenOn(c.pit) && !(helped(s) && way!.due < -STALE);
}

/** Whether there is another time round to come in on. */
const more = (s: Session): boolean => {
  const c = s.cars[s.player];
  return c.lap + (fromLine(s.track, c.place.s) < 0 ? 2 : 1) < s.laps;
};
/** The flag is out before the car could be at its box: whoever comes in then drives through. */
export const flagged = (s: Session, c = s.cars[s.player]): boolean => s.mode === 'race' && fromLine(s.track, c.place.s) < 0 && boxAt(TEAMS[c.entry.team].rank) > 0 && (c.lap >= s.laps - 1 || s.cars.some(o => o.finished));
/** The player is on the last lap, where new tyres are no use to anybody. A car that is falling apart may want its crew all the same. */
export const pointless = (s: Session): boolean => {
  const c = s.cars[s.player];
  return s.mode === 'race' && c.lap >= s.laps - 1 && !c.boxing && !c.pit && !(s.wear && Object.values(c.health.parts).some(v => v < 0.4));
};
/** Called in and still able to make it. */
const headed = (s: Session): boolean => s.cars[s.player].boxing && s.late !== s.cars[s.player].lap;

/** The player has called and it is too late for this lap, so it is for the next. */
export const nextLap = (s: Session): boolean => s.cars[s.player].boxing && !s.cars[s.player].pit && s.late === s.cars[s.player].lap && fromLine(s.track, s.cars[s.player].place.s) < 0;

/** m/s over the limit that a car is let run up to the line of it. */
const OVER = 6;
/** Seconds the crew are kept for whoever is that much too fast at it, m/s: rather more than there is to be won that way, and no more for a hair than a hair is worth. */
export const fineFor = (over: number): number => clamp((over - 1.5) * 0.08, 0, 0.9);
/** From here it is worth a word. */
const WORTH = 0.1;
/** Seconds the foot may be later than takes the car down to the limit right at the line: the last of it is within what nobody minds. */
const LATEST = 0.08;
/** Seconds to either side of the end of the limit in which the boost gives a shove for nothing. */
export const AWAY = 0.2;
/** Seconds before that line from which a press is taken for a try at it, and seconds the boost is slow to come for whoever was too soon. */
const TRY = 1.2;
/** What a boost at the line itself is worth beside an ordinary one. */
const SHOVE = 2.2;
/** As much of the wheel as leaves the tyres something to put it down with. */
const STRAIGHT = 0.3;
/** Nor is any of it spent on the way up to a corner, where it would only be braked off again. */
const clear = (c: Racer, t: Track): boolean => [1, 2, 3].every(k => c.profile[wrap(c.place.i + Math.round((c.vx * k * 0.8) / DS), t.n)] > c.vx - 1);
const BALKED = 0.4;
/** Seconds to either side of the board going up in which a thumb's tap is a good getaway. */
export const TAP = 0.22;
/** From how far before its box a car is kept to the line of it, and how far past it is clear of its own crew. */
const DRAWN = SWING[0] + 9;
const CLEAR = SWING[1] + 0.5;
/** m/s it turns in for its box at, or as fast as those brakes can still stop it from there, and in time for that. */
const TURN_IN = 16;
const boxPace = (togo: number, brakes = 12): number => Math.sqrt(Math.min(TURN_IN ** 2, 2 * brakes * (SWING[0] - 4)) + 2 * brakes * Math.max(0, togo - SWING[0]));
/** Metres from one car's middle to the next that somebody waiting behind another keeps. */
const BEHIND = 7.4;
/** Metres to go to a car's own marks, less than nought past them. */
const toMarks = (s: Session, c: Racer): number => boxAt(TEAMS[c.entry.team].rank) - fromLine(s.track, c.place.s);
const specOf = (s: Session, c: Racer): CarSpec => (s.wear ? hurtSpec(c.spec, c.hurt) : c.spec);
/** How much of the brakes a foot gets at that speed: at a walking pace the pedal is a gentler one. */
const gentle = (v: number): number => clamp(0.5 + v / 24, 0.5, 1);
/** What `stepBody` takes off besides, with no foot on the throttle. */
const ROLLING = 1.6;

/** Seconds of speed it costs that a pedal is not down at once, which goes with the square of the way it has to go. */
const PEDAL = 0.036;
/** Whether the car brakes for the marks by itself, and the player only says when. */
export const helped = (s: Session): boolean => s.autoBrake || s.thumbs;

/** Metres a car rolls on if the brake goes down now and stays down. */
function rollsOn(s: Session, c: Racer, from = c.vx, to = 0, fine = gentle): number {
  const spec = specOf(s, c);
  const dv = (from - to) / 10;
  if (dv <= 0) return 0;
  // The pedal takes a moment to get there.
  let far = from * (1 - c.stop) ** 2 * PEDAL;
  const hill = 9.81 * sampleAt(s.track, s.track.grade, c.place.s);
  for (let v = from - dv / 2; v > to && dv > 0.001; v -= dv) far += (v * dv) / (brakeForce(spec, v) * fine(v) + ROLLING + hill);
  return far;
}

/** A team mate who has not left the box yet, or is on the way to it in front of the player, or -1. */
const inBox = (s: Session, c: Racer): number => s.cars.findIndex(o => {
  if (o === c || !o.pit || o.entry.team !== c.entry.team || gapTo(c.place.s, o.place.s, s.track.length) <= 0) return false;
  return toMarks(s, o) > (o.pit.phase === 'out' ? -8 : -MARKS.long - 0.5);
});

/** Whether the line of the limit is the driver's own business: nothing helps with it, the way there is long and straight enough to be too fast, and the road is dry enough for the moment of braking to be worth anything. */
const minds = (s: Session): boolean => s.cars[s.player].boxing && !helped(s) && !s.track.def.wet && laneOf(s.track).in - laneOf(s.track).lane >= 60;

export interface Approach {
  togo: number;
  rest: number;
  by: number;
  /** Seconds until the brake has to go down, and stay down, to stop right on the marks; less than nought once it is too late for that. */
  due: number;
  /** Seconds before that the card lights up, where it is not `CUE`. */
  cue?: number;
}
/** Further off than this nobody is counting, s. */
const FAR = 2.5;

/**
 * Seconds until a car that keeps its foot in has to brake for something `togo` metres on; `need` is how far it takes to, from a
 * speed. The car sees to some of its speed by itself (`most`), so it is the last moment there is still room that counts.
 */
function dueIn(c: Racer, togo: number, need: (v: number) => number, most: (togo: number) => number): number {
  const step = 0.05;
  let [v, left] = [c.vx, togo];
  let room = left - need(v);
  let due = room / Math.max(3, v);
  for (let t = 0; t < FAR && v > 1; t += step) {
    v = Math.min(v, most(left));
    left -= v * step;
    const next = left - need(v);
    if (room > 0) due = next > 0 ? t + step : t + (step * room) / (room - next);
    room = next;
  }
  return room > 0 ? FAR : due;
}

/**
 * The player on the way to their marks, or null when they are not: how far it is, and where the car would come to rest if the
 * brake went down now and stayed down, as metres past them. That is what the gauge shows, and what makes a stop something to be good at.
 * With a team mate still in there (`by`, or -1) it is as far as just behind them.
 */
export function approach(s: Session): Approach | null {
  const c = s.cars[s.player];
  if (c.pit?.phase !== 'in' || !c.boxing || c.finished || s.demo) return null;
  const marks = toMarks(s, c);
  if (marks > 75 || marks < -MARKS.long - 0.5 || flagged(s, c)) return null;
  // One thing at a time: first the line where the limit begins.
  if (minds(s) && fromLine(s.track, c.place.s) < laneOf(s.track).in) return null;
  const by = inBox(s, c);
  const togo = by < 0 ? marks : Math.min(marks, gapTo(c.place.s, s.cars[by].place.s, s.track.length) - BEHIND);
  const help = helped(s);
  const brakes = turnsWith(s, c);
  const need = help ? (v: number): number => (v * v) / (2 * helpWith(s, c)) + HELPED.short : (v: number): number => rollsOn(s, c, v);
  const due = c.pit.since !== undefined ? -c.pit.since : dueIn(c, togo, need, m => boxPace(m, brakes));
  return { togo, rest: c.pit.tapped ?? need(c.vx) - togo, by, due };
}

/** m/s over the limit at which a car that is being braked is as good as down to it, and the limiter sees to the rest. */
const DOWN = 1.8;
/**
 * The player on the way to the line where the limit begins, or null: metres to it, how far past it they would be down to the
 * limit, and when that wants the brake. Only where the slip road leaves time to think about it.
 */
export function lineUp(s: Session): Approach | null {
  const c = s.cars[s.player];
  if (!c.pit || c.pit.phase !== 'in' || c.finished || s.demo || c.pit.capped || !minds(s)) return null;
  const L = laneOf(s.track);
  const togo = L.in - fromLine(s.track, c.place.s);
  if (togo < 0 || togo > 150 || togo > L.in - L.lane + 25 || c.vx < PIT_LIMIT + DOWN) return null;
  const need = (v: number): number => rollsOn(s, c, v, PIT_LIMIT, () => 1) - v * LATEST;
  return { togo, rest: need(c.vx) - togo, by: -1, due: dueIn(c, togo, need, () => 90), cue: CUE_LINE };
}

/** Seconds until hands that have only just pressed do anything else, and how long they take over a swerve: so many seconds, and so many times what the tyres need. In the wet there is less to be had by hurrying. */
const DECIDE = [0.15, 0.4] as const;
const SWERVE = [[0.2, 1.55], [0, 2.1]] as const;
/** Whether a call made now can still be kept: there is road enough to get over to the slip road before the pit wall begins, at the speed its bends will have by then. */
export function reachable(s: Session): boolean {
  const c = s.cars[s.player];
  const t = s.track;
  const { tip, nose } = goresOf(t).in;
  const from = fromLine(t, c.place.s);
  // A car that is limping round has all the time it needs, whatever is left of its grip.
  if (c.vx < 26) return from < tip - 0.6 * c.vx;
  const over = Math.max(0, lanePath(t, nose - 3) - BY - c.place.d * pitSide(t));
  const spec = specOf(s, c);
  const wet = t.def.wet ? 1 : 0;
  let [v, time, use] = [c.vx, 0, 0];
  for (let u = from; u < nose - 3; u++) {
    if (time > DECIDE[wet]) {
      v = Math.max(Math.min(v, u < laneOf(t).off ? 90 : lanePace(t, u)), Math.sqrt(Math.max(0, v * v - 1.6 * brakeForce(spec, v))));
      // In a bend that turns towards the pits the tyres have only so much left to turn in with.
      const bend = wet ? 0 : (sampleAt(t, t.lineK, wrap(u, t.length)) * pitSide(t) * v * v) / lateralGrip(spec, v);
      use += Math.sqrt(clamp(1 - bend, 0, 1)) / Math.max(5, v);
    }
    time += 1 / Math.max(5, v);
  }
  return use > SWERVE[wet][0] + SWERVE[wet][1] * Math.sqrt(over / lateralGrip(spec, c.vx));
}

/** Seconds short of what it takes to get over to the slip road at which a call has come to nothing, for whoever brakes for themselves and for whoever does not; and for how long it has to look so, s. */
const SHORT = { own: 1.4, helped: 0.8, sure: 0.05 };
/** Sideways speed towards the pits that is somebody on their way over, and away from them that is somebody who has lost the car and means nothing by it, m/s. */
const [COMING, SLID] = [1, 5];
/** Somebody who has called is driving on past the way in, by where the car is and how it is moving, whatever their hands are doing. Whoever is still on their way over is never told so. */
function passes(s: Session, c: Racer, u: number, dt: number): boolean {
  const t = s.track;
  const { nose } = goresOf(t).in;
  // In the dry a late swerve comes off more often than any sum says, and little is braked for.
  if (!t.def.wet || u < laneOf(t).off || u > nose - 4 || c.vx < 8) s.past = 0;
  else {
    let [v, time] = [c.vx, 0];
    const brakes = 1.44 * brakeForce(specOf(s, c), v);
    for (let q = u; q < nose - 3; q++) {
      v = Math.max(Math.min(v, q < laneOf(t).off ? 90 : lanePace(t, q)), Math.sqrt(Math.max(0, v * v - brakes)));
      time += 1 / Math.max(5, v);
    }
    const over = lanePath(t, nose - 3) - BY - c.place.d * pitSide(t);
    const lat = across(s, s.player) * pitSide(t);
    const hard = 0.58 * lateralGrip(specOf(s, c), c.vx);
    const need = over <= 0 || lat > COMING || lat < -SLID ? 0 : (Math.sqrt(lat * lat + 2 * hard * over) - lat) / hard;
    s.past = need - time > (helped(s) ? SHORT.helped : SHORT.own) ? s.past + dt : 0;
  }
  return s.past > SHORT.sure;
}

/** Whether there are two kinds of tyre to choose from: where they wear, on a dry road, and not for the practice of a stop. */
export const offersSoft = (s: Session): boolean => s.wear && !s.track.def.wet && !s.drill;
/** The lap at whose end a car that is called in now, or in the pits already, makes its stop. */
const stopLap = (s: Session, c: Racer): number => c.lap + (c.pit && fromLine(s.track, c.place.s) >= 0 ? 0 : 1) + (c === s.cars[s.player] && nextLap(s) ? 1 : 0);
/** Whether the softer set is the better one for that stop. The player can have it at any time, but is only offered it then. */
export const softLasts = (s: Session, c = s.cars[s.player]): boolean => offersSoft(s) && softPays(s.laps, stopLap(s, c));
/** How many laps the softer set is worth having for, and how many there would be to go on it. */
export function softFor(s: Session): { good: number; togo: number } {
  let good = 1;
  while (good < s.laps && softPays(s.laps, s.laps - good - 1)) good++;
  return { good, togo: s.laps - stopLap(s, s.cars[s.player]) };
}
/** Calls the player in, or changes their mind. Once the car has turned in for its box there is no going back. */
export function callPit(s: Session): boolean {
  const c = s.cars[s.player];
  if (s.pits && !(c.pit && (c.pit.phase !== 'in' || c.pit.drawn || toMarks(s, c) < SWING[0])) && !c.finished) {
    c.boxing = !c.boxing;
    c.softs = false;
    if (c.pit) c.pit.soft = false;
  }
  const u = fromLine(s.track, c.place.s);
  // From here there is no getting over to the slip road any more, and nobody says that there is.
  if (c.boxing && !c.pit && u < 0 && u > laneOf(s.track).off - 120 && !reachable(s)) {
    s.late = c.lap;
    c.boxing = more(s);
  }
  return c.boxing;
}

/** Whether a call to the pits still stands, for this lap or the next: until the crew let the car go, and not past a press that took it back. */
export function callStands(s: Session): boolean {
  const { boxing, pit } = s.cars[s.player];
  return pit ? pit.phase === 'stop' || (pit.phase === 'in' && (boxing || Boolean(pit.again))) : boxing;
}

/** The pit button: once for the set there always is, once more for the softer one, and a third time never mind; on the slip road too, for as long as the car has not turned in for its box. */
export function pressPit(s: Session): boolean {
  const c = s.cars[s.player];
  if (!c.boxing || c.softs || !offersSoft(s) || (c.pit && (c.pit.phase !== 'in' || c.pit.drawn))) return callPit(s);
  if (c.pit) c.pit.soft = true;
  return (c.softs = true);
}

/** How fast a car in the lane may go for whoever is in front of it, so as to be down to their speed by the time it is behind them. */
function queue(s: Session, c: Racer): number {
  let target = Infinity;
  for (const o of s.cars) {
    if (o === c || !o.pit) continue;
    if (o === s.cars[s.player] && !s.demo) target = Math.min(target, gives(s, c, o));
    if ((o.pit.phase === 'stop' && o.entry.team !== c.entry.team)) continue;
    const gap = gapTo(c.place.s, o.place.s, s.track.length);
    if (gap <= 0 || gap > 48) continue;
    // Somebody pulling out of their box will be in the way before long.
    if (Math.abs(o.place.d - c.place.d) < 1.95 || (o.pit.phase === 'out' && o.vx > 1 && gap > CAR_LENGTH)) target = Math.min(target, Math.sqrt(o.vx * o.vx + 22 * Math.max(0, gap - BEHIND)) * clamp((gap - CAR_LENGTH - 1.6) / 1.4, 0, 1));
  }
  return target;
}

/** Seconds before the player goes that the lane begins to make room, and for how long it still does when they are slow to. */
const MAKE_WAY = 1.6;
const SLOW_OFF = 0.7;
/** Metres in which a car in the lane can still get in behind one that is pulling out in front of it, and does. */
const tooNear = (v: number): number => 5 + 0.6 * v;
/**
 * Nobody makes the player wait. Whoever cannot be by before the crew are done lifts, and has a place behind them by then: how
 * fast such a car may go. Whoever can be by is, and the board goes up on their tail.
 */
function gives(s: Session, c: Racer, o: Racer): number {
  const p = o.pit!;
  const left = p.phase === 'stop' ? p.left : p.phase === 'out' && o.vx <= 1 && (p.gone ?? 9) < SLOW_OFF ? 0 : Infinity;
  if (left > MAKE_WAY) return Infinity;
  const gap = gapTo(c.place.s, o.place.s, s.track.length);
  if (gap < 0 || gap > 60 || gap < tooNear(c.vx) || (gap + 3) / Math.max(1, c.vx) < left) return Infinity;
  // One that stops before it gets there is in nobody's way.
  if (c.pit!.phase === 'in' && boxAt(TEAMS[c.entry.team].rank) <= boxAt(TEAMS[o.entry.team].rank)) return Infinity;
  return Math.sqrt(22 * Math.max(0, gap - BEHIND - 5)) + 1;
}

/** Whoever would be beside the box by the time the car in it was out in the lane, or -1. */
function coming(s: Session, k: number): number {
  const c = s.cars[k];
  return s.cars.findIndex((o, j) => {
    if (j === k || !o.pit || o.pit.phase === 'stop' || o.vx < 2 || c.pit!.wait?.past.includes(j)) return false;
    const gap = gapTo(o.place.s, c.place.s, s.track.length);
    if (gap < -3 || gap > (k === s.player && !s.demo ? tooNear(o.vx) : 10 + 1.35 * o.vx)) return false;
    // Not one that stops before it gets here.
    return o.pit.phase === 'out' || (j === s.player && !o.boxing) || boxAt(TEAMS[o.entry.team].rank) > boxAt(TEAMS[c.entry.team].rank);
  });
}

/** By hand, along its own length. */
function push(t: Track, c: Racer, by: number): void {
  const was = c.place.s;
  c.place.s = wrap(was + by, t.length);
  c.place.i = wrap(Math.floor(c.place.s / DS), t.n);
  c.x += Math.cos(c.a) * by;
  c.z += Math.sin(c.a) * by;
  c.y = groundY(t, c.place.s, c.place.d);
  progress(t, c, was);
}

/** Standing at the box: the crew at work, the engine in neutral, and the board. */
function serve(s: Session, k: number, input: DriveInput, dt: number, events: RaceEvent[]): void {
  const c = s.cars[k];
  const p = c.pit!;
  const own = k === s.player && !c.finished && !s.demo;
  p.clock = (p.clock ?? 0) + dt;
  c.vx = c.vy = c.r = c.drift = 0;
  c.tow = c.slide = c.scrub = c.lock = c.spin = c.gas = c.wheel = c.shift = 0;
  c.gear = c.brake = c.stop = 1;
  c.boosting = false;
  const to = shoved(p.off, p.late, p.fine ?? 0, p.clock);
  if (to !== (p.pushed ?? 0)) push(s.track, c, to - (p.pushed ?? 0));
  p.pushed = to;
  c.ax *= 1 - Math.min(1, dt * 8);
  c.steer *= 1 - Math.min(1, dt * 6);
  if (own) rev(c, input.throttle, dt);
  else rev(c, p.left < 1.1 ? 0.66 : 0.09, dt);
  if (p.left <= BOARD) {
    const w = (p.wait ??= { by: -1, time: 0, past: [] });
    // Patience runs out with whoever is far enough off to brake, and never with a car that is already on top of the box.
    const next = coming(s, k);
    const near = next >= 0 && gapTo(s.cars[next].place.s, c.place.s, s.track.length) < 2 + s.cars[next].vx ** 2 / 22;
    const who = w.time < (own ? WAITS : WAIT) || near ? next : -1;
    if (who !== w.by) {
      if (w.by >= 0) w.past.push(w.by);
      w.by = who;
      if (who >= 0) events.push({ type: 'held', car: k, other: who });
    }
    p.held = who >= 0;
    if (p.held) {
      w.time += dt;
      return;
    }
  }
  // What has been gained is spread over all of it: everybody is that much brisker, and nobody jumps.
  // The first tap is the one that counts, so hammering at it does not help.
  if (own && s.thumbs && input.boost && !s.pushing && p.left < 1) p.leave ??= -p.left;
  p.left -= dt * (1 + (p.gain ?? 0) / (p.total - (p.gain ?? 0)));
  if (p.left > 0) return;
  if (p.jobs.length === 1 && (!c.quickest || crewTime(p) < c.quickest)) c.quickest = crewTime(p);
  mend(c.health, Boolean(p.soft) && s.wear && !s.track.def.wet);
  if (k === s.player) c.softs = false;
  c.soil.fill(0);
  effectsOf(c.health, c.hurt);
  p.phase = 'out';
  if (!own) return void events.push({ type: 'pit', car: k, phase: 'go' });
  // A full bar of boost goes in with the fuel, so that a stop is never only a loss.
  c.boost = 1;
  c.boxing = false;
  c.start = s.thumbs ? 'perfect' : launchOf(c);
  c.botched = s.thumbs ? 0 : BOTCHED;
  p.gone = 0;
  events.push(s.thumbs ? { type: 'pit', car: k, phase: 'go' } : { type: 'pit', car: k, phase: 'go', grade: c.start });
  if (s.thumbs && p.leave !== undefined) leaves(c, p, events);
}

/** A thumb with no revs to hold taps with the board instead: near enough to it the car leaves with a shove, and otherwise it just leaves. */
function leaves(c: Racer, p: PitStop, events: RaceEvent[]): void {
  if (Math.abs(p.leave!) > TAP) return;
  [c.start, c.botched] = ['perfect', BOTCHED];
  events.push({ type: 'getaway', off: p.leave! });
}

/** The car is at rest and near enough: the crew go to it where it is. */
function pullUp(s: Session, k: number, off: number, events: RaceEvent[]): void {
  const c = s.cars[k];
  const p = c.pit!;
  p.phase = 'stop';
  p.drawn = true;
  p.off = off;
  p.late = lateFor(off) + (p.fine ?? 0);
  p.jobs = jobs(c.health);
  p.given ||= k === s.player && !s.demo && (c.finished > 0 || takenOn(p) || (helped(s) && p.tapped === undefined));
  p.gain = p.given ? 0 : gainFor(off);
  p.clock = 0;
  p.total = p.left = p.late + stopTime(p.jobs);
  c.vx = 0;
  events.push({ type: 'pit', car: k, phase: 'stop' });
}

/** m/s² a car in the lane changes its way across it with. */
const ACROSS = 24;
/** Along by its own speed and across by the path it is on, nose first: `path` is how far from the middle of the road that is, `u` metres from the line. */
function along(t: Track, c: Racer, path: (u: number) => number, dt: number): void {
  const was = c.place.s;
  const at = wrap(was + (c.vx * dt) / Math.max(0.4, 1 - c.place.d * sampleAt(t, t.k, was)), t.length);
  const u = fromLine(t, at);
  const off = path(u) - c.place.d;
  const slope = (path(u + 0.75) - path(u - 0.75)) / 1.5;
  // As fast back to the path as can still be stopped at it.
  const back = Math.sign(off) * Math.min(6 * Math.abs(off), Math.sqrt(ACROSS * 1.3 * Math.abs(off)), 9);
  c.drift += clamp(clamp(slope * c.vx + back, -0.5 * c.vx, 0.5 * c.vx) - c.drift, -ACROSS * dt, ACROSS * dt);
  const d = c.place.d + c.drift * dt;
  const i = wrap(Math.floor(at / DS), t.n);
  c.place.s = at;
  c.place.i = i;
  c.place.d = d;
  const tx = sampleAt(t, t.tx, at);
  const tz = sampleAt(t, t.tz, at);
  c.x = sampleAt(t, t.x, at) - tz * d;
  c.z = sampleAt(t, t.z, at) + tx * d;
  c.y = groundY(t, at, d);
  // The nose goes where the car does, and the front wheels are what turns it.
  const lean = Math.atan2(c.drift, Math.max(3, c.vx));
  const face = Math.atan2(tz, tx) + lean;
  const turn = Math.atan2(Math.sin(face - c.a), Math.cos(face - c.a)) * Math.min(1, dt * 14);
  c.a += turn;
  c.slant = lean;
  const wheel = clamp((3 * turn) / Math.max(1e-6, dt) / Math.max(4, c.vx), -0.42, 0.42);
  c.wheel += (wheel - c.wheel) * Math.min(1, dt * 12);
  c.steer += (clamp(wheel * 3, -1, 1) - c.steer) * Math.min(1, dt * 12);
  c.vy = c.r = 0;
  c.surface = 'road';
  progress(t, c, was);
}

/** How far from its marks somebody else's car stops: as often near them as not, now and then well off, and never quite as near as can be. */
function eye(s: Session, k: number): number {
  const [far, luck] = [s.aim(), s.aim()];
  return k === s.player ? 0 : (0.15 + 0.6 * far * Math.abs(2 * luck - 1)) * (luck < 0.5 ? -1 : 1);
}

/** The gears and the revs of a car nobody drives by hand: changed one at a time and heard to be, as the player's are. Its speed does not wait for them. */
function turnsOver(c: Racer, dt: number): void {
  c.shift = Math.max(0, c.shift - dt);
  const go = c.shift ? 0 : c.gear < GEARS.length && c.vx > GEARS[c.gear - 1] * 0.975 ? 1 : c.gear > 1 && c.vx < GEARS[c.gear - 2] * 0.8 ? -1 : 0;
  if (go) {
    c.gear += go;
    c.shift = SHIFT_TIME;
  }
  const goal = IDLE + (REDLINE - IDLE) * clamp(c.vx / GEARS[c.gear - 1], 0, 1);
  c.rpm += (goal - c.rpm) * Math.min(1, dt * REVS);
}

/** Down the lane, to the crew and out again, with nobody at the wheel: a rival, or the player once the flag has fallen. */
function drivePit(s: Session, k: number, dt: number, events: RaceEvent[]): void {
  const t = s.track;
  const c = s.cars[k];
  const p = c.pit!;
  const u = fromLine(t, c.place.s);
  const box = boxAt(TEAMS[c.entry.team].rank);
  const L = laneOf(t);
  c.boosting = false;
  c.tow = c.slide = c.scrub = c.lock = c.spin = c.gas = c.stop = 0;
  // A good eye for the marks, but not a perfect one.
  if (p.phase === 'in' && !p.drawn) {
    p.drawn = true;
    p.off = eye(s, k);
  }
  // As fast as the lane allows, slowing for whichever comes first: its bends, the crew, or a car ahead.
  let target = u < L.off ? Math.sqrt(lanePace(t, L.off + 1) ** 2 + 2 * 19 * (L.off - u)) : lanePace(t, u);
  const togo = box + p.off - u;
  if (p.phase === 'in') target = Math.min(target, boxPace(togo), Math.sqrt(2 * 13 * Math.max(0, togo)) + 0.4);
  target = Math.min(target, queue(s, c), joining(s, c));
  const step = clamp((target - c.vx) / dt, -32, driveForce(c.spec, c.vx) * 0.8);
  c.vx = Math.max(0, c.vx + step * dt);
  c.ax += (step - c.ax) * Math.min(1, dt * 10);
  c.ay *= 1 - Math.min(1, dt * 8);
  c.throttle = step > 0.5 ? 0.8 : 0.1;
  c.brake = step < -2 ? 0.7 : 0;
  // On its way out without having been served, it keeps to the lane past its own box.
  along(t, c, v => laneOffset(t, v, p.phase === 'out' && !p.total ? Infinity : box), dt);
  turnsOver(c, dt);
  const v = fromLine(t, c.place.s);
  if (p.phase === 'in' && box + p.off - v < 0.03) pullUp(s, k, v - box, events);
  else if (p.phase === 'out' && v > L.on) {
    c.pit = null;
    c.joined = s.time;
    if (k !== s.player) c.offset = c.place.d - sampleAt(t, t.line, c.place.s);
  }
}

/** Coming back on to the road, nobody is pushed off it: how fast a car may go for whoever is there already. */
function joining(s: Session, c: Racer): number {
  const L = laneOf(s.track);
  if (c.pit!.phase !== 'out' || fromLine(s.track, c.place.s) < L.out + (L.on - L.out) * 0.35) return Infinity;
  let target = Infinity;
  for (const o of s.cars) {
    if (o.pit) continue;
    const gap = gapTo(c.place.s, o.place.s, s.track.length);
    if (gap > -CAR_LENGTH && gap < 16 && Math.abs(o.place.d - c.place.d) < 3.2) target = Math.min(target, Math.max(12, o.vx + clamp((gap - 6) * 0.8, -9, 6)));
  }
  return target;
}

/** m/s² a car on the road loses its speed with, however close it has got to one that is turning off or coming on. */
const HARDEST = 45;
/** Cars that touch in the lane, where there is a wall on one side and people on the other: the one behind stops, and nobody is pushed aside. */
function bump(s: Session, dt: number, events: RaceEvent[]): void {
  const t = s.track;
  for (let a = 0; a < s.cars.length; a++) {
    for (let b = a + 1; b < s.cars.length; b++) {
      const p = s.cars[a];
      const q = s.cars[b];
      // Two on the road settle it in `contacts`; one in the pits and one not have to be kept apart here, at the way in and the way out.
      if (!p.pit && !q.pit) continue;
      const ds = gapTo(p.place.s, q.place.s, t.length);
      if (Math.abs(ds) >= CAR_LENGTH || Math.abs(q.place.d - p.place.d) >= CAR_WIDTH) continue;
      const [back, front] = ds >= 0 ? [p, q] : [q, p];
      if (back.pit?.phase === 'stop') continue;
      const closing = back.vx - front.vx;
      if (closing > 0) {
        // Out on the road that is a push in the back and not a wall, as long as whoever is behind means to brake.
        back.vx = Math.max(0, front.vx - 0.5, back.pit || back === s.cars[s.player] ? 0 : back.vx - HARDEST * dt);
        if (closing > 1 && (a === s.player || b === s.player)) events.push({ type: 'hit', force: clamp(closing / 14, 0.08, 0.6), wall: false, other: a === s.player ? b : a });
      }
      const was = back.place.s;
      back.place.s = wrap(was - Math.min(CAR_LENGTH - Math.abs(ds), (p.pit && q.pit ? 9 : 30) * dt), t.length);
      place(t, back);
      progress(t, back, was);
    }
  }
}

/** Puts a car where its `s` and `d` say it is. */
function place(t: Track, c: Racer): void {
  const { s, d } = c.place;
  c.place.i = wrap(Math.floor(s / DS), t.n);
  c.x = sampleAt(t, t.x, s) - sampleAt(t, t.tz, s) * d;
  c.z = sampleAt(t, t.z, s) + sampleAt(t, t.tx, s) * d;
}

/** Whatever the feet do, the car stops this far past its marks at the furthest, m, and this much of the brakes is what it does it with. */
const LAST = MARKS.long - 0.15;
const SPARE = 0.8;
/** m/s² the car stops itself at its box with, and how far short of its marks, when that is left to it. */
const HELPED = { hard: 8, short: 0.5 };
/**
 * Metres past the marks that a foot going down so many seconds before it is due stops the car, and undefined if that is so far
 * out that the pedal had better do what a pedal does. With help it is kinder, and never worse than leaving it alone.
 */
export function landing(due: number, help: boolean): number | undefined {
  if (help) return Math.abs(due) < 0.45 ? clamp(-due * 1.9, -HELPED.short, HELPED.short) : undefined;
  if (due > 0.9 || due < -0.45) return undefined;
  return due > 0.27 ? -(MARKS.good + (due - 0.27) * 2.8) : -due * 3;
}
const helpWith = (s: Session, c: Racer): number => Math.min(HELPED.hard, brakeForce(specOf(s, c), c.vx) * 0.7);
/** With what it slows down to turn in for the box. On a worn set in the rain, which is when people come in, that takes three times as long. */
const turnsWith = (s: Session, c: Racer): number => Math.min(12, brakeForce(specOf(s, c), c.vx) * 0.65);

/**
 * The player between turning in for the box and being clear of it again. The car is on the line of the box whatever the wheel
 * says, but the pedals are the player's, and where it comes to rest is where it is served.
 */
function driveBox(s: Session, input: DriveInput, spec: CarSpec, drive: DriveInput, dt: number, events: RaceEvent[]): void {
  const t = s.track;
  const c = s.cars[s.player];
  const p = c.pit!;
  const box = boxAt(TEAMS[c.entry.team].rank);
  const togo = toMarks(s, c);
  const coming = p.phase === 'in';
  const help = helped(s);
  const full = brakeForce(spec, c.vx) * Math.min(...footing.grip);
  /** Pedal that brings the car to rest in so many metres. */
  const within = (m: number): number => (c.vx * c.vx) / (2 * Math.max(0.05, m)) / full;
  let { throttle, brake } = drive;
  if (coming) {
    // The nearer, the finer: a tap of the throttle is a step forward and not a leap.
    throttle *= 0.3 + 0.7 * clamp((togo - 6) / 20, 0, 1);
    if (brake <= input.brake) brake = input.brake * gentle(c.vx);
    const way = approach(s);
    const due = way?.due ?? 9;
    // Behind somebody it is their tail that counts, and `queue` sees to that.
    if (way && way.by >= 0) p.since = p.tapped = undefined;
    else if (due <= 0) p.since = (p.since ?? 0) + dt;
    // It is the moment the pedal goes down that says where the car stops. Every hundredth counts, and none of them for as much
    // as it would by itself, which is a metre in every six.
    if (way && way.by < 0 && input.brake > 0.5 && (c.foot <= 0.5 || p.since === dt) && p.tapped === undefined) p.tapped = landing(due, help);
    if (input.throttle > 0.5 && !help) p.tapped = undefined;
    if (p.tapped !== undefined) brake = 0;
    const to = p.tapped ?? (help && (way?.by ?? -1) < 0 ? -HELPED.short : undefined);
    if (to !== undefined) {
      const need = within(togo + to) - ROLLING / 2 / full;
      if (help ? c.vx > Math.sqrt(2 * Math.min(HELPED.hard, full * 0.7) * Math.max(0, togo + to)) : true) [throttle, brake] = [0, clamp(need, 0, 1)];
      else if (c.vx > 1.2 + Math.sqrt(5 * Math.max(0, togo + to))) throttle = 0;
    }
    // Nobody drives on into the crew at the front, whatever their feet do.
    const last = within(togo + LAST);
    if (p.since !== undefined && last > SPARE) [throttle, brake] = [0, Math.max(brake, clamp(last, 0, 1))];
  }
  c.throttle = throttle;
  c.brake = brake;
  const { a, vx: was } = c;
  stepBody(c, spec, { ...drive, steer: 0, throttle, brake, boost: false }, footing, s.manual, dt);
  // Its speed is the tyres' business, and its way is not.
  c.a = a;
  if (coming) c.vx = Math.min(c.vx, Math.sqrt(2 * 26 * Math.max(0, togo + MARKS.long - 0.02)));
  c.vx = Math.max(0, c.vx);
  // On bent wheels it would stop short of where it is meant to: the last of it is rolled.
  if (coming && p.tapped !== undefined) c.vx = Math.max(c.vx, Math.min(was, 1.2, Math.sqrt(6 * Math.max(0, togo + p.tapped))));
  // The wheel still says something, as long as nobody is near.
  const lively = coming ? input.steer * 0.35 * clamp((togo - 12) / 12, 0, 1) : 0;
  along(t, c, u => laneOffset(t, u, box) + lively, dt);
  s.stuck = 0;
  const left = toMarks(s, c);
  if (coming && left < MARKS.short && c.vx < 0.3 && (throttle < 0.1 || left < 0)) pullUp(s, s.player, -left, events);
  // The wheel is the player's as soon as they want it once the car is clear. Whoever leaves it alone gets it when the car is
  // going straight down the lane, or it would be on its way into the pit wall.
  else if (!coming && ((left < -CLEAR && Math.abs(input.steer) > 0.2) || (left < -SWING[0] && settled(t, c, box)))) p.drawn = false;
}

/** Whether a car on its way out of its box is in the lane and pointing along it. By the end of the lane it has to be. */
function settled(t: Track, c: Racer, box: number): boolean {
  const u = fromLine(t, c.place.s);
  const slope = (laneOffset(t, u + 0.75, box) - laneOffset(t, u - 0.75, box)) / 1.5;
  const nose = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]) - Math.atan(slope);
  return u > laneOf(t).out || (Math.abs(Math.sin(nose)) < 0.012 && Math.abs(c.drift - slope * c.vx) < 0.3);
}

/**
 * The lane has soft edges. A car that strays over one is turned along it, about as hard as a driver could turn it, and nothing
 * comes to any harm. `side` is 1 for an edge to the right of the road's middle, and `edge` how far out that way it is, by place.
 */
function fend(t: Track, c: Racer, side: number, edge: (u: number) => number, dt: number): void {
  const u = fromLine(t, c.place.s);
  const [tx, tz] = [t.tx[c.place.i], t.tz[c.place.i]];
  const [cos, sin] = [Math.cos(c.a), Math.sin(c.a)];
  let wx = cos * c.vx - sin * c.vy;
  let wz = sin * c.vx + cos * c.vy;
  const along = wx * tx + wz * tz;
  const over = (wz * tx - wx * tz) * side;
  const slope = (edge(u + 0.75) - edge(u - 0.75)) / 1.5;
  const room = edge(u) - c.place.d * side;
  // As fast towards it as can still be turned before it, and from beyond it back again.
  const most = slope * along + (room > 0 ? Math.sqrt(ACROSS * room) : Math.max(-4, 5 * room));
  if (over <= most) return;
  const give = Math.min(over - most, 2 * ACROSS * dt) * side;
  wx += tz * give;
  wz -= tx * give;
  // The nose comes round with it.
  const off = (c.a - Math.atan2(tz, tx)) * side;
  const turn = Math.atan2(Math.sin(off), Math.cos(off)) - Math.atan2(most, Math.max(3, along));
  if (turn > 0 && turn < 1.8) {
    c.a -= Math.min(turn, 5 * dt) * side;
    if (c.r * side > 0) c.r *= 1 - Math.min(1, dt * 20);
  }
  const [cos2, sin2] = [Math.cos(c.a), Math.sin(c.a)];
  c.vx = cos2 * wx + sin2 * wz;
  c.vy = cos2 * wz - sin2 * wx;
}

/** How far from the middle of the road the player may be on the garages' side of the lane: with the car inside its paint, and further in where a crew is at work beside it. */
function clearOf(s: Session, c: Racer): (u: number) => number {
  const t = s.track;
  const box = boxAt(TEAMS[c.entry.team].rank);
  const busy = s.cars.filter(o => o.pit && o.entry.team !== c.entry.team && toMarks(s, o) < 40 && toMarks(s, o) > -8).map(o => boxAt(TEAMS[o.entry.team].rank));
  // Out of its own box it may take the way over that it would have been given.
  const from = c.pit?.phase === 'out' ? box : Infinity;
  return u => Math.max(
    lanePath(t, u) + LANE_HALF - CAR_HALF - 1.2 * Math.max(0, ...busy.map(b => 1 - smooth(4, 16, Math.abs(u - b)))),
    u > from ? laneOffset(t, u, box) * pitSide(t) + 0.3 : 0
  );
}

/** And how far on the other side of it: with the whole car that many metres clear of the pit wall. */
const offWall = (t: Track, by: number, more = 0) => (u: number): number => -(pitWall(t, u) + CAR_HALF + by + more);

/** A blow to a car, and the news of anything that came off. */
function wound(s: Session, k: number, ahead: number, right: number, force: number, events: RaceEvent[]): void {
  if (!s.damage) return;
  const c = s.cars[k];
  for (const part of strike(c.health, ahead, right, force)) events.push({ type: 'broke', car: k, part });
  effectsOf(c.health, c.hurt);
}

function progress(t: Track, car: Racer, was: number): void {
  car.dist += gapTo(was, car.place.s, t.length);
}

/** As dry as a race ever leaves the line, and the cars' length of driving it takes to get there: sixteen cars over some ten laps. */
export const DRIEST = 0.8;
const CARRIED = 170;
/** By how much `passes` laps' worth of tyres, the whole field's together, have dried the line: slowly at first, and never quite dry. */
export const driedBy = (passes: number): number => {
  const q = clamp(passes / CARRIED, 0, 1);
  return DRIEST * q * q * (3 - 2 * q);
};
/** Only a race in the rain dries, by what has been driven in it: not a lap alone, nor a practice. */
function dryingOf(s: Session): number {
  if (s.mode !== 'race' || s.drill || !s.track.def.wet) return 0;
  let driven = 0;
  for (let k = 0; k < s.cars.length; k++) driven += Math.max(0, s.cars[k].dist);
  return driedBy(driven / s.track.length);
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
function stand(s: Session, c: Racer, dt: number): void {
  const t = s.track;
  const pits = pitSide(t);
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
    const on = onLane(t, fromLine(t, i * DS), d * pits) ? 'road' : surfaceAt(t, i, d);
    const q = GROUND[on];
    const loose = on === 'grass' || on === 'gravel';
    c.soil[w] = loose ? c.soil[w] + (1 - c.soil[w]) * (1 - Math.exp(-rolled / 5)) : c.soil[w] * Math.exp(-rolled / SCRUB[wet]);
    c.under[w] = on;
    footing.grip[w] = q.grip[wet] * (loose ? 1 : 1 - 0.24 * c.soil[w]);
    footing.mud[w] = q.mud[wet];
    const u = c.place.s + cos * ahead - sin * right;
    footing.float[w] = waterAt(t, u, d, s.dried ? driedAt(t, rubberOn(t), u, d, s.dried) : 0);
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
  const walls = side < 0 ? t.wallL : t.wallR;
  const belts = side < 0 ? t.beltL : t.beltR;
  const turned = (c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i])) * side;
  const sin = Math.sin(turned);
  const cos = Math.cos(turned);
  // A metre out on the far side of a bend is less than a metre of road.
  const stretch = 1 / Math.max(0.4, 1 - t.k[c.place.i] * c.place.d);
  let at = 0;
  room.wall = Infinity;
  for (let q = 0; q < PLAN.length * 2; q++) {
    const ahead = PLAN[q >> 1][0];
    const w = q % 2 ? -PLAN[q >> 1][1] : PLAN[q >> 1][1];
    const s = wrap(c.place.s + (ahead * cos - w * sin) * stretch, t.length);
    const far = sampleAt(t, walls, s) - sampleAt(t, belts, s) - ahead * sin - w * cos;
    if (far >= room.wall) continue;
    room.wall = far;
    at = s;
  }
  room.wall -= 0.05;
  room.soft = sampleAt(t, belts, at) > 0.5;
  const next = wrap(at + 1, t.length);
  const last = wrap(at - 1, t.length);
  room.slope = clamp(((sampleAt(t, walls, next) - sampleAt(t, belts, next) - (sampleAt(t, walls, last) - sampleAt(t, belts, last))) / 2) * stretch, -3, 3);
  return room;
}

const stacks = new WeakMap<Track, ReturnType<typeof tyresAt>>();
/** Into the tyres at the end of the pit wall, for whoever goes neither to one side of it nor to the other. */
function headOn(s: Session, events: RaceEvent[]): void {
  const t = s.track;
  const c = s.cars[s.player];
  const pits = pitSide(t);
  let tyres = stacks.get(t);
  if (!tyres) stacks.set(t, (tyres = tyresAt(t)));
  const u = fromLine(t, c.place.s);
  if (u > tyres.to || u < tyres.from - 4) return;
  const rel = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
  const [sin, cos] = [Math.sin(rel), Math.cos(rel)];
  const deep = u + PLAN[0][0] * Math.abs(cos) + CAR_HALF * Math.abs(sin) - tyres.from;
  const off = c.place.d * pits + (PLAN[0][0] * sin * pits) - tyres.d;
  const over = tyres.half + CAR_HALF - Math.abs(off);
  if (deep < 0 || over < 0) return;
  const along = cos * c.vx - sin * c.vy;
  const out = Math.sign(off) || 1;
  // A corner of it is brushed past; anything more stops the car where it is.
  const square = over > 0.45;
  const [back, aside] = square ? [Math.min(deep, 1), 0] : [0, over * out * pits];
  c.x -= t.tx[c.place.i] * back + t.tz[c.place.i] * aside;
  c.z -= t.tz[c.place.i] * back - t.tx[c.place.i] * aside;
  if (along > 0.5) {
    const keep = square ? -0.06 : 0.8;
    const side = sin * c.vx + cos * c.vy;
    const [ahead, slid] = [along * keep, side * 0.3 + (square ? 0 : out * pits * along * 0.05)];
    c.vx = cos * ahead + sin * slid;
    c.vy = -sin * ahead + cos * slid;
    c.r = square ? c.r * 0.2 - Math.sign(off * pits) * Math.min(1.2, along * 0.02) : c.r * 0.5;
    if (along > 1.2) {
      const force = clamp((along / 18) * (square ? 0.7 : 0.25), 0.05, 1);
      events.push({ type: 'hit', force, wall: true });
      wound(s, s.player, 0.9, square ? 0 : -out * pits, force, events);
    }
  }
  locate(t, c.x, c.z, c.place.i, c.place);
}

/**
 * Out of the box and over the line where the limit ends. The boost is pressed for that line once: right at it, it comes with a
 * shove for nothing, the nearer the longer. Too soon, or held down from the start, it keeps the car waiting for it.
 */
function flying(s: Session, c: Racer, p: PitStop, u: number, boost: boolean, dt: number, events: RaceEvent[]): void {
  const was = p.gone ?? 9;
  p.gone = was + dt;
  if (!boost) p.kept = false;
  if (s.thumbs && boost && !s.pushing && p.leave === undefined && p.gone < TAP) {
    p.leave = p.gone;
    leaves(c, p, events);
  }
  const L = laneOf(s.track);
  const over = u >= L.out;
  const crossed = over && p.free === undefined;
  if (over) p.free = (p.free ?? -dt) + dt;
  const at = over ? p.free! : (u - L.out) / Math.max(5, c.vx);
  // Whoever still owes for a cut has no boost, and no press at the line either, or its shove would be banked and go off later.
  const pressed = p.push === undefined && boost && !c.owed && at > -TRY;
  if (pressed) p.push = at;
  if (p.push === undefined || !(crossed || (pressed && over))) return;
  const well = Math.abs(p.push) <= AWAY;
  // Half of it there and then, and half of it in the bar, for circuits where the way out leads straight into a corner.
  if (well) [c.shove, c.boost, p.kept] = [0.4 + 0.4 * (1 - Math.abs(p.push) / AWAY), Math.min(1, c.boost + 0.3), true];
  // A late one is just a boost.
  if (well || p.push < 0) events.push({ type: 'away', off: p.push, well });
}

/** Seconds past the line where the limit ends, less than nought before it, for as long as the one press that counts there can still be made. An empty bar is no matter: the shove is for nothing. */
export function lineIn(s: Session): number | null {
  const c = s.cars[s.player];
  const p = c.pit;
  if (p?.phase !== 'out' || !p.total || p.push !== undefined || c.finished || c.owed) return null;
  if (p.free !== undefined) return p.free <= AWAY ? p.free : null;
  return (fromLine(s.track, c.place.s) - laneOf(s.track).out) / Math.max(5, c.vx);
}
/** Whether the boost pressed now is the flying exit. */
export const counts = (s: Session): boolean => (lineIn(s) ?? -9) >= -AWAY;

/** How much of its grip the car is trusted with by the brakes that press themselves: whole and fresh in the dry, and the least there is. */
const TRUST = [1.03, 0.9] as const;
/** The four figures of a car that say whether it has changed, each of the size of a few tens. */
const gist = (spec: CarSpec, trust: number, k: number): number => (k === 0 ? spec.grip * trust : k === 1 ? spec.downforce * trust * 2500 : k === 2 ? spec.power / 40 : spec.drag * 4000);
/** What the player's car can do round here as it is now: its tyres, its wings and its engine. Worked out again whenever one of them has moved a step. */
function able(s: Session, c: Racer, spec: CarSpec): Session['aid'] {
  // The front answers for the bends, so a bent nose is slower through all of them.
  const doubt = clamp((1 - c.hurt.grip) * 2 + (1 - c.hurt.front) * 2 + c.hurt.tail * 0.6 + footing.wet * 0.3, 0, 1);
  const trust = c.hurt.front * (TRUST[0] + (TRUST[1] - TRUST[0]) * doubt);
  const a = s.aid;
  let moved = !a.at.length;
  for (let k = 0; k < 4 && !moved; k++) moved = Math.abs(gist(spec, trust, k) - a.at[k]) > 0.015 * Math.max(a.at[k], 1);
  if (moved) {
    a.line = speedProfile(s.track, spec, trust, a.line);
    a.road = speedProfile({ ...s.track, lineK: s.track.k }, spec, trust, a.road);
    for (let k = 0; k < 4; k++) a.at[k] = gist(spec, trust, k);
  }
  return a;
}
/** The share of the pedal that the rear brakes get against the front ones, as in `stepBody`. */
const REAR = 0.9;
/** Metres ahead at which a car on its best brakes is looked out for. */
const SEES = 320;
/**
 * The brakes pressed for the player, and the throttle eased before that. What they work from is what this very car can do now,
 * and not a new one; they never lock a wheel, and in the middle of a bend they leave the tyres what those need for turning.
 * It is `drive` itself that is changed.
 */
function aided(s: Session, c: Racer, spec: CarSpec, drive: DriveInput, u: number, dt: number): void {
  const t = s.track;
  const { line, road } = able(s, c, spec);
  const hold = footing.grip[0] / 4 + footing.grip[1] / 4 + footing.grip[2] / 4 + footing.grip[3] / 4;
  // Off the line the bends are as tight as the road, and not as the line.
  // Whoever keeps to the middle is on it only for as long as it takes to cross, so that is not forgotten at once, least of all in the wet.
  const off = (s.aid.off = Math.max(clamp(Math.abs(c.place.d - t.line[c.place.i]) / 2.5 - 0.3, 0, 1), s.aid.off - dt * (footing.wet ? 0.07 : 0.4)));
  // The wheel has been on its stop for a while and that is still not enough: the car is slower through the rest of it.
  s.aid.lock = clamp(s.aid.lock + (Math.abs(c.steer) > 0.92 ? dt : -2 * dt), 0, 0.8);
  const most = 1 - 0.06 * off - 0.15 * Math.max(0, s.aid.lock - 0.2);
  const pits = headed(s) && u < 0;
  // As much as the weaker axle can take, or its wheels lock and there is no steering left: with one front tyre on wet grass that is far less than the four of them hold.
  const bite = Math.min((footing.grip[0] + footing.grip[1]) / 2, (footing.grip[2] + footing.grip[3]) / 2 / REAR);
  const have = brakeForce(spec, c.vx) * Math.min(1, bite);
  let need = 0;
  for (let q = 1; q * DS < SEES; q += q < 12 ? 1 : 3) {
    const at = wrap(c.place.i + q, t.n);
    const target = Math.min((line![at] + Math.min(0, road![at] - line![at]) * off) * most, pits ? lanePace(t, u + q * DS) * Math.sqrt(c.hurt.grip) : 90);
    if (c.vx > target) need = Math.max(need, (c.vx * c.vx - target * target) / (2 * Math.max(0.16 * c.vx, q * DS)) / have);
  }
  s.aid.on = need > (s.aid.on ? 0.42 : 0.7);
  // With a wheel over the kerb it lifts sooner. Where that is not enough it brakes there as well: leaving that to the driver was tried, and put half as many again into the walls.
  // Behind another car it is a speed to be held, not a place to stop at: off the throttle first, and on the brake for the rest.
  const top = behind(s, c);
  const press = c.vx > top + 0.6 ? clamp((c.vx - top) / 5, 0.1, 1) : 0;
  if (c.vx > top - 0.6) drive.throttle = Math.min(drive.throttle, clamp((top - c.vx) / 1.2 + 0.5, 0, 1));
  if (!s.aid.on && !press) {
    if (need > 0.2 || hold < 0.9) drive.throttle = Math.min(drive.throttle, clamp(1.4 - need * 2, 0, hold));
    return;
  }
  const turning = Math.min(1, Math.abs(c.ay) / (lateralGrip(spec, c.vx) * hold));
  const spare = Math.min(0.95 * bite, Math.max(0.3, Math.sqrt((1 - turning * turning) / 0.6)));
  drive.throttle = 0;
  drive.brake = Math.max(drive.brake, Math.min(Math.max(s.aid.on ? need : 0, press), spare));
}

/** Metres in front within which those brakes look out for another car, the daylight they leave, how far beside it counts as past it, and how hard they mean to brake for it, m/s². */
const [LOOKS, DAYLIGHT, PASSES, EASY] = [45, 1.5, 2.05, 14];
/**
 * The speed, m/s, that does not run into the back of whoever is in front, infinite if nobody is. No limit at all for somebody who is not
 * catching them, or whose wheel is taking the car past: a tow is there to be used, and so is the gap beside them.
 */
function behind(s: Session, c: Racer): number {
  let top = Infinity;
  const mine = across(s, s.player);
  for (let k = 0; k < s.cars.length; k++) {
    const o = s.cars[k];
    if (o === c || o.pit) continue;
    const gap = gapTo(c.place.s, o.place.s, s.track.length);
    const dv = c.vx - o.vx;
    if (gap < CAR_LENGTH * 0.8 || gap > LOOKS || dv <= -1) continue;
    const clear = gap - CAR_LENGTH - DAYLIGHT;
    const side = o.place.d - c.place.d;
    // Where the two of them will be beside one another by then, if nobody turns the wheel.
    const soon = clamp(clear / Math.max(3, dv), 0, 0.8);
    if (Math.abs(side) > PASSES || Math.abs(side + clamp((across(s, k) - mine) * soon, -4, 4)) > PASSES) continue;
    top = Math.min(top, o.vx + (clear > 0 ? Math.min(Math.sqrt(2 * EASY * clear), 1.1 * clear) : Math.max(-3, 1.5 * clear)));
  }
  return top;
}

/** m/s² across a wet road that somebody going over to the slip road is given credit for. */
const OVER_TO = 5;
/** How far beside the middle of the lane is near enough to be past the end of the pit wall, m. */
const BY = 1.1;
/** Metres beside the way in, over its mouth, from which going across to it is a swing, and the speeds, m/s, between which nothing is gained by speeding up in one; faster than that the car is only upset by it. */
const SWING_OVER = [3, 26, 40];
/** Going for the slip road from the far side of the road with the throttle down ends in the wall behind it; the braking is still the driver's own. */
function swings(s: Session, c: Racer, u: number): boolean {
  const t = s.track;
  if (t.def.wet || c.pit || !headed(s) || u < laneOf(t).off || u > goresOf(t).in.nose) return false;
  return c.vx > SWING_OVER[1] && c.vx < SWING_OVER[2] && lanePath(t, u) - c.place.d * pitSide(t) > SWING_OVER[0] && across(s, s.player) * pitSide(t) > 0.6;
}
/**
 * In the wet the limiter is on from the slip road on, whoever does the braking: down to what its bends allow, and slower than that
 * for as long as the car is still too far over to get past the end of the pit wall. The tyres have nothing left there for a change of mind.
 */
function wayIn(s: Session, c: Racer, u: number): number {
  const t = s.track;
  const { nose } = goresOf(t).in;
  if (!t.def.wet || !headed(s) || u < laneOf(t).off - 15 || u > nose + PAST) return Infinity;
  let top = Infinity;
  for (let q = 0; q <= 40; q += 5) if (u + q >= laneOf(t).off) top = Math.min(top, Math.sqrt(lanePace(t, u + q) ** 2 * Math.sqrt(c.hurt.grip) + 2 * 7 * q));
  const [left, over] = [nose - 3 - u, lanePath(t, Math.max(u, laneOf(t).off)) - c.place.d * pitSide(t) - BY];
  // Only for somebody who is on their way over: whoever changed their mind and drives on is not to be braked on the open road.
  const hd = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
  const comes = (c.vx * Math.sin(hd) + c.vy * Math.cos(hd)) * pitSide(t) > 0.6;
  if (over > 1.5 && left > 0 && !comes) return Infinity;
  if (over > 0 && left > 0) top = Math.min(top, Math.max(9, left * Math.sqrt(OVER_TO / (4 * over))));
  return top;
}

/** How far over what a bend of the slip road allows the limiter lets a car go that does its own braking. */
const LEAN = 1.05;

/** Off the throttle, and on the brake by at least so much. */
const slows = (drive: DriveInput, least: number): void => {
  drive.throttle = 0;
  drive.brake = Math.max(drive.brake, least);
};
/** What the car is told to do in the end: what the player asked for, less whatever is taken off it or added on the way there. */
const feet: DriveInput = { steer: 0, throttle: 0, brake: 0, boost: false, up: false, down: false };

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
  stand(s, c, dt);
  const float = Math.max(...footing.float);
  if (float > 0.35 && s.dry && c.vx > 38) events.push({ type: 'splash', force: clamp(c.vx / 80, 0, 1) * float });
  // One slap to a puddle: its edge goes in and out, so it is not over until the whole stretch of it is behind.
  s.dry = float < 0.35 && (s.dry || !sampleAt(t, t.water, c.place.s));
  footing.grade = sampleAt(t, t.grade, c.place.s) * Math.cos(c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]));
  footing.dip = sampleAt(t, t.dip, c.place.s);
  c.tow = towFor(s, s.player);
  footing.tow = c.tow;
  if (c.tow > 0.25) c.boost = Math.min(1, c.boost + dt * 0.11 * c.tow);
  c.boosting = input.boost && c.boost > 0.01 && input.throttle > 0.4 && !c.owed && !c.pit?.kept && !(c.pit && (u < laneOf(t).out || ((c.pit.push ?? 0) < -AWAY && (c.pit.free ?? 0) < BALKED)));
  // Won at the line and spent where the road can use it: a way out that bends would only turn it into a slide, and with power held back for a cut it would be spent on nothing.
  const flies = c.shove > 0 && !c.owed && input.throttle > 0.4 && Math.abs(c.steer) < STRAIGHT && c.slide < 0.2 && clear(c, t);
  if (flies) c.shove -= dt;
  else if (c.boosting) c.boost = Math.max(0, c.boost - dt * BOOST.burn);
  footing.boost = flies ? SHOVE : c.boosting ? 1 : 0;
  if (c.pit?.phase === 'out' && c.pit.total) flying(s, c, c.pit, u, input.boost, dt, events);
  c.daze = Math.max(0, c.daze - dt);
  footing.front = c.hurt.front * (1 - 0.35 * Math.min(1, c.daze));
  footing.tail = c.hurt.tail;
  footing.feel = TEMPER[c.entry.team].feel;

  const spec = specOf(s, c);
  const drive = feet;
  drive.steer = input.steer;
  drive.throttle = input.throttle;
  drive.brake = input.brake;
  drive.boost = input.boost;
  drive.up = input.up;
  drive.down = input.down;
  if (c.botched > 0) {
    // Too few revs and the engine has nothing to pull with; too many and the tyres go round without the car. Just right is a shove.
    c.botched -= dt;
    if (c.start === 'slow') drive.throttle = input.throttle * 0.62;
    else if (c.start === 'perfect') footing.boost = Math.max(1, footing.boost);
    else footing.grip[2] = footing.grip[3] = Math.min(footing.grip[2], footing.grip[3]) * 0.66;
  }
  if (s.damage) {
    // A bent corner drags the car its own way, and a missing one sets the pace.
    drive.steer = clamp(input.steer + c.hurt.pull * clamp(c.vx / 20, 0, 1), -1, 1);
    if (c.vx > c.hurt.top) slows(drive, 0.12);
  }
  if (s.autoBrake && !c.pit) aided(s, c, spec, drive, u, dt);
  if (swings(s, c, u)) drive.throttle = Math.min(drive.throttle, 0.2);
  const slow = wayIn(s, c, u);
  if (c.vx > slow - 0.3) drive.throttle = Math.min(drive.throttle, 0.2);
  if (c.vx > slow + 0.3) slows(drive, clamp((c.vx - slow) / 5, 0.1, 0.75));
  if (c.pit) {
    // The limiter holds the car from line to line, and nobody drives through the one in front.
    const L = laneOf(t);
    const p = c.pit;
    const togo = toMarks(s, c);
    const pressed = input.throttle > 0.1 && input.brake < 0.1;
    // Whoever presses the throttle again well short of the box has the wheel back as well, and may still change their mind.
    if (pressed && takenOn(p) && p.phase === 'in' && togo > DRAWN) {
      p.drawn = false;
      p.off = 0;
    }
    p.eased = input.brake > 0.1 ? 0 : (p.eased ?? 9) + dt;
    const waited = p.idle ?? 0;
    p.idle = pressed ? 0 : takenOn(p) ? waited : c.vx < 2 && queue(s, c) > 1 ? waited + dt : 0;
    if (takenOn(p)) {
      if (togo < -0.05 || !c.boxing) p.phase = 'out';
      return drivePit(s, s.player, dt, events);
    }
    // Whoever leaves the braking to the limiter is over the line too fast, and the crew have to wait for that.
    // Whoever has braked for it, on the other hand, is done with it: going back on the throttle too soon costs them nothing.
    if (p.phase === 'in' && u < L.in && u > L.lane && input.brake > 0.3 && minds(s) && c.vx < PIT_LIMIT + DOWN) p.capped = true;
    const loose = !minds(s) || u > L.in ? 0 : OVER;
    let top = u < L.out ? Math.sqrt((PIT_LIMIT + loose) ** 2 + 2 * (t.def.wet ? 9 : 24) * Math.max(0, L.in - u)) : 90;
    if (p.capped && u < L.out) top = PIT_LIMIT;
    if (helped(s)) top = Math.min(top, lanePace(t, u + 4) * Math.sqrt(c.hurt.grip));
    else if (p.phase === 'in' && u < L.in) {
      // The bends of the way in are the driver's own, and a slip road that turns in on itself catches everybody once: well over what they
      // allow, the limiter leans on the car as well. The line is no part of that.
      const bends = lanePace(t, u + 8);
      if (bends < Math.sqrt(PIT_LIMIT ** 2 + 2 * 17 * Math.max(0, L.in - u - 8)) - 1) top = Math.min(top, bends * LEAN * Math.sqrt(c.hurt.grip));
    }
    if (p.phase === 'in' && u >= L.in && p.fine === undefined) {
      p.fine = minds(s) && u < L.in + 6 ? fineFor(c.vx - PIT_LIMIT) : 0;
      if (p.fine > WORTH) events.push({ type: 'speeding', cost: p.fine });
    }
    // Past the box with no stop to make it is leaving like anybody else, and is told who is coming.
    if (p.phase === 'in' && !c.boxing && togo < -MARKS.long && u > L.out - 30) p.phase = 'out';
    let turn = Infinity;
    if (p.phase === 'in' && c.boxing && togo > 0) {
      turn = boxPace(togo, turnsWith(s, c));
      if (!p.drawn && togo < DRAWN) {
        // Called in at the last moment it may be too fast to stop, or already past where it would have to turn in.
        if (togo > SWING[0] - 3 && togo + MARKS.long > (c.vx * c.vx) / (1.8 * brakeForce(spec, c.vx))) {
          p.drawn = true;
          c.drift = across(s, s.player);
        } else if (togo < SWING[0]) {
          c.boxing = false;
          p.again = more(s);
          events.push({ type: 'missedPit', again: p.again });
        }
      }
    }
    const jam = queue(s, c);
    const ahead = Math.min(turn, jam);
    // Standing behind a team-mate who has the box is no time of the player's.
    if (s.visit && jam < 1 && c.vx < 1) s.visit.wait += dt;
    // Behind somebody who is standing there is nowhere to creep to.
    if (c.vx > Math.min(top, ahead) - 0.3) drive.throttle = ahead < 1 ? 0 : Math.min(drive.throttle, 0.2);
    if (c.vx > top + 0.3) slows(drive, clamp((c.vx - top) / 7, 0.12, 0.88));
    if (ahead < 1) slows(drive, 0.3);
    if (c.vx > ahead + 0.3) slows(drive, clamp((c.vx - ahead) / 2.5, 0.12, 1));
    if (p.drawn) return driveBox(s, input, spec, drive, dt, events);
  }
  if (c.owed > 0 && !c.pit) {
    // What was saved off the road is taken out of the engine, and the boost has no say in it. In a gear that is the driver's to change, the car that was not held would have come to the end of it sooner.
    c.owed = Math.max(0, c.owed - held(s.limits, spec, c.vx, sampleAt(t, c.profile, c.place.s), drive.throttle, drive.brake, pulls(c, s.manual ? Math.max(c.vx, s.limits.free) : c.vx), dt));
    drive.throttle = Math.min(drive.throttle, HOLD);
    footing.boost = 0;
  }
  c.throttle = drive.throttle;
  c.brake = drive.brake;
  stepBody(c, spec, drive, footing, s.manual, dt);
  locate(t, c.x, c.z, c.place.i, c.place);

  headOn(s, events);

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
      if (at < bar + CAR_HALF + ledge(v)) {
        wall = bar + CAR_HALF + ledge(v);
        back = true;
      }
      if (!back && v > -124 && v < 104) {
        // The working lane is the crews' own; and whoever has just been let go is not let down by the pit wall.
        fend(t, c, pits, clearOf(s, c), dt);
        if (c.pit?.phase === 'out') fend(t, c, -pits, offWall(t, STAND, 0.1), dt);
      } else if (!back && v >= 104 && c.pit?.phase === 'out') {
        // Nor by the end of it: whoever steers for the road a little early runs along it, and the wing they have just been given stays on.
        fend(t, c, -pits, offWall(t, 0.5), dt);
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

  // The floor strikes the road at speed.
  const press = touches(t, c);
  if (press && !s.dip) events.push({ type: 'spark', car: s.player, force: press });
  s.dip = press;
  const out = c.surface !== 'road' && c.surface !== 'kerb' && Math.abs(c.place.d) > t.half + 1.64;
  if (out) s.cleanLap = false;
  // A time attack lap that leaves the road counts for nothing already, and in the rain it is let be.
  if (s.mode !== 'trial' && !t.def.wet && !s.drill) {
    // A visit to the pits wipes the slate, or the crawl down the lane would be taken for the driver's own pace, but not what was cut on the way there. Their slip roads count as road.
    if (c.pit) {
      charge(s, c, judge(s.limits, s.time), events);
      forget(s.limits);
    } else charge(s, c, watch(s.limits, c.dist, sampleAt(t, c.profile, c.place.s), out, s.time), events);
  }

  // A well-taken apex is worth a little boost: the reason to learn a circuit.
  const corner = apexAt(t, c.place.i);
  // On the way to the pits there is no line to be praised for.
  if (corner >= 0 && corner !== s.corner && !c.pit && !(headed(s) && v < 0 && v > laneOf(t).off - 250)) {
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
  // Parked in the mouth of the way in or out, with somebody shut in behind, it is moved after `PATIENCE` as it would be in the lane.
  const shut = !c.pit && onward < 0.5 && shuts(s, c);
  if (freed(s, c, v, input.throttle, dt)) {
    events.push({ type: 'freed' });
    return;
  }
  s.stuck = onward < 4 && (facing < 0 || (!c.pit && input.throttle > 0.3)) ? s.stuck + dt : shut ? s.stuck + (dt * 2.2) / PATIENCE : 0;
  if (s.stuck > 2.2) {
    resetPlayer(s);
    events.push({ type: 'reset' });
  }

  if (s.mode !== 'race' && c.lap >= 0) {
    const want = Math.floor((s.time - c.lapStart) / TRACE_STEP);
    if (s.trace.length / 4 <= want) s.trace.push(c.x, c.y, c.z, c.a);
  }
}

function charge(s: Session, c: Racer, cost: number, events: RaceEvent[]): void {
  if (!cost) return;
  // From here on the car that is not held starts level with this one.
  if (!c.owed) s.limits.free = c.vx;
  c.owed += cost;
  events.push({ type: 'cut', cost });
}

/** The corner whose apex this is, or near enough, or -1. */
function apexAt(t: Track, i: number): number {
  for (let q = 0; q < t.corners.length; q++) if (Math.abs(gapTo(t.corners[q].apex, i, t.n)) <= 3) return q;
  return -1;
}

/** Whether somebody in the pits is stood behind the player and cannot get by. */
const shuts = (s: Session, c: Racer): boolean => s.cars.some(o => {
  const gap = gapTo(o.place.s, c.place.s, s.track.length);
  return o.pit && o.pit.phase !== 'stop' && o.vx < 1 && gap > 0 && gap < CAR_LENGTH + 3 && Math.abs(o.place.d - c.place.d) < CAR_WIDTH;
});

/** Metres a car called in has to make in that many seconds with its foot down, to be on its way and not in the tyres; how fast it is sent on, m/s. */
const SNAG = [4, 1.8] as const;
/** Metres past the end of the pit wall that still count as being caught on it. */
const AT_NOSE = 6;
const SENT = 20;
const passing = (s: Session, c: Racer, to: number): boolean => s.cars.some(o => o !== c && o.pit && Math.abs(fromLine(s.track, o.place.s) - to + 5) < 5 + CAR_LENGTH + (o.vx > 6 ? 8 : 0));
/**
 * Somebody who was coming in has their nose in the tyres at the end of the pit wall, where every way on is shut. The marshals push
 * them past it on the side they were making for, still called in: the wing they have lost is price enough.
 */
function freed(s: Session, c: Racer, u: number, throttle: number, dt: number): boolean {
  const t = s.track;
  const { tip, nose } = goresOf(t).in;
  if (!headed(s) || (c.pit && c.pit.phase !== 'in') || u < tip - 12 || u > nose + AT_NOSE || throttle < 0.3 || Math.abs(u - s.snag.u) > SNAG[0]) {
    s.snag.u = u;
    s.snag.time = 0;
    return false;
  }
  const was = c.place.s;
  const to = nose + 4;
  // Not in front of somebody who is just coming by.
  if ((s.snag.time += dt) < SNAG[1] || passing(s, c, to)) return false;
  const next = lanePath(t, to + 1) - lanePath(t, to - 1);
  putOnTrack(t, c, to, pitSide(t) * lanePath(t, to));
  c.a += pitSide(t) * Math.atan(next / 2);
  progress(t, c, was);
  Object.assign(c, { vx: SENT * Math.sqrt(c.hurt.grip), vy: 0, r: 0, slide: 0, scrub: 0, spin: 0, lock: 0, daze: 0, gear: 2 });
  c.pit ??= calledIn();
  s.stuck = 0;
  s.snag = { u: to, time: 0 };
  return true;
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
  // What was saved getting here is still asked for, or a press of the reset would wipe it away.
  // Whoever was called in still is, unless it is past the way in now, which `pitRoad` tells them.
  if (c.pit?.again) c.boxing = true;
  c.pit = null;
  // Put back on the road it never drove the way out, so there is no time to be had for it; a practice is told so.
  if (s.visit && s.drill) s.visit.plain = false;
  else s.visit = null;
  c.shove = 0;
}

/** Driving round the circuit the wrong way, and not merely turned round for a moment: a little before the car is put back for it. */
export function wrongWay(s: Session): boolean {
  const { track: t } = s;
  const c = s.cars[s.player];
  return s.stuck > 0.6 && c.vx > 4 && Math.cos(c.a) * t.tx[c.place.i] + Math.sin(c.a) * t.tz[c.place.i] < 0;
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

/** Metres behind somebody just out of the pits from where there is still room to change to the side of them that the first bend is on. */
const OVER_BEHIND = CAR_LENGTH + 2.5;
/** Seconds of the player's braking that a rival behind them at the first bend after the pits allows for. */
const LIGHTS = 0.15;
/** Which side the first bend after the way out turns to, 1 for the right. */
const insideOf = (t: Track): 1 | -1 => (t.lineK[wrap(Math.round((firstBend(t) + t.length) / DS), t.n)] < 0 ? -1 : 1);

/** Metres between the middles of two cars side by side that a rival leaves the player, whatever its line does; and the share of the player's braking, s, that it reads off their lights. */
const LANE = 2.6;
const SEEN = 0.1;
/** The least it slows to when it lets go of a corner to the player, m/s. */
const STROLL = 9;
/** Seconds ahead a rival looks for its line. */
const AHEAD = 0.2;
/**
 * What whoever is second finds in themselves to catch a player who leads, how far behind they have all of it, m, and how near they have
 * none of it left: from there it is a race between two cars. And what anybody finds who is within `REACH` of the player on the last lap.
 * It is never more than their own car can do (`Racer.spare`), and nobody who is in front is ever held back by it. Without it
 * whoever led into the last lap had won, most often by seven seconds and with nobody in sight.
 */
const ZEAL: Record<Difficulty, number> = { rookie: 0.05, pro: 0.11, ace: 0.11 };
const [ALL_OF_IT, NONE_OF_IT] = [72, 12];
const REACH = 45;
/** How much of it that is, for anybody near the player on the last lap, and how much faster the bar fills for them, a second. Twice as much of either took two leads in five from somebody with a thumb, and places behind the lead as well. */
const LAST_LAP = 0.25;
const KEPT_BACK = 0.1;
const attacks = (s: Session, c: Racer, me: Racer): boolean => s.laps > 1 && me.lap === s.laps - 1 && !me.finished && !me.pit && me.dist > c.dist && me.dist - c.dist < REACH;
function zealOf(s: Session, c: Racer, me: Racer): number {
  const hunts = me.position === 1 && c.position === 2 && !me.pit ? ZEAL[s.level] * clamp((me.dist - c.dist - NONE_OF_IT) / (ALL_OF_IT - NONE_OF_IT), 0, 1) : 0;
  return Math.min(c.spare, Math.max(hunts, attacks(s, c, me) ? ZEAL[s.level] * LAST_LAP : 0));
}

function driveRival(s: Session, k: number, dt: number): void {
  const t = s.track;
  const c = s.cars[k];
  const was = c.place.s;
  const me = s.cars[s.player];
  c.mood += dt * 0.21;
  let limit = sampleAt(t, c.profile, c.place.s) * (1 + 0.012 * Math.sin(c.mood) + 0.008 * Math.sin(c.mood * 2.7));
  if (s.wear) limit = Math.min(limit * Math.sqrt(c.hurt.grip) * (0.93 + 0.07 * c.hurt.downforce), c.hurt.top);
  /** Seconds since its own flag, on the way home from a race. */
  const since = c.finished && s.mode === 'race' ? s.time - c.finished : -1;
  /** Whoever comes alongside to greet the player has a pace and a side of their own until they have. */
  const greets = since >= 0 && k === s.home?.mate && s.time - me.finished < ALONGSIDE.to + 3;
  if (since >= 0) limit = Math.min(limit * easing(since, greets ? 0.1 : undefined), greets ? mateRuns(s.time - me.finished, gapTo(me.place.s, c.place.s, t.length), (c.place.d - me.place.d) * s.home!.side, me.vx) : paceHome(since));
  else if (c.finished) limit *= 0.72;
  else if (k !== s.player && s.mode === 'race' && !me.finished) {
    // Keeps the field in touch without ever deciding the race. Whoever has a stop still to make is not as far ahead as they look,
    // until the last lap, when it is too late to make it and they are.
    const gap = c.dist - me.dist + (s.wear && me.lap < s.laps - 1 ? (c.stops - me.stops) * STOP_LOSS : 0);
    limit *= 1 - clamp((gap - 60) / 340, 0, 1) * 0.05 + clamp((-gap - 60) / 340, 0, 1) * 0.03;
    // It comes and goes slowly, so that nobody is seen to lift when somebody else is second.
    c.zeal += clamp((s.demo ? 0 : zealOf(s, c, me)) - c.zeal, -0.05 * dt, 0.05 * dt);
    limit *= 1 + c.zeal;
  }
  /** Close behind the player with the flag in sight, which is what the boost was kept for. */
  const last = s.mode === 'race' && !s.demo && k !== s.player && attacks(s, c, me);

  const line = sampleAt(t, t.line, c.place.s + c.vx * AHEAD);
  const room = t.half - CAR_HALF - 0.15;
  let want = 0;
  let follow = Infinity;
  let squeeze = 0;
  /** Metres to whoever is close behind, and whether they are coming. */
  let chased = Infinity;
  let keen = false;
  /** Somebody is beside it on the side away from the pits. */
  let walled = false;
  c.cede = Math.max(0, c.cede - dt);
  /** Somebody is about to come out of the pits beside it. */
  let keeps = false;
  /** How far across the road somebody just out of the pits is from it. */
  let beside: number | null = null;
  /** Going round somebody in trouble comes before passing anyone. */
  let round: number | null = null;
  /** How far over to either side it may go for the player who is beside it, whatever its line does there. */
  let least = -Infinity;
  let most = Infinity;
  for (let j = 0; j < s.cars.length; j++) {
    if (j === k) continue;
    const o = s.cars[j];
    const gap = gapTo(c.place.s, o.place.s, t.length);
    // Most of them are nowhere near, and nothing below is about those.
    if (!o.pit && (gap > 190 || gap < -24)) continue;
    // And as long as the two are side by side after it, through the bend that so often follows.
    const fought = Boolean(s.duel?.road && s.duel.car === k && j === s.player);
    const fresh = !o.pit && gap < 40 && gap > -24 && (fought || settling(s, o, gap));
    const joins = o.pit?.phase === 'out' ? aheadAtExit(t, c, o) : Infinity;
    if (o.pit?.phase === 'out' ? Math.abs(joins) < 1.2 : (c.cede && c.cedes === j && Math.abs(gap) < 9)) {
      c.cede = 1.4;
      c.cedes = j;
    }
    // Somebody turning off is in the way until the whole car is out of the road, and somebody coming back on a little before it is in it.
    // From where the wall between them ends it is as good as on the road, and the way it is going counts as much as where it is.
    if (joins < Infinity && o.pit) {
      if (Math.abs(joins) < BESIDE || Math.abs(gap) < 12) keeps = true;
      if (keeps && fromLine(t, o.place.s) > goresOf(t).out.nose - 0.5 * o.vx && gap > -24 && gap < 40) {
        beside = nears(s, c, j);
        follow = Math.min(follow, makesRoom(s, c, j, room));
      }
    }
    if (o.pit && Math.abs(o.place.d) > t.half + CAR_HALF + (o.pit.phase === 'out' && fromLine(t, o.place.s) > laneOf(t).out ? 2.6 : 0)) continue;
    if (gap < 0 && gap > -20 && -gap < chased) {
      chased = -gap;
      keen = o.vx > c.vx + 0.3;
    }
    // Somebody spun or crawling is seen from further off, or there is no stopping for them.
    const stricken = s.time > 8 && o.vx < 0.5 * c.profile[o.place.i] && o.vx < c.vx - 10;
    if (gap < -9 || gap > (stricken ? 190 : 46)) continue;
    const side = o.place.d - c.place.d;
    // On the road now, and swinging across it for the first bend: whoever is beside them stays on the side they are on, and whoever is not wholly in front lets them go.
    if (fresh) {
      beside = nears(s, c, j);
      // One who dares and has a clear road beside them does not lift for it, unless it is to go over to the other side behind them.
      follow = Math.min(follow, makesRoom(s, c, j, room));
    }
    if (Math.abs(gap) < 7 && !o.pit && -side * pitSide(t) > 0 && Math.abs(side) < 4.6) walled = true;
    // Somebody turning in for the pits brakes across that side of the road: nobody goes there, nor waits to be beside them to see it.
    const leaves = o.pit ? o.pit.phase === 'in' : o.boxing && Math.abs(fromLine(t, o.place.s) - laneOf(t).off) < 100;
    const meets = Math.abs(side) < 2.35 || (leaves && Math.abs(side + (across(s, j) - c.drift) * 0.6) < 2.35);
    if (Math.abs(gap) < CAR_LENGTH + 1.4 && Math.abs(side) < 3) {
      // Wheel to wheel: hold a lane, do not turn in on anyone.
      if (Math.abs(side) > 0.9 || gap < 0) squeeze += (side > 0 ? -1 : 1) * clamp((j === s.player ? 3.4 : 3) - Math.abs(side), 0, 1.6);
    }
    // Whoever has just come out of the pits has rules of their own, above.
    // With the race over everybody leaves everybody theirs.
    if ((j === s.player || since > 1) && !o.pit && !fresh && Math.abs(gap) < CAR_LENGTH + 1 && Math.abs(side) > 1.2 && Math.abs(side) < 6) {
      // The line sweeps across the road faster than anybody steers off it, so a car that is already there is given its lane outright.
      const theirs = o.place.d + clamp(across(s, j) * 0.25, -1, 1);
      const lane = since > 1 ? 3.1 : LANE;
      if (side > 0) most = theirs - lane;
      else least = theirs + lane;
    }
    if (gap <= 0) continue;
    const clear = gap - CAR_LENGTH;
    // A person brakes earlier than a rival would, and it is their brake lights that say so before their speed does.
    if (meets) follow = Math.min(follow, o.vx + (j === s.player ? Math.min(0, o.ax) * SEEN : 0) + Math.max(-4, (clear - 2.4) * 0.8), stricken ? Math.sqrt(o.vx * o.vx + 26 * Math.max(0, clear - 5)) : o.pit ? Math.sqrt(o.vx * o.vx + 26 * Math.max(0, clear - 1)) : Infinity);
    if (c.vx + 3 > o.vx && clear < (stricken ? 180 : 34) && (stricken || (Math.abs(side) < 3.2 && round === null))) {
      // Pass on the side of the next corner if there is a car's width there.
      const ahead = t.lineK[wrap(c.place.i + 45, t.n)];
      const berth = stricken ? 3.6 : 2.75;
      // Told apart by hand: a list and a closure for every pair of cars in every frame is most of what there would be to clear away.
      const shut = leaves ? pitSide(t) : 0;
      const l = o.place.d - berth;
      const r = o.place.d + berth;
      const left = Math.abs(l) < room + 0.3 && shut !== -1;
      const right = Math.abs(r) < room + 0.3 && shut !== 1;
      if (left || right) {
        const pick = !(left && right) ? (left ? l : r) : !stricken && Math.abs(ahead) > 0.002 ? (ahead > 0 ? r : l) : Math.abs(l - c.place.d) < Math.abs(r - c.place.d) ? l : r;
        // Round somebody in trouble the line will do, as long as it does not lead back into them.
        if (stricken) round = pick < o.place.d ? Math.min(pick, line) : Math.max(pick, line);
        else want = pick - line;
      }
    }
  }
  limit = nerve(s, c, limit, chased, keen, dt);
  if (since >= 0 && !want && !squeeze) {
    if (greets) want = clamp(me.place.d + s.home!.side * ALONGSIDE.out, -room, room) - line;
    else if (k === s.player && s.home) want = clamp(-s.home.side * sideHome(since) * room + (s.home.weave ? weaves(since) : 0), -room, room) - line * Math.max(0, 1 - since / 2);
  }
  // Someone who has missed the bend goes to the outside of it, and someone who is covering it to the inside.
  if (c.wide) want = c.out * room - line;
  else if (c.guard && !want) want = -c.out * room * 0.55 - line;
  // A short shove past the car ahead, where there is a straight to use it on.
  let bends = 0;
  for (let q = 0; q <= 60; q += 10) bends = Math.max(bends, Math.abs(t.lineK[wrap(c.place.i + q, t.n)]));
  c.boost = clamp(c.boost + dt * (c.boosting ? -BOOST.burn : 0.025 + 0.06 * c.tow + (last ? KEPT_BACK : 0)), 0, 1);
  c.boosting = c.boost > 0 && bends < 0.0025 && c.vx > 40 && !c.finished && (c.boosting || (c.boost > 0.6 && follow < Infinity) || (c.boost > 0.6 && keen));
  if (s.duel?.dares && s.duel.car === k && c.vx > 30 && bends < 0.006 && c.boost > 0) c.boosting = true;
  if (c.boosting) limit *= 1.05;
  // And one who dares brakes later than they would by themselves.
  if (s.duel?.dares && s.duel.car === k && !c.wide && !c.twirl && follow === Infinity) limit *= LATER;
  if (squeeze) want = c.place.d + squeeze - line;
  if (s.time < 3 && s.mode === 'race') want = c.offset * 0.999;
  const pull = clamp(want - c.offset, -1, 1) * (want === 0 ? 1.5 : 3.4) * clamp(c.vx / 25, 0.05, 1);
  c.offset += pull * dt;
  // It has weight sideways too: it steers for where it wants to be in a moment, and changes its mind no faster than a car can.
  if (round !== null && !squeeze && !c.wide) c.offset = clamp(round, -room, room) - line;
  let to = clamp(line + c.offset, -room, room);
  // Whoever comes out of the pits at the same moment gets a car's width and a half of the road, and nothing else: no lift and no wave through.
  const bold = s.duel?.dares && s.duel.car === k ? gapTo(c.place.s, me.place.s, t.length) : null;
  if (beside !== null && !c.wide) {
    const theirs = c.place.d + beside;
    const inside = insideOf(t);
    // One who dares picks a side of them and is seen to: the inside, if there is road there and time to be over before they are caught.
    if (bold !== null && !s.duel!.goes) {
      const side = me.place.d - c.place.d;
      const [close, far] = [bold - OVER_BEHIND, Math.abs(theirs + inside * 3.1 - c.place.d)];
      s.duel!.goes = -side * inside > 0 || (close > 0 && Math.abs(theirs + inside * 3.1) < room && far / 4.5 + 0.3 < close / Math.max(1, c.vx - me.vx)) ? inside : (-inside as 1 | -1);
    }
    const goes = bold !== null && bold > OVER_BEHIND ? s.duel!.goes! : 0;
    // Everybody else stays on the side they are on, and comes no nearer than they are.
    to = clamp(goes ? theirs + goes * 3.1 : beside > 0 ? Math.min(to, theirs - 3.1, c.place.d) : Math.max(to, theirs + 3.1, c.place.d), -room, room);
    c.offset = to - line;
  } else if (c.cede && !walled && !c.wide) {
    const pits = pitSide(t);
    to = pits * Math.max(-room, Math.min(pits * to, keeps ? Math.min(0, pits * c.place.d) : t.half - 1.7 - 3.1));
    c.offset = to - line;
  }
  if (!c.boxing && (to > most || to < least)) {
    to = clamp(to > most ? most : least, -room, room);
    c.offset = to - line;
    // Leant on with no road left, whoever is not in front lets go of it, as anybody would. One who is in front drives on out of it,
    // and so does anybody beside a player who has all but stopped, or the two of them stand there for good.
    if ((most < -room || least > room) && gapTo(c.place.s, me.place.s, t.length) > -2) limit = Math.min(limit, Math.max(STROLL, me.vx - 3));
  }
  // Off the line there is less grip, as there is for the player. Whoever covers the inside has braked for it: with the whole of that taken off them they were passed more often than those who drove on.
  limit *= 1 - clamp(Math.abs(c.place.d - line) / 5, 0, 1) * Math.min(1, Math.abs(t.lineK[c.place.i]) * 110) * (c.guard ? HELD : 0.13);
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
    const launch = s.time < 4 ? getaway(c) : 1;
    ax = Math.min(driveForce(c.spec, c.vx) * launch * c.hurt.power + (c.boosting ? BOOST.shove * (s.duel?.dares && s.duel.car === k ? 1 : 0.6) : 0) - air - 9.81 * t.grade[c.place.i], (target - c.vx) * 6 + 1);
    c.brake = 0;
    c.throttle = clamp(ax / 8 + 0.35, 0, 1);
  }
  c.vx = Math.max(0, c.vx + ax * dt);
  c.ax += (ax - c.ax) * Math.min(1, dt * 10);
  turnsOver(c, dt);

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

/** Seconds after somebody has come out of the pits in which they are still given their half of the road: the first bend is often in them. */
const SETTLES = 4;
/** And until they are out of that bend, if it is not too far off, s and m; or, for whoever is still beside them, until the two have come apart. */
const [AT_MOST, OUT_OF_IT, LEVEL_WITH] = [12, 90, 7];
const settling = (s: Session, o: Racer, gap: number): boolean => {
  const since = s.time - o.joined;
  return since < SETTLES || (since < AT_MOST && (Math.abs(gap) < LEVEL_WITH || fromLine(s.track, o.place.s) < firstBend(s.track) + OUT_OF_IT));
};

/** Seconds between two cars at the end of the way out at which they are side by side there, or near enough. */
const BESIDE = 0.5;
/** Seconds ahead that a rival looks for where somebody who is swinging across the road will be: as long as it takes to move over for them. */
const CROSSES = 0.8;
/** Metres a rival has to be in front for the other to be the one that gives way when there is no road for both of them. */
const LEVEL = -1.5;
/** m/s² that is a lift, and what a rival makes room with as long as there is time. */
const LIFT = 12;
/**
 * How fast a rival may go for somebody coming on to the road in front of it. As fast as it likes, as long as there is a car's
 * width between the way they are going and where it can be itself: a car on the other side of the road is no reason to brake.
 */
function makesRoom(s: Session, c: Racer, j: number, room: number): number {
  const o = s.cars[j];
  const gap = gapTo(c.place.s, o.place.s, s.track.length);
  if (gap < LEVEL) return Infinity;
  const side = o.place.d - c.place.d;
  const from = Math.sign(side) || 1;
  // Only the time it takes to be by them counts.
  const near = Math.abs(nears(s, c, j, Math.min(1.1, (gap + CAR_LENGTH) / Math.max(1, c.vx - o.vx))));
  // What it can still give way by itself in that time.
  const give = clamp(room + from * c.place.d, 0, 2.2);
  if (near + give > 2.7 && Math.abs(side) > 2.35) return Infinity;
  const clear = gap - CAR_LENGTH;
  // From the other side of the road there is time to lift. In front of its nose they are followed at a distance, for whoever is new to it brakes early.
  // While they are on the brakes there is less to be had by a lift.
  const lift = clear < 5 ? clear - 5 : Math.sqrt(2 * Math.max(3, LIFT + 0.3 * Math.min(0, o.ax)) * (clear - 5));
  // Beside them it never stands on the brakes, unless there is no time left for anything else.
  if (Math.abs(side) > 2.7) return Math.max(o.vx + lift, clear > 2 && clear > 0.5 * (c.vx - o.vx) ? c.vx - LIFT / 5 : 0);
  const brakes = j === s.player ? Math.min(0, o.ax) * LIGHTS : 0;
  return o.vx + Math.max(-8, Math.min(lift, clear - 7)) + brakes;
}

/** How far across the road from a rival somebody coming on to it is about to be, on the side of it that they are on. */
function nears(s: Session, c: Racer, j: number, soon = CROSSES): number {
  const side = s.cars[j].place.d - c.place.d;
  const from = Math.sign(side) || 1;
  return from * Math.max(Math.min(0.3, Math.abs(side)), Math.abs(side) + Math.min(0, across(s, j) * from) * soon);
}

/** By how many seconds a car on the road will be at the end of the way out before one that is on it, less than nought when it is after; Infinity where that is nobody's business. */
function aheadAtExit(t: Track, c: Racer, o: Racer): number {
  const L = laneOf(t);
  const [u, v] = [fromLine(t, c.place.s), fromLine(t, o.place.s)];
  if (v < L.out || u > L.on + 8 || u < L.out - 160) return Infinity;
  return (L.on - v) / Math.max(18, o.vx + 5) - (L.on - u) / Math.max(20, c.vx);
}

/** Seconds a rival's spin takes. */
const TWIRL = 1.9;

/** Metres behind a rival within which the player is on its tail, and how many times likelier a mistake gets at most for having them there corner after corner. */
const HOUNDS = 20;
const CRACKS = 10;
/** What counts as still being there, corner by corner, and the most corners of it that are remembered: each one further back takes one off again, and not all of them. */
const CLINGS = 30;
const MOST_HOUNDED = 5;
/** Seconds before a bend at which a rival makes its one move over to the inside of it, how near and how much faster the player has to be, s and m/s, and the least it has to slow for. */
const [MOVES, THREAT, CATCHING, SLOWS] = [2.6, 0.8, 0.5, 0.82];
/** What the tight line costs somebody who has chosen it, of the 0.13 it costs anybody else. */
const HELD = 0.04;
/** How many of them do. */
const DEFENDS = 0.75;
/**
 * One move and no more: on the straight before a slow bend, for a player who is coming, over to the inside and there until the bend is
 * turned into. The outside is left open.
 */
function cover(s: Session, c: Racer, pressed: boolean): void {
  const t = s.track;
  const me = s.cars[s.player];
  if (c.guard || c.twirl || c.wide || c.vx < 30 || Math.abs(t.lineK[c.place.i]) > 0.003) return;
  const back = gapTo(me.place.s, c.place.s, t.length);
  if (!pressed && (s.demo || me.pit || me.finished || back < CAR_LENGTH || back > THREAT * c.vx || (back > HOUNDS && me.vx < c.vx + CATCHING))) return;
  let at = -1;
  let far = Infinity;
  for (let k = 0; k < t.corners.length; k++) {
    const m = gapTo(c.place.i, t.corners[k].apex, t.n) * DS;
    if (m <= 0 || m >= far) continue;
    at = k;
    far = m;
  }
  if (at < 0 || at === c.covers || far > MOVES * c.vx + 20 || far < 60) return;
  const q = t.corners[at];
  c.covers = at;
  if (c.profile[q.apex] > SLOWS * c.vx || s.rng() > DEFENDS) return;
  c.out = -Math.sign(t.lineK[q.apex] || 1);
  // Slowing down for it makes the way there longer than it looks.
  c.guard = clamp((far - 15) / (0.75 * c.vx), 1, 3.5);
}

/** The mistakes a rival makes and the ground it defends, thought about once a corner. Returns what is left of its speed. */
function nerve(s: Session, c: Racer, limit: number, chased: number, keen: boolean, dt: number): number {
  const t = s.track;
  c.wide = Math.max(0, c.wide - dt);
  c.twirl = Math.max(0, c.twirl - dt);
  c.guard = Math.max(0, c.guard - dt);
  c.lock = Math.max(0, c.lock - dt * 2);
  if (s.mode === 'race' && s.time > 12 && !c.finished && !c.boxing) {
    let near = -1;
    for (let q = 0; q < t.corners.length && near < 0; q++) {
      const gap = gapTo(c.place.i, t.corners[q].apex, t.n);
      if (gap > 0 && gap * DS < 25 + c.vx * 1.1) near = q;
    }
    if (near >= 0 && near !== c.corner) {
      c.corner = near;
      if (!c.twirl) c.out = -Math.sign(t.lineK[t.corners[near].apex] || 1);
      const me = s.cars[s.player];
      const back = gapTo(me.place.s, c.place.s, t.length);
      c.hounded = back > 0 && back < CLINGS && !me.pit && !s.demo ? Math.min(c.hounded + 1, MOST_HOUNDED) : Math.max(0, c.hounded - 1);
      // The less gifted, the wet and somebody in the mirrors all make it likelier, and somebody who will not go away most of all.
      const slip = 0.005 * (1.75 - c.entry.driver.skill) * (chased < 13 ? 2.2 : 1) * (t.def.wet ? 1.8 : 1) * Math.min(CRACKS, 1 + 2.5 * Math.max(0, c.hounded - 1));
      const luck = s.rng();
      if (luck < slip) {
        c.lock = 1;
        c.wide = 1.5;
        if (luck < slip * (t.def.wet ? 0.3 : 0.12)) c.twirl = TWIRL;
      }
    }
    cover(s, c, keen && chased < 16);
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
      // A lap may end before it has been paid for: it is judged now, and what is still owed at the end of a qualifying lap goes on its time.
      if (player && (s.mode === 'quali' || lap >= s.laps || s.cars.some(o => o.finished))) charge(s, c, judge(s.limits, now), events);
      const time = now - c.lapStart + (s.mode === 'quali' ? c.owed : 0);
      c.lastLap = time;
      // Only where records and medals are at stake: a void qualifying lap would leave no time at all.
      const clean = !player || s.mode !== 'trial' || s.cleanLap;
      // Nor is a lap in a race a best one while it still has something to answer for.
      const best = clean && !(player && s.mode === 'race' && (c.owed > 0 || !Number.isNaN(s.limits.from))) && (!c.bestLap || time < c.bestLap);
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
        // Over the line in the lane with the box behind or out of reach: straight on.
        if (c.pit?.phase === 'in' && !c.pit.drawn) c.pit.phase = 'out';
        // The car drives itself from here on, and takes over from whatever the player had it doing.
        const turned = c.a - Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
        c.drift = across(s, k);
        c.slant = Math.atan2(Math.sin(turned), Math.cos(turned));
        c.offset = c.place.d - sampleAt(t, t.line, c.place.s);
      }
      c.finished = now;
      if (s.mode === 'quali') c.owed = 0;
      if (k === s.player && s.mode === 'race' && !s.demo) s.home = mateOf(s.track, s.cars, k, s.foe);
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

/** When a car that has finished is taken to have crossed the line: later than it did by whatever it still owed there. */
export const flagTime = (c: Racer): number => c.finished + c.owed;
/** Laps a car will have when it stops: everyone does at their next crossing once the flag is out. */
export const fullLaps = (c: Racer): number => (c.finished ? c.lap : c.lap + 1);
/**
 * When a car is home: its flag time if it has had the flag, else when it will be there if it goes on as the field does, with what it
 * still has to do in the pits. By its own speed at that moment, one in a slow corner or in its box would be given a place for it or lose one.
 */
export function homeAt(s: Session, c: Racer): number {
  if (c.finished) return flagTime(c);
  const line = fullLaps(c) * s.track.length;
  const takes = (from: number, to: number): number => clocked(s.clock, s.track.length, to) - clocked(s.clock, s.track.length, from);
  if (!c.pit) return s.time + takes(c.dist, line);
  // The limit holds as far as the way out and not for the lap beyond it, and a box on the far side of the line is no business of this lap's.
  const u = fromLine(s.track, c.place.s);
  const out = clamp(c.dist + laneOf(s.track).on - u, c.dist, line);
  const due = c.pit.phase === 'stop' ? c.pit.left : c.pit.phase === 'in' && c.dist + boxAt(TEAMS[c.entry.team].rank) - u < line ? stopTime(jobs(c.health)) : 0;
  return s.time + Math.max(takes(c.dist, out), (out - c.dist) / PIT_LIMIT) + takes(out, line) + due;
}
/** The winner's time, which need not be known yet: somebody who is still out may be ahead of a finisher who owes. */
export const winnerTime = (s: Session, lead: Racer): number => homeAt(s, lead);

/** When each car is home, worked out once a frame and only while the player has the flag and owes time. */
const homes: number[] = [];
function leads(s: Session, a: number, b: number): boolean {
  const [p, q, { length }] = [s.cars[a], s.cars[b], s.track];
  // Whoever owes time at the flag has not beaten those who will be there inside it, or the places a cut won would be their own. Everybody goes by the one clock then, or three cars could each be in front of the next.
  if (homes.length) return fullLaps(p) > fullLaps(q) || (fullLaps(p) === fullLaps(q) && homes[a] < homes[b]);
  if (p.finished && q.finished) return p.lap > q.lap || (p.lap === q.lap && flagTime(p) < flagTime(q));
  return (p.finished ? p.lap * length : p.dist) > (q.finished ? q.lap * length : q.dist);
}

/**
 * By distance raced. A finisher's stops counting at the flag, so a car that was
 * lapped does not beat one still running with more of the race behind it.
 */
function rank(s: Session): void {
  const { cars } = s;
  ranks.length = cars.length;
  homes.length = 0;
  if (cars[s.player].finished && cars[s.player].owed) for (const c of cars) homes.push(homeAt(s, c));
  for (let k = 0; k < cars.length; k++) {
    let at = k;
    for (; at > 0 && leads(s, k, ranks[at - 1]); at--) ranks[at] = ranks[at - 1];
    ranks[at] = k;
  }
  for (let at = 0; at < ranks.length; at++) cars[ranks[at]].position = at + 1;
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
  const laps = Math.max(0, fullLaps(lead) - fullLaps(c));
  if (lead === c || laps) return { laps, seconds: 0 };
  if (c.finished || lead.finished) return { laps, seconds: homeAt(s, c) - winnerTime(s, lead) };
  return { laps, seconds: (lead.dist - c.dist) / Math.max(40, c.vx) };
}

/** By how many seconds the player won, or minus how many they were behind the winner: what `form.ts` learns from. */
export function wonBy(s: Session): number {
  const [first, second] = classification(s);
  if (first === s.player) return second === undefined ? 0 : behindWinner(s, second).seconds + behindWinner(s, second).laps * s.cars[first].bestLap;
  const back = behindWinner(s, s.player);
  return -back.seconds - back.laps * s.cars[first].bestLap;
}

/**
 * Seconds from one car to another, by how long the field takes over the road between them. By the follower's own speed at that
 * moment, a car in a slow corner or in its box would seem to be half a minute off, and the board would be out of order.
 */
export function timeGap(s: Session, ahead: number, behind: number): number {
  const at = (c: Racer): number => clocked(s.clock, s.track.length, c.dist);
  return at(s.cars[ahead]) - at(s.cars[behind]);
}

/** What part of the lap has gone by at the end of each sector, for a car that drives this profile. */
export function sectorShares(t: Track, v: Float32Array): number[] {
  const ends = Array.from({ length: SECTORS }, () => 0);
  for (let i = 0; i < t.n; i++) ends[Math.min(SECTORS - 1, Math.floor((i / t.n) * SECTORS))] += 1 / v[i];
  for (let k = 1; k < SECTORS; k++) ends[k] += ends[k - 1];
  return ends.map(e => e / ends[SECTORS - 1]);
}

/** What the rivals find for one lap on their own and have not got for a whole race. Without it the best hands there are took every pole, and then had nobody in front of them. */
const ONE_LAP: Record<Difficulty, number> = { rookie: 1.03, pro: 1.08, ace: 1.06 };
/** Qualifying times for the rivals, from the same profiles they race on, so that a grid is earned against the pace the race will be run at. */
export function rivalLap(track: Track, entry: Entry, difficulty: Difficulty, rng: () => number, pace?: number): number {
  const wet = Boolean(track.def.wet);
  const v = speedProfile(track, specFor(entry.team, wet), rivalPace(difficulty, wet, pace) * ONE_LAP[difficulty] * skillPace(entry.driver) * (entry.form ?? 1) * liking(entry.driver, track));
  return profileTime(track, v) * (0.998 + 0.008 * rng());
}
