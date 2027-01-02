/** What the player does in the car after the flag: the programme by itself, and then on the arms of the car it is drawn with. */
import * as THREE from 'three';
import { LASTS } from '../../src/games/grandprix/home';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { boneOf, createFingers } from '../../src/games/grandprix/gl/fingers';
import { createHands } from '../../src/games/grandprix/gl/cockpit';
import { createGlad, ELBOW, jointsOf, WRIST, type GladPose, type Joy } from '../../src/games/grandprix/glad';
import { answer, createLine, dice } from '../../src/games/grandprix/keys';
import { createShifts, LEVER } from '../../src/games/grandprix/shifts';
import { TEAM_IDS } from '../../src/games/grandprix/teams';
import { carFile } from './grandprix-model';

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
      // Which gesture it is, not how many: they begin differently from race to race, and do not end up in a handful of ways.
      expect(new Set(races.map(g => g.acts.map(a => `${a.what}${a.hand}`).join())).size).toBeGreaterThanOrEqual(6);
      races.slice(1).forEach((g, k) => expect(g.acts[0].what).not.toBe(races[k].acts[0].what));
      expect(createGlad(7, joy, 7).acts).toEqual(races[7].acts);
    }
  });
  it('does one thing and no more, one more for a title, and not that one twice', () => {
    for (const joy of [-1, 0, 1, 2, 3] as Joy[]) for (let seed = 0; seed < 30; seed++) {
      const { acts } = createGlad(seed, joy, seed);
      expect(acts.length, `${joy} ${seed}`).toBe(joy === 3 ? 2 : 1);
      expect(new Set(acts.map(a => a.what)).size).toBe(acts.length);
    }
  });
  it('lets go with both hands only where the road does, and in time to be seen', () => {
    for (const joy of [2, 3] as Joy[]) for (let seed = 0; seed < 60; seed++) {
      // Room for it at once, only later, too late to be seen, or nowhere. It is what every fourth race begins with.
      for (const [free, times] of [[[[0, 20]], 1], [[[4, 9]], 1], [[[6, 9]], 0], [[], 0]] as [[number, number][], number][]) {
        const { acts } = createGlad(seed, joy, 0, 0, undefined, { free });
        expect(acts.filter(a => a.what === 'arms').length, `${joy} ${seed} ${JSON.stringify(free)}`).toBe(times);
      }
    }
  });
  it('is over before the pictures of it are, however late the road is straight', () => {
    for (const joy of [3, 2, 1, 0, -1] as const) for (const ends of [LASTS[joy] - 1.4, LASTS[joy] - 0.7]) for (let seed = 0; seed < 200; seed++) for (const free of [undefined, [[2, 30]], [[3, 9]], [[4, 9]]] as [number, number][][]) {
      const { acts } = createGlad(seed, joy, seed, 0, undefined, { ends, free });
      expect(acts.length).toBeGreaterThan(0);
      expect(acts[acts.length - 1].to, `${joy} ${ends} ${seed} ${free}`).toBeLessThanOrEqual(ends);
    }
  });
  it('has no winner put one fist up in the car, which is what he does on the seat', () => {
    for (let seed = 0; seed < 60; seed++) for (const a of createGlad(seed, 2, seed).acts) expect(['pump', 'one']).not.toContain(a.what);
  });
  it('is wilder for a win than for a third place, and for a title than for a win', () => {
    // How far the hands go, over many races.
    const [third, win, title] = JOYS.map(joy => {
      let far = 0;
      for (let seed = 0; seed < 24; seed++) {
        // With a road to let go on, as the game always gives it.
        const g = createGlad(seed, joy, seed, 0, undefined, { free: [[0, 30]] });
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
    // And the measure is not an idle one: a fist drawn back comes up before the visor.
    expect(least).toBeLessThan(2.7);
  });
  it('puts no arm through the side of the cockpit: over the rim or behind it, on any team\'s car', async () => {
    const { scene } = await new GLTFLoader().parseAsync(carFile(), '');
    scene.updateMatrixWorld(true);
    const sides: THREE.Mesh[] = [];
    for (const name of ['body', ...TEAM_IDS.map(id => `body_${id}`)]) scene.getObjectByName(name)!.traverse(o => void ((o as THREE.Mesh).isMesh && sides.push(o as THREE.Mesh)));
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
        // Nor does the elbow jump there: three metres a second is what the hardest of them asks of it.
        const last = was[h];
        if (last) expect(Math.hypot(...elbow.map((v, k) => v - last[k])) / DT, `${joy} ${seed} at ${t.toFixed(2)}`).toBeLessThan(4);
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
  it('bends a raised arm at the elbow, and never stands there with the two alike', () => {
    const apartAt = (a: number[], b: number[]): number => Math.hypot(...a.map((v, k) => v - b[k]));
    let [raised, longest] = [0, 0];
    let widest = 0;
    for (const joy of JOYS) for (const seed of [3, 11, 20, 41]) {
      const g = createGlad(seed, joy, seed);
      let run = 0;
      for (const t of ALL) {
        const both = g.at(t, 1).arms.map(a => {
          const { root, elbow, hand } = jointsOf(a);
          return { off: a.off, root: [...root], elbow: [...elbow], hand: [...hand] };
        });
        for (const { root, elbow, hand } of both) if (hand[1] > 0.85) {
          raised++;
          const [upper, fore, across] = [apartAt(root, elbow), apartAt(elbow, hand), apartAt(root, hand)];
          widest = Math.max(widest, (Math.acos((upper ** 2 + fore ** 2 - across ** 2) / (2 * upper * fore)) * 180) / Math.PI);
        }
        const [a, b] = both;
        // Each in its own terms of out from the middle, so the same numbers are a mirror image.
        run = a.off > 0.9 && b.off > 0.9 && a.hand[1] > 0.85 && b.hand[1] > 0.85 && apartAt(a.hand, b.hand) < 0.05 ? run + DT : 0;
        longest = Math.max(longest, run);
      }
    }
    expect(raised).toBeGreaterThan(1000);
    // It was 175: a drainpipe.
    expect(widest).toBeLessThan(151);
    // It was over three seconds.
    expect(longest).toBeLessThan(0.5);
  });
  it('waves across upright, and never holds an open hand out to one side like a salute', () => {
    let [out, upright] = [0, 0];
    for (const joy of JOYS) for (let seed = 0; seed < 20; seed++) {
      const g = createGlad(seed, joy, 0, 0, ['wave']);
      for (let t = 0; t < g.acts[0].to; t += DT) for (const a of g.at(t, 1).arms) {
        const { root, hand } = jointsOf(a);
        if (a.open < 0.8 || hand[1] < 0.88) continue;
        const lean = (Math.atan2(hand[2] - root[2], hand[1] - root[1]) * 180) / Math.PI;
        out = Math.max(out, lean);
        if (lean < 5) upright++;
      }
    }
    // It was 38 degrees from upright, and never came back to it.
    expect(out).toBeLessThan(30);
    // Two or three swings a wave, and there are few frames of it.
    expect(upright).toBeGreaterThan(50);
  });
  it('moves no elbow much faster than its hand', () => {
    for (const seed of [3, 11]) for (const joy of [1, 3] as Joy[]) {
      const g = createGlad(seed, joy, seed);
      let was: number[][] | null = null;
      for (const t of ALL) {
        const now = g.at(t, 1).arms.map(a => {
          const { elbow, hand } = jointsOf(a);
          return [...elbow, ...hand];
        });
        now.forEach((q, h) => {
          if (!was) return;
          const [elbow, hand] = [0, 3].map(n => Math.hypot(q[n] - was![h][n], q[n + 1] - was![h][n + 1], q[n + 2] - was![h][n + 2]) / DT);
          // The elbow that snapped did nine metres a second to its hand's one.
          expect(elbow > 3 && elbow > 2.5 * hand, `${joy} ${seed} hand ${h} at ${t.toFixed(2)}: ${elbow.toFixed(1)} to ${hand.toFixed(1)}`).toBe(false);
        });
        was = now;
      }
    }
  });
  it('keeps a hand on the wheel where the car has to be steered, and still has an arm up', () => {
    let seen = 0;
    for (let seed = 0; seed < 30; seed++) {
      const g = createGlad(seed * 7919, 3, seed);
      for (const a of g.acts) if (a.what === 'arms') for (let t = a.at; t < a.to; t += 0.1) {
        const [left, right] = g.at(t, 0).arms.map(arm => arm.off);
        expect(left).toBe(0);
        if (right > 0.95) seen++;
      }
    }
    expect(seen).toBeGreaterThan(100);
  });
  it('has both hands on the wheel and the head still for two seconds between one thing and the next, and after the last', () => {
    for (const joy of [-1, 0, 1, 2, 3] as Joy[]) for (let seed = 0; seed < 30; seed++) {
      const g = createGlad(seed, joy, seed);
      g.acts.slice(1).forEach((a, k) => expect(a.at - g.acts[k].to).toBeGreaterThanOrEqual(2));
      // Once what was thrown has settled.
      for (const [k, a] of g.acts.entries()) for (let t = a.to + 1; t < (g.acts[k + 1]?.at ?? a.to + 20); t += 0.1) {
        const now = g.at(t, 1);
        expect(Math.max(...now.arms.map(q => q.off)), `${joy} ${seed} at ${t.toFixed(2)}`).toBeLessThan(0.05);
        expect(Math.max(Math.abs(now.turn), Math.abs(now.nod), Math.abs(now.tip)), `${joy} ${seed} at ${t.toFixed(2)}`).toBeLessThan(0.03);
      }
    }
  });
});

describe('the arms that are drawn', () => {
  const none = new THREE.MeshBasicMaterial();
  const hands = createHands(o => o, new THREE.BoxGeometry(), new THREE.BoxGeometry(), none, none);
  const { bones } = (hands.arms as THREE.SkinnedMesh).skeleton;
  /** Where the elbow of that arm has got to, out from the middle on its own side. */
  const drawn = (h: number): number[] => {
    const side = h ? 1 : -1;
    const at = new THREE.Vector3(ELBOW[0], ELBOW[1], ELBOW[2] * side).applyMatrix4(bones[h * 4].matrixWorld);
    return [at.x, at.y, at.z * side];
  };
  const same = (a: number[], b: number[]): void => a.forEach((v, k) => expect(v).toBeCloseTo(b[k], 4));

  it('have their elbows where they were modelled with the hands on the wheel', () => {
    hands.turn(0);
    for (const h of [0, 1]) same(drawn(h), ELBOW);
  });
  it('have them where a glad driver\'s are said to be', () => {
    const g = createGlad(3, 3, 3);
    for (const t of [1, 5, 13.6, 20]) {
      const pose = g.at(t, 1);
      hands.turn(0, pose);
      for (const h of [0, 1]) same(drawn(h), [...jointsOf(pose.arms[h]).elbow]);
    }
  });
  it('leave the hand on the gear lever as it was laid, with nothing drawn in', () => {
    const shifts = createShifts(false);
    const car = { gear: 2, shift: 0, throttle: 0, brake: 0, vx: 40, ax: 0, steer: 0, pit: null };
    shifts(car, 0.1);
    let pose = null;
    for (let k = 0; k < 4; k++) pose = shifts({ ...car, gear: 3, shift: 0.1 }, 0.03);
    expect(pose!.arms[1].off).toBeGreaterThan(0.9);
    expect(Math.abs(pose!.arms[1].x - LEVER.x)).toBeLessThan(0.1);
    hands.turn(0, pose);
    same(drawn(1), [...jointsOf(pose!.arms[1], WRIST, false).elbow]);
    expect(Math.hypot(...drawn(1).map((v, k) => v - jointsOf(pose!.arms[1]).elbow[k]))).toBeGreaterThan(0.02);
    // The other hand has not left the wheel.
    same(drawn(0), ELBOW);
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
