/** What the player does in the car after the flag: the programme by itself, and then on the arms of the car it is drawn with. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { boneOf, createFingers } from '../../src/games/grandprix/gl/fingers';
import { createGlad, jointsOf, type GladPose, type Joy } from '../../src/games/grandprix/glad';
import { answer, createLine, dice } from '../../src/games/grandprix/keys';

const DT = 1 / 60;
/** For as long as the picture stays on him after a win, and some more. */
const ALL = Array.from({ length: 60 * 24 }, (_, k) => k * DT);
const JOYS: Joy[] = [1, 2, 3];
const HUB = [0.2765, 0.5428, 0.1795];
/** Where a wrist is, out from the middle on its own side, the wheel straight. */
const wrist = (g: GladPose, h: number): number[] => {
  const a = g.arms[h];
  return [a.x, a.y, a.z].map((v, k) => HUB[k] + (v - HUB[k]) * a.off);
};

describe('movement written down as throws', () => {
  it('starts from rest, swings past what it was thrown at and settles there', () => {
    const all = ALL.map(t => answer(t, 14, 0.6));
    expect(all[1] - all[0]).toBeLessThan(0.03);
    expect(Math.max(...all)).toBeGreaterThan(1.05);
    expect(Math.max(...all)).toBeLessThan(1.15);
    expect(all.at(-1)).toBe(1);
    expect(Math.max(...ALL.map(t => answer(t, 14, 1)))).toBe(1);
  });
  it('is a function of time and of nothing else', () => {
    const line = createLine(1);
    line.to(1, 3);
    line.to(1.2, 0);
    const late = line.at(5);
    line.at(0.5);
    expect(line.at(5)).toBe(late);
    expect(line.at(0.9)).toBe(1);
  });
  it('has nothing in common between two seeds that lie side by side', () => {
    const first = Array.from({ length: 400 }, (_, k) => dice(k)());
    const near = first.slice(1).map((v, k) => Math.abs(v - first[k]));
    expect(near.reduce((a, b) => a + b) / near.length).toBeGreaterThan(0.27);
  });
});

describe('a driver who is glad', () => {
  it('does the same for the same race and something else in the next one', () => {
    for (const joy of JOYS) {
      const races = Array.from({ length: 40 }, (_, k) => createGlad(k, joy, k));
      const told = races.map(g => g.acts.slice(0, 5).map(a => `${a.what}${a.hand}`).join());
      expect(new Set(told).size).toBeGreaterThan(36);
      races.slice(1).forEach((g, k) => expect(g.acts[0].what).not.toBe(races[k].acts[0].what));
      expect(createGlad(7, joy, 7).acts).toEqual(races[7].acts);
    }
  });
  it('never does the same thing twice running, uses both hands, and does a good many things', () => {
    for (const joy of JOYS) for (let seed = 0; seed < 30; seed++) {
      const { acts } = createGlad(seed, joy, seed);
      acts.slice(1).forEach((a, k) => expect(a.what).not.toBe(acts[k].what));
      const seen = acts.filter(a => a.at < 24);
      expect(new Set(seen.map(a => a.what)).size).toBeGreaterThan(joy === 1 ? 3 : 4);
      expect(new Set(seen.map(a => a.hand)).size).toBeGreaterThan(1);
    }
  });
  it('is wilder for a win than for a third place, and for a title than for a win', () => {
    // How far the hands go in a second, over many races.
    const [third, win, title] = JOYS.map(joy => {
      let far = 0;
      for (let seed = 0; seed < 24; seed++) {
        const g = createGlad(seed, joy, seed);
        const was = [0, 1].map(h => wrist(g.at(0, 1), h));
        for (const t of ALL) {
          const now = g.at(t, 1);
          for (const h of [0, 1]) {
            const w = wrist(now, h);
            far += Math.hypot(...w.map((v, k) => v - was[h][k]));
            was[h] = w;
          }
        }
      }
      return far / 24 / 24;
    });
    expect(win / third).toBeGreaterThan(1.15);
    expect(title / win).toBeGreaterThan(1.08);
  });
  it('throws nothing about faster than an arm can, and no hand jumps', () => {
    for (const joy of JOYS) for (let seed = 0; seed < 20; seed++) {
      const g = createGlad(seed, joy, seed);
      let was = [0, 1].map(h => wrist(g.at(0, 1), h));
      let turned = 0;
      for (const t of ALL) {
        const now = g.at(t, 1);
        const at = [0, 1].map(h => wrist(now, h));
        // Six metres a second is a fist thrown as hard as one can.
        at.forEach((w, h) => expect(Math.hypot(...w.map((v, k) => v - was[h][k])) / DT, `${joy} ${seed} at ${t.toFixed(2)}`).toBeLessThan(6));
        expect(Math.abs(now.turn - turned) / DT).toBeLessThan(6);
        [was, turned] = [at, now.turn];
      }
    }
  });
  it('keeps both hands clear of the car, of his helmet and of the glass, and gets them back to the wheel from above', () => {
    let least = 9;
    for (const joy of JOYS) for (let seed = 0; seed < 40; seed++) {
      const g = createGlad(seed, joy, seed);
      for (const t of ALL) {
        const now = g.at(t, 1);
        for (const h of [0, 1]) {
          if (now.arms[h].off < 0.05) continue;
          const [x, y, z] = wrist(now, h);
          const where = `${joy} ${seed} hand ${h} at ${t.toFixed(2)}: ${[x, y, z].map(v => v.toFixed(2))}`;
          // The rim of the cockpit and the body beside it.
          if (z > 0.22) expect(y, where).toBeGreaterThan(0.62);
          expect(z, where).toBeGreaterThan(0.02);
          // The windscreen, ahead of the wheel.
          if (x > 0.31) expect(y, where).toBeGreaterThan(0.72);
          // The helmet, as large as it is about its middle.
          const from = Math.hypot((x + 0.09) / 0.15, (y - 0.74) / 0.14, z / 0.135);
          least = Math.min(least, from);
          expect(from, where).toBeGreaterThan(1.1);
        }
      }
    }
    expect(least).toBeLessThan(2);
  });
  it('puts no arm through the side of the cockpit: over the rim or behind it, on the car it is drawn with', async () => {
    const file = readFileSync(new URL('../../src/games/grandprix/assets/car.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(file[0] === 0x1f ? gunzipSync(file) : file).buffer, '');
    scene.updateMatrixWorld(true);
    const sides: THREE.Mesh[] = [];
    scene.getObjectByName('body')!.traverse(o => void ((o as THREE.Mesh).isMesh && sides.push(o as THREE.Mesh)));
    // How high the car is beside him, every two centimetres.
    const ray = new THREE.Raycaster();
    const tops = new Map<string, number>();
    const top = (x: number, z: number): number => {
      const [i, k] = [Math.round(x * 50), Math.round(z * 50)];
      const key = `${i} ${k}`;
      if (!tops.has(key)) tops.set(key, (ray.set(new THREE.Vector3(i / 50, 1, k / 50), new THREE.Vector3(0, -1, 0)), ray.intersectObjects(sides, false)[0]?.point.y ?? 0));
      return tops.get(key)!;
    };
    let [all, through] = [0, 0];
    for (const joy of JOYS) for (let seed = 0; seed < 14; seed++) {
      const g = createGlad(seed, joy, seed);
      const was: (number[] | null)[] = [null, null];
      for (const t of ALL) g.at(t, 1).arms.forEach((a, h) => {
        const { root, elbow, hand } = jointsOf(a);
        // Nor does the elbow jump there: nine metres a second is what the hardest of them asks of it.
        const last = was[h];
        if (last) expect(Math.hypot(...elbow.map((v, k) => v - last[k])) / DT, `${joy} ${seed} at ${t.toFixed(2)}`).toBeLessThan(10);
        was[h] = [...elbow];
        if (a.off < 0.3) return;
        all++;
        let deep = 0;
        for (const [p, q] of [[root, elbow], [elbow, hand]]) for (let f = 0; f <= 1; f += 0.1) {
          const [x, y, z] = p.map((v, k) => v + (q[k] - v) * f);
          if (z > 0.225 && x > -0.2) deep = Math.max(deep, top(x, z) - y);
        }
        if (deep > 0) through++;
      });
    }
    // It was in it a quarter of the time.
    expect(through / all).toBeLessThan(0.03);
  });
  it('lets go of the wheel with both hands only where the car can be left to itself', () => {
    let both = 0;
    for (let seed = 0; seed < 20; seed++) {
      const g = createGlad(seed, 3, seed);
      for (const t of ALL) {
        const held = g.at(t, 0).arms.map(a => a.off);
        // One coming down while the other goes up is no more than that.
        expect(Math.min(...held)).toBeLessThan(0.75);
        if (Math.min(...g.at(t, 1).arms.map(a => a.off)) > 0.95) both++;
      }
    }
    expect(both).toBeGreaterThan(300);
  });
  it('has both hands on the wheel, and never claps or holds his head with one, where the car has to be steered', () => {
    let seen = 0;
    for (const joy of JOYS) for (let seed = 0; seed < 30; seed++) {
      const g = createGlad(seed * 7919, joy, seed);
      for (const a of g.acts) if (a.what === 'claps' || a.what === 'hold') for (let t = a.at; t < a.to; t += 0.1) {
        seen++;
        for (const arm of g.at(t, 0).arms) expect(arm.off).toBe(0);
      }
    }
    expect(seen).toBeGreaterThan(300);
  });
  it('rests in between, for a moment and no longer', () => {
    for (const joy of JOYS) for (let seed = 0; seed < 30; seed++) {
      const { acts } = createGlad(seed, joy, seed);
      const rests = acts.slice(1).map((a, k) => a.at - acts[k].to);
      for (const r of rests) {
        expect(r).toBeGreaterThan(0.1);
        expect(r).toBeLessThan(1.5);
      }
    }
  });
});

describe('fingers', () => {
  it('are each found where they are, and the palm is nobody\'s', () => {
    expect(boneOf(0.2765, 0.5428, 0.1795)[0]).toBe(-1);
    // The middle of each of the last bones: thumb, first, middle, ring and little.
    expect([[0.3324, 0.5892, 0.1125], [0.3638, 0.5762, 0.0947], [0.3427, 0.5567, 0.0866], [0.3383, 0.5392, 0.0958], [0.3385, 0.5155, 0.1115]].map(([x, y, z]) => boneOf(x, y, z)[0])).toEqual([2, 5, 8, 11, 14]);
  });
  it.each([-1, 1] as const)('shut into a fist, lie flat, and one of them points by itself, %i', side => {
    const lay = createFingers(side);
    const bones = Array.from({ length: 15 }, () => new THREE.Bone());
    const tips = (open: number, point: number, fist: number): number[] => {
      lay(new THREE.Matrix4(), bones, open, point, fist);
      const ends = [[0.3389, 0.5905, 0.0987], [0.3497, 0.5741, 0.0915], [0.3343, 0.5586, 0.0745], [0.3303, 0.5415, 0.0836], [0.3327, 0.5176, 0.1024]];
      return ends.map(([x, y, z], f) => new THREE.Vector3(x, y, z * side).applyMatrix4(bones[f * 3 + 2].matrixWorld).distanceTo(new THREE.Vector3(0.2765, 0.5428, 0.1795 * side)));
    };
    const [wheel, fist, flat, points] = [tips(0, 0, 0), tips(0, 0, 1), tips(1, 0, 1), tips(0, 1, 1)];
    // Round the wheel they are left exactly as they were modelled.
    expect(wheel[2]).toBeCloseTo(Math.hypot(0.0578, 0.0158, 0.105), 4);
    for (const f of [1, 2, 3, 4]) {
      expect(fist[f]).toBeLessThan(0.115);
      expect(flat[f]).toBeGreaterThan(0.15);
    }
    expect(points[1]).toBeGreaterThan(0.17);
    expect(points[2]).toBeCloseTo(fist[2], 5);
  });
});
