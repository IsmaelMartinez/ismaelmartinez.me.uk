/** Where the player watches from. */
import { OPENING, VIEWS, type View } from '../views';
import * as THREE from 'three';
import { BESIDE, createBeside, roomBeside } from '../beside';
import { bares, cornerOf, glanceOf, HUBS, lands, shoved, smooth, snagOf, tinkers, workClock, type P3, type Plan } from '../change';
import { planOf } from '../damage';
import { blowAt, blowFrom, kerbOf, kerbSeen, pushAt, thump } from '../feel';
import { comesOn, facingAt, PAST, seesAlong, takeAt, WALL_AT, type Beat } from '../home';
import { boxAt, fromLine, pitSide, pitWall } from '../pits';
import { knocks, THUMPS } from '../pitsound';
import { type PitStop, type Racer } from '../race';
import { SNAGGED, takeOf, turned, TURNS, type Take } from '../story';
import { TEAMS } from '../teams';
import { cutOf, seatLook, type Look } from '../showcase';
import { DS, gapTo, groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

export { takeOf, turned, TURNS };

export { OPENING, VIEWS, type View };

interface Mount {
  back: number;
  up: number;
  look: number;
  lookUp: number;
  fov: [number, number];
  /** How far the camera lags the car's heading; zero is bolted on. */
  lag: number;
}

const MOUNTS: Record<View, Mount> = {
  // High enough to see whoever is close in front over one's own airbox, wheels and all.
  chase: { back: 6.1, up: 2.55, look: 9, lookUp: 0.65, fov: [52, 74], lag: 0.6 },
  low: { back: 4.5, up: 1.32, look: 12, lookUp: 0.8, fov: [56, 82], lag: 0.45 },
  pod: { back: 0.98, up: 1.22, look: 16, lookUp: 0.35, fov: [64, 84], lag: 0 },
  cockpit: { back: 0.13, up: 0.815, look: 20, lookUp: -1.6, fov: [64, 79], lag: 0 }
};

/** What the views from behind the car open up to for its box, so that the crew and the board are in the picture. */
const OPEN = { back: 7.5, up: 3.05, look: 7, lookUp: 0.55, fov: 50 };

/**
 * The pictures of a stop from outside the car, measured from the middle of it: ahead, up, and towards the garage. All of them
 * are clear of the gantry and higher than anybody's head. A wing is seen from over the car itself, between the two air hoses:
 * from beyond it there is nothing to see but the backs of those who are changing it. `by` is how far they drift over a whole stop,
 * and `fov` what it narrows from and to.
 */
export interface Shot {
  from: P3;
  by: P3;
  to: P3;
  fov: [number, number];
  /** Made for a screen that is taller than it is wide, and not another one opened up: nothing about it is changed on the way. */
  tall?: true;
}
export const SHOTS = {
  // From below the booms of the gantry, which would be a black bar across it.
  wheels: { from: [3.8, 2.9, -4.6], by: [-0.6, 0, 0], to: [0.1, 0.4, 0.4], fov: [40, 40] },
  nose: { from: [-0.3, 2.75, -0.7], by: [0, 0, 0], to: [2.4, 0.4, 0.15], fov: [50, 42] },
  // Straight down the back of the car, so that whoever is at either end of the wing is beside it and nobody's back is before it.
  tail: { from: [0.55, 2.8, -0.22], by: [0, 0, 0], to: [-2.25, 0.62, 0], fov: [48, 40] },
  // The same from a step further forward, for a stop in which somebody is at the engine with a wing to do at either end: he is in it as well.
  both: { from: [0.75, 2.9, 0.05], by: [0, 0, 0], to: [-1.95, 0.6, 0], fov: [50, 44] },
  // Over the shoulder of the car at whoever is at the engine: his face, his hands and what is under them.
  engine: { from: [0.8, 2.35, 1.15], by: [0, 0, 0], to: [-0.98, 0.78, -0.05], fov: [50, 42] },
  // And what is done to it through the lid in its cover, for whoever is at that from the lane: over his arms, from ahead of him. Turned over for one on the other side.
  hatch: { from: [0.62, 1.95, -0.62], by: [0, 0, 0], to: [-0.98, 0.78, -0.27], fov: [48, 42] },
  // Measured from the middle of the hub it is about, towards that end of the car and outwards from it: over the car at their faces, with what is broken in between.
  corner: { from: [-0.95, 1.6, -1.35], by: [0.1, 0, 0], to: [0.12, 0.13, 0.32], fov: [57, 47] },
  // A car that stopped short, from over its own nose: at the faces of those who lean on its tail. One that went too far is seen the same way from the other end.
  push: { from: [1.45, 1.95, -0.2], by: [0, 0, 0], to: [-2.5, 0.55, 0], fov: [52, 52] },
  // Down over the nose, with all four of them at it at once.
  above: { from: [3.35, 2.8, 0.15], by: [-0.25, 0, 0], to: [0.2, 0.3, -0.05], fov: [61, 51] }
} satisfies Record<string, Shot>;
/** The same for a phone held upright: along the car and steeply down, so that it runs up the picture with whoever is at it on either side. From above the front wheels would be off both sides of it. */
export const TALL: Record<Exclude<keyof typeof SHOTS, 'above' | 'both'>, Shot> = {
  // Under the booms of the gantry, or one of them is across the car and everybody at it.
  wheels: { from: [4.4, 2.95, -0.95], by: [-0.45, 0, 0], to: [0.75, 0.25, 0.02], fov: [72, 69], tall: true },
  nose: { from: [-0.86, 3.05, -0.1], by: [0, 0, 0], to: [2, 0.42, 0.05], fov: [64, 59], tall: true },
  tail: { from: [0.92, 3.05, -0.1], by: [0, 0, 0], to: [-2.35, 0.62, 0.05], fov: [62, 56], tall: true },
  engine: { from: [0.9, 2.7, 0.75], by: [0, 0, 0], to: [-0.95, 0.75, 0.02], fov: [58, 52], tall: true },
  hatch: { from: [0.55, 2.35, -0.5], by: [0, 0, 0], to: [-0.98, 0.72, -0.3], fov: [56, 50], tall: true },
  push: { from: [0.9, 2.9, -0.5], by: [0, 0, 0], to: [-2.5, 0.5, 0.05], fov: [62, 62], tall: true },
  // Low enough for the faces of men who crouch and look down, turned so that both of them are in it.
  corner: { from: [-0.7, 1.6, -1.15], by: [0, 0, 0], to: [-0.07, 0.35, 0.35], fov: [68, 62], tall: true }
};

/** How far the driver's head goes round for a look in the mirror, radians. */
const GLANCE = 0.16;
/** The most that a wheel going home or a jack moves the driver's head. */
const NUDGE = 0.004;
/** Where that is seen from. A corner's is measured from its hub and turned over for the lane's side and for the back; `way` is which way a car is being pushed. */
export function shotOf(take: Exclude<Take, 'own'>, tall: boolean, plan: Plan, turn = 0, way = 1): Shot {
  if (take === 'engine' && !bares(plan)) {
    const [it, s] = [(tall ? TALL : SHOTS).hatch, tinkers(plan) < 0 ? 1 : -1];
    return { ...it, from: [it.from[0], it.from[1], s * it.from[2]], to: [it.to[0], it.to[1], s * it.to[2]] };
  }
  const shot: Shot = tall && take !== 'above' ? TALL[take] : take === 'tail' && plan.engine && plan.front !== 'fine' ? SHOTS.both : SHOTS[take];
  const ends = ([x, y, z]: P3): P3 => [way * x, y, z];
  if (take === 'push') return { ...shot, from: ends(shot.from), to: ends(shot.to) };
  if (take !== 'corner') return shot;
  const lame = cornerOf(plan);
  const hub = HUBS[lame < 0 ? turned(turn, tall).w : lame];
  const s = Math.sign(hub[2]);
  const end = Math.sign(hub[0]);
  const put = ([x, y, z]: P3): P3 => [hub[0] + end * x, hub[1] + y, hub[2] + s * z];
  return { ...shot, from: put(shot.from), by: [end * shot.by[0], shot.by[1], s * shot.by[2]], to: put(shot.to) };
}

/** Seconds after the flag for which the player is ridden with, whatever place it was, and how near another car may be to that without being in the way of it, m. */
export const HOMEWARD = 2.5;
const RIDDEN = 7;
/** Where between its slow and its fast width the view is held for whoever has asked for less motion. */
const CALM_WIDE = 0.4;
/**
 * The pictures of the way home for whoever is on the podium: the car as it comes, the driver from as near as one gets, low beside him or over the
 * nose, and low behind the rear wheel with the road before him. `as` how far round from the nose it stands and how much further it goes, how far
 * off and by how much nearer, how high it is and looks, and the lens.
 */
const RIDES: Record<'comes' | 'driver' | 'level' | 'nose' | 'behind' | 'rival', readonly [number, number, number, number, number, number, number]> = {
  comes: [0.42, 0.5, 4.3, -1.1, 1.36, 0.84, 36],
  driver: [0.38, 0.22, 2.55, -0.3, 1.34, 0.9, 36],
  level: [1.12, 0.38, 2.75, -0.25, 1.06, 0.87, 38],
  nose: [0.1, 0.12, 3.7, -0.6, 1.3, 0.84, 34],
  behind: [2.12, -0.34, 4.4, -0.5, 0.96, 0.82, 38],
  // Past the player at whoever is beside them.
  rival: [0.98, 0.16, 3.9, 0, 1.22, 0.82, 42]
};
type Ride = keyof typeof RIDES;
/** What there is beside the road to be filmed with them: the marshals' post they come by, on which side the people sit, how far the car comes, and on which side somebody has drawn alongside. */
export interface Sights { post?: { i: number; side: 1 | -1 } | null; stand?: -1 | 0 | 1; /** How far they come while this one is on, metres. */ on?: number; beside?: -1 | 0 | 1 }
/** From beside the pit wall, back along it: how far past the team on it, how far out from it, how high, and the lens; and how far out from the wall it looks, so that the car comes by on the one side of them. */
const AT_WALL = { on: 8.6, off: 4.6, up: 1.55, fov: 46, by: 2.9 };
/** From the air, low by a helicopter's measure: ahead, to the side and up, and the lens. */
const ALOFT = { ahead: 20, out: 9, up: 8.5, fov: 17 };
/** With the people behind them, from the other side of the road; and by the marshals, over the wall and a little further on. */
const [FACING, POSTED] = [{ up: 1.25, fov: 36 }, { on: 3.4, in: 1.5, up: 1.95, fov: 44 }];
/** From far up the road through a long lens: how far off it stands and by how much nearer it comes, how high it is, and the lens. */
const AFAR = { ahead: 27, comes: -3, up: 0.75, fov: 9 };
/** Whether the road before that car runs straight enough, for long enough, to be seen down the length of it, and nobody on it. Pure. */
export function clearAhead(t: Track, c: Racer, cars: readonly Racer[]): boolean {
  const on = Math.ceil((AFAR.ahead + c.vx * 2.8) / DS);
  for (let n = 0; n < on; n += 2) if (Math.abs(t.k[(c.place.i + n) % t.n]) > 0.006) return false;
  return cars.every(o => {
    const gap = gapTo(c.place.s, o.place.s, t.length);
    return o === c || o.pit || gap < 1 || gap > 60;
  });
}
const CROWDS = { ahead: 11, behind: 6, wide: 1.4 };
/** Whether somebody else will come between a camera beside the road there and the car it is for, within the next second. Pure. */
export function between(t: Track, s: number, d: number, c: Racer, cars: readonly Racer[]): boolean {
  const far = gapTo(c.place.s, s, t.length);
  return cars.some(o => {
    if (o === c || o.pit) return false;
    for (const soon of [0, 0.5, 1]) {
      // Of the way from the camera to the player: how far along it they are, and how far off it.
      const reach = far - c.vx * soon;
      const gap = gapTo(c.place.s, o.place.s, t.length) + (o.vx - c.vx) * soon;
      if (reach < 12 || gap < 3 || gap > reach) continue;
      if (Math.abs(o.place.d - (c.place.d + ((d - c.place.d) * gap) / reach)) < 1.5) return true;
    }
    return false;
  });
}
/** On which side of the car, going home, there is room for a camera and nobody in front of it: the one with more road first, and nought for neither. Pure. */
export function clearSide(t: Track, c: Racer, cars: readonly Racer[]): -1 | 0 | 1 {
  const first = c.place.d > 0 ? -1 : 1;
  const other = first < 0 ? 1 : -1;
  return clearOn(t, c, cars, first, HOMEWARD) ? first : clearOn(t, c, cars, other, HOMEWARD) ? other : 0;
}
/** Whether the wall on that side leaves a camera its place for so many metres on, wherever the car goes between where it is and the racing line, and a little to spare. Pure. */
function roomOn(t: Track, c: Racer, side: -1 | 1, on: number): boolean {
  const walls = side < 0 ? t.wallL : t.wallR;
  for (let n = 0; n * DS <= on; n += 2) {
    const i = (c.place.i + n) % t.n;
    if (walls[i] - Math.max(side * c.place.d, side * t.line[i]) < 5) return false;
  }
  return true;
}
/** The same for one side and the next so many seconds. */
function clearOn(t: Track, c: Racer, cars: readonly Racer[], side: -1 | 1, soon: number): boolean {
  if ((side < 0 ? t.wallL : t.wallR)[c.place.i] - side * c.place.d < 4) return false;
  return !cars.some(o => {
    if (o === c || o.pit) return false;
    const gap = gapTo(c.place.s, o.place.s, t.length);
    // Where they will be by the end of it too.
    const then = gap + (o.vx - c.vx) * soon;
    return Math.max(gap, then) > -CROWDS.behind && Math.min(gap, then) < CROWDS.ahead && (o.place.d - c.place.d) * side > -CROWDS.wide;
  });
}

/** From the front row to the first of those, m, and how far to one side it has slid by the end of it. */
const FAR = { ahead: 46, slides: 0.6, up: 0.85, fov: 7.2 };
/** The next two, three of each to choose from: measured from the car they are of as a pit stop's are, but outwards to the middle of the road, where nobody is parked. */
interface Close {
  from: P3;
  by: P3;
  to: P3;
  fov: number;
}
const FRONTS: readonly Close[] = [
  // Over the front wheel and down the whole of its side of the grid.
  { from: [3.5, 0.45, 2.0], by: [-0.25, 0, 0], to: [-0.4, 0.5, 0.15], fov: 38 },
  { from: [2.5, 0.5, 2.7], by: [-0.45, 0, 0], to: [0.1, 0.5, 0], fov: 42 },
  // Straight at the nose, from the ground.
  { from: [4.9, 0.38, 0.75], by: [0, 0.05, -0.35], to: [0, 0.55, 0], fov: 28 }
];
const FOES: readonly Close[] = [
  { from: [-4.3, 0.72, 2.3], by: [0.25, 0, 0], to: [0.1, 0.5, 0], fov: 34 },
  { from: [-3.0, 0.5, 2.5], by: [0.5, 0, 0], to: [-0.3, 0.5, 0], fov: 42 },
  { from: [-5.4, 0.55, 0.8], by: [0, 0.05, -0.3], to: [0.5, 0.55, 0], fov: 25 }
];

/** The film behind the menu is of the car as much as of the road: two of its pictures ride along, one low beside it and one over the driver's shoulder. Their numbers are those `tv` gives its shots. */
const [LEVEL, ABOARD] = [3, 4];
const FILM = [LEVEL, 0, 1, ABOARD, 2] as const;
/** For how long each of them rides, s. */
const RIDE = 4.2;
/** How far beyond a scaffold the car is let go of, m, and for how long it is filmed from the air, s. */
const GONE_BY = 75;
const IN_THE_AIR = 4.5;
/** Whether any of the road is under a roof, or close to the mouth of one, for `far` metres from `s` on. */
const roofed = (t: Track, s: number, far: number): boolean => {
  if (!t.def.tunnel) return false;
  const [from, to] = t.def.tunnel;
  const ahead = gapTo(s, from - 15, t.length);
  return ahead <= 0 ? ahead + to - from + 30 > 0 : ahead < far;
};
/** The longest lens there is beside a road, degrees, and how much of a car's length stands above and below it there. */
const LONGEST = 6;
const ROOM = 3.3;

export interface Rig {
  camera: THREE.PerspectiveCamera;
  view: View;
  /** How far the jacks have the car off the ground, for whoever is sitting in it. */
  lift: number;
  /** The picture just taken is from the car itself, and goes where that goes: for `stage.frame`, which takes it back. */
  aboard: boolean;
  kick(force: number): void;
  /** Less motion has been asked for: set before the frame, and may change at any of them. */
  calm: boolean;
  /** Follow the car; `behind` looks over the shoulder. */
  follow(t: Track, c: Racer, dt: number, behind: boolean): void;
  /**
   * The director, for replays and the title: trackside cameras, a scaffold and
   * a helicopter, cutting between them as the car goes by. True on a cut.
   */
  tv(t: Track, c: Racer, dt: number): boolean;
  /** Before the start: the grid, two cars of it, the second of them `foe` or whoever is next to the player, then round the player's own into the driving view. `u` runs 0 to 1, `luck` is which pictures; true on a cut. */
  intro(t: Track, c: Racer, u: number, of?: { cars: readonly Racer[]; luck: number; foe: Racer | null }): boolean;
  /** How many stops it has shown, from somewhere: which of `TURNS` is next. */
  turn: number;
  /** The stop: the crew's work from over the lane, between the player's own view of it coming and going. `u` runs 0 to 1 over it; true on a cut. */
  box(c: Racer, u: number, pits: 1 | -1, t: Track, dt?: number): boolean;
  /** The way home, in the pictures of `planRide` in `home.ts`, or in one from just ahead of the car. `u` seconds since the flag; true on a cut. */
  salute(t: Track, c: Racer, u: number, dt: number, plan?: readonly Beat[], of?: Sights): boolean;
  /** A car standing at its box, a part of it at a time and then the whole. `u` seconds in; true on a cut. */
  garage(c: Racer, u: number, pits: 1 | -1): boolean;
  /** The same as somebody turns it: a picture out of `showcase.ts`. */
  pose(c: Racer, look: Look, pits: 1 | -1): void;
  /** Put there by hand, for a photograph. */
  still(from: P3, to: P3, fov: number): void;
  /** Whether a tree, a bridge or a hoarding stands in the way of a camera put there; set with each circuit. */
  leafy: (x: number, z: number) => boolean;
  snap(): void;
  /** Whether the camera is inside the driver's helmet, wherever the player last chose to sit: the pictures from outside have a driver in them. */
  seated(c: Racer): boolean;
  /** Another circuit or another field: the director starts afresh. */
  forget(): void;
}

/** For as long as the page is open, whatever becomes of the rig, and another one first each time. */
let shown = Math.floor(Math.random() * TURNS.length);

/** For somebody beside the car as it comes out of the pits: how far the camera goes back, and how far to that side it looks, metres. */
const STEPS = { back: 1, looks: 2.2 };

/** How far down the view from behind looks beyond what it does on a wide screen, on a phone held upright. */
const DIPS = 0.105;

/** Who is on the road, as whoever draws the cars tells the camera they are drawn for. */
const about = new WeakMap<THREE.Camera, readonly Racer[]>();
const whose = new WeakMap<THREE.Camera, Racer>();
export function attend(camera: THREE.Camera, cars: readonly Racer[], me?: Racer): void {
  about.set(camera, cars);
  if (me) whose.set(camera, me);
}
/** How deep in somebody's wake whoever this camera follows is, 0 to 1. */
export const wakeOf = (camera: THREE.Camera): number => whose.get(camera)?.tow ?? 0;

/** For whoever has no plan. */
const ALONE: readonly Beat[] = [{ at: 0, as: 'comes' }];

export function createRig(): Rig {
  /** Whether less motion has been asked for. Then nothing here shakes, swings or breathes, and the films stand still. */
  let calm = false;
  const beside = createBeside(BESIDE.seen);
  let filmed: PitStop | null = null;
  /** Which of `TURNS` this one has. */
  let tells = 0;
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.12, 9000);
  let heading = 0;
  let slope = 0;
  let zoom = 60;
  let shake = 0;
  /** The last knock: how hard, how long ago, and which way it went, once somebody has looked. */
  const blow = { force: 0, age: 9, way: [0, 0] as [number, number], known: true };
  /** Seconds since the boost came on, and blocks of kerb gone over. */
  let pushed = 9;
  let boosting = false;
  let blocks = 0;
  let squat = 0;
  let sway = 0;
  let fresh = true;
  let clock = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const f3 = new THREE.Vector3();
  const spot = { s: -1, d: 0, h: 0, shot: -1, age: 0 };
  const last = { u: 1, now: -9 };
  /** Which picture of a new seat is on. */
  let picture = -1;
  const from = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const aim = new THREE.Quaternion();
  /** A close near plane costs depth precision at the horizon, where lines and kerbs then fight; only the cockpit needs one. */
  const lens = (fov: number, near: number): void => {
    camera.fov = fov;
    camera.near = near;
    camera.updateProjectionMatrix();
  };

  /** Where the one that stands beside the road on the way home has been put. */
  const spotted = new THREE.Vector3();
  const stood = (t: Track, s0: number, d: number, up: number): void => {
    const s = (s0 + t.length) % t.length;
    spotted.set(sampleAt(t, t.x, s) - sampleAt(t, t.tz, s) * d, groundY(t, s, d) + up, sampleAt(t, t.z, s) + sampleAt(t, t.tx, s) * d);
  };
  /** From one point beside a car at another, both measured ahead, up and to that side of it, on a road that climbs by `grade`. */
  const beheld = (c: Racer, from: P3, to: P3, grade: number, side: 1 | -1, a = c.a): void => {
    const put = (v: THREE.Vector3, [ahead, high, out]: P3): THREE.Vector3 =>
      v.set(c.x + Math.cos(a) * ahead - Math.sin(a) * out * side, c.y + high + grade * ahead, c.z + Math.sin(a) * ahead + Math.cos(a) * out * side);
    camera.up.set(0, 1, 0);
    put(camera.position, from);
    camera.lookAt(put(at, to));
  };

  let cutNow = false;
  let take: Take = 'own';
  /** How far the view has opened for the box, and how far it means to: the one follows the other, so that it neither starts nor stops with a jerk. */
  let open = 0;
  let opening = 0;
  /** Seconds since the car was let go from its box, and the crew's clock when the last picture of it was drawn. */
  let away = 9;
  let worked = 0;
  /** The seat, down and to the right, metres, and the crew's clock when it was last asked. */
  const nudge = [0, 0];
  let sat = 99;
  let saluting = false;
  /** Seconds since the flag that the player has been filmed from beside, and from which side nobody is in the way. */
  let home = 0;
  let free: -1 | 0 | 1 = 0;
  let side = 1;
  /** Which of the pictures of the way home is on. */
  let ride = 0;
  /** And whether it is one from far up the road. */
  let afar = false;

  const rig: Rig = {
    camera,
    leafy: () => false,
    view: 'chase',
    get turn() {
      return shown;
    },
    set turn(n) {
      shown = n;
    },
    lift: 0,
    aboard: false,
    get calm() {
      return calm;
    },
    set calm(on) {
      // A picture that flies or rides is over at once for somebody who has just asked for calm.
      if (on && !calm && spot.shot > 1) spot.s = -1;
      calm = on;
    },
    kick(force) {
      // The swing of it is worked out by whoever knows where the car is; only a little is left to tremble.
      shake = Math.min(1, shake + force * 0.12);
      if (blow.age < 0.25 && force < blow.force) return;
      blow.force = Math.min(1, 0.3 + force);
      blow.age = 0;
      blow.known = false;
    },
    snap() {
      // Not the director's spot: a cut calls this, and forgetting the spot there made every frame a cut.
      fresh = true;
    },
    seated: c => Math.hypot(camera.position.x - c.x, camera.position.y - c.y - MOUNTS.cockpit.up, camera.position.z - c.z) < 0.6,
    forget() {
      fresh = true;
      spot.s = -1;
      last.u = 1;
      picture = -1;
      blow.age = pushed = 9;
      open = opening = 0;
      away = 9;
      take = 'own';
      saluting = false;
      home = free = 0;
      beside.forget();
    },
    follow(t, c, dt, behind) {
      const m = MOUNTS[rig.view];
      take = 'own';
      saluting = false;
      clock += dt;
      const pace = clamp(c.vx / 90, 0, 1.1);
      const travel = c.a + (c.vx > 6 ? Math.atan2(c.vy, c.vx) : 0) * 0.55;
      if (fresh) beside.forget();
      beside.step(t, c, about.get(camera) ?? [], dt);
      if (fresh) {
        heading = c.a;
        slope = t.grade[c.place.i];
        zoom = m.fov[0];
        squat = sway = 0;
        // Whatever was going on before a cut is no news after it.
        pushed = 9;
        boosting = c.boosting;
      }
      if (c.boosting && !boosting) pushed = 0;
      boosting = c.boosting;
      pushed += dt;
      blocks = kerbOf(c) ? blocks + kerbSeen(c.vx) * dt : 0;
      if (!blow.known) blowFrom(t, c, about.get(camera) ?? [], blow.way);
      blow.known = true;
      blow.age += dt;
      const turn = Math.atan2(Math.sin(travel - heading), Math.cos(travel - heading));
      heading += turn * (m.lag ? 1 - Math.exp(-dt * (4.6 / m.lag)) : 1);
      if (!m.lag) heading = c.a;
      slope += (t.grade[c.place.i] - slope) * (1 - Math.exp(-dt * 7));
      // One view at every speed for whoever is calm, part way between the slow one and the fast.
      const want = calm ? m.fov[0] + (m.fov[1] - m.fov[0]) * CALM_WIDE : m.fov[0] + (m.fov[1] - m.fov[0]) * pace ** 1.7 + (c.boosting ? 7 : 0);
      zoom += (want - zoom) * (fresh ? 1 : 1 - Math.exp(-dt * (c.boosting && want > zoom ? 9 : pushed < 6 && want < zoom ? 3 : 4)));
      squat += ((calm ? 0 : clamp(c.ax * 0.016, -0.75, 0.3)) - squat) * (1 - Math.exp(-dt * 5));
      sway += (clamp(c.ay * 0.0011, -0.05, 0.05) * (calm ? 0.25 : 1) - sway) * (1 - Math.exp(-dt * 6));
      shake *= Math.exp(-dt * 5);
      fresh = false;
      const p = c.pit;
      // Open as the box comes near, and closed again well down the lane from it: the car goes away from whoever is watching, and
      // draws out a metre on them before they come after it.
      const past = p ? fromLine(t, c.place.s) - boxAt(TEAMS[c.entry.team].rank) : 0;
      const gone = p?.phase === 'out' ? past - p.off - (p.pushed ?? 0) : 0;
      const near = p?.phase === 'stop' ? 1 : p?.phase === 'in' && c.boxing ? 1 - smooth(12, 60, -past) : p?.phase === 'out' ? 1 - smooth(8, 45, gone) : 0;
      if (p?.phase === 'stop') away = 0;
      else if (p?.phase === 'out') {
        // It goes with a jerk, and whoever is watching is left standing for a moment.
        if (!away) shake = Math.max(shake, 0.25);
        away += dt;
      } else away = 9;
      const slack = calm ? 0 : (smooth(0, 3.5, gone) + 0.5 * smooth(0.5, 4, gone)) * (1 - smooth(12, 50, gone)) + 0.7 * (smooth(0, 0.36, away) - smooth(1, 2.4, away));
      // In the seat every wheel and either jack is felt, a few millimetres of it, down and towards where it is done.
      for (const n of [0, 1]) nudge[n] *= Math.exp(-dt * 13);
      if (p?.phase === 'stop' && !m.lag && !calm) {
        const e = workClock(p);
        for (const q of knocks(p, c.health, pitSide(t))) if (q.at > sat && q.at <= e && e - sat < 0.5) {
          const much = NUDGE * THUMPS[q.noise]! * q.level;
          nudge[0] = Math.min(NUDGE, nudge[0] + much);
          nudge[1] = clamp(nudge[1] + much * q.pan, -NUDGE, NUDGE);
        }
        sat = e;
      } else sat = 99;
      // The last moments of it the head comes down and nearer, and is then left behind.
      const crouch = calm ? 0 : p?.phase === 'stop' && !p.held ? 1 - smooth(0, 0.34, p.left) : p?.phase === 'out' ? 1 - smooth(0.05, 0.5, away) : 0;
      // And all through the count the picture closes in on the board, and lets go with the car.
      const leans = calm ? 0 : (p?.phase === 'stop' ? 1 - smooth(0.05, 1.15, p.left) : p?.phase === 'out' ? 1 - smooth(0.04, 0.4, away) : 0) * (camera.aspect < 0.75 ? 0.35 : 1);
      // From the seat the board goes up out of sight, unless the head goes with it.
      const chin = m.lag || behind ? 0 : p?.phase === 'stop' ? 1 - smooth(0.42, 1.2, p.left) : p?.phase === 'out' ? 1 - smooth(2, 22, gone) : 0;
      opening += (near - opening) * (1 - Math.exp(-dt * 5));
      open += (opening - open) * (1 - Math.exp(-dt * 5));
      const o = m.lag && !behind ? open : 0;
      const to = (a: number, b: number): number => a + (b - a) * o;

      const a = heading + (behind ? Math.PI : 0);
      const lie = behind ? -slope : slope;
      // On a phone held upright everybody at the box is off the sides of it as the car goes, but for a step back and up, looking down at them.
      const tall = o * (camera.aspect < 0.75 && p?.phase === 'out' ? smooth(0, 0.2, away) * (1 - smooth(0.9, 2.1, away)) : 0);
      // And while the arms go up for the count, or the two behind it, who come last, are not seen.
      const wide = o * (camera.aspect < 0.75 ? (p?.phase === 'stop' ? 1 - smooth(0.75, 1.15, p.left) : p?.phase === 'out' ? 1 - smooth(0.3, 1.2, away) : 0) : 0);
      // Coming out of the pits with somebody at their elbow: a step back and away from that side, and an eye on it, is what it takes to have them in the picture.
      // A phone held upright sees too little to the sides for that to show anything.
      const glances = m.lag && !behind && camera.aspect >= 0.75 ? beside.much : 0;
      const steps = glances ? glances * roomBeside(t, c, m.back, beside.side === 1 ? -1 : 1) * beside.side : 0;
      const back = m.lag ? to(m.back + squat, OPEN.back) + slack - (0.45 * crouch + 0.8 * leans) * o + 0.8 * tall + 2.6 * wide + STEPS.back * glances + (calm ? 0 : 0.32 * pushAt(pushed)) : m.back;
      const fx = Math.cos(a);
      const fz = Math.sin(a);
      // In the seat grass shakes the whole car, eye and all: only a little of it is left between the two, or the wheel jumps about in the picture.
      const buzz = pace ** 3 * 0.006 + (kerbOf(c) ? 0.004 : c.surface === 'road' ? 0 : c.surface === 'paving' ? 0.008 : 0.04) * (m.lag ? 1 : 0.35) * clamp(c.vx / 30, 0, 1) + shake * 0.12;
      const jx = calm ? 0 : Math.sin(clock * 71) * buzz;
      const rib = calm ? 0 : thump(blocks) * clamp(c.vx / 25, 0, 1);
      const jy = calm ? 0 : Math.sin(clock * 93 + 1.7) * buzz + 0.006 * rib;
      // Away from the blow, the eye and what it looks at alike, so that it is the whole picture that is knocked aside; less of it in the seat, where a head is held.
      const swing = calm ? 0 : blowAt(blow.age) * blow.force * (m.lag ? 1 : behind ? 0 : 0.35);
      const [along, over] = [0.12 * swing * blow.way[0], 0.12 * swing * blow.way[1]];
      const px = c.x - fx * back - fz * (jx + nudge[1] - steps);
      const pz = c.z - fz * back + fx * (jx + nudge[1] - steps);
      const py = c.y + to(m.up, OPEN.up - 0.95 * smooth(0.5, 4, gone) - 0.28 * crouch) + 0.4 * tall + 1.3 * wide - lie * back + (away < 1 ? 0 : jy) + (m.lag ? 0 : rig.lift + (behind ? 0.25 : 0)) - nudge[0];
      camera.position.set(px, py, pz);
      const look = to(m.look, OPEN.look);
      at.set(c.x + fx * look, c.y + (m.lag ? 0 : rig.lift) + to(m.lookUp, OPEN.lookUp) - tall * look * 0.12 + chin * look * 0.1 + lie * look + jy * 0.5, c.z + fz * look);
      if (glances) at.addScaledVector(up.set(-fz, 0, fx), STEPS.looks * glances * beside.side);
      // The board is out on the lane's side of the nose.
      if (leans * o > 0) at.addScaledVector(up.set(fz, 0, -fx), 0.35 * leans * o * pitSide(t));
      up.set(fz * sway, 1, -fx * sway);
      camera.up.copy(up);
      if (swing > 0.001) {
        f3.set(fx * along - fz * over, 0, fz * along + fx * over);
        camera.position.add(f3);
        at.add(f3);
      }
      camera.lookAt(at);
      if (swing > 0.001) camera.rotateZ(0.0105 * swing * blow.way[1]);
      // Over a kerb the eye nods with the blocks, and by an angle, which is seen from anywhere.
      if (rib > 0) camera.rotateX((m.lag ? 0.0016 : 0.0011) * rib);
      // A phone held upright has more height than it needs, and half of it was sky: the road has the most of it, but for the box, which has framings of its own.
      if (m.lag && !behind && camera.aspect < 0.75) camera.rotateX(-DIPS * (1 - o) - 0.07 * wide);
      // What is done behind the driver is a glance in the mirror on that side, by as much as a helmet turns between its pads.
      if (!calm && rig.view === 'cockpit' && !behind && p?.phase === 'stop') camera.rotateY(-GLANCE * pitSide(t) * glanceOf(workClock(p), p.total - p.late, planOf(c.health, pitSide(t) < 0)));
      // Held upright a phone sees so little to the sides that the car would run under the pedals.
      lens((to(zoom, OPEN.fov) - 6 * leans * o) * (m.lag && camera.aspect < 0.75 ? 1.28 - 0.09 * wide : 1), m.lag ? 0.5 : 0.1);
      rig.aboard = !m.lag;
    },
    tv(t, c, dt) {
      // Whoever has just come over the line is ridden with for a moment first, so that the first picture after the flag is of them.
      if (!c.finished) home = 0;
      else {
        const cars = about.get(camera) ?? [];
        if (!home) free = clearSide(t, c, cars);
        home += dt;
        // For as long as that side stays clear, or somebody drives through the lens: from beside the road nobody could say which of a whole field is theirs.
        if (free && (home > RIDDEN || !clearOn(t, c, cars, free, 0.5))) free = 0;
        if (free) return rig.salute(t, c, home, dt);
      }
      saluting = false;
      clock += dt;
      spot.age += dt;
      const L = t.length;
      const gone = spot.s < 0 ? 999 : gapTo(spot.s, c.place.s, L);
      // Low by the wall while the car arrives; high on a scaffold while it goes by; then from the air.
      const over = spot.s < 0 || Math.abs(gone) > 260 || (spot.shot === 0 ? gone > -9 && (!home || spot.age > 1.4) : spot.shot === 1 ? gone > GONE_BY : spot.shot >= LEVEL ? spot.age > RIDE || home > 0 || (spot.shot === LEVEL && !clearOn(t, c, about.get(camera) ?? [], spot.d < 0 ? -1 : 1, 0.4)) : spot.age > IN_THE_AIR);
      if (over || (c.vx < 8 && spot.age > 5)) {
        const free = home ? 0 : clearSide(t, c, about.get(camera) ?? []);
        // Nor beside a wall that closes in before the picture is over, or it is a glimpse.
        const room = free && roomOn(t, c, free, c.vx * RIDE) ? free : 0;
        do spot.shot = home ? (spot.shot + 1) % 3 : FILM[(FILM.indexOf(spot.shot as 0) + 1) % FILM.length];
        // Not with somebody else in the way of it. For whoever is calm, only the cameras that stand beside the road.
        while ((spot.shot === LEVEL && !room) || (calm && spot.shot > 1));
        spot.age = 0;
        spot.s = (c.place.s + (spot.shot === 0 ? clamp(c.vx * 2.4, 40, 170) : spot.shot === 1 ? clamp(c.vx * 1.3, 25, 90) : 0)) % L;
        const place = (): 1 | -1 => {
          const i = Math.floor(spot.s / DS) % t.n;
          const side = t.k[i] > 0 ? -1 : 1;
          const wall = side < 0 ? t.wallL[i] : t.wallR[i];
          spot.d = side * (spot.shot === 0 ? Math.min(wall - 0.7, t.half + 3.5) : wall + 1.6);
          return side;
        };
        let side = place();
        // Low by the wall it looks along the road, so it stands no further on than that goes.
        for (let k = 0; k < 12 && spot.shot === 0 && gapTo(c.place.s, spot.s, L) > 45 && !seesAlong(t, spot.s, spot.d, c); k++) {
          spot.s = (spot.s + L - 10) % L;
          side = place();
        }
        // Not among the branches or behind a hoarding: further on if there is a gap, and from the air if there is none.
        const cars = about.get(camera) ?? [];
        const hidden = (): boolean => {
          const i = Math.floor(spot.s / DS) % t.n;
          if (home && between(t, spot.s, spot.d, c, cars)) return true;
          return rig.leafy(t.x[i] - t.tz[i] * spot.d, t.z[i] + t.tx[i] * spot.d);
        };
        const first = spot.s;
        for (let k = 0; spot.shot < 2 && hidden(); k++) {
          if (k < 10) spot.s = (spot.s + 7) % L;
          // For whoever is calm it is never the air, which goes round: back towards the car, and if all of it is overgrown a branch in the picture is the lesser evil.
          else if (calm && k < 16) spot.s = (first + L - 7 * (k - 9)) % L;
          else if (calm) break;
          else spot.shot = 2;
          side = place();
        }
        // A tunnel has nothing to be seen of it from a scaffold or from the air but its lining and its roof: there the camera rides along, or for whoever is calm stands low by the wall.
        if (spot.shot === 1 ? roofed(t, c.place.s, gapTo(c.place.s, spot.s, L) + GONE_BY) : spot.shot === 2 && roofed(t, c.place.s, c.vx * IN_THE_AIR)) {
          spot.shot = calm ? 0 : ABOARD;
          if (calm) side = place();
        }
        spot.h = spot.shot === 0 ? 1.1 : 6.5;
        if (spot.shot === 2) spot.d = side;
        if (spot.shot === LEVEL) spot.d = room;
        // Behind them there is a place on the road and not a car's.
        if (spot.shot >= LEVEL) spot.s = c.place.s;
        cutNow = true;
      }
      const cut = cutNow;
      cutNow = false;
      camera.up.set(0, 1, 0);
      if (spot.shot >= LEVEL) {
        spot.s = c.place.s;
        const a = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
        if (cut) heading = a;
        heading += Math.atan2(Math.sin(a - heading), Math.cos(a - heading)) * (1 - Math.exp(-dt * 2.4));
                const q = spot.age / RIDE;
        if (spot.shot === ABOARD) beheld(c, [-1.5, 1.34, 0.34], [6, 0.35, -0.12], t.grade[c.place.i], spot.d < 0 ? -1 : 1);
        // From by the front wheel back to the rear one, as though the car were pulling away.
        else beheld(c, [2.9 - 3.2 * q, 0.62, 3.5], [0.5 - 0.7 * q, 0.5, 0], t.grade[c.place.i], spot.d < 0 ? -1 : 1, heading);
        lens(spot.shot === ABOARD ? 56 : 40, 0.15);
        return cut;
      }
      if (spot.shot === 2) {
        // Turns slowly round the car and never leaves it.
        const a = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
        if (cut) heading = a;
        heading += Math.atan2(Math.sin(a - heading), Math.cos(a - heading)) * (1 - Math.exp(-dt * 1.8));
        const q = heading + Math.PI - spot.d * (0.75 - spot.age * 0.16);
        camera.position.set(c.x + Math.cos(q) * 10.5, c.y + 4.9, c.z + Math.sin(q) * 10.5);
        camera.lookAt(at.set(c.x + Math.cos(heading) * 2, c.y + 0.4, c.z + Math.sin(heading) * 2));
        lens(38, 1);
        return cut;
      }
      const i = Math.floor(spot.s / DS) % t.n;
      camera.position.set(t.x[i] - t.tz[i] * spot.d, groundY(t, spot.s, clamp(spot.d, -t.wallL[i], t.wallR[i])) + spot.h, t.z[i] + t.tx[i] * spot.d);
      camera.lookAt(at.set(c.x, c.y + 0.12, c.z));
      const want = clamp((Math.atan(ROOM / Math.max(4, camera.position.distanceTo(at))) * 2 * 180) / Math.PI, LONGEST, 50);
      zoom = cut ? want : calm ? zoom : zoom + (want - zoom) * (1 - Math.exp(-dt * 5));
      lens(zoom, 1);
      return cut;
    },
    box(c, u, pits, t, dt = 1 / 60) {
      const was = take;
      const plan = planOf(c.health, pits < 0);
      if (c.pit && c.pit !== filmed) {
        filmed = c.pit;
        // A corner that has something to show has it to itself, whichever they had come to, and the next of them is kept for the next stop.
        const snag = snagOf(c.pit.off, plan);
        if (snag < 0) shown++;
        tells = snag < 0 ? shown : SNAGGED(snag);
      }
      const now = c.pit ? takeOf(c.pit, camera.aspect < 0.75, plan, tells) : 'wheels';
      if (c.pit) {
        // The ground shakes when either end of it comes down, whoever is watching and from wherever.
        const e = workClock(c.pit);
        for (const at of lands(plan, c.pit.total - c.pit.late)) if (worked < at && e >= at) shake = Math.max(shake, 0.24);
        worked = e;
      }
      if (now === 'own') rig.follow(t, c, dt, false);
      take = now;
      if (now === 'own') return was !== 'own';
      // Home again without a swing, and still as open as it was left.
      fresh = true;
      open = opening = 1;
      const shot = shotOf(now, camera.aspect < 0.75, plan, tells, c.pit && c.pit.off > 0 ? -1 : 1);
      // A car that is pushed to its marks rolls into a picture that waits for it there.
      const still = c.pit ? shoved(c.pit.off, c.pit.late, c.pit.fine ?? 0, 99) - (c.pit.pushed ?? 0) : 0;
      const put = (v: THREE.Vector3, [ahead, high, over]: P3): THREE.Vector3 =>
        v.set(c.x + Math.cos(c.a) * (ahead + still) - Math.sin(c.a) * over * pits, c.y + high, c.z + Math.sin(c.a) * (ahead + still) + Math.cos(c.a) * over * pits);
      shake *= Math.exp(-dt * 5);
      clock += dt;
      camera.up.set(0, 1, 0);
      const jolt = calm ? 0 : shake * 0.14 * Math.sin(clock * 88);
      // Nor does it creep in on the car as the work goes on.
      if (calm) u = 0;
      put(camera.position, [shot.from[0] + shot.by[0] * u, shot.from[1] + shot.by[1] * u + jolt, shot.from[2] + shot.by[2] * u]);
      camera.lookAt(put(at, shot.to));
      // Lower in the picture, and the more so on a phone, where the card takes more of the top of it.
      camera.rotateX(shot.tall ? 0.09 : camera.aspect > 1.95 ? 0.1 : 0.05);
      // As much of the car from side to side on a screen that is taller than it is wide, as far as that goes.
      const fov = shot.fov[0] + (shot.fov[1] - shot.fov[0]) * u;
      lens(shot.tall ? fov : clamp((Math.atan(0.5 / camera.aspect) * 360) / Math.PI, fov, 76), 0.3);
      return was !== now;
    },
    salute(t, c, u, dt, plan = ALONE, of = {}) {
      const now = takeAt(plan, u);
      // Not `fresh`, which the cut itself sets again: every frame would be a cut.
      const cut = !saluting || now !== ride;
      const first = !saluting;
      saluting = true;
      ride = now;
      const along = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
      const { as } = plan[now];
      const lasts = (plan[now + 1]?.at ?? plan[now].at + 7) - plan[now].at;
      // The road's heading and not the car's, which twitches; and the wall's side is never crossed.
      if (cut) {
        heading = along;
        const near = clearSide(t, c, about.get(camera) ?? []);
        // Kept from one near picture to the next, and with it which way the road runs through them; after one from further off it may be the other.
        if (as === 'rival' && of.beside) side = of.beside < 0 ? 1 : -1;
        else if (first) side = free || near || (c.place.d > 0 ? -1 : 1);
        else if (!(plan[now - 1].as in RIDES)) side = near || side;
        else if (!clearOn(t, c, about.get(camera) ?? [], side as 1 | -1, 0.5)) side = near || side;
        afar = as === 'afar' && clearAhead(t, c, about.get(camera) ?? []);
        // Where it stands for this one, if it stands: they are nearly there at the end of it.
        const on = (of.on ?? comesOn(u, c.vx, lasts)) + PAST;
        if (as === 'wall') {
          // Where the wall stands right beside the road, as at Monaco, over the heads of whoever comes by.
          const out = pitWall(t, WALL_AT + AT_WALL.on) - AT_WALL.off;
          stood(t, WALL_AT + AT_WALL.on, pitSide(t) * out, out < t.half + 0.7 ? 2.2 : AT_WALL.up);
        }
        else if (as === 'stand') {
          const s = (c.place.s + on) % t.length;
          stood(t, s, facingAt(t, of.stand || -side, s), FACING.up);
        } else if (as === 'post' && of.post) {
          const s = of.post.i * DS + POSTED.on;
          stood(t, s, of.post.side * (sampleAt(t, of.post.side < 0 ? t.wallL : t.wallR, s % t.length) - POSTED.in), POSTED.up);
        }
      }
      fresh = false;
      camera.up.set(0, 1, 0);
      // Held upright, a phone has him from side to side as a wide screen does from top to bottom.
      const upright = camera.aspect < 0.75 ? 1.25 : 1;
      const gone = calm ? 0 : Math.min(1, (u - plan[now].at) / 7);
      if (as === 'wall') {
        // It does not follow the car, which is by in no time: it is of the people. Held upright it has no room for both, so it comes round to them from the car.
        const s = WALL_AT - 0.6;
        const swing = calm ? 1 : Math.min(1, (u - plan[now].at) / 0.55);
        const d = pitSide(t) * (pitWall(t, WALL_AT) - (camera.aspect < 0.75 ? 4.6 * (1 - swing * swing * (3 - 2 * swing)) : AT_WALL.by));
        camera.position.copy(spotted);
        camera.lookAt(at.set(sampleAt(t, t.x, s) - sampleAt(t, t.tz, s) * d, groundY(t, s, d) + 2.05, sampleAt(t, t.z, s) + sampleAt(t, t.tx, s) * d));
        lens(AT_WALL.fov * upright, 0.3);
        return cut;
      }
      if (as === 'stand' || (as === 'post' && of.post)) {
        camera.position.copy(spotted);
        const up = as === 'post' ? 1.15 : 1.5;
        camera.lookAt(at.set(c.x, c.y + up, c.z));
        // Drawn in while they are far off.
        const lies = Math.hypot(c.x - spotted.x, c.z - spotted.z);
        lens(calm && !cut ? camera.fov : Math.min(as === 'post' ? POSTED.fov : FACING.fov, (as === 'post' ? 420 : 210) / Math.max(6, lies) + 6.5) * upright, 0.3);
        return cut;
      }
      // From behind it comes round with the road, or the wing is before his head in the first bend.
      heading += Math.atan2(Math.sin(along - heading), Math.cos(along - heading)) * (1 - Math.exp(-dt * (as === 'behind' ? 7 : 2.4)));
      if (as === 'air') {
        const [ahead, out] = [ALOFT.ahead - 10 * gone, ALOFT.out * side];
        camera.position.set(c.x + Math.cos(heading) * ahead - Math.sin(heading) * out, c.y + ALOFT.up, c.z + Math.sin(heading) * ahead + Math.cos(heading) * out);
        camera.lookAt(at.set(c.x, c.y + 0.4, c.z));
        lens(ALOFT.fov * upright, 0.5);
        return cut;
      }
      if (afar) {
        const s = (c.place.s + AFAR.ahead + gone * AFAR.comes) % t.length;
        const d = c.place.d * 0.6 + side * 0.8;
        camera.position.set(sampleAt(t, t.x, s) - sampleAt(t, t.tz, s) * d, groundY(t, s, d) + AFAR.up, sampleAt(t, t.z, s) + sampleAt(t, t.tx, s) * d);
        camera.lookAt(at.set(c.x, c.y + 0.75, c.z));
        lens(AFAR.fov * upright, 0.5);
        return cut;
      }
      const [t0, t1, f0, f1, up, over, tele] = RIDES[as in RIDES ? (as as Ride) : 'level'];
      const turn = t0 + gone * t1;
      const far = f0 + gone * f1;
      const wall = (side < 0 ? t.wallL : t.wallR)[c.place.i] - 0.9;
      const wide = Math.min(Math.sin(turn) * far, wall - side * c.place.d) * side;
      const ahead = Math.cos(turn) * far;
      const slope = t.grade[c.place.i] * ahead;
      camera.position.set(c.x + Math.cos(heading) * ahead - Math.sin(heading) * wide, c.y + up + slope, c.z + Math.sin(heading) * ahead + Math.cos(heading) * wide);
      camera.lookAt(at.set(c.x + Math.cos(heading) * 0.1, c.y + over, c.z + Math.sin(heading) * 0.1));
      lens(tele * upright, 0.3);
      return cut;
    },
    garage(c, u, pits) {
      const cut = cutOf(u) !== picture;
      picture = cutOf(u);
      rig.pose(c, seatLook(u, camera.aspect, calm), pits);
      return cut;
    },
    pose(c, look, pits) {
      beheld(c, look.from, look.to, 0, pits > 0 ? -1 : 1);
      lens(look.fov, 0.3);
    },
    still(from, to, fov) {
      camera.up.set(0, 1, 0);
      camera.position.set(...from);
      camera.lookAt(at.set(...to));
      lens(fov, 0.1);
    },
    intro(t, c, u, { cars, luck, foe } = { cars: [c], luck: 0, foe: null }) {
      const now = OPENING.findIndex(end => u < end);
      const cut = u < last.u || now !== last.now;
      last.u = u;
      last.now = now;
      const along = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
      if (now >= 0) {
        const first = cars.find(o => o.position === 1) ?? c;
        const q = calm ? 0 : (u - (OPENING[now - 1] ?? 0)) / (OPENING[now] - (OPENING[now - 1] ?? 0));
        // Its middle, for one that stands on the left and one on the right.
        const inward = (o: Racer): 1 | -1 => (o.place.d > 0 ? -1 : 1);
        if (now === 0) {
          const s = (first.place.s + FAR.ahead) % t.length;
          const i = Math.floor(s / DS) % t.n;
          const d = clamp(first.place.d + inward(first) * (0.5 + FAR.slides * q), 1 - t.wallL[i], t.wallR[i] - 1);
          camera.up.set(0, 1, 0);
          camera.position.set(t.x[i] - t.tz[i] * d, groundY(t, s, d) + FAR.up, t.z[i] + t.tx[i] * d);
          // Between the first two of them, so that both files are in it one behind the other.
          camera.lookAt(at.set(first.x - Math.sin(first.a) * inward(first) * 1.7, first.y + 1.35, first.z + Math.cos(first.a) * inward(first) * 1.7));
          lens(camera.aspect < 0.75 ? FAR.fov * 1.7 : FAR.fov, 1);
          return cut;
        }
        const front = first !== c ? first : cars.find(o => o.position === 2) ?? c;
        const next = cars.find(o => o.position === c.position - 1) ?? cars.find(o => o.position === c.position + 1) ?? c;
        const who = now === 1 ? front : foe && foe !== front ? foe : next !== front ? next : cars.find(o => o.position === c.position + 1) ?? next;
        const shot = now === 1 ? FRONTS[luck % 3] : FOES[Math.floor(luck / 3) % 3];
        beheld(who, [shot.from[0] + shot.by[0] * q, shot.from[1] + shot.by[1] * q, shot.from[2] + shot.by[2] * q], shot.to, t.grade[who.place.i], inward(who));
        lens(camera.aspect < 0.75 ? shot.fov * 1.6 : shot.fov, 0.3);
        return cut;
      }
      camera.up.set(0, 1, 0);
      // Round the outside of the player's car, where nobody is parked, and home to the driving seat.
      fresh = true;
      rig.follow(t, c, 0, false);
      // No swing round the car: straight to the seat.
      if (calm) return cut;
      const home = camera.fov;
      goal.copy(camera.position);
      aim.copy(camera.quaternion);
      const q = (u - OPENING[2]) / (1 - OPENING[2]);
      const ease = q * q * (3 - 2 * q);
      const side = c.place.d < 0 ? -1 : 1;
      const turn = 0.55 + ease * (Math.PI - 0.55);
      const ahead = Math.cos(turn) * 6.1;
      // On a road that bends or climbs, by the wall and the ground where the camera is and not where the car is.
      const s = (c.place.s + ahead + t.length) % t.length;
      const walls = side < 0 ? t.wallL : t.wallR;
      const wall = Math.min(walls[c.place.i], walls[Math.floor(s / DS) % t.n]) - 1;
      const wide = Math.min(Math.sin(turn) * 5.4, wall - Math.abs(c.place.d)) * side;
      from.set(c.x + Math.cos(along) * ahead - Math.sin(along) * wide, c.y + 0.8 + ease * 1.2, c.z + Math.sin(along) * ahead + Math.cos(along) * wide);
      from.y = Math.max(from.y, groundY(t, s, c.place.d + wide) + 0.6);
      camera.up.set(0, 1, 0);
      camera.position.copy(from);
      camera.lookAt(at.set(c.x, c.y + 0.12, c.z));
      const land = clamp((q - 0.62) / 0.38, 0, 1);
      const settle = land * land * (3 - 2 * land);
      camera.position.lerp(goal, settle);
      camera.quaternion.slerp(aim, settle);
      // An upright phone has to open wider, or it shows a wheel and half a sidepod.
      const open = camera.aspect < 0.75 ? 66 : 42;
      lens(open + (home - open) * settle, rig.view === 'chase' || rig.view === 'low' ? 0.4 : 0.1);
      return cut;
    }
  };
  return rig;
}
