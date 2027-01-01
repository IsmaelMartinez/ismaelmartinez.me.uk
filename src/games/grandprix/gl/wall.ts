/** The team on the pit wall as their car takes the flag: who does what is `hangerAt`'s in `home.ts`. They are there from the last bend on, out of sight, and gone once nobody looks. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HANGERS, hangerAt, PLATE, WALL_AT } from '../home';
import { fromLine, pitSide, pitWall } from '../pits';
import type { Racer } from '../race';
import { TEAM_IDS, TEAMS, type TeamId } from '../teams';
import { groundY, sampleAt, type Track } from '../track';
import { createTroupe, type Figure } from './figure';
import { lookOf } from './looks';

export interface Hangers {
  group: THREE.Group;
  /** `laps` is how long the race is, nought for none. */
  update(cars: readonly Racer[], laps: number, dt: number, eye: THREE.Vector3): void;
  dispose(): void;
}
/** Metres before the line from which they are there: well before anybody can see the wall. */
const COMES = 1100;

export function createHangers(t: Track, figure: Figure, team: TeamId, player: number, number: number): Hangers {
  const side = pitSide(t);
  const group = new THREE.Group();
  group.name = 'hangers';
  const s = WALL_AT;
  const d = side * pitWall(t, s);
  const [tx, tz] = [sampleAt(t, t.tx, s), sampleAt(t, t.tz, s)];
  group.position.set(sampleAt(t, t.x, s) - tz * d, groundY(t, s, d), sampleAt(t, t.z, s) + tx * d);
  group.rotation.set(0, -Math.atan2(tz, tx), Math.atan(sampleAt(t, t.grade, s)), 'YZX');
  group.scale.z = side;
  const folk = createTroupe(figure, HANGERS, false, side < 0);
  const paint = TEAMS[team];
  const second = new THREE.Color(paint.second === paint.base ? paint.accent : paint.second);
  for (let n = 0; n < HANGERS; n++) folk.wear(n, new THREE.Color(paint.base), second, second, TEAM_IDS.indexOf(team), { ...lookOf(team, n + 7, n % 3 ? 'crew' : 'staff'), helmet: false });
  group.add(folk.mesh);

  // ---- the board: the place, and whose it is
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 128];
  const c = canvas.getContext('2d')!;
  const print = new THREE.CanvasTexture(canvas);
  print.colorSpace = THREE.SRGBColorSpace;
  let says = 0;
  const write = (place: number): void => {
    if (place === says) return;
    says = place;
    c.fillStyle = '#0b0c0e';
    c.fillRect(0, 0, 128, 128);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 68px "Arial Black", "Helvetica Neue", Impact, sans-serif';
    c.fillStyle = '#fff36b';
    c.fillText(`P${place}`, 64, 36, 116);
    c.fillStyle = '#f2f2ee';
    c.fillText(String(number), 64, 95, 116);
    print.needsUpdate = true;
  };
  write(1);
  const face = new THREE.MeshStandardMaterial({ map: print, roughness: 0.7 });
  // Held square to whoever comes, and the same on its back; the group is a mirrored one where the pits are on the left.
  const shape = mergeGeometries([-1, 1].map(way => new THREE.PlaneGeometry(PLATE.half * 2, PLATE.half * 2).translate(0, 0, 0.012).rotateY((way * Math.PI) / 2 + 0.22)))!;
  if (side < 0) {
    const uv = shape.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k));
  }
  const plate = new THREE.Mesh(shape, face);
  plate.name = 'plate';
  group.add(plate);
  group.visible = false;
  let now = 0;
  let since = 0;
  const here = new THREE.Vector3();
  return {
    group,
    update(cars, laps, dt, eye) {
      const me = cars[player];
      const u = fromLine(t, me.place.s);
      const last = laps > 0 && (me.finished > 0 || cars.some(q => q.finished) || me.lap >= laps - 1);
      // Once they are there they stay until the car is well past them, and whoever watches it as well.
      if (!last || me.pit) group.visible = false;
      else if (!group.visible) group.visible = !me.finished && me.dist > 0 && u < -400 && u > -COMES;
      else if (me.finished && u > 0 && here.copy(group.position).distanceTo(eye) > 170) group.visible = false;
      if (!group.visible) return;
      now += dt;
      // Until the flag nobody knows, and the clock of a finished car is its own.
      since = me.finished ? since + dt : 0;
      if (me.finished) write(me.position);
      for (let n = 0; n < HANGERS; n++) folk.pose(n, { ...hangerAt(n, since, me.position, now), step: 0, run: 0, dt });
      const out = hangerAt(2, since, me.position, now);
      plate.visible = Boolean(me.finished) && me.position <= 3 && since > 0.06;
      if (plate.visible && out.left && out.right) plate.position.set((out.left[0] + out.right[0]) / 2, (out.left[1] + out.right[1]) / 2 + PLATE.half, PLATE.z);
      group.updateMatrixWorld();
      folk.flush(group.worldToLocal(here.copy(eye)));
    },
    dispose() {
      folk.dispose();
      for (const o of [print, face, shape]) o.dispose();
    }
  };
}
