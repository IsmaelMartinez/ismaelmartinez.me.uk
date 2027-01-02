/** The wheels stand on what is drawn under them, and are seen to turn the way they go at any speed. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { aboard, lies, seated, stand } from '../../src/games/grandprix/gl/cars';
import { FRONT, REAR, ROLL, rolled, SMEAR } from '../../src/games/grandprix/gl/wheels';
import { MIDDLE, pitSide, pitWall } from '../../src/games/grandprix/pits';
import { buildTrack, DS, groundY, sampleAt, type Track } from '../../src/games/grandprix/track';
import { drawnY, jacked, kerbCorner, kerbsOf, perch, SINK } from '../../src/games/grandprix/underfoot';

/** Where `s` round and `d` across is on the map. */
const placeAt = (t: Track, s: number, d: number): { x: number; z: number } => ({
  x: sampleAt(t, t.x, s) - sampleAt(t, t.tz, s) * d, z: sampleAt(t, t.z, s) + sampleAt(t, t.tx, s) * d
});

/** A car put `s` round and `d` across, heading along the road and its front wheels at `turn`, with its wheels seated: how far each is above what is drawn there. */
function clearances(t: Track, s: number, d: number, turn = 0): number[] {
  const at = placeAt(t, s, d);
  const i = Math.floor(s / DS) % t.n;
  const root = new THREE.Object3D();
  root.position.set(at.x, groundY(t, s, d), at.z);
  lies(root.quaternion, t, { a: Math.atan2(t.tz[i], t.tx[i]), place: { i, s, d } } as Parameters<typeof lies>[2]);
  const ride = new Float32Array(3);
  stand(t, i, root, ride, 1);
  root.position.y += ride[0];
  root.rotateZ(ride[1]);
  root.rotateX(ride[2]);
  root.updateMatrixWorld();
  return [0, 1, 2, 3].map(w => {
    const spec = w < 2 ? FRONT : REAR;
    const half = w < 2 ? 0.16 : 0.225;
    const hub = new THREE.Vector3(spec.x, spec.y, w % 2 ? spec.z : -spec.z);
    hub.y = seated(t, i, root, hub, half, spec.y, spec.y, w < 2 ? turn : 0);
    const [middle, out] = [hub.clone().applyMatrix4(root.matrixWorld), hub.clone().add(new THREE.Vector3(w < 2 ? Math.sin(turn) * half : 0, 0, w < 2 ? Math.cos(turn) * half : half)).applyMatrix4(root.matrixWorld)];
    const axle = out.sub(middle).normalize();
    // The same tyre, felt for again from nothing: its hub should be where the seat put it.
    return middle.y - perch(t, i, middle.x, middle.z, axle.x, axle.y, axle.z, half, spec.y) - SINK;
  });
}

describe('a wheel', () => {
  const spa = buildTrack('spa');
  const interlagos = buildTrack('interlagos');

  it('stands on the road, its verges and its kerbs all round a lap, crests and cambers included', () => {
    for (const t of [spa, interlagos]) {
      let [sunk, float] = [0, 0];
      for (let s = 3; s < t.length; s += 23) {
        for (const d of [0, t.half - 0.6, -(t.half - 0.6), t.half + 0.4, -(t.half + 0.4), t.half + 3]) {
          for (const c of clearances(t, s, d)) [sunk, float] = [Math.min(sunk, c), Math.max(float, c)];
        }
      }
      expect(sunk).toBeGreaterThan(-0.012);
      expect(float).toBeLessThan(0.012);
    }
  });

  it('is felt for the way it is steered, on the edge of a kerb above all', () => {
    // Where turning takes the tyre's corner on to it or off.
    for (const k of kerbsOf(spa)[1]) for (const d of [spa.half - 0.52, spa.half - 0.28, spa.half + 0.08]) for (const turn of [-0.42, 0.42]) {
      for (const c of clearances(spa, (((k.a + k.b) / 2) % spa.n) * DS, d, turn)) expect(Math.abs(c + SINK)).toBeLessThan(0.0005);
    }
  });

  it('finds the verge where it is drawn, up to the foot of the wall', () => {
    for (let i = 7; i < spa.n; i += 61) for (const side of [-1, 1]) {
      if (side === pitSide(spa)) continue;
      const wall = side < 0 ? spa.wallL[i] : spa.wallR[i];
      if (wall - spa.half > 3) expect(drawnY(spa, i * DS, side * (wall - 1e-4))).toBeCloseTo(side < 0 ? spa.wallYL[i] : spa.wallYR[i], 3);
    }
  });

  it('is felt for on top of every kerb as the kerb is built', () => {
    const at = { d: 0, y: 0 };
    for (const t of [spa, interlagos]) {
      for (const side of [-1, 1] as const) {
        for (const k of kerbsOf(t)[side < 0 ? 0 : 1]) {
          const i = Math.floor((k.a + k.b) / 2);
          for (let c = 1; c < k.cast.length - 1; c++) {
            kerbCorner(t, side, k, i, c, at);
            expect(drawnY(t, (i % t.n) * DS, at.d)).toBeGreaterThan(at.y - 0.004);
          }
        }
      }
    }
  });

  it('stands on the paving of the boxes, which lies over the ground', () => {
    const t = spa;
    const side = pitSide(t);
    const s = 20;
    const d = side * (pitWall(t, s) + MIDDLE);
    const foot = sampleAt(t, side < 0 ? t.wallYL : t.wallYR, s);
    expect(drawnY(t, s, d)).toBeCloseTo(Math.max(foot, groundY(t, s, d)) + 0.034, 2);
    // And nowhere on the ramp up to it is it under the ground it is laid on.
    const near = side * pitWall(t, s);
    expect(drawnY(t, s, near)).toBeGreaterThan(sampleAt(t, side < 0 ? t.wallYL : t.wallYR, s) + 0.011);
  });

  it('is not carried by wheels alone: the body leans with the camber under them', () => {
    const t = spa;
    const i = t.bank.reduce((best, v, k) => (Math.abs(v) > Math.abs(t.bank[best]) ? k : best), 0);
    const root = new THREE.Object3D();
    root.position.set(t.x[i], t.y[i], t.z[i]);
    root.rotation.y = -Math.atan2(t.tz[i], t.tx[i]);
    const ride = new Float32Array(3);
    stand(t, i, root, ride, 1);
    expect(Math.abs(t.bank[i])).toBeGreaterThan(0.02);
    expect(ride[2]).toBeCloseTo(Math.atan(t.bank[i]), 2);
  });

  it('takes whoever sits in the car along, so that no kerb lifts the dash into the picture', () => {
    const t = spa;
    const k = kerbsOf(t)[1].find(k => k.b - k.a > 12 && k.cast[2][1] > 0.07)!;
    const i = Math.floor((k.a + k.b) / 2) % t.n;
    const at = placeAt(t, i * DS, t.half - 0.6);
    for (const calm of [false, true]) {
      const root = new THREE.Object3D();
      root.position.set(at.x, groundY(t, i * DS, t.half - 0.6), at.z);
      lies(root.quaternion, t, { a: Math.atan2(t.tz[i], t.tx[i]) + 0.1, place: { i, s: i * DS, d: t.half - 0.6 } } as Parameters<typeof lies>[2]);
      root.updateMatrixWorld();
      const camera = new THREE.Object3D();
      camera.position.copy(root.localToWorld(new THREE.Vector3(-0.13, 0.8, 0)));
      camera.quaternion.copy(root.quaternion);
      const level = camera.quaternion.clone();
      const ride = new Float32Array(3);
      stand(t, i, root, ride, 1);
      expect(Math.abs(ride[0]) + Math.abs(ride[2])).toBeGreaterThan(0.03);
      root.position.y += ride[0];
      root.rotateZ(ride[1]);
      root.rotateX(ride[2]);
      root.updateMatrixWorld();
      aboard(root, ride, camera, calm);
      expect(root.worldToLocal(camera.position.clone()).distanceTo(new THREE.Vector3(-0.13, 0.8, 0))).toBeLessThan(1e-5);
      expect(camera.quaternion.angleTo(calm ? level : root.quaternion)).toBeLessThan(1e-3);
    }
  });

  it('and the jacks count for as much as they lift, with the paving under the car left to that', () => {
    const root = new THREE.Object3D();
    root.position.y = 50 + 0.034 + 0.1;
    expect(jacked({ root, ride: new Float32Array([0.034, 0, 0]) }, 50)).toBeCloseTo(0.1, 5);
  });

  it('is held up by whatever is highest anywhere under its width', () => {
    const t = spa;
    const k = kerbsOf(t)[1].find(k => k.b - k.a > 12 && k.cast[2][1] > 0.07)!;
    const i = Math.floor((k.a + k.b) / 2) % t.n;
    // Its middle on the foot of a proud kerb, its outer shoulder higher up it.
    const at = placeAt(t, i * DS, t.half + 0.2);
    const [ax, az] = [-t.tz[i], t.tx[i]];
    expect(perch(t, i, at.x, at.z, ax, 0, az, 0.225, 0.33)).toBeGreaterThan(perch(t, i, at.x, at.z, ax, 0, az, 0, 0.33) + 0.01);
  });
});

describe('how a wheel is seen to turn', () => {
  /** Radians between two of the six spokes. */
  const SPOKES = Math.PI / 3;

  it('never goes far enough in a picture to be read as going backwards, at sixty or at thirty', () => {
    for (const dt of [1 / 60, 1 / 30]) {
      for (let v = 0; v <= 90; v += 0.5) {
        const step = rolled(v, FRONT.y, dt);
        expect(step).toBeGreaterThanOrEqual(0);
        expect(step).toBeLessThan(SPOKES / 2.5);
        expect(rolled(-v, FRONT.y, dt)).toBeCloseTo(-step, 12);
      }
    }
  });

  it('goes as far as the road does while that can be followed, stands when locked and races when spinning', () => {
    expect(rolled(2, FRONT.y, 1 / 60)).toBeCloseTo(2 / 60 / FRONT.y, 12);
    expect(rolled(0, FRONT.y, 1 / 60)).toBe(0);
    expect(rolled(22, REAR.y, 1 / 60)).toBe(ROLL);
  });

  it('keeps the two names on a tyre apart however fast it goes', () => {
    // The sheet goes round twice, and the name takes a little over a quarter of each half.
    expect(SMEAR.most).toBeLessThan(0.25);
    expect(SMEAR.from).toBeGreaterThan(0);
  });
});
