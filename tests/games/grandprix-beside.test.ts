/** Coming out of the pits with somebody at one's elbow: that they are seen for a moment, and heard, and what that does to the picture. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BESIDE, createBeside } from '../../src/games/grandprix/beside';
import { CIRCUITS, type CircuitId } from '../../src/games/grandprix/circuits';
import { attend, createRig, type View } from '../../src/games/grandprix/gl/camera';
import { fromLine, goresOf, laneOf, lanePath, outerAt, pitSide, pitWall } from '../../src/games/grandprix/pits';
import { createSession, putOnTrack, type Racer, type Session } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack, DS, sampleAt, type Track } from '../../src/games/grandprix/track';

const DT = 1 / 60;
const ALL = Object.keys(CIRCUITS) as CircuitId[];
const EVERYBODY = entriesOf(newCareer());
const laid = new Map<CircuitId, Track>();
const lay = (id: CircuitId): Track => laid.get(id) ?? laid.set(id, buildTrack(id)).get(id)!;
const session = (id: CircuitId): Session => {
  const s = createSession(lay(id), { mode: 'race', laps: 5, entries: [...EVERYBODY.filter(e => e.player), ...EVERYBODY.filter(e => !e.player).slice(0, 1)], difficulty: 'pro', seed: 3, toll: 'tyres' });
  s.phase = 'live';
  s.time = 60;
  return s;
};

/** Out of the lane at 50 m/s and along the edge of the road, with a rival `back` metres behind the whole way on the other side of it, or with nobody. */
function out(s: Session, back: number, each: (me: Racer, o: Racer, u: number) => void): void {
  const t = s.track;
  const [me, o] = s.cars;
  const [L, pits] = [laneOf(t), pitSide(t)];
  const put = (c: Racer, u: number, d: number, d2: number): void => {
    const at = (u + t.length) % t.length;
    putOnTrack(t, c, at, d);
    // As the way goes and not as the road does.
    c.a += Math.atan2(d2 - d, 1);
    Object.assign(c, { vx: 50, gear: 4, lap: 1 });
  };
  const way = (u: number): number => pits * (u < L.on ? lanePath(t, u) : Math.min(lanePath(t, u), t.half - 1.5));
  me.pit = { phase: 'out', off: 0, gone: 9 } as never;
  for (let u = L.on - 90; u < L.on + 160; u += 50 * DT) {
    put(me, u, way(u), way(u + 1));
    if (u >= L.on) me.pit = null;
    put(o, u - back, pits * (t.half - 5.5), pits * (t.half - 5.5));
    each(me, o, u);
  }
}

/** Whether any of a car is in the picture. */
const sees = (camera: THREE.PerspectiveCamera, o: Racer): boolean => {
  camera.updateMatrixWorld();
  const [c, n] = [Math.cos(o.a), Math.sin(o.a)];
  return [2.2, 1, 0, -1, -2.2].some(x => [-0.9, 0.9].some(z => {
    const p = new THREE.Vector3(o.x + c * x - n * z, o.y + 0.4, o.z + n * x + c * z).applyMatrix4(camera.matrixWorldInverse);
    if (p.z > -0.3) return false;
    p.applyMatrix4(camera.projectionMatrix);
    return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.97;
  }));
};

describe('the picture as the player joins the road', () => {
  it.each(['chase', 'low'] as View[])('makes a little room for whoever is beside them, without a jolt, a wall or an end, in the %s view', view => {
    for (const id of ALL) for (const back of [0, view === 'chase' ? 6 : 5, 11]) {
      const seen = { with: 0, without: 0 };
      const s = session(id);
      const t = s.track;
      const [a, b] = [createRig(), createRig()];
      for (const r of [a, b]) {
        r.view = view;
        r.camera.aspect = 1.78;
      }
      attend(a.camera, s.cars);
      let [first, last, was, speed, most] = [Infinity, -Infinity, 0, 0, 0];
      let time = 0;
      const gores = goresOf(t).out;
      out(s, back, (me, o, u) => {
        time += DT;
        for (const r of [a, b]) r.follow(t, me, DT, false);
        const off = a.camera.position.distanceTo(b.camera.position);
        if (off > 1e-3) [first, last] = [Math.min(first, time), Math.max(last, time)];
        most = Math.max(most, off);
        const now = (off - was) / DT;
        expect(Math.abs(now), `${id} ${u}`).toBeLessThan(6);
        expect(Math.abs(now - speed) / DT, `${id} ${u}`).toBeLessThan(70);
        [was, speed] = [off, now];
        seen.with += DT * Number(sees(a.camera, o));
        seen.without += DT * Number(sees(b.camera, o));
        // Nowhere near a wall that it was not near already.
        if (off < 0.05) return;
        const p = a.camera.position;
        const v = fromLine(t, me.place.s) - 7;
        const i = Math.floor(((v + t.length) % t.length) / DS);
        const d = (p.z - t.z[i]) * t.tx[i] - (p.x - t.x[i]) * t.tz[i];
        const side = pitSide(t);
        expect(outerAt(t, v) - side * d, `${id} ${u}`).toBeGreaterThan(0.6);
        expect(side * d + sampleAt(t, side < 0 ? t.wallR : t.wallL, (v + t.length) % t.length), `${id} ${u}`).toBeGreaterThan(0.6);
        if (v < gores.nose - 1) expect(side * d - pitWall(t, v), `${id} ${u}`).toBeGreaterThan(0.6);
      });
      // Who is in the picture already is no reason to move it, nor is anybody too far behind to be brought into it.
      if (back === 0 || back === 11) {
        expect(most, `${id}, ${back} m behind`).toBe(0);
        continue;
      }
      expect(last - first, id).toBeLessThan(BESIDE.seconds + 0.02);
      expect(most, id).toBeLessThan(1.5);
      expect(seen.with, id).toBeGreaterThan(0.55);
      expect(seen.with - seen.without, id).toBeGreaterThan(0.4);
    }
  });

  it('stays where it is for the eyes of the driver, on a phone held upright and with a look back', () => {
    for (const [view, aspect, behind] of [['cockpit', 1.78, false], ['pod', 1.78, false], ['chase', 0.5, false], ['chase', 1.78, true]] as [View, number, boolean][]) {
      const s = session('montmelo');
      const [a, b] = [createRig(), createRig()];
      for (const r of [a, b]) {
        r.view = view;
        r.camera.aspect = aspect;
      }
      attend(a.camera, s.cars);
      out(s, 6, me => {
        for (const r of [a, b]) r.follow(s.track, me, DT, behind);
        expect(a.camera.position.distanceTo(b.camera.position), `${view} ${aspect}`).toBe(0);
      });
    }
  });
});

describe('who is beside the player as they join the road', () => {
  it('is heard from twelve metres behind, once, from before the road is reached and for a second and a half', () => {
    for (const id of ALL) for (const [back, there] of [[11, true], [2, true], [-3, true], [14, false], [-7, false]] as const) {
      const s = session(id);
      const it = createBeside(BESIDE.heard);
      const loud: number[] = [];
      let was = 0;
      out(s, back, (me, o, u) => {
        it.step(s.track, me, s.cars, DT);
        expect(Math.abs(it.much - was), id).toBeLessThan(0.08);
        was = it.much;
        if (!it.much) return;
        loud.push(u - laneOf(s.track).on);
        expect(it.car).toBe(o);
        expect(it.side).toBe(o.place.d > me.place.d ? 1 : -1);
      });
      if (!there) expect(loud, `${id} ${back}`).toEqual([]);
      else {
        expect(loud[0], `${id} ${back}`).toBeLessThan(0);
        expect(loud.length * DT, `${id} ${back}`).toBeGreaterThan(1.3);
        expect(loud.length * DT, `${id} ${back}`).toBeLessThan(BESIDE.seconds + 0.02);
      }
    }
  });
});
