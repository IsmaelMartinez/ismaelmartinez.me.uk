/**
 * The pit crew at work: eighteen jointed people a team, who come out for their
 * car, jack it up, take its wheels off, put new ones on and let it go. They keep
 * to the clock the rules run (`Racer.pit`), so what is seen is what is waited
 * for. The player's team is always there; a second crew serves whichever other
 * car is stopping nearest the camera.
 *
 * Nobody is ever in the car's way. It comes in and leaves straight along z = 0,
 * a metre either side: until it has stopped, and from `CLEAR` before it goes,
 * everybody stands at `AWAY` or more, and they cross to the garage only once it
 * has gone.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Fleet } from './cars';
import { createTroupe, type Figure } from './figure';
import type { Racer } from '../race';
import { WHEELS } from '../damage';
import { boxAt, laneOffset, pitSide } from '../pits';
import { GANTRY } from './pitlane';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { groundY, sampleAt, type Track } from '../track';
import { clamp } from '../../engine/math';

type P3 = [number, number, number];

/** Where the wheels are, in the car's own metres: ahead, up, right. In the order of WHEELS. */
const HUBS: P3[] = [[1.42, 0.325, -0.86], [1.42, 0.325, 0.86], [-1.5, 0.335, -0.8], [-1.5, 0.335, 0.8]];
/** How far the jacks raise the car. */
const RAISE = 0.1;
const RUN = 4.8;
/** How far from the car's own line they wait for it. */
const AWAY = 2.05;
/** Seconds before it leaves by which they are all back there. */
const CLEAR = 0.42;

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

const CREW = 18;

export interface Crews {
  group: THREE.Group;
  /** Before the fleet's own update, because it raises cars and takes their wheels off. */
  update(cars: Racer[], dt: number, eye: THREE.Vector3): void;
  dispose(): void;
}

export function createCrews(t: Track, fleet: Fleet, figure: Figure, team: TeamId, player: number): Crews {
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
  const tube = (r0: number, r1: number, long: number, c: P3, sides = 14): THREE.BufferGeometry => tone(new THREE.CylinderGeometry(r0, r1, long, sides).rotateX(Math.PI / 2), () => c);
  const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => keep(mergeGeometries(list)!);
  const STEEL: P3 = [0.5, 0.5, 0.52];
  // The gun points along -z, at the hub on the right of the car: socket, neck, hammer case, motor, grip, trigger and air fitting.
  const gunShape = join([
    tube(0.046, 0.046, 0.075, STEEL, 6).translate(0, 0, -0.255),
    tube(0.026, 0.026, 0.07, DARK).translate(0, 0, -0.19),
    tube(0.062, 0.04, 0.07, STEEL).translate(0, 0, -0.13),
    tube(0.066, 0.062, 0.13, [0.62, 0.4, 0.02]).translate(0, 0, -0.03),
    tube(0.068, 0.068, 0.018, DARK).translate(0, 0, 0.04),
    tube(0.05, 0.064, 0.1, [0.62, 0.4, 0.02]).translate(0, 0, 0.095),
    tube(0.03, 0.05, 0.02, DARK).translate(0, 0, 0.155),
    tone(new THREE.BoxGeometry(0.044, 0.17, 0.062).rotateX(-0.18).translate(0, -0.13, 0.075), () => DARK),
    tone(new THREE.BoxGeometry(0.016, 0.045, 0.02).translate(0, -0.08, 0.025), () => [0.6, 0.04, 0.03]),
    tone(new THREE.CylinderGeometry(0.017, 0.017, 0.06, 8).translate(0, -0.235, 0.095), () => [0.55, 0.42, 0.12])
  ]);
  // The jack's foot is at its origin and its handle runs out along +x: two cheeks on four wheels, and the long lever.
  const wheelAt = (x: number, z: number, q: number): THREE.BufferGeometry => tube(q, q, 0.035, DARK, 14).translate(x, q, z);
  const jackBase = join([
    ...[-0.13, 0.13].map(z => tone(new THREE.BoxGeometry(0.62, 0.05, 0.02).translate(0.1, 0.075, z), () => [0.6, 0.05, 0.04])),
    tone(new THREE.BoxGeometry(0.1, 0.03, 0.26).translate(0.36, 0.08, 0), () => [0.6, 0.05, 0.04]),
    ...[-0.16, 0.16].flatMap(z => [wheelAt(-0.16, z, 0.04), wheelAt(0.36, z, 0.062)])
  ]);
  const jackLever = join([
    tone(new THREE.BoxGeometry(0.34, 0.036, 0.05).translate(-0.17, 0, 0), () => STEEL),
    tone(new THREE.BoxGeometry(0.09, 0.05, 0.46).translate(-0.33, 0.02, 0), () => DARK),
    ...[-0.05, 0.05].map(z => tone(new THREE.CylinderGeometry(0.014, 0.014, 1.12, 8).rotateZ(Math.PI / 2).translate(0.5, 0, z), () => STEEL)),
    tone(new THREE.BoxGeometry(0.03, 0.02, 0.12).translate(0.55, 0, 0), () => STEEL),
    tube(0.02, 0.02, 0.5, DARK, 10).translate(1.06, 0, 0)
  ]);
  const bottle = join([
    tone(new THREE.CylinderGeometry(0.085, 0.085, 0.46, 14).translate(0, 0.23, 0), () => [0.62, 0.03, 0.025]),
    tone(new THREE.SphereGeometry(0.085, 14, 6, 0, 7, 0, Math.PI / 2).translate(0, 0.46, 0), () => [0.62, 0.03, 0.025]),
    tone(new THREE.BoxGeometry(0.03, 0.05, 0.16).translate(0, 0.57, 0.02), () => DARK),
    tone(new THREE.CylinderGeometry(0.014, 0.022, 0.3, 8).rotateX(-0.9).translate(0, 0.45, -0.15), () => DARK)
  ]);
  const poleShape = keep(tone(new THREE.CylinderGeometry(0.016, 0.016, 1, 8).translate(0, 0.5, 0), () => [0.7, 0.7, 0.72]));
  const discShape = keep(tone(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 28).rotateZ(Math.PI / 2), (_x, y, z) => (Math.hypot(y, z) > 0.2 ? [1.6, 1.6, 1.6] : [1, 1, 1])));

  const scratch = { a: new THREE.Vector3(), b: new THREE.Vector3() };

  const build = (first: TeamId): { root: THREE.Group; team: TeamId; busy: number; wear(id: TeamId): void; step(cars: Racer[], dt: number, eye: THREE.Vector3): void } => {
    const root = new THREE.Group();
    const people = keep(createTroupe(figure, CREW, true, pitSide(t) < 0));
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
    const jacks = [0, 1].map(() => {
      const base = solid(jackBase, kit);
      const lever = new THREE.Mesh(jackLever, kit);
      lever.castShadow = true;
      lever.position.set(0.2, 0.1, 0);
      base.add(lever);
      return { base, lever };
    });
    const flask = solid(bottle, kit);
    const hoses = keep(createHoses());
    const air = solid(hoses.shape, kit);
    air.frustumCulled = false;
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
        for (let i = 0; i < CREW; i++) people.wear(i, suit, sleeve, hat, TEAM_IDS.indexOf(id));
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
        // The car being served, the one on its way in, or the one that has not yet pulled away.
        let who = -1;
        const gap = (c: Racer): number => Math.hypot(c.x - root.position.x, c.z - root.position.z);
        cars.forEach((c, k) => {
          if (c.entry.team !== crew.team || !c.pit) return;
          // Driving through without stopping.
          if (k === player && c.pit.phase === 'in' && !c.boxing) return;
          if (c.pit.phase === 'out' && (gap(c) > 9 || !c.pit.total)) return;
          if (who < 0 || c.pit.phase !== 'in') who = k;
        });
        const c = who < 0 ? null : cars[who];
        const near = c ? gap(c) : 999;
        const stopped = Boolean(c?.pit && c.pit.phase !== 'in');
        const called = stopped || near < 80;
        crew.busy = called ? 3.5 : Math.max(0, crew.busy - dt);
        const T = stopped ? c!.pit!.total : 0;
        const e = !T ? 0 : c!.pit!.phase === 'out' ? T + 1 : T - c!.pit!.left;
        const has = (p: string): boolean => T > 0 && Boolean(c?.pit?.jobs.some(j => j.part === p));
        const up = T ? smooth(0.48, 0.74, e) - smooth(T - 0.86, T - 0.72, e) : 0;
        // It drops the last of the way, and rocks on its springs.
        const rock = T && e > T - 0.74 && e < T ? Math.sin((e - T + 0.74) * 21) * 0.012 * Math.exp((T - 0.74 - e) * 5) : 0;
        /** 1 while they may be at the car, 0 when they must be off its line. */
        const close = T ? smooth(0.05, 0.4, e) * (1 - smooth(T - 0.95, T - CLEAR - 0.05, e)) : 0;
        const view = who < 0 ? null : fleet.views[who];
        if (view && T && e < T) view.work = { lift: up * RAISE - rock, off: WHEELS.map((_, k) => { const at = e - (pitSide(t) > 0 ? k : k ^ 1) * 0.04; return at > 1.14 && at < 2.12; }), nose: has('frontWing') && e > 1 && e < T - 1.3, tail: has('rearWing') && e > 1 && e < T - 1.3 };
        const asks: Ask[] = [];
        const home = (n: number): Ask => ({ x: 3.4 - (n % 9) * 0.85, z: n < 9 ? 2.55 : 3.3, a: -Math.PI / 2, hip: n < 9 ? 0.74 : 0.92, lean: n < 9 ? 0.45 : 0.05 });

        HUBS.forEach((hub, w) => {
          const s = Math.sign(hub[2]);
          const lag = w * 0.04;
          const y = hub[1] + up * RAISE;
          const face = (-s * Math.PI) / 2;
          const rim = hub[2] + s * (w < 2 ? 0.16 : 0.225);
          const [gun, puller, fitter] = [w * 3, w * 3 + 1, w * 3 + 2];
          /** Towards the ends of the car, which is where there is room beside a wheel. */
          const out = w < 2 ? 1 : -1;
          const n1 = smooth(0.5 + lag, 0.64 + lag, e) - smooth(1.02 + lag, 1.14 + lag, e);
          const n2 = smooth(2.12 + lag, 2.26 + lag, e) - smooth(2.82 + lag, 2.95 + lag, e);
          const on = Math.max(n1, n2);
          // The gun: on the nut, or drawn back out of the way.
          const buzz = on > 0.95 ? Math.sin(e * 190) * 0.007 : 0;
          const m0 = men[gun];
          const lap: P3 = [m0.x + Math.cos(m0.a) * 0.42, m0.hip + 0.12, m0.z + Math.sin(m0.a) * 0.42];
          const g: P3 = mix(lap, [hub[0], y + buzz, rim + s * 0.27], on);
          if (called) {
            const done = T > 0 && e > 2.98 + lag;
            asks[gun] = {
              x: hub[0] + out * 0.5, z: s * (AWAY - 0.52 * close), a: face - s * out * 0.62 * (0.4 + 0.6 * close), hip: done ? 0.9 : 0.5, lean: done ? 0.02 : 0.22 + on * 0.25,
              // The left hand steadies the case, the right is on the trigger; afterwards it goes up to say so.
              hold: done ? [[m0.x + 0.1 * s, 1.95, m0.z], [g[0], g[1] - 0.12, g[2] + s * 0.07]] : [[g[0] + 0.02, g[1] + 0.02, g[2] - s * 0.06], [g[0], g[1] - 0.12, g[2] + s * 0.07]]
            };
            const off = smooth(1.14 + lag, 1.5 + lag, e);
            const down = smooth(1.62 + lag, 2.05 + lag, e);
            const m = men[puller];
            const grip = (p: P3): [P3, P3] => [[p[0] - 0.29 * s, p[1] + 0.02, p[2] + s * 0.1], [p[0] + 0.29 * s, p[1] + 0.02, p[2] + s * 0.1]];
            const hold: P3 = [m.x + Math.cos(m.a) * 0.42, 0.7, m.z + Math.sin(m.a) * 0.42];
            const flat: P3 = [hub[0] - out * 0.62, w < 2 ? 0.17 : 0.235, s * 2.72];
            const gone = T > 0 && off > 0;
            const lies = !gone ? hold : mix(mix([hub[0], y, hub[2]], hold, off), flat, down);
            old[w].visible = gone;
            old[w].position.set(...lies);
            // Laid on its face on the ground, out of everybody's way.
            old[w].rotation.set(down * (Math.PI / 2) * s, s > 0 ? Math.PI : 0, 0, 'XYZ');
            const free = T > 0 && e > 2.1 + lag;
            asks[puller] = {
              x: hub[0] - out * (0.1 + 0.34 * down), z: s * (!T ? AWAY + 0.05 : gone ? 1.72 + 0.42 * off : AWAY + 0.05 - 0.45 * close), a: down > 0.05 && !free ? face + Math.PI - s * out * 0.6 : face, hip: free ? 0.92 : gone && off > 0.9 && down < 0.1 ? 0.88 : down > 0.1 ? 0.62 : 0.64, lean: free ? 0.04 : down > 0.1 ? 0.8 : gone && off > 0.9 ? 0.12 : 0.5,
              hold: free ? undefined : gone ? (down > 0.5 ? [[lies[0] - 0.26, lies[1] + 0.12, lies[2]], [lies[0] + 0.26, lies[1] + 0.12, lies[2]]] : grip(lies)) : T ? grip([hub[0], y, rim]) : [[hub[0] - 0.2 * s, 0.75, s * (AWAY - 0.45)], [hub[0] + 0.2 * s, 0.75, s * (AWAY - 0.45)]]
            };
            const fit = smooth(1.5 + lag, 2.1 + lag, e);
            const q = men[fitter];
            const arms: P3 = [q.x + Math.cos(q.a) * 0.43, 0.68, q.z + Math.sin(q.a) * 0.43];
            const by: P3 = [hub[0], y + 0.02, hub[2] + s * 0.55];
            const comes = !T ? arms : fit < 0.55 ? mix(arms, by, fit / 0.55) : mix(by, [hub[0], y, hub[2]], (fit - 0.55) / 0.45);
            // Once it is on, the car's own wheel is that wheel.
            fresh[w].visible = !T || e < 2.12 + lag;
            fresh[w].position.set(...comes);
            fresh[w].rotation.set(0, (s > 0 ? Math.PI : 0) + (T ? (1 - Math.min(1, fit / 0.55)) * -s * out * 0.35 : -s * out * 0.35), 0, 'XYZ');
            const letGo = T > 0 && e > 2.5 + lag;
            asks[fitter] = {
              x: hub[0] - out * (letGo ? 0.62 : 0.72 - fit * 0.4), z: s * (T ? (letGo ? AWAY + 0.05 : AWAY - 0.35 * close - 0.12 * fit) : AWAY + 0.05), a: face + s * out * 0.35, hip: letGo ? 0.92 : fit > 0.1 ? 0.66 : 0.9, lean: letGo ? 0.04 : fit > 0.1 ? 0.45 : 0.1,
              hold: letGo ? (e > 2.98 + lag ? [[q.x, 1.9, q.z], [q.x + 0.2, 0.95, q.z - s * 0.2]] : undefined) : grip(comes)
            };
          } else {
            old[w].visible = false;
            fresh[w].visible = false;
            for (const n of [gun, puller, fitter]) asks[n] = home(n);
            asks[gun].hold = [[g[0], g[1] + 0.02, g[2]], [g[0], g[1] - 0.12, g[2] + 0.07]];
          }
          guns[w].position.set(...g);
          guns[w].rotation.y = called ? (s > 0 ? 0 : Math.PI) + (1 - on) * -s * out * 0.5 : Math.PI;
          // The air line: from the boom to the butt of the gun.
          const turn = guns[w].rotation.y;
          hoses.hang(w, [out * GANTRY.x, GANTRY.y, s * GANTRY.z], [g[0] + Math.sin(turn) * 0.09, g[1] - 0.26, g[2] + Math.cos(turn) * 0.09]);
        });
        hoses.done();

        // The jacks: brought in from the garage side once the car has stopped, and out of its way before it goes.
        [12, 13].forEach((n, k) => {
          const dir = k ? -1 : 1;
          const under = T ? smooth(0.04, 0.4, e) * (1 - smooth(T - 0.7, T - CLEAR + 0.1, e)) : 0;
          const foot: P3 = called ? [dir * (2.42 + (k ? 0.12 : 0) + (1 - under) * 0.75), 0, (1 - under) * (AWAY + 0.1)] : [men[n].x + 0.55, 0, men[n].z];
          const tip = called ? 0.72 - up * 0.5 : 0.72;
          jacks[k].base.position.set(...foot);
          jacks[k].base.rotation.y = dir > 0 ? 0 : Math.PI;
          jacks[k].lever.rotation.z = tip;
          const end: P3 = [foot[0] + dir * (0.2 + Math.cos(tip) * 1.06), 0.1 + Math.sin(tip) * 1.06, foot[2]];
          const flip = dir > 0 ? 1 : -1;
          asks[n] = called
            ? { x: end[0] + dir * (0.36 + up * 0.06), z: end[2], a: dir > 0 ? Math.PI : 0, hip: 0.88 - up * 0.16, lean: 0.25 + up * 0.5, hold: [[end[0], end[1], end[2] + 0.19 * flip], [end[0], end[1], end[2] - 0.19 * flip]] }
            : home(n);
        });

        // The lollipop: down in front of the driver until everybody is clear. He stands on the lane side, where he can see what is coming.
        {
          const m = men[14];
          const go = T ? smooth(T - 0.2, T - 0.02, e) : called ? 0 : 1;
          const grip: P3 = [m.x + Math.cos(m.a) * 0.34, 1.12, m.z + Math.sin(m.a) * 0.34];
          const tip: P3 = called ? mix([3.3, 1.05, -0.12], [3.3, 2.7, -1.5], go) : [grip[0], 2.7, grip[2]];
          const { a, b } = scratch;
          a.set(tip[0] - grip[0], tip[1] - grip[1], tip[2] - grip[2]);
          const long = a.length();
          pole.position.set(...grip);
          pole.scale.set(1, long, 1);
          pole.quaternion.setFromUnitVectors(b.set(0, 1, 0), a.divideScalar(long));
          disc.position.set(...tip);
          sign.color.setRGB(...((go > 0.5 && called ? [0.03, 0.42, 0.06] : [0.55, 0.03, 0.025]) as P3));
          asks[14] = called ? { x: 3.55, z: -AWAY + 0.1, a: Math.PI * 0.55, hold: [grip, mix(grip, tip, 0.25)] } : { ...home(14), hip: 0.92, lean: 0, hold: [mix(grip, tip, 0.2), grip] };
        }

        // And one with the fire bottle, who does nothing at all, watchfully.
        {
          const m = men[17];
          flask.position.set(m.x + Math.cos(m.a) * 0.3, 0.52, m.z + Math.sin(m.a) * 0.3);
          flask.rotation.y = -m.a - Math.PI / 2;
          asks[17] = { ...(called ? { x: -0.35, z: 3, a: -Math.PI / 2 } : home(17)), hip: 0.93, lean: 0.04, hold: [[flask.position.x - 0.02, 1.08, flask.position.z], [flask.position.x + 0.06, 0.82, flask.position.z + 0.04]] };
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
            const inn = smooth(T - 2.3, T - 1.35, e);
            const held: P3 = [m.x + Math.cos(m.a) * 0.55 - (k ? -2.1 : 2.05), 0.45, m.z + Math.sin(m.a) * 0.55];
            const via: P3 = k ? [-0.5, 0.5, 0] : [0.75, 0.05, 0];
            const at = inn < 0.6 ? mix(held, via, inn / 0.6) : mix(via, [0, up * RAISE, 0], (inn - 0.6) / 0.4);
            g.visible = true;
            g.position.set(...at);
            const mid: P3 = [at[0] + (k ? -2.1 : 2.05), at[1] + (k ? 0.75 : 0.3), at[2]];
            g.visible = e < T - 1.3;
            asks[n] = { x: k ? -2.05 : 2.05, z: AWAY - close * (0.75 + inn * 0.25), a: -Math.PI / 2 + (k ? 0.25 : -0.25), hip: k ? 0.92 : 0.7, lean: 0.35, hold: e > T - 1.25 ? undefined : [[mid[0] - 0.3, mid[1], mid[2] + 0.2], [mid[0] + 0.3, mid[1], mid[2] + 0.2]] };
          } else if (called && !k && has('engine')) asks[n] = { x: -0.55, z: AWAY - close * 0.95, a: -Math.PI / 2, hip: 0.92, lean: 0.75 * close, hold: close > 0.5 ? [[-0.75, 0.86, 0.2], [-0.35, 0.84, 0.25]] : undefined };
          // With nothing broken, one wipes the driver's visor and the other keeps the car steady on its jacks.
          else if (called && !k) asks[n] = { x: 0.42, z: AWAY - close * 0.98, a: -Math.PI / 2 - 0.35, hip: 0.9, lean: 0.5 * close, hold: close > 0.5 ? [[0.12, 0.93 + Math.sin(e * 9) * 0.03, 0.12], [0.3, 0.66, 0.5]] : undefined };
          else if (called) asks[n] = { x: -0.3, z: -AWAY + close * 0.72, a: Math.PI / 2, hip: 0.88, lean: 0.35 * close, hold: close > 0.5 ? [[-0.1, 0.62, -0.68], [-0.5, 0.62, -0.68]] : undefined };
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
          m.look = a.hold && T && close > 0.2 ? (a.hold[0][1] > 1.6 ? [3.4, 1.4, -1] : a.hold[0]) : called && c ? [e > T && T ? 9 : near * -0.9, 1, 0] : null;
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

/** Four air lines in one shape, each a slack curve from a pulley overhead to whatever is on the end of it. */
function createHoses(): { shape: THREE.BufferGeometry; hang(k: number, a: P3, b: P3): void; done(): void; dispose(): void } {
  const [LINES, ALONG, ROUND, THICK] = [4, 18, 6, 0.0135];
  const each = (ALONG + 1) * ROUND;
  const pos = new Float32Array(LINES * each * 3);
  const nor = new Float32Array(LINES * each * 3);
  const col = new Float32Array(LINES * each * 3);
  const index: number[] = [];
  for (let k = 0; k < LINES; k++) for (let i = 0; i <= ALONG; i++) for (let j = 0; j < ROUND; j++) {
    const v = k * each + i * ROUND + j;
    col.set(k % 2 ? [0.5, 0.04, 0.03] : [0.05, 0.16, 0.5], v * 3);
    if (i < ALONG) {
      const w = k * each + i * ROUND + ((j + 1) % ROUND);
      index.push(v, v + ROUND, w, w, v + ROUND, w + ROUND);
    }
  }
  const shape = new THREE.BufferGeometry();
  const attribute = (a: Float32Array): THREE.BufferAttribute => new THREE.BufferAttribute(a, 3).setUsage(THREE.DynamicDrawUsage);
  shape.setAttribute('position', attribute(pos));
  shape.setAttribute('normal', attribute(nor));
  shape.setAttribute('color', new THREE.BufferAttribute(col, 3));
  shape.setIndex(index);
  const [p, q, dir, x, y] = Array.from({ length: 5 }, () => new THREE.Vector3());
  return {
    shape,
    hang(k, a, b) {
      // Straight down out of the pulley, and up into the butt of the gun from below: a loop that is longer than it needs to be.
      const long = Math.hypot(a[0] - b[0], a[2] - b[2]);
      const at = (f: number, out: THREE.Vector3): THREE.Vector3 => {
        const g = 1 - f;
        const w = [g * g * g, 3 * g * g * f, 3 * g * f * f, f * f * f];
        const low = Math.max(0.05, b[1] - 0.5);
        return out.set(
          (w[0] + w[1]) * a[0] + (w[2] + w[3]) * b[0],
          w[0] * a[1] + w[1] * (a[1] - 1.1 - long * 0.2) + w[2] * low + w[3] * b[1],
          (w[0] + w[1]) * a[2] + (w[2] + w[3]) * b[2]
        );
      };
      for (let i = 0; i <= ALONG; i++) {
        const f = i / ALONG;
        at(f, p);
        dir.subVectors(at(Math.min(1, f + 0.02), q), at(Math.max(0, f - 0.02), y)).normalize();
        x.set(1, 0, 0).addScaledVector(dir, -dir.x).normalize();
        y.crossVectors(dir, x);
        for (let j = 0; j < ROUND; j++) {
          const v = (k * each + i * ROUND + j) * 3;
          const w = (j / ROUND) * Math.PI * 2;
          const [c, d] = [Math.cos(w), Math.sin(w)];
          const n = [x.x * c + y.x * d, x.y * c + y.y * d, x.z * c + y.z * d];
          nor.set(n, v);
          pos.set([p.x + n[0] * THICK, p.y + n[1] * THICK, p.z + n[2] * THICK], v);
        }
      }
    },
    done() {
      shape.attributes.position.needsUpdate = shape.attributes.normal.needsUpdate = true;
    },
    dispose: () => shape.dispose()
  };
}
