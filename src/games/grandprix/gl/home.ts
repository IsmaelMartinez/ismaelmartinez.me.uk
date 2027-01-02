/**
 * The end of the ride home as `arrival.ts` has it: the car at the board with its place on it, in the lane in front of its own garage,
 * the driver climbing out of it and the crew who run in. The team's others are still at the box behind them (`crew.ts`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { APART, BOARD, createArrival, driverAt, HUB, marshalAt, MATES, mateAt, rollsIn, shotsOf, stirsAt, viewAt, wheelAt, type Act, type Arrival, type Place } from '../arrival';
import { boxAt, lanePath, pitSide } from '../pits';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { DS, groundY, sampleAt, type Track } from '../track';
import { gloves } from './cars';
import { createTroupe, type Figure } from './figure';
import { driverLook, helmeted, lookOf } from './looks';
import { atBox, atOnce, wornOn, type Helmet, type Podium, type InParts } from './podium';

/** How much of the team's colour is left in the shirts round the driver. */
const SHADE = 0.3;

/** A scene like the podium, that ends by itself and has a car in it that moves. */
export interface Home extends Omit<Podium, 'cues' | 'time'> { readonly plan: Arrival }

export const createHome = (...as: Parameters<typeof homeInParts>): Home => atOnce(homeInParts(...as));
/** `top` is the first three, as places in `field`; `mine` is one of them. `car` is the player's as it is drawn, whose steering wheel comes off. */
export function* homeInParts(t: Track, figure: Figure, field: Racer[], mine: number, top: readonly number[], seed: number, car: THREE.Object3D, helmet: Helmet | null, tall = false): InParts<Home> {
  const team = field[mine].entry.team;
  const place = (top.indexOf(mine) + 1) as Place;
  const plan = createArrival(seed, place, TEAM_IDS.indexOf(team), tall);
  const shots = shotsOf(plan);
  const side = pitSide(t);
  const u = boxAt(TEAMS[team].rank);
  const group = new THREE.Group();
  group.name = 'home';
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(o: T): T => {
    made.push(o);
    return o;
  };

  yield made;
  // ---- the cars: the player's rolls, and whoever was in front stands at their own board already
  const across = (at: number): number => side * lanePath(t, at);
  const cars = field.map((c, k) => (k === mine ? atBox(t, c, u, across(u)) : top.includes(k) ? atBox(t, c, u + (place - 1 - top.indexOf(k)) * APART, across(u + (place - 1 - top.indexOf(k)) * APART)) : c));
  const me = cars[mine];
  const rest = { x: me.x, y: me.y, z: me.z, s: me.place.s };
  const [fx, fz] = [Math.cos(me.a), Math.sin(me.a)];
  group.position.set(me.x, me.y, me.z);
  group.rotation.set(0, -me.a, Math.atan(sampleAt(t, t.grade, me.place.s)), 'YZX');
  // Written for the garages on the right, like all that is done there.
  group.scale.z = side;
  /** What goes along with the car until it stands. */
  const rolling = new THREE.Group();
  group.add(rolling);

  yield made;
  // ---- the boards
  const white = keep(new THREE.MeshStandardMaterial({ color: 0xd8d5ca, roughness: 0.6 }));
  const box = (w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [768, 256];
  const c = canvas.getContext('2d')!;
  ['#c99a1c', '#5d646c', '#a8683a'].forEach((ink, k) => {
    c.fillStyle = '#efece2';
    c.fillRect(k * 256, 0, 256, 256);
    c.fillStyle = ink;
    c.fillRect(k * 256, 206, 256, 50);
    c.font = 'italic 900 200px "Arial Black", "Helvetica Neue", Impact, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#16171b';
    c.fillText(String(k + 1), 122 + k * 256, 112);
  });
  const print = keep(new THREE.CanvasTexture(canvas));
  print.colorSpace = THREE.SRGBColorSpace;
  print.anisotropy = 8;
  yield made;
  const [plates, posts]: THREE.BufferGeometry[][] = [[], []];
  // The third one's is not out yet when the second comes in: he would roll up before it, and not before his own.
  for (let k = 0; k < (place === 2 ? 2 : 3); k++) {
    const x = (place - 1 - k) * APART + BOARD.x;
    for (const back of [0, 1]) {
      // Both of its faces can be read, one of them by whoever drives up to it.
      const g = new THREE.PlaneGeometry(0.66, 0.66);
      const uv = g.getAttribute('uv');
      for (let q = 0; q < 4; q++) uv.setX(q, ((side < 0 ? 1 - uv.getX(q) : uv.getX(q)) + k) / 3);
      plates.push(g.translate(0, 0, 0.022).rotateY(back ? Math.PI : 0).rotateY(-Math.PI / 2 + 0.3).translate(x, 1.02, BOARD.z));
    }
    posts.push(...[box(0.7, 0.7, 0.036, 0, 1.02, 0), box(0.05, 0.72, 0.05, 0, 0.34, 0), box(0.52, 0.03, 0.42, 0, 0.015, 0)].map(g => g.rotateY(-Math.PI / 2 + 0.3).translate(x, 0, BOARD.z)));
  }
  const face = keep(new THREE.MeshStandardMaterial({ map: print, roughness: 0.55 }));
  const solid = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = group): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    to.add(o);
    return o;
  };
  solid(keep(mergeGeometries(posts)!), white);
  solid(keep(mergeGeometries(plates)!), face).castShadow = false;

  yield made;
  // ---- the people: the driver goes along with the car, so there is a troupe for one
  const alone = keep(createTroupe(figure, 1, true, side < 0));
  rolling.add(alone.mesh);
  const folk = keep(createTroupe(figure, MATES + 1, true, side < 0));
  yield made;
  group.add(folk.mesh);
  const pale = (q: THREE.Color): THREE.Color => {
    const sum = q.r + q.g + q.b;
    return sum > 2.2 ? q.setRGB(0.62, 0.62, 0.6) : sum < 0.16 ? q.addScalar(0.05) : q;
  };
  const wear = (who: typeof folk, n: number, id: TeamId, look: Parameters<typeof folk.wear>[5], dim = 1): void => {
    const paint = TEAMS[id];
    const second = pale(new THREE.Color(paint.second === paint.base ? paint.accent : paint.second));
    who.wear(n, pale(new THREE.Color(paint.base)).multiplyScalar(dim), second, second, TEAM_IDS.indexOf(id), look);
  };
  yield made;
  const hand = gloves(field[mine].entry.driver.helmet);
  wear(alone, 0, team, helmeted(field[mine].entry.driver, [hand.r, hand.g, hand.b], Boolean(helmet)));
  // Those who get to him first are in the team's shirts, and darker: the overalls round the helmet are his alone, or he is lost among them.
  for (let n = 0; n < MATES; n++) wear(folk, n, team, { ...lookOf(team, n + 2, n < 3 ? 'staff' : 'crew'), helmet: false }, n < 3 ? SHADE : 1);
  // Whoever has won is there before anybody else, with a hand out.
  if (place > 1) wear(folk, 0, field[top[0]].entry.team, driverLook(field[top[0]].entry.driver));
  folk.wear(MATES, new THREE.Color(0.75, 0.3, 0.03), new THREE.Color(0.6, 0.6, 0.57), new THREE.Color(0.75, 0.3, 0.03), -1, { ...lookOf(null, 5, 'staff'), helmet: false, cap: true });
  yield made;
  const worn = helmet && wornOn(helmet, side < 0);
  if (worn) rolling.add(worn.mesh);

  yield made;
  // ---- the steering wheel, which is the car's own
  let fixed: THREE.Mesh | null = null;
  car.traverse(o => void (o.name === 'steering' && (fixed = o as THREE.Mesh)));
  const loose = new THREE.Group();
  rolling.add(loose);
  if (fixed) {
    const its = new THREE.Mesh((fixed as THREE.Mesh).geometry, (fixed as THREE.Mesh).material);
    its.position.set(-HUB[0], -HUB[1], -HUB[2]);
    its.castShadow = true;
    loose.add(its);
  }

  const head = new THREE.Matrix4();
  let time = 0;
  let shot = -1;
  let fresh = true;
  const here = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const posed = (who: typeof folk, n: number, act: Act, dt: number): void => who.pose(n, Object.assign(act, { dt }));
  return {
    group, cars, plan,
    update(dt, eye) {
      time += dt;
      const { togo, v, ax } = rollsIn(plan, time);
      me.x = rest.x - fx * togo;
      me.z = rest.z - fz * togo;
      me.place.s = (rest.s - togo + t.length) % t.length;
      me.place.i = Math.floor(me.place.s / DS);
      me.y = groundY(t, me.place.s, me.place.d);
      me.vx = v;
      me.ax = ax;
      me.brake = ax ? 0.4 : 0;
      rolling.position.x = -togo;
      if (fixed) fixed.visible = false;
      const { at, tip } = wheelAt(plan, time);
      loose.position.set(...at);
      loose.rotation.z = tip;
      const driver = driverAt(plan, time);
      driver.anew = plan.skips > 0 && time >= plan.down && time - dt < plan.down;
      posed(alone, 0, driver, dt);
      alone.skull(0, head);
      worn?.follow(head);
      for (let n = 0; n < MATES; n++) posed(folk, n, mateAt(plan, n, time), dt);
      posed(folk, MATES, marshalAt(plan, time), dt);
      group.updateMatrixWorld();
      alone.flush(rolling.worldToLocal(here.copy(eye)));
      folk.flush(group.worldToLocal(here.copy(eye)));
    },
    stir: () => stirsAt(plan, time),
    view(camera, calm) {
      const now = viewAt(plan, shots, time, camera.aspect, calm);
      const cut = now.shot !== shot || fresh;
      shot = now.shot;
      fresh = false;
      group.updateMatrixWorld();
      camera.up.set(0, 1, 0);
      camera.position.copy(group.localToWorld(here.fromArray(now.eye)));
      camera.lookAt(group.localToWorld(goal.fromArray(now.at)));
      camera.fov = now.fov;
      camera.near = 0.2;
      camera.updateProjectionMatrix();
      return cut;
    },
    strike() {
      if (fixed) fixed.visible = true;
    },
    dispose() {
      if (fixed) fixed.visible = true;
      for (const o of made) o.dispose();
    }
  };
}
