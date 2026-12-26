/** Where the player watches from. */
import * as THREE from 'three';
import type { Racer } from '../race';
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

/** Where in the opening shot the camera leaves the front row for the player. */
const SPLIT = 0.42;

export interface Rig {
  camera: THREE.PerspectiveCamera;
  view: View;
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
  /** From the pit wall while the crew works. `u` runs 0 to 1 over the stop; true on the cut. */
  box(c: Racer, u: number, pits: 1 | -1): boolean;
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
  let boxed = false;
  let saluting = false;
  let side = 1;

  const rig: Rig = {
    camera,
    leafy: () => false,
    view: 'chase',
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
      saluting = false;
    },
    follow(t, c, dt, behind) {
      const m = MOUNTS[rig.view];
      boxed = saluting = false;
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

      const a = heading + (behind ? Math.PI : 0);
      const lie = behind ? -slope : slope;
      const back = m.lag ? m.back + squat : m.back;
      const fx = Math.cos(a);
      const fz = Math.sin(a);
      const buzz = pace ** 3 * 0.006 + (c.surface === 'kerb' ? 0.018 : c.surface === 'road' ? 0 : c.surface === 'paving' ? 0.008 : 0.04) * clamp(c.vx / 30, 0, 1) + shake * 0.12;
      const jx = Math.sin(clock * 71) * buzz;
      const jy = Math.sin(clock * 93 + 1.7) * buzz;
      const px = c.x - fx * back - fz * jx;
      const pz = c.z - fz * back + fx * jx;
      const py = c.y + m.up - lie * back + jy + (behind && !m.lag ? 0.25 : 0);
      camera.position.set(px, py, pz);
      at.set(c.x + fx * m.look, c.y + m.lookUp + lie * m.look + jy * 0.5, c.z + fz * m.look);
      up.set(fz * sway, 1, -fx * sway);
      camera.up.copy(up);
      camera.lookAt(at);
      // Held upright a phone sees so little to the sides that the car would run under the pedals.
      lens(zoom * (m.lag && camera.aspect < 0.75 ? 1.28 : 1), m.lag ? 0.5 : 0.1);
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
    box(c, u, pits) {
      const cut = !boxed;
      boxed = true;
      // Back to the driving view afterwards without a swing.
      fresh = true;
      const ahead = 4.5 - 2.1 * u;
      const side = -3.75 * pits;
      camera.up.set(0, 1, 0);
      camera.position.set(c.x + Math.cos(c.a) * ahead - Math.sin(c.a) * side, c.y + 2.55 + 0.2 * u, c.z + Math.sin(c.a) * ahead + Math.cos(c.a) * side);
      camera.lookAt(at.set(c.x + Math.cos(c.a) * 0.1, c.y + 0.5, c.z + Math.sin(c.a) * 0.1));
      lens(64, 0.3);
      return cut;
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
