/** Where the player watches from. */
import * as THREE from 'three';
import type { Racer } from '../race';
import { gapTo, groundY, type Track } from '../track';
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
  cockpit: { back: 0.02, up: 0.88, look: 20, lookUp: 0.6, fov: [66, 82], lag: 0 }
};

export interface Rig {
  camera: THREE.PerspectiveCamera;
  view: View;
  kick(force: number): void;
  /** Follow the car; `behind` looks over the shoulder. */
  follow(t: Track, c: Racer, dt: number, behind: boolean): void;
  /** Trackside cameras for replays and the title: cuts between them as the car passes. Returns true on a cut. */
  tv(t: Track, c: Racer, dt: number): boolean;
  orbit(c: Racer, angle: number, dist: number, up: number, fov: number): void;
  snap(): void;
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
  const spot = { s: -1, d: 0, h: 0, mode: 0 };

  const rig: Rig = {
    camera,
    view: 'chase',
    kick(force) {
      shake = Math.min(1, shake + force);
    },
    snap() {
      fresh = true;
      spot.s = -1;
    },
    follow(t, c, dt, behind) {
      const m = MOUNTS[rig.view];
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
      const buzz = pace ** 3 * 0.006 + (c.surface === 'kerb' ? 0.018 : c.surface === 'road' ? 0 : 0.04) * clamp(c.vx / 30, 0, 1) + shake * 0.12;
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
      camera.fov = zoom;
      camera.updateProjectionMatrix();
    },
    tv(t, c, dt) {
      clock += dt;
      let cut = false;
      const gone = spot.s < 0 ? 999 : gapTo(spot.s, c.place.s, t.length);
      if (Math.abs(gone) > 170 || gone > 45) {
        // The next pitch: ahead of the car, by the wall, low or up a scaffold.
        spot.s = (c.place.s + 100) % t.length;
        const i = Math.floor(spot.s / 2) % t.n;
        spot.mode = (spot.mode + 1) % 3;
        const side = t.k[i] > 0 ? -1 : 1;
        const wall = side < 0 ? t.wallL[i] : t.wallR[i];
        spot.d = side * Math.min(wall - 0.9, t.half + 5);
        spot.h = [0.7, 3.2, 1.5][spot.mode];
        cut = true;
      }
      const i = Math.floor(spot.s / 2) % t.n;
      camera.position.set(t.x[i] - t.tz[i] * spot.d, groundY(t, spot.s, spot.d) + spot.h, t.z[i] + t.tx[i] * spot.d);
      const dist = Math.hypot(camera.position.x - c.x, camera.position.z - c.z);
      at.set(c.x, c.y + 0.5, c.z);
      camera.up.set(0, 1, 0);
      camera.lookAt(at);
      camera.fov = clamp((Math.atan(4.2 / Math.max(4, dist)) * 2 * 180) / Math.PI, 9, 62);
      camera.updateProjectionMatrix();
      return cut;
    },
    orbit(c, angle, dist, high, fov) {
      camera.up.set(0, 1, 0);
      camera.position.set(c.x + Math.cos(c.a + angle) * dist, c.y + high, c.z + Math.sin(c.a + angle) * dist);
      camera.lookAt(at.set(c.x, c.y + 0.45, c.z));
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };
  return rig;
}
