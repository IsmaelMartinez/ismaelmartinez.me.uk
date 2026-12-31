import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { driveForce, PLAIN, topSpeed } from '../../src/games/grandprix/car';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { BOX, STAND } from '../../src/games/grandprix/pits';
import type { Racer } from '../../src/games/grandprix/race';
import { saysOf } from '../../src/games/grandprix/screens';
import { carParts, partsOf } from './grandprix-model';
import { ARC, createStand, cutOf, HULL, PARTS, seatLook, whole, type Look, type Room } from '../../src/games/grandprix/showcase';
import { showOf, SHOWN } from '../../src/games/grandprix/sound';
import { STRINGS } from '../../src/games/grandprix/strings';
import { TEAM_IDS, TEAMS, type TeamId } from '../../src/games/grandprix/teams';
import { specFor, TEMPER } from '../../src/games/grandprix/temper';

const SCREENS = [[390, 844], [360, 640], [844, 390], [1280, 720]] as const;
const car = { x: 120, y: 3, z: -40, a: 1.1 } as Racer;

/** Where the eight corners of the car come on the screen, -1 to 1, as the game's own camera sees them. */
function seen(look: Look, aspect: number, pits: 1 | -1): { x: number; y: number }[] {
  const rig = createRig();
  rig.camera.aspect = aspect;
  rig.pose(car, look, pits);
  rig.camera.updateMatrixWorld();
  const list = [];
  for (const ahead of [HULL.ahead, -HULL.behind]) for (const up of [0, HULL.tall]) for (const out of [HULL.half, -HULL.half]) {
    const p = new THREE.Vector3(car.x + Math.cos(car.a) * ahead - Math.sin(car.a) * out, car.y + up, car.z + Math.sin(car.a) * ahead + Math.cos(car.a) * out).project(rig.camera);
    expect(p.z).toBeLessThan(1);
    list.push({ x: p.x, y: p.y });
  }
  return list;
}

describe('the cars on show', () => {
  it('takes every one of the eight for as large as it is, wings and all', () => {
    const parts = carParts();
    for (const team of TEAM_IDS) for (const { at } of partsOf(team).flatMap(n => parts.get(n) ?? [])) for (const [ahead, up, out] of at) {
      if (ahead < HULL.ahead && ahead > -HULL.behind && up < HULL.tall && Math.abs(out) < HULL.half) continue;
      expect([ahead, up, out], team).toBe('inside');
    }
  });

  it('keeps the whole car in what the words leave of the screen, on every shape of it', () => {
    for (const [w, h] of SCREENS) for (const pits of [1, -1] as const) {
      const room: Room = h > w ? { top: 0.05, foot: 0.46 } : h < 500 ? { top: 0.1, foot: 0.32 } : { top: 0.05, foot: 0.4 };
      for (let turn: number = ARC[0]; turn <= ARC[1]; turn += 0.08) {
        const at = seen(whole(turn, w / h, room), w / h, pits);
        const name = `${w}x${h} at ${turn.toFixed(2)}`;
        for (const { x, y } of at) {
          expect(Math.abs(x), name).toBeLessThan(0.98);
          expect(y, name).toBeGreaterThan(-1 + 2 * room.foot - 0.02);
          expect(y, name).toBeLessThan(1 - 2 * room.top + 0.02);
        }
        // And large: it fills the width or the height of its part of the picture.
        const wide = Math.max(...at.map(p => p.x)) - Math.min(...at.map(p => p.x));
        const tall = Math.max(...at.map(p => p.y)) - Math.min(...at.map(p => p.y));
        expect(Math.max(wide / 2, tall / 2 / (1 - room.top - room.foot)), name).toBeGreaterThan(0.55);
      }
    }
  });

  it('shows the whole of an end of the car on a phone held upright, both plates and both tyres of any of the eight, and the driver above it', () => {
    const parts = carParts();
    for (const [w, h] of [[390, 844], [360, 640]]) for (const which of ['nose', 'tail'] as const) {
      const stand = createStand(true);
      const room = { top: 0.1, foot: 0.24 };
      stand.look(w / h, room, 1);
      stand.next(which);
      stand.tick(2);
      const look = stand.look(w / h, room, 1);
      const rig = createRig();
      rig.camera.aspect = w / h;
      rig.pose(car, look, 1);
      rig.camera.updateMatrixWorld();
      const on = ([ahead, up, out]: readonly number[]): THREE.Vector3 => new THREE.Vector3(car.x + Math.cos(car.a) * ahead - Math.sin(car.a) * out, car.y + up, car.z + Math.sin(car.a) * ahead + Math.cos(car.a) * out).project(rig.camera);
      let [left, right] = [0, 0];
      for (const team of TEAM_IDS) for (const { at } of partsOf(team).flatMap(n => parts.get(n) ?? [])) for (const point of at) {
        if (which === 'nose' ? point[0] < 1.1 : point[0] > -1) continue;
        const { x, y } = on(point);
        [left, right] = [Math.min(left, x), Math.max(right, x)];
        if (Math.abs(x) > 0.99 || y > 0.8 || y < -0.52) expect([point, x, y], `${which} of ${team} at ${w}x${h}`).toBe('in the picture');
      }
      // And as large as the width allows, with the tyres, which are no part of these, at either side of it.
      expect(right - left).toBeGreaterThan(1.15);
      const head = on([-0.12, 1, 0]);
      expect(Math.abs(head.x)).toBeLessThan(0.7);
      expect(head.y).toBeGreaterThan(on([which === 'nose' ? 2.2 : -2.2, 0.3, 0]).y + 0.12);
      expect(head.y).toBeLessThan(0.8);
    }
  });

  it('ends the scene of a new seat on the whole car, a phone held upright included', () => {
    for (const [w, h] of SCREENS) for (let u = 11; u < 60; u += 0.7) for (const { x, y } of seen(seatLook(u, w / h), w / h, 1)) {
      expect(Math.abs(x), `${w}x${h} at ${u}`).toBeLessThan(0.98);
      expect(y, `${w}x${h} at ${u}`).toBeGreaterThan(-1);
      expect(y).toBeLessThan(1);
    }
    // Four close ones first, none of them a glimpse.
    const cuts = Array.from({ length: 1200 }, (_, k) => cutOf(k / 100));
    for (let k = 0; k <= 4; k++) expect(cuts.filter(c => c === k).length, `picture ${k}`).toBeGreaterThan(k < 4 ? 220 : 100);
  });

  it('never takes the camera into the car, the ground or the stands at the wall, whatever is pressed and turned', () => {
    for (const [w, h] of SCREENS) {
      const stand = createStand();
      const room = { top: 0.05, foot: 0.4 };
      let was: Look | null = null;
      for (let k = 0; k < 60 * 60; k++) {
        if (k % 130 === 129) stand.next();
        if (k % 400 > 380) stand.drag(k % 800 > 400 ? 0.06 : -0.06, 1 / 60);
        stand.tick(1 / 60);
        const now = stand.look(w / h, room, 1);
        const [a, u, o] = now.from;
        const clear = Math.hypot(Math.max(0, a - HULL.ahead, -HULL.behind - a), Math.max(0, u - HULL.tall), Math.max(0, o - HULL.half));
        expect(clear, `${w}x${h} frame ${k}`).toBeGreaterThan(0.45);
        expect(u).toBeGreaterThan(0.3);
        expect(o).toBeLessThan(BOX - STAND - 0.3);
        // It goes from one picture to the next and is never thrown.
        if (was) expect(Math.hypot(a - was.from[0], u - was.from[1], o - was.from[2]), `${w}x${h} frame ${k}`).toBeLessThan(1.7);
        was = now;
      }
      // And all the way round, as a thumb can take it.
      for (let turn = ARC[0]; turn <= ARC[1]; turn += 0.02) expect(whole(turn, w / h, room).from[2], `${w}x${h}`).toBeLessThan(BOX - STAND - 0.3);
    }
  });

  it('turns by itself, goes with a thumb the way the thumb goes, and takes up again', () => {
    for (const side of [1, -1] as const) {
      const stand = createStand();
      const look = (): Look => stand.look(1.8, { top: 0, foot: 0.4 }, side);
      look();
      const first = stand.turn;
      for (let k = 0; k < 60; k++) stand.tick(1 / 60);
      expect(stand.turn - first).toBeGreaterThan(0.08);
      stand.hold(true);
      // The near side of the car goes to the right with it.
      const near = (l: Look): number => {
        const rig = createRig();
        rig.camera.aspect = 1.8;
        rig.pose(car, l, side);
        rig.camera.updateMatrixWorld();
        const out = side > 0 ? -HULL.half : HULL.half;
        return new THREE.Vector3(car.x - Math.sin(car.a) * out, car.y + 0.4, car.z + Math.cos(car.a) * out).project(rig.camera).x;
      };
      for (let k = 0; k < 20; k++) stand.drag(-0.02 * side, 1 / 60);
      const before = near(look());
      for (let k = 0; k < 6; k++) stand.drag(0.02, 1 / 60);
      expect(near(look()), `pits on side ${side}`).toBeGreaterThan(before);
      const held = stand.turn;
      for (let k = 0; k < 60; k++) stand.tick(1 / 60);
      expect(stand.turn).toBe(held);
      stand.hold(false);
      for (let k = 0; k < 60 * 6; k++) stand.tick(1 / 60);
      const on = stand.turn;
      for (let k = 0; k < 30; k++) stand.tick(1 / 60);
      expect(Math.abs(stand.turn - on)).toBeGreaterThan(0.03);
    }
  });

  it('comes round to the whole car after the last close picture', () => {
    const stand = createStand();
    stand.look(1.8, { top: 0, foot: 0.4 }, 1);
    const met = PARTS.map(() => (stand.next(), stand.part));
    expect(met).toEqual(['nose', 'cockpit', 'engine', 'tail', 'whole']);
  });

  it('says of each car only what is true of its figures and its temper', () => {
    // How hard it leaves a bend taken at 90 km/h, and how fast it is at the end of a straight.
    const out = (t: TeamId): number => driveForce(specFor(t, false), 25);
    const top = (t: TeamId): number => topSpeed(specFor(t, false));
    const feel = (t: TeamId) => TEMPER[t].feel;
    const most = (of: (t: TeamId) => number, t: TeamId, n = 1): boolean => TEAM_IDS.filter(o => of(o) > of(t)).length < n;
    const holds: Record<TeamId, boolean> = {
      albion: most(t => TEAMS[t].power, 'albion') && most(t => TEAMS[t].grip, 'albion') && feel('albion') === PLAIN,
      didcot: most(t => feel(t).rear + feel(t).settle, 'didcot') && most(t => -TEMPER[t].body.roll, 'didcot'),
      rossa: most(t => feel(t).turn, 'rossa') && most(top, 'rossa', 2),
      verdant: most(t => -feel(t).turn, 'verdant') && most(out, 'verdant'),
      tyrone: feel('tyrone') === PLAIN,
      azur: TEAM_IDS.every(t => (feel(t).lift > 0) === (t === 'azur')),
      emerald: most(t => TEMPER[t].body.roll, 'emerald') && most(t => feel(t).front, 'emerald') && most(t => -TEAMS[t].power, 'emerald', 2),
      faenza: most(t => -TEAMS[t].power, 'faenza') && most(t => -TEAMS[t].grip, 'faenza') && most(t => feel(t).power, 'faenza') && most(t => -feel(t).rear, 'faenza') && feel('faenza').settle > PLAIN.settle
    };
    expect(holds).toEqual(Object.fromEntries(Object.keys(holds).map(k => [k, true])));
    for (const T of Object.values(STRINGS)) {
      const all = TEAM_IDS.map(id => saysOf(T, id));
      expect(new Set(all).size).toBe(8);
      for (const s of all) expect(s.split(' ').length, s).toBeLessThanOrEqual(10);
    }
  });

  it('starts an engine, opens it up twice and lets it die, with nothing before or after', () => {
    expect(showOf(-0.01)).toBeNull();
    expect(showOf(SHOWN)).toBeNull();
    expect(showOf(0)!.gain).toBe(0);
    expect(showOf(SHOWN - 0.01)!.gain).toBeLessThan(0.02);
    const revs = Array.from({ length: 239 }, (_, k) => showOf(k / 100)!.rpm);
    const peaks = revs.filter((r, k) => k && r > revs[k - 1] && r >= (revs[k + 1] ?? 0) && r > 8000);
    expect(peaks).toHaveLength(2);
    expect(peaks[1]).toBeGreaterThan(peaks[0] + 1000);
    // No step in it that would be heard as one.
    revs.forEach((r, k) => k && expect(Math.abs(r - revs[k - 1])).toBeLessThan(700));
  });
});
