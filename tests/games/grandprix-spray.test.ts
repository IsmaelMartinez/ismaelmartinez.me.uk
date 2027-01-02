/** What the spray of a wet race costs to paint on a phone, and that whoever is right behind somebody still drives into a wall of it. */
import { appendFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createRig } from '../../src/games/grandprix/gl/camera';
import { createFx } from '../../src/games/grandprix/gl/fx';
import source from '../../src/games/grandprix/gl/fx.ts?raw';
import type { SkyRig } from '../../src/games/grandprix/gl/sky';
import { createSession, tickSession } from '../../src/games/grandprix/race';
import { entriesOf, newCareer } from '../../src/games/grandprix/season';
import { buildTrack } from '../../src/games/grandprix/track';
import { seededRng } from '../../src/games/engine/math';
import { lineDriver } from './grandprix-policies';

const real = Math.random;
beforeAll(() => {
  const pen = { createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, beginPath() {}, lineTo() {}, fill() {}, fillStyle: '' };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
  Math.random = real;
});

/** How many times over the picture is painted with what is in the air, and how much of what is behind it that takes. */
function painted(g: THREE.BufferGeometry, camera: THREE.PerspectiveCamera): [over: number, hides: number] {
  const [pos, col, vel] = ['aPos', 'aCol', 'aVel'].map(n => g.getAttribute(n).array);
  const v = new THREE.Vector3();
  let [over, hides] = [0, 0];
  const { elements: P } = camera.projectionMatrix;
  const across = (at: number, half: number): number => Math.max(0, Math.min(1, at + half) - Math.max(-1, at - half)) / 2;
  for (let o = 0; o < pos.length; o += 4) {
    if (!pos[o + 3] || vel[o + 3] > 0.5) continue;
    v.set(pos[o], pos[o + 1], pos[o + 2]).applyMatrix4(camera.matrixWorldInverse);
    const far = -v.z;
    const thick = col[o + 3] * THREE.MathUtils.smoothstep(far, 0.8, 2.5);
    // As the shader has it, below.
    if (far < 0.5 || thick < 0.01) continue;
    const half = pos[o + 3] / 2 / far;
    const area = across((v.x * P[0]) / far, half * P[0]) * across((v.y * P[5]) / far, half * P[5]);
    over += area;
    hides += area * thick;
  }
  return [over, hides];
}

/** The first 40 seconds of a wet race with the whole field: how many times over the picture is painted with spray, and how much of what is behind it that takes. */
function measured(id: 'montreal' | 'spa', dried = 0): { over: number; hides: number } {
  const sky = { horizon: new THREE.Color(0.6, 0.6, 0.6), sunColor: new THREE.Color(1, 0.9, 0.8), sun: new THREE.Vector3(0.4, 0.5, 0.7).normalize(), mood: { power: 4, exposure: 1 } } as unknown as SkyRig;
  const t = buildTrack(id, true);
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, toll: 'none' });
  s.phase = 'live';
  const me = s.cars[s.player];
  const { camera, follow } = createRig();
  camera.aspect = 844 / 390;
  Math.random = seededRng(107);
  // As thick as `low` has it.
  const fx = createFx(t, sky, 0.5);
  const g = (fx.group.children[0] as THREE.Mesh).geometry;
  const bot = lineDriver(0.93);
  let [over, hides, pictures] = [0, 0, 0];
  for (let f = 0; f < 60 * 40; f++) {
    for (let k = 0; k < 2; k++) tickSession(s, bot(s), 1 / 120);
    follow(t, me, 1 / 60, false);
    camera.updateMatrixWorld();
    fx.update(s.cars, s.player, 1 / 60, camera, false, false, undefined, dried);
    if (f < 300 || f % 6) continue;
    pictures++;
    const [more, behind] = painted(g, camera);
    over += more;
    hides += behind;
  }
  fx.dispose();
  Math.random = real;
  return { over: over / pictures, hides: hides / pictures };
}

it('costs a phone no more than it did before there was a wall of it behind the car in front, and still is one', () => {
  const [montreal, spa] = [measured('montreal'), measured('spa')];
  // Before the wall it was 2.7 and 1.2 times the picture, hiding 0.12 and 0.05 of it; the first wall took two and a half times as much.
  expect(montreal.over).toBeLessThan(2.9);
  // Which cars are near at Spa is a matter of the seed: over four of them it is 1.0 to 1.8.
  expect(spa.over).toBeLessThan(1.5);
  // A little of it is seen over from where the chase camera sits now; from half a metre lower it hid 0.3.
  expect(montreal.hides).toBeGreaterThan(0.25);
  expect(spa.hides).toBeGreaterThan(0.09);
});

it('lets the field get away with next to no smoke, and never loses the car of whoever spins its wheels in it', () => {
  const sky = { horizon: new THREE.Color(0.6, 0.6, 0.6), sunColor: new THREE.Color(1, 0.9, 0.8), sun: new THREE.Vector3(0.4, 0.5, 0.7).normalize(), mood: { power: 4, exposure: 1 } } as unknown as SkyRig;
  Math.random = seededRng(107);
  const t = buildTrack('monza');
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, toll: 'none' });
  const me = s.cars[s.player];
  const { camera, follow } = createRig();
  camera.aspect = 844 / 390;
  const fx = createFx(t, sky, 1);
  const g = (fx.group.children[0] as THREE.Mesh).geometry;
  const puff = vi.spyOn(fx, 'puff');
  const bot = lineDriver(0.93);
  let [hides, mine] = [0, 0];
  const theirs = new Set<number>();
  for (let f = 0; f < 60 * 12 && s.time < 3; f++) {
    for (let k = 0; k < 2; k++) tickSession(s, bot(s), 1 / 120);
    follow(t, me, 1 / 60, false);
    camera.updateMatrixWorld();
    puff.mockClear();
    fx.update(s.cars, s.player, 1 / 60, camera, false);
    for (const [x, , z, kind] of puff.mock.calls) {
      expect(kind).toBe('wisp');
      const k = s.cars.reduce((a, c, i) => (Math.hypot(c.x - x, c.z - z) < Math.hypot(s.cars[a].x - x, s.cars[a].z - z) ? i : a), 0);
      if (k === s.player) mine++;
      else theirs.add(k);
    }
    hides = Math.max(hides, painted(g, camera)[1]);
  }
  fx.dispose();
  Math.random = real;
  // Flat on the throttle, as the bot is, the start is flung away.
  expect(me.start).toBe('wild');
  expect(mine).toBeGreaterThan(20);
  expect(theirs.size).toBeGreaterThan(0);
  for (const k of theirs) expect(s.cars[k].start).toBe('slow');
  expect(theirs.size).toBeLessThan(s.cars.length / 2);
  // The clouds there were hid an eighth of the picture and more.
  expect(hides).toBeLessThan(0.02);
});

it('has less to throw up off a line that has dried', () => {
  // Over six seeds the share left is 0.82 to 0.89, and 1 with nothing dried.
  expect(measured('montreal', 0.8).hides).toBeLessThan(measured('montreal').hides * 0.92);
});

it('does not paint what is too thin to be seen', () => {
  expect(source).toMatch(/vC\.a \*= smoothstep\(0\.8, 2\.5, -c\.z\);[^;]*if \(vC\.a < 0\.01\) gl_Position = vec4\(2\.0/);
});

it('has coloured smoke in the stands that can be seen from the road and is next to nothing to paint', () => {
  const sky = { horizon: new THREE.Color(0.6, 0.6, 0.6), sunColor: new THREE.Color(1, 0.9, 0.8), sun: new THREE.Vector3(0.4, 0.5, 0.7).normalize(), mood: { power: 4, exposure: 1 } } as unknown as SkyRig;
  Math.random = seededRng(11);
  const t = buildTrack('monza');
  const s = createSession(t, { mode: 'race', laps: 3, entries: entriesOf(newCareer()), difficulty: 'rookie', seed: 3, toll: 'none' });
  const fx = createFx(t, sky, 0.5);
  const g = (fx.group.children[0] as THREE.Mesh).geometry;
  const camera = new THREE.PerspectiveCamera(60, 844 / 390, 0.1, 1000);
  camera.position.set(5000, 1, 5000);
  camera.lookAt(5000, 1, 4900);
  camera.updateMatrixWorld();
  let [most, all, n] = [0, 0, 0];
  for (let f = 0; f < 60 * 20; f++) {
    // Three of them, 30, 55 and 80 m ahead beside the road.
    for (const z of [30, 55, 80]) fx.flare([4980, 8, 5000 - z], [0, 1], [0.6, 0.05, 0.04], 1 / 60);
    fx.update(s.cars, s.player, 1 / 60, camera, false);
    if (f < 300 || f % 10) continue;
    const [over] = painted(g, camera);
    [most, all, n] = [Math.max(most, over), all + over, n + 1];
  }
  fx.dispose();
  Math.random = real;
  if (process.env.NOTES) appendFileSync(process.env.NOTES, `smoke: ${(all / n).toFixed(3)} of a picture painted, at most ${most.toFixed(3)}\n`);
  expect(all / n).toBeGreaterThan(0.02);
  expect(most).toBeLessThan(0.5);
});
