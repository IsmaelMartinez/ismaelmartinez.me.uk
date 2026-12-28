/** Where the player watches from. */
import * as THREE from 'three';
import { LANDED, lands, shoved, smooth, workClock, type P3 } from '../change';
import { planOf } from '../damage';
import { boxAt, fromLine } from '../pits';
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
  wheels: { from: [4.0, 4.2, -4.0], by: [-1.8, 0.7, 0], to: [0.15, 0.4, 0.55], fov: [42, 42] },
  nose: { from: [-0.3, 2.75, -0.7], by: [0, 0, 0], to: [2.4, 0.4, 0.15], fov: [54, 46] },
  tail: { from: [0.5, 2.75, -0.7], by: [0, 0, 0], to: [-2.3, 0.65, 0.15], fov: [54, 46] },
  // Over the shoulder of the car at whoever is at the engine: his face, his hands and what is under them.
  engine: { from: [0.8, 2.35, 1.15], by: [0, 0, 0], to: [-0.98, 0.78, -0.05], fov: [50, 42] }
} satisfies Record<string, Shot>;
/** The same for a phone held upright: along the car and steeply down, so that it runs up the picture with whoever is at it on either side. */
export const TALL: Record<keyof typeof SHOTS, Shot> = {
  // Under the booms of the gantry, or one of them is across the car and everybody at it.
  wheels: { from: [4.4, 2.95, -0.95], by: [-0.45, 0, 0], to: [-0.35, 0.35, 0.02], fov: [70, 67], tall: true },
  nose: { from: [-0.8, 3.9, -0.1], by: [0, 0, 0], to: [2, 0.3, 0.05], fov: [62, 57], tall: true },
  tail: { from: [0.9, 3.9, -0.1], by: [0, 0, 0], to: [-2.35, 0.55, 0.05], fov: [60, 54], tall: true },
  engine: { from: [0.9, 2.7, 0.75], by: [0, 0, 0], to: [-0.95, 0.75, 0.02], fov: [58, 52], tall: true }
};
type Take = keyof typeof SHOTS | 'own';

/** Seconds of the wheels before a wing gets a picture of its own, and how long any of them has to be there to be read. */
const WHEELS_DONE = 2.45;
const READ = 1.3;
/** Seconds before a wing is done that the new one is on its way to the car, that it is there, and that it is on. */
const WING = { comes: 4, there: 3.2, on: 1.66 };
/**
 * What a stop is told in, and from how many seconds of the crew's work on. A wing that is changed is always seen being changed,
 * whatever else takes longer: after the wheels, or both of them one after the other, and then the wheels are in the picture with them.
 */
function story(p: PitStop, tall: boolean): [Take, number][] {
  // To one that is well off its marks the crew have a way to run, and that is seen from outside as soon as they set off.
  const from = (p.late > 0.6 ? 0.45 : p.late + 0.3) - p.late;
  const last = p.total - p.late - homeOf(p) - READ;
  const wings = p.jobs.filter(j => j.part === 'frontWing' || j.part === 'rearWing');
  const [a, b] = (wings.length ? wings : p.jobs.filter(j => j.part === 'engine')).map(j => ({ at: j.part === 'frontWing' ? 'nose' : j.part === 'engine' ? 'engine' : 'tail', done: j.seconds }) as const);
  if (!a) return [['wheels', from]];
  if (b) return [[a.at, from], [b.at, Math.min(last, Math.max(b.done - WING.there, a.done - WING.on))]];
  const at = Math.min(WHEELS_DONE, a.done - WING.comes, last);
  // A phone held upright shows either end of the car, and not both: there it is the wing from the first.
  return tall || at - from < READ ? [[a.at, from]] : [['wheels', from], [a.at, at]];
}
/** Seconds before the car goes that the picture is the player's own again: with tyres alone as the nose hits the ground, so that the weight of it is seen and the cut falls on the bang. */
const homeOf = (p: PitStop): number => (p.jobs.length > 1 ? Math.min(HOME, LANDED + 0.03) : LANDED - 0.02);
/** What to show: the player's own view until the crew are at it, their work, and home in good time for the board. */
export function takeOf(p: PitStop, tall = false): Take {
  if (p.left < homeOf(p)) return 'own';
  return story(p, tall).findLast(([, from]) => workClock(p) >= from)?.[0] ?? 'own';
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

export function createRig(): Rig {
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
  let saluting = false;
  let side = 1;

  const rig: Rig = {
    camera,
    leafy: () => false,
    view: 'chase',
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
      // The last moments of it the head comes down and nearer, and is then left behind.
      const crouch = p?.phase === 'stop' && !p.held ? 1 - smooth(0, 0.34, p.left) : p?.phase === 'out' ? 1 - smooth(0.05, 0.5, away) : 0;
      // From the seat the board goes up out of sight, unless the head goes with it.
      const chin = m.lag || behind ? 0 : p?.phase === 'stop' ? 1 - smooth(0.42, 1.2, p.left) : p?.phase === 'out' ? 1 - smooth(2, 22, gone) : 0;
      opening += (near - opening) * (1 - Math.exp(-dt * 5));
      open += (opening - open) * (1 - Math.exp(-dt * 5));
      const o = m.lag && !behind ? open : 0;
      const to = (a: number, b: number): number => a + (b - a) * o;

      const a = heading + (behind ? Math.PI : 0);
      const lie = behind ? -slope : slope;
      const back = m.lag ? to(m.back + squat, OPEN.back) + slack - 0.45 * crouch * o : m.back;
      const fx = Math.cos(a);
      const fz = Math.sin(a);
      const buzz = pace ** 3 * 0.006 + (c.surface === 'kerb' ? 0.018 : c.surface === 'road' ? 0 : c.surface === 'paving' ? 0.008 : 0.04) * clamp(c.vx / 30, 0, 1) + shake * 0.12;
      const jx = Math.sin(clock * 71) * buzz;
      const jy = Math.sin(clock * 93 + 1.7) * buzz;
      const px = c.x - fx * back - fz * jx;
      const pz = c.z - fz * back + fx * jx;
      const py = c.y + to(m.up, OPEN.up - 0.95 * smooth(0.5, 4, gone) - 0.28 * crouch) - lie * back + (away < 1 ? 0 : jy) + (m.lag ? 0 : rig.lift + (behind ? 0.25 : 0));
      camera.position.set(px, py, pz);
      const look = to(m.look, OPEN.look);
      at.set(c.x + fx * look, c.y + (m.lag ? 0 : rig.lift) + to(m.lookUp, OPEN.lookUp) + chin * look * 0.1 + lie * look + jy * 0.5, c.z + fz * look);
      up.set(fz * sway, 1, -fx * sway);
      camera.up.copy(up);
      camera.lookAt(at);
      // Held upright a phone sees so little to the sides that the car would run under the pedals.
      lens(to(zoom, OPEN.fov) * (m.lag && camera.aspect < 0.75 ? 1.28 : 1), m.lag ? 0.5 : 0.1);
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
      const now = c.pit ? takeOf(c.pit, camera.aspect < 0.75) : 'wheels';
      if (c.pit) {
        // The ground shakes when either end of it comes down, whoever is watching and from wherever.
        const e = workClock(c.pit);
        for (const at of lands(planOf(c.health), c.pit.total - c.pit.late)) if (worked < at && e >= at) shake = Math.max(shake, 0.24);
        worked = e;
      }
      if (now === 'own') rig.follow(t, c, dt, false);
      take = now;
      if (now === 'own') return was !== 'own';
      // Home again without a swing, and still as open as it was left.
      fresh = true;
      open = opening = 1;
      const shot: Shot = (camera.aspect < 0.75 ? TALL : SHOTS)[now];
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
