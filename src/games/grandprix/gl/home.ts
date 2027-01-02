/**
 * The end of the ride home as `arrival.ts` has it: the car at the board with its place on it, in the lane in front of its own garage, and its driver beside it
 * among the crew. The team's others are still at the box behind them (`crew.ts`).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { APART, BOARD, createArrival, laid, PEOPLE, SHOULDER, shotsOf, stirsAt, viewAt, wornBy, type Arrival, type P3, type Place } from '../arrival';
import { boxAt, lanePath, pitSide } from '../pits';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { sampleAt, type Track } from '../track';
import { gloves } from './cars';
import { createTroupe, type Figure, type Take } from './figure';
import { driverLook, helmeted, lookOf } from './looks';
import { atBox, atOnce, wornOn, type Helmet, type InParts, type Podium } from './podium';

/** How much of the team's colour is left in the shirts round the driver. */
const SHADE = 0.3;

/** A scene like the podium, that ends by itself. */
export interface Home extends Omit<Podium, 'cues' | 'time'> { readonly plan: Arrival }

export const createHome = (...as: Parameters<typeof homeInParts>): Home => atOnce(homeInParts(...as));
/** `top` is the first three, as places in `field`; `mine` is one of them. */
export function* homeInParts(t: Track, figure: Figure, field: Racer[], mine: number, top: readonly number[], seed: number, helmet: Helmet | null): InParts<Home> {
  const team = field[mine].entry.team;
  const place = (top.indexOf(mine) + 1) as Place;
  const plan = createArrival(seed, place);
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
  // ---- the cars: the player's, and whoever was in front stands at their own board already
  const across = (at: number): number => side * lanePath(t, at);
  const cars = field.map((c, k) => (k === mine ? atBox(t, c, u, across(u)) : top.includes(k) ? atBox(t, c, u + (place - 1 - top.indexOf(k)) * APART, across(u + (place - 1 - top.indexOf(k)) * APART)) : c));
  const me = cars[mine];
  group.position.set(me.x, me.y, me.z);
  group.rotation.set(0, -me.a, Math.atan(sampleAt(t, t.grade, me.place.s)), 'YZX');
  // Written for the garages on the right, like all that is done there.
  group.scale.z = side;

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
  const solid = (g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    return o;
  };
  solid(keep(mergeGeometries(posts)!), white);
  solid(keep(mergeGeometries(plates)!), face).castShadow = false;

  yield made;
  // ---- the people: the driver first, then whoever greets him, then the rest
  const folk = keep(createTroupe(figure, PEOPLE, true, side < 0));
  yield made;
  group.add(folk.mesh);
  const pale = (q: THREE.Color): THREE.Color => {
    const sum = q.r + q.g + q.b;
    return sum > 2.2 ? q.setRGB(0.62, 0.62, 0.6) : sum < 0.16 ? q.addScalar(0.05) : q;
  };
  const wear = (n: number, id: TeamId, look: Parameters<typeof folk.wear>[5], dim = 1): void => {
    const paint = TEAMS[id];
    const second = pale(new THREE.Color(paint.second === paint.base ? paint.accent : paint.second));
    folk.wear(n, pale(new THREE.Color(paint.base)).multiplyScalar(dim), second, second, TEAM_IDS.indexOf(id), look);
  };
  yield made;
  const hand = gloves(field[mine].entry.driver.helmet);
  wear(0, team, helmeted(field[mine].entry.driver, [hand.r, hand.g, hand.b], Boolean(helmet)));
  // Whoever is next to him is in the team's shirt, and darker: the overalls round the helmet are his alone, or he is lost among them.
  for (let n = 1; n < PEOPLE; n++) wear(n, team, { ...lookOf(team, n + 1, n < 4 ? 'staff' : 'crew'), helmet: false }, n < 4 ? SHADE : 1);
  // Whoever has won stands there with them.
  if (place > 1) wear(2, field[top[0]].entry.team, driverLook(field[top[0]].entry.driver));
  yield made;
  const worn = helmet && wornOn(helmet, side < 0);
  if (worn) group.add(worn.mesh);

  const moved = new THREE.Matrix4();
  const shoulder = figure.rest[(SHOULDER === 1) !== plan.flip ? 'upper.R' : 'upper.L'].from;
  let time = 0;
  let shot = -1;
  const here = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const pose = (n: number, take: Take, dt: number): void => folk.pose(n, { x: 0, y: 0, z: 0, a: 0, hip: 0.93, lean: 0, step: 0, run: 0, left: null, right: null, mood: { smile: 0.85, open: n === 1 ? 0.25 : 0.1 }, take, dt });
  return {
    group, cars, plan,
    update(dt, eye) {
      time += dt;
      for (let n = 0; n < PEOPLE; n++) {
        const take = wornBy(plan, figure.takes, n, time);
        if (n === 1) {
          folk.chest(0, moved);
          take.hold = laid(plan, take.row, here.copy(shoulder).applyMatrix4(moved).toArray() as P3, time);
        }
        pose(n, take, dt);
      }
      folk.skull(0, moved);
      worn?.follow(moved);
      group.updateMatrixWorld();
      folk.flush(group.worldToLocal(here.copy(eye)));
    },
    stir: () => stirsAt(plan, time),
    view(camera, calm, soon = 0) {
      const now = viewAt(plan, shots, time + soon, camera.aspect, calm);
      const cut = now.shot !== shot;
      shot = now.shot;
      group.updateMatrixWorld();
      camera.up.set(0, 1, 0);
      camera.position.copy(group.localToWorld(here.fromArray(now.eye)));
      camera.lookAt(group.localToWorld(goal.fromArray(now.at)));
      camera.fov = now.fov;
      camera.near = 0.2;
      camera.updateProjectionMatrix();
      return cut;
    },
    dispose() {
      for (const o of made) o.dispose();
    }
  };
}
