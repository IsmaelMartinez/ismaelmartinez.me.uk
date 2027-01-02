/** The picture beside the car, played on the drawn figures sixty times a second: the driver among the crew with one hand on a shoulder, and nothing else done by anybody. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { APART, BOARD, createArrival, HAND, laid, LANDS, noisesOf, PEOPLE, SHOULDER, shotsOf, stirsAt, viewAt, wornBy, type Arrival, type P3, type Place } from '../../src/games/grandprix/arrival';
import type { Figure } from '../../src/games/grandprix/gl/figure';
import { createHome } from '../../src/games/grandprix/gl/home';
import { helmeted, lookOf } from '../../src/games/grandprix/gl/looks';
import { createSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { DRIVERS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';
import { asked, drawn, readFigure, wearing } from './grandprix-figures';

const DT = 1 / 60;
let figure: Figure;
beforeAll(async () => void (figure = await readFigure()));

const cast = Array.from({ length: 12 }, (_, k): [string, Arrival] => {
  const place = [1, 2, 1, 3][k % 4] as Place;
  return [`${k} place ${place}`, createArrival(k * 7919 + 3, place)];
});
type Folk = ReturnType<typeof drawn>;
/** The driver is 0 and whoever greets him 1. */
function played(p: Arrival, say: (t: number, folk: Folk) => void): void {
  const folk = drawn(figure, Array.from({ length: PEOPLE }, (_, n) => (n ? { ...lookOf('albion', n + 1, n < 4 ? 'staff' : 'crew'), helmet: false } : helmeted(DRIVERS[0], [0.5, 0.5, 0], true))));
  const chest = new THREE.Matrix4();
  const shoulder = figure.rest[(SHOULDER === 1) !== p.flip ? 'upper.R' : 'upper.L'].from;
  for (let t = 0; t < p.lasts; t += DT) {
    for (let n = 0; n < PEOPLE; n++) {
      const take = wornBy(p, figure.takes, n, t);
      if (n === 1) {
        folk.people.chest(0, chest);
        take.hold = laid(p, take.row, shoulder.clone().applyMatrix4(chest).toArray() as P3, t);
      }
      folk.people.pose(n, wearing(take));
    }
    folk.people.flush();
    say(t, folk);
  }
  folk.people.dispose();
}
const PARTS = ['head', 'hand.L', 'hand.R', 'fore.L', 'fore.R', 'foot.L', 'foot.R', 'shin.L', 'shin.R'] as const;

describe('beside the car', () => {
  it('moves everybody at the pace of a body, feet on the ground', () => {
    for (const [name, p] of cast) {
      let was: THREE.Vector3[][] | null = null;
      played(p, (t, { at }) => {
        const now = Array.from({ length: PEOPLE }, (_, n) => PARTS.map(q => at(n, q)));
        now.forEach((all, n) => all.forEach((v, k) => {
          const where = `${name}, number ${n}, ${PARTS[k]} at ${t.toFixed(2)}`;
          if (was) expect(v.distanceTo(was[n][k]) / DT, where).toBeLessThan(k ? 5 : 1.5);
          if (PARTS[k].startsWith('foot')) expect(v.y, where).toBeGreaterThan(0.05);
        }));
        was = now;
      });
    }
  });
  it('lays the one hand on the driver\'s shoulder, and leaves it there', () => {
    for (const [name, p] of cast) played(p, (t, { at, palm }) => {
      const hand = (HAND === 1) !== p.flip ? 'R' : 'L';
      const joint = at(0, (SHOULDER === 1) !== p.flip ? 'upper.R' : 'upper.L');
      const lies = palm(1, hand);
      if (t > LANDS[1]) {
        expect(lies.distanceTo(joint), `${name} at ${t.toFixed(2)}`).toBeLessThan(0.13);
        // On it, and not in it.
        expect(lies.y - joint.y, `${name} at ${t.toFixed(2)}`).toBeGreaterThan(0.01);
      }
      // That is the one gesture there is.
      for (const side of ['L', 'R'] as const) {
        expect(palm(0, side).y, `${name}, his own ${side} at ${t.toFixed(2)}`).toBeLessThan(at(0, 'upper.L').y - 0.1);
        for (let n = 2; n < PEOPLE; n++) expect(palm(n, side).y, `${name}, number ${n} at ${t.toFixed(2)}`).toBeLessThan(at(n, 'upper.L').y);
      }
    });
  });
  it('has nobody in anybody else, in the car or in the board', () => {
    for (const [name, p] of cast) played(p, (t, { at }) => {
      for (let n = 0; n < PEOPLE; n++) {
        const where = `${name}, number ${n} at ${t.toFixed(2)}`;
        for (const q of ['foot.L', 'foot.R', 'shin.L', 'shin.R', 'hips'] as const) {
          const v = at(n, q);
          // From the cockpit's side to the far side of a wheel.
          if (Math.abs(v.x) < 2.5) expect(v.z, `${where}, ${q}`).toBeGreaterThan(Math.abs(v.x) > 1 && Math.abs(v.x) < 2.1 ? 1.12 : 0.8);
          expect(Math.hypot(v.x - BOARD.x, v.z - BOARD.z), `${where}, ${q}`).toBeGreaterThan(0.4);
        }
        for (let m = n + 1; m < PEOPLE; m++) expect(at(n, 'hips').distanceTo(at(m, 'hips')), `${where} and ${m}`).toBeGreaterThan(0.36);
      }
    });
  });
  it('is never quite the same twice, and the same again for the same race', () => {
    expect(new Set(cast.map(([, p]) => JSON.stringify(p))).size).toBe(cast.length);
    expect(new Set(cast.map(([, p]) => p.flip)).size).toBe(2);
    expect(createArrival(5, 2)).toEqual(createArrival(5, 2));
  });
  it('is over in little more than four seconds', () => {
    for (const [, p] of cast) expect(p.lasts).toBeLessThan(4.5);
    expect(APART).toBeGreaterThan(7);
  });
});

describe('its pictures and its sounds', () => {
  it.each([16 / 9, 2.16, 4 / 3, 390 / 844])('have the driver\'s helmet in them with nobody before it, however the screen is held, %f', aspect => {
    const camera = new THREE.PerspectiveCamera();
    const near = new THREE.Vector3();
    for (const [name, p] of cast) {
      const shots = shotsOf(p);
      played(p, (t, { at }) => {
        for (const calm of [false, true]) {
          const q = viewAt(p, shots, t, aspect, calm);
          camera.fov = q.fov;
          camera.aspect = aspect;
          camera.position.set(...q.eye);
          camera.lookAt(...q.at);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          const head = at(0, 'head').add(new THREE.Vector3(0, 0.13, 0));
          const sight = new THREE.Line3(camera.position.clone(), head);
          const where = `${name} at ${t.toFixed(2)}, picture ${q.shot}`;
          for (let n = 1; n < PEOPLE; n++) for (const [part, room] of [['head', 0.2], ['chest', 0.18]] as const) {
            const v = at(n, part);
            if (part === 'head') v.y += 0.12;
            const along = sight.closestPointToPointParameter(v, true);
            if (along < 0.95) expect(sight.at(along, near).distanceTo(v), `${where}: number ${n}'s ${part} is before it`).toBeGreaterThan(room);
          }
          head.project(camera);
          expect(Math.max(Math.abs(head.x), Math.abs(head.y)), where).toBeLessThan(0.93);
          if (q.shot === 1 && aspect > 1) {
            // All of the board, and its face and not its edge.
            const board = new THREE.Vector3(BOARD.x, 1.02, BOARD.z);
            const face = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 + 0.3);
            expect(Math.abs(face.dot(camera.position.clone().sub(board).setY(0).normalize())), where).toBeGreaterThan(0.4);
            expect(Math.abs(board.project(camera).x), where).toBeLessThan(0.9);
          }
        }
      });
    }
  });
  it('stand still for whoever is calm, in the scene as it is drawn', () => {
    const track = buildTrack('montmelo');
    const s = createSession(track, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 1 });
    const again = createHome(track, figure, s.cars, s.player, [s.player, 1, 2], 7, null);
    asked(again, 5);
    again.dispose();
    const home = createHome(track, figure, s.cars, s.player, [s.player, 1, 2], 7, null);
    const cameras = [false, true].map(() => new THREE.PerspectiveCamera(40, 16 / 9));
    const moved = [0, 0];
    const was = [new THREE.Vector3(), new THREE.Vector3()];
    for (let k = 0; k < 60 * 5; k++) {
      home.update(DT, new THREE.Vector3(0, 3, 30));
      cameras.forEach((camera, c) => {
        home.view(camera, Boolean(c));
        const by = camera.position.distanceTo(was[c]);
        if (k && by < 0.3) moved[c] += by;
        was[c].copy(camera.position);
      });
    }
    home.dispose();
    expect(moved[0]).toBeGreaterThan(0.2);
    expect(moved[1]).toBeLessThan(1e-6);
  });
  it('are heard when they are seen, in order, and none after its end', () => {
    const all = noisesOf();
    expect(all.map(n => n.at)).toEqual(all.map(n => n.at).sort((a, b) => a - b));
    for (const [, p] of cast) expect(all.at(-1)!.at).toBeLessThan(p.lasts);
    const slap = all.filter(n => n.what === 'slap');
    expect(slap).toHaveLength(1);
    expect(Math.abs(slap[0].at - LANDS[1])).toBeLessThan(0.2);
  });
  it('stir the stands without a step in it', () => {
    for (const [, p] of cast) for (let t = 0; t < p.lasts; t += DT) expect(Math.abs(stirsAt(p, t + DT) - stirsAt(p, t))).toBeLessThan(0.05);
  });
});

describe('whoever stands there', () => {
  it('is the same as on the podium, in the same helmet, whoever won and whoever else is there', () => {
    for (const scene of ['home', 'podium']) {
      const source = readFileSync(new URL(`../../src/games/grandprix/gl/${scene}.ts`, import.meta.url), 'utf8');
      expect(source).toMatch(/helmeted\((field\[mine\]\.entry\.)?driver, \[.*\], Boolean\(helmet\)\)/);
      expect(source).toMatch(/wornOn\(helmet/);
    }
  });
});
