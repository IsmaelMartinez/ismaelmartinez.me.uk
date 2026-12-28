/** Where the player watches from. */
import * as THREE from 'three';
import { BOX, cornerOf, glanceOf, HUBS, LANDED, lands, ROLLS, seconds, shoved, smooth, snagOf, tinkers, VISOR, wingTimes, workClock, type P3, type Plan } from '../change';
import { planOf, WHEELS } from '../damage';
import { boxAt, fromLine, pitSide } from '../pits';
import { knocks, THUMPS } from '../pitsound';
import { HOME, type PitStop, type Racer } from '../race';
import { TEAMS } from '../teams';
import { DS, gapTo, groundY, type Track } from '../track';
import { clamp } from '../../engine/math';

export type View = 'chase' | 'low' | 'pod' | 'cockpit';
export const VIEWS: readonly View[] = ['chase', 'low', 'pod', 'cockpit'];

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
  chase: { back: 6.1, up: 2.0, look: 9, lookUp: 0.75, fov: [52, 74], lag: 0.6 },
  low: { back: 4.5, up: 1.32, look: 12, lookUp: 0.8, fov: [56, 82], lag: 0.45 },
  pod: { back: 0.98, up: 1.22, look: 16, lookUp: 0.35, fov: [64, 84], lag: 0 },
  cockpit: { back: 0.13, up: 0.815, look: 20, lookUp: -1.6, fov: [66, 78], lag: 0 }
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
  wheels: { from: [4.9, 2.9, -3.9], by: [-1.3, 0, 0], to: [0.1, 0.4, 0.4], fov: [40, 40] },
  nose: { from: [-0.3, 2.75, -0.7], by: [0, 0, 0], to: [2.4, 0.4, 0.15], fov: [50, 42] },
  // Straight down the back of the car, so that whoever is at either end of the wing is beside it and nobody's back is before it.
  tail: { from: [0.55, 2.8, -0.22], by: [0, 0, 0], to: [-2.25, 0.62, 0], fov: [48, 40] },
  // The same from a step further forward, for a stop in which somebody is at the engine with a wing to do at either end: he is in it as well.
  both: { from: [0.75, 2.9, 0.05], by: [0, 0, 0], to: [-1.95, 0.6, 0], fov: [50, 44] },
  // Over the shoulder of the car at whoever is at the engine: his face, his hands and what is under them.
  engine: { from: [0.8, 2.35, 1.15], by: [0, 0, 0], to: [-0.98, 0.78, -0.05], fov: [50, 42] },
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
  nose: { from: [-0.8, 3.9, -0.1], by: [0, 0, 0], to: [2, 0.3, 0.05], fov: [62, 57], tall: true },
  tail: { from: [0.9, 3.9, -0.1], by: [0, 0, 0], to: [-2.35, 0.55, 0.05], fov: [60, 54], tall: true },
  engine: { from: [0.9, 2.7, 0.75], by: [0, 0, 0], to: [-0.95, 0.75, 0.02], fov: [58, 52], tall: true },
  push: { from: [0.9, 2.9, -0.5], by: [0, 0, 0], to: [-2.5, 0.5, 0.05], fov: [62, 62], tall: true },
  corner: { from: [-0.7, 2.3, -1.15], by: [0, 0, 0], to: [0.1, 0.05, 0.35], fov: [64, 58], tall: true }
};
type Take = Exclude<keyof typeof SHOTS, 'both'> | 'own';

/**
 * A stop for tyres is the one that is seen fifty times: the whole of it first, always the same and always for as long, and then one of these
 * from close to, which take turns (`Rig.turn`) so that no two stops running are the same film. By the crew's own count of the corners.
 */
export const TURNS: readonly { take: 'corner' | 'above'; w: number }[] = [{ take: 'corner', w: 0 }, { take: 'above', w: 0 }, { take: 'corner', w: 1 }, { take: 'corner', w: 2 }];
/** When that is, on the crew's clock: the guns are done and the old wheels are coming. And how short the first of the two may be. */
const CLOSE = 1.25;
const FIRST = 0.95;
export function turned(turn: number, tall: boolean): (typeof TURNS)[number] {
  const it = TURNS[((turn % TURNS.length) + TURNS.length) % TURNS.length];
  // The corner that has none of its own.
  return tall && it.take === 'above' ? { take: 'corner', w: 3 } : it;
}

/** How far the driver's head goes round for a look in the mirror, radians. */
const GLANCE = 0.16;
/** The most that a wheel going home or a jack moves the driver's head. */
const NUDGE = 0.004;
/** Seconds of the wheels before a wing gets a picture of its own, and how long any of them has to be there to be read. */
const WHEELS_DONE = 2.45;
const READ = 1.3;
/** Seconds that are shown of the way of a new wing to the car, and of it being done up and slapped once it is on. */
const COMES = 2;
/** The same where there is a corner to show as well. */
const SOON = 0.9;
const ON = [0.62, 0.3] as const;
/** Seconds before a corner by itself could go that its nut is tight, and how much of the work on it there has to be left for a picture. */
const TIGHT = 1.58;
const SEEN = 0.7;
/** Seconds after an old wing came off that it has been seen to go: the front one is walked off, the rear one stood on its end, and the stub of either put down. */
const WENT = { nose: 1.2, tail: 1.4, stub: 1.02 };
/** With no more to go by than what there is to do, it is all taken to be bent and still there. */
const guess = ({ jobs }: PitStop): Plan => {
  const has = (part: string): boolean => jobs.some(j => j.part === part);
  return { front: has('frontWing') ? 'bent' : 'fine', rear: has('rearWing') ? 'bent' : 'fine', engine: has('engine'), wheels: WHEELS.map(w => (has(w) ? 'gone' : 'fine')) };
};
/**
 * What a stop is told in, and from how many seconds of the crew's work on. Whatever is wrong with the car is seen being seen to,
 * whatever else takes longer: a wing coming off and going on, and with two of them either in its turn; a broken corner while
 * the rest is done or has to wait; and the wheels, for as long as there is time.
 */
function story(p: PitStop, tall: boolean, plan: Plan, turn: number): [Take, number][] {
  // To one that is well off its marks the crew have a way to run, and that is seen from outside as soon as they set off.
  const sets = (p.late > 0.6 ? 0.45 : p.late + 0.3) - p.late;
  // And how it is pushed the rest of the way, where that takes long enough to be looked at.
  const pushed = shoved(p.off, p.late, p.fine ?? 0, 99) !== 0 && ROLLS - 0.03 - sets >= READ - 0.02;
  const from = pushed ? ROLLS - 0.03 : sets;
  const last = p.total - p.late - homeOf(p) - READ;
  const lame = cornerOf(plan);
  const corner = lame >= 0;
  /** Until when there is anybody at it, and whether enough of that is left from then on for a picture. */
  const mended = corner ? seconds(plan).wheels[lame] - TIGHT : 0;
  const worth = (at: number): boolean => mended - at >= SEEN;
  const times = wingTimes(plan);
  const wings = (['front', 'rear'] as const).flatMap(k => (times[k] ? [{ part: k, at: k === 'front' ? 'nose' : 'tail', ...times[k] } as const] : [])).sort((a, b) => a.home - b.home);
  const out: [Take, number][] = pushed ? [['push', sets]] : [];
  /** The next picture, from then on, unless there is no time left for it; what went before it is long enough. */
  const cut = (take: Take, at: number): void => {
    if (out.at(-1)?.[0] !== take) out.push([take, Math.min(last, Math.max(at, (out.at(-1)?.[1] ?? from - READ) + READ))]);
  };
  if (!wings.length) {
    if (!plan.engine) {
      cut('wheels', from);
      if (corner) cut('corner', 2.75);
      else out.push([turned(turn, tall).take, Math.max(from + FIRST, CLOSE)]);
    } else if (corner) {
      // The new box goes into the engine while the corner is still in pieces, so either has its own half of the time.
      cut('corner', from);
      cut('engine', BOX.out - 0.1);
    } else {
      cut(tall || pushed ? 'engine' : 'wheels', from);
      cut('engine', 0);
    }
    return out;
  }
  const [a, b] = wings;
  /** All of them at once is for whoever has nothing wrong with his engine: else somebody is at that, and is what there is to see between two pictures of a wing. */
  const others = plan.engine ? 'engine' : 'wheels';
  let room = corner;
  let seen = from;
  if (!b && !corner && (!tall || plan.engine)) {
    // A wing that has to come off, at either end, is in somebody's hands from the first second, and that is what to look at; then all of them, or whoever is at the engine, and back to it as the new one comes.
    cut(a.at, from);
    const went = a.off + (plan[a.part] === 'gone' ? WENT.stub : WENT[a.at]);
    if (a.home - SOON - went > READ - 0.4) cut(others, went);
    cut(a.at, a.home - SOON);
    // One that was gone is on so soon that the engine has the end of it.
    if (plan.engine && !out.some(q => q[0] === 'engine') && last >= a.home + ON[0]) cut('engine', a.home + ON[0] + 0.1);
  } else if (!b) {
    // Both ends of the car do not fit on a phone held upright: there it is the wing from the first.
    cut((tall && !plan.engine) || a.home - COMES - from < (corner ? 0.6 : 1) * READ ? a.at : others, from);
    const late = a.home - SOON;
    if (corner && late - from >= 2 * READ && worth(Math.min(2.4, late - READ))) {
      cut('corner', Math.min(2.4, late - READ));
      room = false;
    }
    // Where the corner takes longest it has the end of it, and the wing is there in time for that.
    cut(a.at, room ? Math.min(late, a.home + ON[1] - READ) : corner ? late : Math.min(WHEELS_DONE, a.home - COMES));
  } else {
    // What comes off is seen to go, one after the other, and then what goes on is seen to come.
    // The stubs of two that are gone are taken off at once, and one of them is enough.
    const old = wings.filter(w => plan[w.part] === 'bent').sort((x, y) => x.off - y.off);
    for (const w of old.length ? old : wings.filter(w => w.part === 'front')) {
      cut(w.at, Math.min(seen, w.off - 0.16));
      seen = w.off + WENT[w.at];
    }
    for (const w of wings) {
      // The corner comes in wherever there is a moment to spare between two of them.
      if (room && worth(seen) && out.length && Math.min(last, w.home - 0.65) - seen >= READ - 0.02) {
        cut('corner', seen);
        room = false;
        seen = w.home - 0.65;
      }
      // From the back of the car whoever is at the engine is in it too, so with that to show it is not left sooner than it has to be.
      cut(w.at, plan.engine && out.at(-1)?.[0] === 'tail' ? w.home - 0.65 : Math.min(seen, w.home - 0.65));
      seen = w.home + ON[0];
    }
  }
  // A wing that is on before the corner is done leaves it the rest.
  const end = (b ?? a).home;
  if (room && last >= end + ON[1] && worth(Math.min(last, end + ON[0]))) cut('corner', Math.min(last, end + ON[0]));
  return out;
}
/** With a wing to do up it is as late as the first arm of the count leaves room for, so that the ratchets and the slap are seen. */
const DONE_UP = 1.2;
/** Seconds before the car goes that the picture is the player's own again: with tyres alone as the nose hits the ground, so that the weight of it is seen and the cut falls on the bang. */
const homeOf = (p: PitStop): number => (p.jobs.some(j => j.part === 'frontWing' || j.part === 'rearWing') ? DONE_UP : p.jobs.length > 1 ? Math.min(HOME, LANDED + 0.03) : LANDED - 0.02);
/** What to show: the player's own view until the crew are at it, their work, and home in good time for the board. */
export function takeOf(p: PitStop, tall = false, plan = guess(p), turn = 0): Take {
  if (p.left < homeOf(p)) return 'own';
  return story(p, tall, plan, turn).findLast(([, from]) => workClock(p) >= from)?.[0] ?? 'own';
}

/** Where that is seen from. A corner's is measured from its hub and turned over for the lane's side and for the back; `way` is which way a car is being pushed. */
export function shotOf(take: Exclude<Take, 'own'>, tall: boolean, plan: Plan, turn = 0, way = 1): Shot {
  const shot: Shot = tall && take !== 'above' ? TALL[take] : take === 'tail' && plan.engine && plan.front !== 'fine' ? SHOTS.both : SHOTS[take];
  // By a new rear wing whoever is at the engine is on the garage's side of it, and is seen from the lane's.
  if (take === 'engine' && tinkers(plan) === VISOR) return { ...shot, from: [shot.from[0], shot.from[1], -shot.from[2]], to: [shot.to[0], shot.to[1], -shot.to[2]] };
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

/** Where in the opening shot the camera leaves the front row for the player. */
const SPLIT = 0.42;

export interface Rig {
  camera: THREE.PerspectiveCamera;
  view: View;
  /** How far the jacks have the car off the ground, for whoever is sitting in it. */
  lift: number;
  kick(force: number): void;
  /** Follow the car; `behind` looks over the shoulder. */
  follow(t: Track, c: Racer, dt: number, behind: boolean): void;
  /**
   * The director, for replays and the title: trackside cameras, a scaffold and
   * a helicopter, cutting between them as the car goes by. True on a cut.
   */
  tv(t: Track, c: Racer, dt: number): boolean;
  /** Before the start: down the middle of the grid, then round the player's car into the driving view. `u` runs 0 to 1; true on the cut. */
  intro(t: Track, c: Racer, u: number): boolean;
  /** How many stops it has shown, from somewhere: which of `TURNS` is next. */
  turn: number;
  /** The stop: the crew's work from over the lane, between the player's own view of it coming and going. `u` runs 0 to 1 over it; true on a cut. */
  box(c: Racer, u: number, pits: 1 | -1, t: Track, dt?: number): boolean;
  /** The slowing-down lap: just ahead of the car and low, where the driver can be seen. `u` seconds in; true on the cut. */
  salute(t: Track, c: Racer, u: number, dt: number): boolean;
  /** Slowly to and fro in front of a car standing at its box. */
  garage(c: Racer, u: number, pits: 1 | -1): void;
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

/** How far down the view from behind looks beyond what it does on a wide screen, on a phone held upright. */
const DIPS = 0.105;

export function createRig(): Rig {
  let filmed: PitStop | null = null;
  const camera = new THREE.PerspectiveCamera(60, 1.6, 0.12, 9000);
  let heading = 0;
  let slope = 0;
  let zoom = 60;
  let shake = 0;
  let squat = 0;
  let sway = 0;
  let fresh = true;
  let clock = 0;
  const up = new THREE.Vector3(0, 1, 0);
  const at = new THREE.Vector3();
  const spot = { s: -1, d: 0, h: 0, shot: -1, age: 0 };
  const last = { u: 1 };
  const from = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const aim = new THREE.Quaternion();
  /** A close near plane costs depth precision at the horizon, where lines and kerbs then fight; only the cockpit needs one. */
  const lens = (fov: number, near: number): void => {
    camera.fov = fov;
    camera.near = near;
    camera.updateProjectionMatrix();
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
  let side = 1;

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
    kick(force) {
      shake = Math.min(1, shake + force);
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
      open = opening = 0;
      away = 9;
      take = 'own';
      saluting = false;
    },
    follow(t, c, dt, behind) {
      const m = MOUNTS[rig.view];
      take = 'own';
      saluting = false;
      clock += dt;
      const pace = clamp(c.vx / 90, 0, 1.1);
      const travel = c.a + (c.vx > 6 ? Math.atan2(c.vy, c.vx) : 0) * 0.55;
      if (fresh) {
        heading = c.a;
        slope = t.grade[c.place.i];
        zoom = m.fov[0];
        squat = sway = 0;
      }
      const turn = Math.atan2(Math.sin(travel - heading), Math.cos(travel - heading));
      heading += turn * (m.lag ? 1 - Math.exp(-dt * (4.6 / m.lag)) : 1);
      if (!m.lag) heading = c.a;
      slope += (t.grade[c.place.i] - slope) * (1 - Math.exp(-dt * 7));
      const want = m.fov[0] + (m.fov[1] - m.fov[0]) * pace ** 1.7 + (c.boosting ? 7 : 0);
      zoom += (want - zoom) * (fresh ? 1 : 1 - Math.exp(-dt * 4));
      squat += (clamp(c.ax * 0.016, -0.75, 0.3) - squat) * (1 - Math.exp(-dt * 5));
      sway += (clamp(c.ay * 0.0011, -0.05, 0.05) - sway) * (1 - Math.exp(-dt * 6));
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
      const slack = (smooth(0, 3.5, gone) + 0.5 * smooth(0.5, 4, gone)) * (1 - smooth(12, 50, gone)) + 0.7 * (smooth(0, 0.36, away) - smooth(1, 2.4, away));
      // In the seat every wheel and either jack is felt, a few millimetres of it, down and towards where it is done.
      for (const n of [0, 1]) nudge[n] *= Math.exp(-dt * 13);
      if (p?.phase === 'stop' && !m.lag) {
        const e = workClock(p);
        for (const q of knocks(p, c.health, pitSide(t))) if (q.at > sat && q.at <= e && e - sat < 0.5) {
          const much = NUDGE * THUMPS[q.noise]! * q.level;
          nudge[0] = Math.min(NUDGE, nudge[0] + much);
          nudge[1] = clamp(nudge[1] + much * q.pan, -NUDGE, NUDGE);
        }
        sat = e;
      } else sat = 99;
      // The last moments of it the head comes down and nearer, and is then left behind.
      const crouch = p?.phase === 'stop' && !p.held ? 1 - smooth(0, 0.34, p.left) : p?.phase === 'out' ? 1 - smooth(0.05, 0.5, away) : 0;
      // And all through the count the picture closes in on the board, and lets go with the car.
      const leans = (p?.phase === 'stop' ? 1 - smooth(0.05, 1.15, p.left) : p?.phase === 'out' ? 1 - smooth(0.04, 0.4, away) : 0) * (camera.aspect < 0.75 ? 0.35 : 1);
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
      const back = m.lag ? to(m.back + squat, OPEN.back) + slack - (0.45 * crouch + 0.8 * leans) * o + 0.8 * tall + 2.6 * wide : m.back;
      const fx = Math.cos(a);
      const fz = Math.sin(a);
      const buzz = pace ** 3 * 0.006 + (c.surface === 'kerb' ? 0.018 : c.surface === 'road' ? 0 : c.surface === 'paving' ? 0.008 : 0.04) * clamp(c.vx / 30, 0, 1) + shake * 0.12;
      const jx = Math.sin(clock * 71) * buzz;
      const jy = Math.sin(clock * 93 + 1.7) * buzz;
      const px = c.x - fx * back - fz * (jx + nudge[1]);
      const pz = c.z - fz * back + fx * (jx + nudge[1]);
      const py = c.y + to(m.up, OPEN.up - 0.95 * smooth(0.5, 4, gone) - 0.28 * crouch) + 0.4 * tall + 1.3 * wide - lie * back + (away < 1 ? 0 : jy) + (m.lag ? 0 : rig.lift + (behind ? 0.25 : 0)) - nudge[0];
      camera.position.set(px, py, pz);
      const look = to(m.look, OPEN.look);
      at.set(c.x + fx * look, c.y + (m.lag ? 0 : rig.lift) + to(m.lookUp, OPEN.lookUp) - tall * look * 0.12 + chin * look * 0.1 + lie * look + jy * 0.5, c.z + fz * look);
      // The board is out on the lane's side of the nose.
      if (leans * o > 0) at.addScaledVector(up.set(fz, 0, -fx), 0.35 * leans * o * pitSide(t));
      up.set(fz * sway, 1, -fx * sway);
      camera.up.copy(up);
      camera.lookAt(at);
      // A phone held upright has more height than it needs, and half of it was sky: the road has the most of it, but for the box, which has framings of its own.
      if (m.lag && !behind && camera.aspect < 0.75) camera.rotateX(-DIPS * (1 - o));
      // What is done behind the driver is a glance in the mirror on that side, by as much as a helmet turns between its pads.
      if (rig.view === 'cockpit' && !behind && p?.phase === 'stop') camera.rotateY(-GLANCE * pitSide(t) * glanceOf(workClock(p), p.total - p.late, planOf(c.health, pitSide(t) < 0)));
      // Held upright a phone sees so little to the sides that the car would run under the pedals.
      lens((to(zoom, OPEN.fov) - 6 * leans * o) * (m.lag && camera.aspect < 0.75 ? 1.28 + 0.2 * wide : 1), m.lag ? 0.5 : 0.1);
    },
    tv(t, c, dt) {
      clock += dt;
      spot.age += dt;
      const L = t.length;
      const gone = spot.s < 0 ? 999 : gapTo(spot.s, c.place.s, L);
      // Low by the wall while the car arrives; high on a scaffold while it goes by; then from the air.
      const over = spot.s < 0 || Math.abs(gone) > 260 || (spot.shot === 0 ? gone > -9 : spot.shot === 1 ? gone > 75 : spot.age > 4.5);
      if (over || (c.vx < 8 && spot.age > 5)) {
        spot.shot = (spot.shot + 1) % 3;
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
        // Not among the branches or behind a hoarding: further on if there is a gap, and from the air if there is none.
        const hidden = (): boolean => {
          const i = Math.floor(spot.s / DS) % t.n;
          return rig.leafy(t.x[i] - t.tz[i] * spot.d, t.z[i] + t.tx[i] * spot.d);
        };
        for (let k = 0; spot.shot < 2 && hidden(); k++) {
          if (k < 10) spot.s = (spot.s + 7) % L;
          else spot.shot = 2;
          side = place();
        }
        spot.h = spot.shot === 0 ? 1.1 : 6.5;
        if (spot.shot === 2) spot.d = side;
        cutNow = true;
      }
      const cut = cutNow;
      cutNow = false;
      camera.up.set(0, 1, 0);
      if (spot.shot === 2) {
        // Turns slowly round the car and never leaves it.
        const a = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
        if (cut) heading = a;
        heading += Math.atan2(Math.sin(a - heading), Math.cos(a - heading)) * (1 - Math.exp(-dt * 1.8));
        const q = heading + Math.PI - spot.d * (0.75 - spot.age * 0.16);
        camera.position.set(c.x + Math.cos(q) * 15, c.y + 7.5, c.z + Math.sin(q) * 15);
        camera.lookAt(at.set(c.x + Math.cos(heading) * 2, c.y + 0.4, c.z + Math.sin(heading) * 2));
        lens(38, 1);
        return cut;
      }
      const i = Math.floor(spot.s / DS) % t.n;
      camera.position.set(t.x[i] - t.tz[i] * spot.d, groundY(t, spot.s, clamp(spot.d, -t.wallL[i], t.wallR[i])) + spot.h, t.z[i] + t.tx[i] * spot.d);
      camera.lookAt(at.set(c.x, c.y + 0.12, c.z));
      const want = clamp((Math.atan(4.4 / Math.max(4, camera.position.distanceTo(at))) * 2 * 180) / Math.PI, 12, 50);
      zoom = cut ? want : zoom + (want - zoom) * (1 - Math.exp(-dt * 5));
      lens(zoom, 1);
      return cut;
    },
    box(c, u, pits, t, dt = 1 / 60) {
      const was = take;
      const plan = planOf(c.health, pits < 0);
      if (c.pit && c.pit !== filmed) {
        filmed = c.pit;
        // The next of them, but for a corner that has something to show, unless that was the last.
        const snag = snagOf(c.pit.off, plan);
        const next = TURNS.slice(1).map((_, k) => turned(shown + 1 + k, camera.aspect < 0.75));
        const to = next.findIndex(q => q.take === 'corner' && q.w === snag);
        shown += Math.max(to, 0) + 1;
      }
      const now = c.pit ? takeOf(c.pit, camera.aspect < 0.75, plan, shown) : 'wheels';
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
      const shot = shotOf(now, camera.aspect < 0.75, plan, shown, c.pit && c.pit.off > 0 ? -1 : 1);
      // A car that is pushed to its marks rolls into a picture that waits for it there.
      const still = c.pit ? shoved(c.pit.off, c.pit.late, c.pit.fine ?? 0, 99) - (c.pit.pushed ?? 0) : 0;
      const put = (v: THREE.Vector3, [ahead, high, over]: P3): THREE.Vector3 =>
        v.set(c.x + Math.cos(c.a) * (ahead + still) - Math.sin(c.a) * over * pits, c.y + high, c.z + Math.sin(c.a) * (ahead + still) + Math.cos(c.a) * over * pits);
      shake *= Math.exp(-dt * 5);
      clock += dt;
      camera.up.set(0, 1, 0);
      const jolt = shake * 0.14 * Math.sin(clock * 88);
      put(camera.position, [shot.from[0] + shot.by[0] * u, shot.from[1] + shot.by[1] * u + jolt, shot.from[2] + shot.by[2] * u]);
      camera.lookAt(put(at, shot.to));
      // Lower in the picture, and the more so on a phone, where the card takes more of the top of it.
      camera.rotateX(shot.tall ? 0.09 : camera.aspect > 1.95 ? 0.1 : 0.05);
      // As much of the car from side to side on a screen that is taller than it is wide, as far as that goes.
      const fov = shot.fov[0] + (shot.fov[1] - shot.fov[0]) * u;
      lens(shot.tall ? fov : clamp((Math.atan(0.5 / camera.aspect) * 360) / Math.PI, fov, 76), 0.3);
      return was !== now;
    },
    salute(t, c, u, dt) {
      // Not `fresh`, which the cut itself sets again: every frame would be a cut.
      const cut = !saluting;
      saluting = true;
      const along = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
      // The road's heading and not the car's, which twitches; and the wall's side is never crossed.
      if (cut) {
        heading = along;
        side = c.place.d > 0 ? -1 : 1;
      }
      fresh = false;
      heading += Math.atan2(Math.sin(along - heading), Math.cos(along - heading)) * (1 - Math.exp(-dt * 2.4));
      const turn = 0.42 + Math.min(1, u / 7) * 0.62;
      const far = 5.9 - Math.min(1, u / 7) * 0.9;
      const wall = (side < 0 ? t.wallL : t.wallR)[c.place.i] - 0.9;
      const wide = Math.min(Math.sin(turn) * far, wall - side * c.place.d) * side;
      const ahead = Math.cos(turn) * far;
      const slope = t.grade[c.place.i] * ahead;
      camera.up.set(0, 1, 0);
      camera.position.set(c.x + Math.cos(heading) * ahead - Math.sin(heading) * wide, c.y + 1.28 + slope, c.z + Math.sin(heading) * ahead + Math.cos(heading) * wide);
      camera.lookAt(at.set(c.x + Math.cos(heading) * 0.1, c.y + 0.72, c.z + Math.sin(heading) * 0.1));
      lens(44, 0.3);
      return cut;
    },
    garage(c, u, pits) {
      // From the lane's side, with the crew and the garage behind the car.
      const turn = (0.75 + 0.42 * Math.sin(u * 0.22 - 0.7)) * -pits;
      const far = 6.2 - 0.9 * (1 - Math.exp(-u / 3));
      camera.up.set(0, 1, 0);
      camera.position.set(c.x + Math.cos(c.a + turn) * far, c.y + 1.25, c.z + Math.sin(c.a + turn) * far);
      camera.lookAt(at.set(c.x, c.y + 0.12, c.z));
      lens(camera.aspect < 1.2 ? 66 : 50, 0.3);
    },
    intro(t, c, u) {
      const cut = u < last.u || (last.u < SPLIT && u >= SPLIT);
      last.u = u;
      const along = Math.atan2(t.tz[c.place.i], t.tx[c.place.i]);
      camera.up.set(0, 1, 0);
      if (u < SPLIT) {
        // Between the two files of cars, backing slowly away from the front row.
        const s = (t.length + 12 - (u / SPLIT) * 14) % t.length;
        const i = Math.floor(s / DS) % t.n;
        const f = s / DS - i;
        const j = (i + 1) % t.n;
        const y = t.y[i] + (t.y[j] - t.y[i]) * f;
        camera.position.set(t.x[i] + (t.x[j] - t.x[i]) * f, y + 1.9 - 0.6 * (u / SPLIT), t.z[i] + (t.z[j] - t.z[i]) * f);
        const k = (i - 14 + t.n) % t.n;
        const m = (k + 1) % t.n;
        camera.lookAt(at.set(t.x[k] + (t.x[m] - t.x[k]) * f, t.y[k] + (t.y[m] - t.y[k]) * f + 0.4, t.z[k] + (t.z[m] - t.z[k]) * f));
        lens(44, 0.4);
        return cut;
      }
      // Round the outside of the player's car, where nobody is parked, and home to the driving seat.
      fresh = true;
      rig.follow(t, c, 0, false);
      const home = camera.fov;
      goal.copy(camera.position);
      aim.copy(camera.quaternion);
      const q = (u - SPLIT) / (1 - SPLIT);
      const ease = q * q * (3 - 2 * q);
      const side = c.place.d < 0 ? -1 : 1;
      const wall = (side < 0 ? t.wallL : t.wallR)[c.place.i] - 0.8;
      const turn = 0.55 + ease * (Math.PI - 0.55);
      const wide = Math.min(Math.sin(turn) * 5.4, wall - Math.abs(c.place.d)) * side;
      const ahead = Math.cos(turn) * 6.1;
      from.set(c.x + Math.cos(along) * ahead - Math.sin(along) * wide, c.y + 0.8 + ease * 1.2, c.z + Math.sin(along) * ahead + Math.cos(along) * wide);
      camera.up.set(0, 1, 0);
      camera.position.copy(from);
      camera.lookAt(at.set(c.x, c.y + 0.12, c.z));
      const land = clamp((q - 0.62) / 0.38, 0, 1);
      const settle = land * land * (3 - 2 * land);
      camera.position.lerp(goal, settle);
      camera.quaternion.slerp(aim, settle);
      lens(42 + (home - 42) * settle, rig.view === 'chase' || rig.view === 'low' ? 0.4 : 0.1);
      return cut;
    }
  };
  return rig;
}
