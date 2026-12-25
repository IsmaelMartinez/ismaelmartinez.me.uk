/**
 * The pit crew at work: seventeen jointed people a team, who come out for their
 * car, jack it up, take its wheels off, put new ones on and let it go. They keep
 * to the clock the rules run (`Racer.pit`), so what is seen is what is waited
 * for. The player's team is always there; a second crew serves whichever other
 * car is stopping nearest the camera.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Fleet } from './cars';
import { createTroupe, type Figure } from './figure';
import type { Racer } from '../race';
import { WHEELS } from '../damage';
import { boxAt, laneOffset, pitSide } from '../pits';
import { TEAMS, type TeamId } from '../teams';
import { groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

type P3 = [number, number, number];

/** Where the wheels are, in the car's own metres: ahead, up, right. In the order of WHEELS. */
const HUBS: P3[] = [[1.42, 0.325, -0.86], [1.42, 0.325, 0.86], [-1.5, 0.335, -0.8], [-1.5, 0.335, 0.8]];
/** How far the jacks raise the car. */
const RAISE = 0.085;
const RUN = 4.6;

const smooth = (a: number, b: number, v: number): number => {
  const q = clamp((v - a) / (b - a), 0, 1);
  return q * q * (3 - 2 * q);
};
const mix = (a: P3, b: P3, q: number): P3 => [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];

interface Man {
  x: number;
  z: number;
  /** Which way they face, 0 with the car. */
  a: number;
  hip: number;
  lean: number;
  stride: number;
  pace: number;
  /** What the hands are on, or null to let them hang and swing. */
  left: P3 | null;
  right: P3 | null;
  /** What they are looking at. */
  look: P3 | null;
}

/** What one of them is asked for this frame. */
interface Ask {
  x: number;
  z: number;
  a: number;
  hip?: number;
  lean?: number;
  hold?: [P3, P3];
}

const CREW = 17;

export interface Crews {
  group: THREE.Group;
  /** Before the fleet's own update, because it raises cars and takes their wheels off. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3): void;
  dispose(): void;
}

export function createCrews(t: Track, fleet: Fleet, figure: Figure, team: TeamId): Crews {
  const group = new THREE.Group();
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };
  const kit = keep(new THREE.MeshStandardMaterial({ name: 'crewkit', vertexColors: true, roughness: 0.45, metalness: 0.4 }));

  const tone = (g: THREE.BufferGeometry, of: (x: number, y: number, z: number) => P3): THREE.BufferGeometry => {
    const p = g.getAttribute('position');
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) c.set(of(p.getX(i), p.getY(i), p.getZ(i)), i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.deleteAttribute('uv');
    return g;
  };
  const DARK: P3 = [0.05, 0.05, 0.055];
  const boxes = (list: [number, number, number, number, number, number, P3][]): THREE.BufferGeometry =>
    keep(mergeGeometries(list.map(([w, h, d, x, y, z, c]) => tone(new THREE.BoxGeometry(w, h, d).translate(x, y, z), () => c)))!);
  // The gun points along -z, at the hub on the right of the car.
  const gunShape = keep(mergeGeometries([
    tone(new THREE.CylinderGeometry(0.055, 0.065, 0.24, 12).rotateX(Math.PI / 2), () => [0.55, 0.5, 0.08]),
    tone(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10).rotateX(Math.PI / 2).translate(0, 0, -0.19), () => [0.3, 0.3, 0.32]),
    tone(new THREE.BoxGeometry(0.045, 0.2, 0.06).translate(0, -0.13, 0.04), () => DARK)
  ])!);
  // The jack's foot is at its origin and its handle runs out along +x.
  const jackShape = boxes([
    [0.42, 0.06, 0.32, 0.05, 0.05, 0, [0.6, 0.05, 0.04]], [0.1, 0.1, 0.42, -0.1, 0.06, 0, DARK], [1.35, 0.045, 0.045, 0.72, 0.08, 0, [0.62, 0.62, 0.64]], [0.05, 0.05, 0.5, 1.4, 0.08, 0, DARK]
  ]);
  const poleShape = keep(tone(new THREE.CylinderGeometry(0.016, 0.016, 1, 8).translate(0, 0.5, 0), () => [0.7, 0.7, 0.72]));
  const discShape = keep(tone(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 28).rotateZ(Math.PI / 2), (_x, y, z) => (Math.hypot(y, z) > 0.2 ? [1.6, 1.6, 1.6] : [1, 1, 1])));

  const scratch = { a: new THREE.Vector3(), b: new THREE.Vector3() };

  const build = (first: TeamId): { root: THREE.Group; team: TeamId; busy: number; wear(id: TeamId): void; step(cars: Racer[], dt: number, eye: THREE.Vector3): void } => {
    const root = new THREE.Group();
    const people = keep(createTroupe(figure, CREW));
    root.add(people.mesh);
    const solid = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = o.receiveShadow = true;
      root.add(o);
      return o;
    };
    const tyre = (k: number): THREE.Mesh => {
      const o = solid(k < 2 ? fleet.spares.front : fleet.spares.rear, fleet.spares.look);
      o.rotation.y = HUBS[k][2] > 0 ? Math.PI : 0;
      return o;
    };
    const fresh = HUBS.map((_, k) => tyre(k));
    const old = HUBS.map((_, k) => tyre(k));
    const guns = HUBS.map(() => solid(gunShape, kit));
    const jacks = [solid(jackShape, kit), solid(jackShape, kit)];
    const pole = solid(poleShape, kit);
    const sign = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    const disc = solid(discShape, sign);
    const pieces: Record<string, THREE.Group> = {};
    const men: Man[] = Array.from({ length: CREW }, () => ({ x: 0, z: 3.2, a: -Math.PI / 2, hip: 0.92, lean: 0, stride: Math.random() * 6, pace: 0, left: null, right: null, look: null }));

    const draw = (i: number, m: Man): void =>
      people.pose(i, { x: m.x, y: 0, z: m.z, a: m.a, hip: m.hip, lean: m.lean, step: m.stride, run: clamp(m.pace / RUN, 0, 1), left: m.left, right: m.right, look: m.look });

    const crew = {
      root, team: first, busy: 0,
      wear(id: TeamId) {
        crew.team = id;
        const paint = TEAMS[id];
        const suit = new THREE.Color(paint.base);
        // White overalls would burn out in the sun, and black ones vanish.
        const sum = suit.r + suit.g + suit.b;
        if (sum > 2.2) suit.setRGB(0.6, 0.6, 0.58);
        if (sum < 0.16) suit.addScalar(0.055);
        const hat = new THREE.Color(paint.second);
        const sleeve = hat.r + hat.g + hat.b > 2.2 ? new THREE.Color(0.6, 0.6, 0.58) : hat;
        for (let i = 0; i < CREW; i++) people.wear(i, suit, sleeve, hat);
        const s = boxAt(paint.rank);
        const at = (s + t.length) % t.length;
        const d = laneOffset(t, s, s);
        const tx = sampleAt(t, t.tx, at);
        const tz = sampleAt(t, t.tz, at);
        root.position.set(sampleAt(t, t.x, at) - tz * d, groundY(t, at, d), sampleAt(t, t.z, at) + tx * d);
        root.rotation.set(0, -Math.atan2(tz, tx), Math.atan(sampleAt(t, t.grade, at)), 'YZX');
        // Everything below is written for pits on the right; on the left it is its own mirror image.
        root.scale.z = pitSide(t);
        root.updateMatrixWorld();
        for (const m of men) m.z = Math.max(m.z, 2.6);
      },
      step(cars: Racer[], dt: number, eye: THREE.Vector3) {
        // The car being served, or the one on its way in.
        let who = -1;
        cars.forEach((c, k) => {
          if (c.entry.team !== crew.team || !c.pit || c.pit.phase === 'out') return;
          if (who < 0 || c.pit.phase === 'stop') who = k;
        });
        const c = who < 0 ? null : cars[who];
        const near = c ? Math.hypot(c.x - root.position.x, c.z - root.position.z) : 999;
        const called = c?.pit?.phase === 'stop' || near < 72;
        crew.busy = called ? 3.5 : Math.max(0, crew.busy - dt);
        const T = c?.pit?.phase === 'stop' ? c.pit.total : 0;
        const e = T ? T - c!.pit!.left : 0;
        const has = (p: string): boolean => Boolean(c?.pit?.jobs.some(j => j.part === p));
        const up = T ? smooth(0.28, 0.5, e) - smooth(T - 0.75, T - 0.58, e) : 0;
        const view = who < 0 ? null : fleet.views[who];
        if (view && T) view.work = { lift: up * RAISE, off: WHEELS.map((_, k) => e > 0.9 + (pitSide(t) > 0 ? k : k ^ 1) * 0.035), nose: has('frontWing') && e > 2.5, tail: has('rearWing') && e > 2.5 };
        const asks: Ask[] = [];
        const home = (n: number): Ask => ({ x: 3.4 - (n % 9) * 0.85, z: n < 9 ? 2.55 : 3.3, a: -Math.PI / 2, hip: n < 9 ? 0.74 : 0.92, lean: n < 9 ? 0.45 : 0.05 });

        HUBS.forEach((hub, w) => {
          const s = Math.sign(hub[2]);
          const lag = w * 0.035;
          const y = hub[1] + up * RAISE;
          const face = (-s * Math.PI) / 2;
          const rim = hub[2] + s * (w < 2 ? 0.16 : 0.225);
          const [gun, puller, fitter] = [w * 3, w * 3 + 1, w * 3 + 2];
          const n1 = smooth(0.32 + lag, 0.45 + lag, e) - smooth(0.82 + lag, 0.94 + lag, e);
          const n2 = smooth(1.72 + lag, 1.84 + lag, e) - smooth(2.2 + lag, 2.32 + lag, e);
          const on = Math.max(n1, n2);
          // The gun: on the nut, or drawn back out of the way.
          const buzz = on > 0.95 ? Math.sin(e * 190) * 0.006 : 0;
          const g: P3 = mix([hub[0] + 0.62, 0.62, rim + s * 0.55], [hub[0], y + buzz, rim + s * 0.2], on);
          guns[w].visible = called || crew.busy > 0;
          if (called) {
            const tight = T ? 1 : 0.35;
            const done = T > 0 && e > 2.35 + lag;
            asks[gun] = {
              x: hub[0] + 0.52, z: s * (2.35 - 0.72 * tight), a: face - s * 0.75 * tight * (on > 0.3 ? 1 : 0.6), hip: done ? 0.9 : 0.5, lean: done ? 0.05 : 0.3 + on * 0.25,
              hold: done ? [[men[gun].x, 1.9, men[gun].z], [g[0], g[1], g[2]]] : [[g[0] + 0.05, g[1] + 0.02, g[2]], [g[0], g[1] - 0.14, g[2] + s * 0.05]]
            };
            const off = smooth(0.92 + lag, 1.28 + lag, e);
            const m = men[puller];
            const grip = (p: P3): [P3, P3] => [[p[0] - 0.27 * s, p[1] + 0.02, p[2] + s * 0.12], [p[0] + 0.27 * s, p[1] + 0.02, p[2] + s * 0.12]];
            const hold: P3 = [m.x + Math.cos(m.a) * 0.5, 0.66, m.z + Math.sin(m.a) * 0.5];
            const lies = T ? mix([hub[0], y, hub[2]], hold, off) : hold;
            const gone = T > 0 && off > 0;
            old[w].visible = gone;
            old[w].position.set(...lies);
            asks[puller] = { x: hub[0] - 0.12, z: s * (T ? 1.62 + 0.62 * off : 2.35), a: face, hip: gone && off > 0.9 ? 0.86 : 0.66, lean: gone && off > 0.9 ? 0.15 : 0.55, hold: T ? grip(gone ? lies : [hub[0], y, rim]) : undefined };
            const fit = smooth(1.2 + lag, 1.66 + lag, e);
            const q = men[fitter];
            const arms: P3 = [q.x + Math.cos(q.a) * 0.45, 0.6, q.z + Math.sin(q.a) * 0.45];
            const out: P3 = [hub[0], y + 0.03, hub[2] + s * 0.62];
            const comes = !T ? arms : fit < 0.55 ? mix(arms, out, fit / 0.55) : mix(out, [hub[0], y, hub[2]], (fit - 0.55) / 0.45);
            fresh[w].visible = true;
            fresh[w].position.set(...comes);
            const letGo = T > 0 && e > 1.95 + lag;
            asks[fitter] = { x: hub[0] - 0.72 + (letGo ? -0.1 : fit * 0.22), z: s * (T ? (letGo ? 2.0 : 1.68) : 2.3), a: face + s * 0.45 * (T ? 1 : 0), hip: letGo ? 0.92 : 0.7, lean: letGo ? 0.05 : 0.45, hold: letGo ? undefined : grip(comes) };
          } else {
            old[w].visible = false;
            fresh[w].visible = false;
            for (const n of [gun, puller, fitter]) asks[n] = home(n);
            guns[w].visible = true;
            const m = men[gun];
            g[0] = m.x + Math.cos(m.a) * 0.36;
            g[1] = 0.85;
            g[2] = m.z + Math.sin(m.a) * 0.36;
            asks[gun].hold = [[g[0] - 0.05, g[1], g[2]], [g[0] + 0.05, g[1] - 0.1, g[2]]];
          }
          guns[w].position.set(...g);
          guns[w].rotation.y = s > 0 || !called ? 0 : Math.PI;
        });

        // The jacks: the front one walks in once the car has stopped, and is out of its way before it goes.
        [12, 13].forEach((n, k) => {
          const dir = k ? -1 : 1;
          const under = T ? smooth(0.02, 0.24, e) * (1 - smooth(T - 0.56, T - 0.3, e)) : 0;
          const away = T ? smooth(T - 0.56, T - 0.3, e) : 0;
          const foot: P3 = called ? [dir * (2.35 + (k ? 0.12 : 0) + (1 - under) * 0.5), 0, (1 - under) * (k ? 0 : 1.9) * (T && !away ? 1 : 1)] : [men[n].x + 0.2, 0, men[n].z - 0.5];
          const tip = 0.62 - up * 0.42;
          jacks[k].position.set(...foot);
          jacks[k].rotation.set(0, dir > 0 ? 0 : Math.PI, tip, 'YXZ');
          const end: P3 = [foot[0] + dir * Math.cos(tip) * 1.4, foot[1] + Math.sin(tip) * 1.4 + 0.06, foot[2]];
          asks[n] = called
            ? { x: end[0] + dir * 0.34, z: end[2], a: dir > 0 ? Math.PI : 0, hip: 0.84 - up * 0.12, lean: 0.35 + up * 0.35, hold: dir > 0 ? [[end[0], end[1], end[2] + 0.2], [end[0], end[1], end[2] - 0.2]] : [[end[0], end[1], end[2] - 0.2], [end[0], end[1], end[2] + 0.2]] }
            : home(n);
        });

        // The lollipop: down in front of the driver until everybody is clear.
        {
          const m = men[14];
          const go = T ? smooth(T - 0.16, T, e) : called ? 0 : 1;
          const grip: P3 = [m.x + Math.cos(m.a) * 0.34, 1.12, m.z + Math.sin(m.a) * 0.34];
          const tip: P3 = called ? mix([3.25, 1.05, 0.15], [3.1, 2.5, 1.1], go) : [grip[0], 2.7, grip[2]];
          const { a, b } = scratch;
          a.set(tip[0] - grip[0], tip[1] - grip[1], tip[2] - grip[2]);
          const long = a.length();
          pole.position.set(...grip);
          pole.scale.set(1, long, 1);
          pole.quaternion.setFromUnitVectors(b.set(0, 1, 0), a.divideScalar(long));
          disc.position.set(...tip);
          sign.color.setRGB(...((go > 0.5 && called ? [0.03, 0.42, 0.06] : [0.55, 0.03, 0.025]) as P3));
          asks[14] = called ? { x: 3.45, z: 1.95, a: -Math.PI * 0.55, hold: [mix(grip, tip, 0.25), grip] } : { ...home(14), hip: 0.92, lean: 0, hold: [mix(grip, tip, 0.2), grip] };
        }

        // Two more for whatever else is broken: a nose, a rear wing, a look at the engine.
        [15, 16].forEach((n, k) => {
          const name = k ? 'tail' : 'nose';
          const job = called && has(k ? 'rearWing' : 'frontWing');
          const m = men[n];
          let g = pieces[`${name}${who}`];
          if (job && !g) {
            g = pieces[`${name}${who}`] = fleet.piece(name, who);
            root.add(g);
          }
          for (const key in pieces) if (key.startsWith(name)) pieces[key].visible = false;
          if (job) {
            // Held where the hands are, then slid home.
            const inn = smooth(2.6, 3.3, e);
            const held: P3 = [m.x + Math.cos(m.a) * 0.55 - (k ? -2.1 : 2.05), 0.45, m.z + Math.sin(m.a) * 0.55];
            const via: P3 = k ? [-0.5, 0.5, 0] : [0.75, 0.05, 0];
            const at = inn < 0.6 ? mix(held, via, inn / 0.6) : mix(via, [0, up * RAISE, 0], (inn - 0.6) / 0.4);
            g.visible = true;
            g.position.set(...at);
            const mid: P3 = [at[0] + (k ? -2.1 : 2.05), at[1] + (k ? 0.75 : 0.3), at[2]];
            asks[n] = { x: k ? -2.75 : 2.75, z: T ? 1.35 - inn * 0.35 : 1.9, a: -Math.PI / 2 + (k ? 0.6 : -0.6), hip: k ? 0.92 : 0.7, lean: 0.35, hold: e > 3.4 ? undefined : [[mid[0] - 0.3, mid[1], mid[2] + 0.2], [mid[0] + 0.3, mid[1], mid[2] + 0.2]] };
          } else if (called && !k && has('engine')) asks[n] = { x: -0.85, z: T ? 1.12 : 1.9, a: -Math.PI / 2, hip: 0.92, lean: 0.75, hold: [[-1.05, 0.86, 0.2], [-0.65, 0.84, 0.25]] };
          else asks[n] = home(n);
        });

        const far = !called && crew.busy <= 0;
        men.forEach((m, i) => {
          const a = asks[i];
          const dx = a.x - m.x;
          const dz = a.z - m.z;
          const dist = Math.hypot(dx, dz);
          const want = Math.min(RUN, dist * (T ? 9 : 5));
          m.pace += (want - m.pace) * Math.min(1, dt * 14);
          const step = Math.min(dist, m.pace * dt);
          if (dist > 1e-4) {
            m.x += (dx / dist) * step;
            m.z += (dz / dist) * step;
          }
          m.stride += m.pace * dt * 3.4;
          const moving = m.pace > 1.6 && dist > 0.5;
          const face = moving ? Math.atan2(dz, dx) : a.a;
          m.a += Math.atan2(Math.sin(face - m.a), Math.cos(face - m.a)) * Math.min(1, dt * 11);
          const ease = Math.min(1, dt * 12);
          // They breathe and shift their weight while they wait.
          m.hip += ((moving ? 0.9 : (a.hip ?? 0.92) - (far ? 0.006 * Math.sin(m.stride + performance.now() / 700 + i) : 0)) - m.hip) * ease;
          m.lean += ((moving ? 0.1 : a.lean ?? 0) - m.lean) * ease;
          m.left = a.hold ? a.hold[0] : null;
          m.right = a.hold ? a.hold[1] : null;
          // Waiting, they watch the road the car comes from.
          m.look = a.hold && T ? a.hold[0] : called && c ? [near * -0.9, 1, 0] : null;
          draw(i, m);
        });
        people.flush(root.worldToLocal(scratch.a.copy(eye)));
      }
    };
    crew.wear(first);
    group.add(root);
    return crew;
  };

  const own = build(team);
  let guest: ReturnType<typeof build> | null = null;
  return {
    group,
    update(cars, dt, eye) {
      for (const v of fleet.views) v.work = null;
      own.root.visible = own.root.position.distanceTo(eye) < 260;
      own.step(cars, own.root.visible ? dt : 0.2, eye);
      if (!guest || guest.busy <= 0) {
        let best = 220;
        let id: TeamId | null = null;
        for (const c of cars) {
          if (!c.pit || c.pit.phase === 'out' || c.entry.team === own.team) continue;
          const d = Math.hypot(c.x - eye.x, c.z - eye.z);
          if (d < best) {
            best = d;
            id = c.entry.team;
          }
        }
        if (id) {
          guest ??= build(id);
          guest.wear(id);
        }
        if (guest) guest.root.visible = Boolean(id);
      }
      if (guest?.root.visible) guest.step(cars, dt, eye);
    },
    dispose() {
      for (const o of made) o.dispose();
    }
  };
}
