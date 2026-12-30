/** What happens on the podium: the pure half of it by itself, and then on the figures and through the cameras that are really used. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createTroupe, handOf, loadShapes, WIDE, type Figure, type P3 } from '../../src/games/grandprix/gl/figure';
import { driverLook, type Look } from '../../src/games/grandprix/gl/looks';
import { celebrates, createPodium, CUPS, podiumShot } from '../../src/games/grandprix/gl/podium';
import type { Racer } from '../../src/games/grandprix/race';
import { DRIVERS, TEAM_IDS } from '../../src/games/grandprix/teams';
import { buildTrack } from '../../src/games/grandprix/track';

const BONES = ['hips', 'chest', 'head', 'upper.L', 'fore.L', 'hand.L', 'thigh.L', 'shin.L', 'foot.L', 'upper.R', 'fore.R', 'hand.R', 'thigh.R', 'shin.R', 'foot.R'] as const;
type Bone = (typeof BONES)[number];
let figure: Figure;
beforeAll(async () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 100 }) : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, width: 1, height: 1 }) });
  const packed = readFileSync(new URL('../../src/games/grandprix/assets/crew.bin', import.meta.url)).toString('base64');
  const plain = new THREE.Texture();
  figure = { ...(await loadShapes(`data:application/octet-stream;base64,${packed}`)), mask: plain, normal: plain, staff: plain, staffN: plain, faces: plain, headMask: plain, headN: plain, most: 1e9 };
});
const gap = (a: P3 | null, b: P3 | null): number => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : 9);
/** Two rounds of it: up with the cups, hands, bottles, cups again, and over the seam to the bottles once more. */
const ALL = Array.from({ length: 60 * 46 }, (_, k) => k / 60);

describe('what the three of them do', () => {
  it('puts nobody and nothing anywhere else from one picture to the next, the seam included', () => {
    for (const n of [0, 1, 2]) {
      let was = celebrates(n, 0);
      const jumps: string[] = [];
      for (const t of ALL.slice(1)) {
        const now = celebrates(n, t);
        const d: [string, number][] = [
          ['cup', gap(now.cup.at, was.cup.at)], ['bottle', gap(now.bottle.at, was.bottle.at)], ['body', Math.hypot(now.pose.x - was.pose.x, now.pose.z - was.pose.z)],
          ['turn', Math.abs(now.pose.a - was.pose.a) * 0.5], ['hip', Math.abs(now.pose.hip - was.pose.hip)], ['tilt', Math.abs(now.cup.tilt - was.cup.tilt) * 0.5]
        ];
        for (const [what, v] of d) if (v > 0.075) jumps.push(`${n} ${what} at ${t.toFixed(2)}: ${v.toFixed(2)}`);
        was = now;
      }
      expect(jumps).toEqual([]);
    }
  });
  it('gives the winner a hand each, both of them in the same place, and nobody a hand that is full', () => {
    const shaken = [0, 0];
    for (const t of ALL) for (const n of [1, 2]) {
      const [a, b] = [celebrates(0, t), celebrates(n, t)];
      if (gap(a.pose.right, b.pose.right) > 0.001) continue;
      if (Math.abs(a.pose.x - b.pose.x) > 1.4) continue;
      shaken[n - 1]++;
      // He has set the big one down for it, and the other's is by the ear in his left.
      expect(gap(a.pose.right, a.cup.at)).toBeGreaterThan(0.45);
      expect(gap(b.pose.left, b.cup.at)).toBeLessThan(0.36);
      expect(Math.hypot(a.pose.x - b.pose.x, a.pose.z - b.pose.z)).toBeLessThan(1.45);
    }
    for (const n of shaken) expect(n / 60).toBeGreaterThan(1);
  });
  it('has the three of them never do the same at the same time while they have their cups', () => {
    let same = 0;
    const [from, to] = [4, 6];
    for (let t = from; t < to; t += 1 / 60) {
      const up = [0, 1, 2].map(n => celebrates(n, t).pose).map(p => [p.left![1] - p.y > 1.6, p.right![1] - p.y > 1.6].join());
      if (new Set(up).size === 1) same += 1 / 60;
    }
    expect(same).toBeLessThan(0.5);
  });
  it('opens three bottles, each in the hands of whoever sprays, and not until the hands are shaken', () => {
    for (const n of [0, 1, 2]) {
      const opens = ALL.filter(t => celebrates(n, t).bottle.open > 0.5);
      expect(opens[0]).toBeGreaterThan(11);
      expect(opens.length / 60).toBeGreaterThan(6);
      for (const t of opens) {
        const { pose, bottle } = celebrates(n, t);
        const neck = bottle.at.map((v, q) => v + bottle.way[q] * 0.31) as P3;
        expect(gap(neck, pose.right)).toBeLessThan(0.02);
        expect(gap(bottle.at, pose.left)).toBeLessThan(0.08);
        expect(bottle.way[1]).toBeGreaterThan(0.2);
      }
    }
  });
  it('goes round the podium one by one on an upright screen, and shows all three at once on a wide one', () => {
    const run = (tall: boolean): number[] => Array.from({ length: 23 * 20 }, (_, k) => podiumShot(k / 20, tall)).filter((s, k, all) => !k || s !== all[k - 1]);
    expect(run(true)).toEqual([0, 1, 2, 3, 6, 7, 4, 5, 4]);
    expect(run(false)).toEqual([0, 1, 4, 5, 4]);
  });
});

describe('on the figures', () => {
  /** The three of them as they are drawn, at every picture of it. */
  const drawn = (each: (t: number, at: (i: number, bone: Bone, p: THREE.Vector3) => THREE.Vector3, w: ReturnType<typeof celebrates>[]) => void, until = 30): void => {
    const people = createTroupe(figure, 3);
    const grey = new THREE.Color(0.2, 0.2, 0.2);
    DRIVERS.slice(1, 4).forEach((d, i) => people.wear(i, grey, grey, grey, 0, { ...driverLook(d), high: 1, wide: 1 } as Look));
    const s = { uniforms: {} as Record<string, { value: THREE.DataTexture }>, vertexShader: '', fragmentShader: '', defines: {} };
    ((people.mesh.children[0] as THREE.Mesh).material as THREE.Material).onBeforeCompile(s as never, null as never);
    const store = s.uniforms.bones.value.image.data as Float32Array;
    const at = (i: number, bone: Bone, p: THREE.Vector3): THREE.Vector3 => {
      const o = i * WIDE * 4 + BONES.indexOf(bone) * 12;
      return new THREE.Vector3(...([0, 4, 8].map(r => store[o + r] * p.x + store[o + r + 1] * p.y + store[o + r + 2] * p.z + store[o + r + 3]) as P3));
    };
    for (const t of ALL) {
      if (t > until) break;
      const w = [0, 1, 2].map(n => celebrates(n, t));
      w.forEach((v, n) => people.pose(n, { ...v.pose, dt: 1 / 60 }));
      if (t > 0.5) each(t, at, w);
    }
    people.dispose();
  };
  const palm = (side: 'L' | 'R'): THREE.Vector3 => {
    const { wrist, along, palm } = handOf(figure);
    const v = wrist.clone().addScaledVector(along, 0.09).addScaledVector(palm, 0.028);
    return side === 'L' ? v : v.setX(-v.x);
  };
  it('has palm in palm, and every cup and bottle in the hand that is said to have it', () => {
    let [shaken, off] = [0, 0];
    const lost: string[] = [];
    drawn((t, at, w) => {
      const p = [0, 1, 2].map(n => at(n, 'hand.R', palm('R')));
      for (const n of [1, 2]) if (gap(w[0].pose.right, w[n].pose.right) < 0.001 && p[0].distanceTo(p[n]) < 0.035) shaken++;
      w.forEach((v, n) => {
        if (v.bottle.open > 0.6) off = Math.max(off, p[n].distanceTo(new THREE.Vector3(...v.bottle.at).addScaledVector(new THREE.Vector3(...v.bottle.way), 0.31)));
        // Up over the head it is in his outer hand by the ear.
        if (n && v.up > 0.98) {
          const s = n === 1 ? 'R' : 'L';
          const ear = new THREE.Vector3((n === 1 ? -1 : 1) * CUPS[n].ear, CUPS[n].up, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), v.cup.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.cup.turn).add(new THREE.Vector3(...v.cup.at));
          const d = at(n, `hand.${s}`, palm(s)).distanceTo(ear);
          if (d > 0.05) lost.push(`${n} at ${t.toFixed(2)}: ${d.toFixed(2)}`);
        }
      });
    });
    expect(shaken / 60).toBeGreaterThan(1.2);
    expect(off).toBeLessThan(0.06);
    expect(lost).toEqual([]);
  });
  it('keeps the foot of a cup out of the arm that holds it up, and everybody on the podium', () => {
    let [least, when] = [9, ''];
    const off: string[] = [];
    drawn((t, at, w) => {
      for (const n of [0, 1, 2]) {
        const v = w[n];
        for (const s of ['foot.L', 'foot.R'] as const) {
          const foot = at(n, s, figure.rest[s].from);
          const [from, to] = n === 0 ? [-0.92, 0.92] : n === 1 ? [-2.9, -0.95] : [0.95, 2.9];
          if (foot.x < from || foot.x > to || Math.abs(foot.z) > 0.6) off.push(`${n} at ${t.toFixed(2)}: ${foot.x.toFixed(2)} ${foot.z.toFixed(2)}`);
        }
        if (!n || v.up < 0.6) continue;
        const s = n === 1 ? 'R' : 'L';
        const arm = new THREE.Line3(at(n, `fore.${s}`, figure.rest[`fore.${s}`].from), at(n, `hand.${s}`, figure.rest[`hand.${s}`].from));
        for (let q = 0; q < 24; q++) for (const up of [0, 0.03]) {
          const p = new THREE.Vector3(Math.cos((q * Math.PI) / 12) * 0.34 * CUPS[n].tall, up, Math.sin((q * Math.PI) / 12) * 0.34 * CUPS[n].tall).applyAxisAngle(new THREE.Vector3(0, 0, 1), v.cup.tilt).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.cup.turn).add(new THREE.Vector3(...v.cup.at));
          const d = arm.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p);
          if (d < least) [least, when] = [d, `${n} at ${t.toFixed(2)}, ${v.up.toFixed(2)} up`];
        }
      }
    });
    expect(off.slice(0, 5)).toEqual([]);
    expect(least, when).toBeGreaterThan(0.05);
  });
});

describe('through the cameras', () => {
  it.each([16 / 9, 390 / 844])('keeps every cup off every face in the close pictures, %f', aspect => {
    const t = buildTrack('montmelo');
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(t, figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x');
    podium.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const seen = (p: THREE.Vector3): [number, number] => {
      const v = podium.group.localToWorld(p.clone()).project(camera);
      return [v.x, v.y];
    };
    const hidden: string[] = [];
    let close = 0;
    for (let k = 0; k < 60 * 11.5; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      const now = k / 60;
      const shot = podiumShot(now, aspect < 1);
      if (shot === 0 || shot === 4) continue;
      close++;
      for (const n of [0, 1, 2]) {
        const w = celebrates(n, now + 1 / 60);
        const head = new THREE.Vector3(w.pose.x + 0.1 * Math.cos(w.pose.a), w.pose.y + 1.68 * (w.pose.hip / 0.932), w.pose.z + 0.05);
        const [x, y] = seen(head);
        if (Math.abs(x) > 1 || Math.abs(y) > 1) continue;
        const wide = Math.abs(seen(head.clone().add(new THREE.Vector3(0.09, 0, 0)))[0] - x);
        const high = Math.abs(seen(head.clone().add(new THREE.Vector3(0, 0.11, 0)))[1] - y);
        for (const m of [0, 1, 2]) {
          const c = celebrates(m, now + 1 / 60).cup;
          const { tall } = CUPS[m];
          for (let q = 0; q < 12; q++) for (const [r, up] of [[0.34, 0], [0.3, 0.5], [0.42, 1]]) {
            const p = new THREE.Vector3(Math.cos((q * Math.PI) / 6) * r * tall, up * tall, Math.sin((q * Math.PI) / 6) * r * tall).applyAxisAngle(new THREE.Vector3(0, 0, 1), c.tilt).add(new THREE.Vector3(...c.at));
            const [u, v] = seen(p);
            if (Math.abs(u - x) < wide && Math.abs(v - y) < high) hidden.push(`cup ${m} before face ${n} at ${now.toFixed(2)}`);
          }
        }
      }
    }
    podium.dispose();
    expect(close / 60).toBeGreaterThan(4);
    expect([...new Set(hidden)].slice(0, 12)).toEqual([]);
  });

  it.each([16 / 9, 4 / 3, 390 / 844, 390 / 660])('has the three cups that stand on the steps whole in the picture while the bottles are open, %f', aspect => {
    const field = [0, 1, 2].map(k => ({ entry: { team: TEAM_IDS[k], driver: DRIVERS[k + 1] } })) as unknown as Racer[];
    const podium = createPodium(buildTrack('montmelo'), figure, new THREE.Vector3(0.4, 0.8, 0.3), field, -1, [0, 1, 2], 'x');
    podium.group.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(40, aspect);
    const p = new THREE.Vector3();
    let [pictures, side, low] = [0, 0, 9];
    for (let k = 1; k < 60 * 20; k++) {
      podium.update(1 / 60, new THREE.Vector3(0, 3, 30));
      podium.view(camera);
      camera.updateMatrixWorld();
      // The same picture just before and just after, or it may be the one next to it.
      if ([-0.04, 0, 0.04].some(d => podiumShot(k / 60 + d, aspect < 1) !== 5)) continue;
      pictures++;
      for (const m of [0, 1, 2]) {
        const { at, turn } = celebrates(m, k / 60).cup;
        const { ear, tall, up } = CUPS[m];
        for (const [r, y] of [[ear, up], [-ear, up], [0.34 * tall, 0], [-0.34 * tall, 0]]) {
          podium.group.localToWorld(p.set(r * Math.cos(turn) + at[0], y + at[1], at[2] - r * Math.sin(turn))).project(camera);
          side = Math.max(side, Math.abs(p.x));
          low = Math.min(low, p.y);
        }
      }
    }
    podium.dispose();
    expect(pictures / 60).toBeGreaterThan(4);
    expect(side).toBeLessThan(0.92);
    expect(low).toBeGreaterThan(-0.92);
  });
});
